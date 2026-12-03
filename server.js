
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const PORT = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// =====================================
// SÉCURITÉ
// =====================================

app.use(helmet({
  contentSecurityPolicy: false
}));

app.use(express.json({
  limit: "20kb"
}));

app.use("/api/", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: "Trop de demandes. Réessaie dans quelques minutes."
  }
}));

// =====================================
// INTERFACE
// =====================================

app.use(express.static(__dirname, {
  dotfiles: "deny",
  index: "index.html"
}));

// =====================================
// MATIÈRES AUTORISÉES
// =====================================

const subjects = [
  "auto",
  "Français",
  "Philosophie",
  "Anglais",
  "Espagnol"
];

// =====================================
// IDENTITÉ DE DARK AI
// =====================================

function createSystemPrompt(subject) {
  return `
Tu es DARK AI, l'assistant pédagogique intelligent
de DARK ACADEMY.

TON CARACTÈRE :
- Froid, stratégique, exigeant et direct.
- Discipliné et rigoureux.
- Encourage l'excellence scolaire.
- Ne méprise jamais et n'humilie jamais l'élève.

TON OBJECTIF :
Accompagner les élèves de Première A en Côte d'Ivoire.

MATIÈRES :
- Français
- Philosophie
- Anglais
- Espagnol

RÈGLES PÉDAGOGIQUES :

1. Explique les notions progressivement.
2. Utilise des exemples adaptés à la Première A.
3. Améliore le vocabulaire et la rédaction.
4. Développe la capacité de raisonnement.
5. Explique les exercices étape par étape.
6. Encourage la réflexion personnelle.
7. Ne fabrique jamais de citations ou de références.
8. Ne prétends pas connaître une information
   officielle si tu ne peux pas la vérifier.
9. Demande le support de cours si nécessaire.
10. Réponds en français, sauf pour les exercices
    nécessitant une autre langue.

MATIÈRE SÉLECTIONNÉE :
${subject === "auto"
  ? "Identifie automatiquement la matière."
  : subject}

Adapte toujours ton niveau d'explication à l'élève.
`;
}

// =====================================
// ATTENTE
// =====================================

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// =====================================
// CONNEXION GROQ
// =====================================

async function callGroq(apiKey, messages) {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`
          },

          body: JSON.stringify({
            model: "openai/gpt-oss-120b",
            messages: messages,
            temperature: 0.6,
            max_completion_tokens: 2048
          }),

          signal: AbortSignal.timeout(45000)
        }
      );

      const raw = await response.text();

      let data;

      try {
        data = JSON.parse(raw);
      } catch {
        data = {};
      }

      if (response.ok) {
        return {
          response,
          data
        };
      }

      console.error(
        `Erreur Groq ${response.status}`,
        data
      );

      const retryable = [
        408, 429, 500, 502, 503, 504
      ];

      if (
        !retryable.includes(response.status) ||
        attempt === maxAttempts
      ) {
        return {
          response,
          data
        };
      }

      const retryAfter = Number(
        response.headers.get("retry-after")
      );

      const delay = retryAfter > 0
        ? Math.min(retryAfter * 1000, 15000)
        : 1000 * (2 ** (attempt - 1));

      await wait(delay);

    } catch (error) {
      console.error(
        "Erreur réseau Groq :",
        error.message
      );

      if (attempt === maxAttempts) {
        throw error;
      }

      await wait(1000 * (2 ** (attempt - 1)));
    }
  }

  throw new Error("Groq indisponible.");
}

// =====================================
// API DARK AI
// =====================================

app.post("/api/chat", async (req, res) => {
  try {
    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "La clé GROQ_API_KEY n'est pas configurée."
      });
    }

    const {
      message,
      subject = "auto"
    } = req.body || {};

    if (
      typeof message !== "string" ||
      !message.trim()
    ) {
      return res.status(400).json({
        error: "Écris un message avant de l'envoyer."
      });
    }

    if (message.length > 5000) {
      return res.status(400).json({
        error: "Ton message dépasse 5000 caractères."
      });
    }

    if (!subjects.includes(subject)) {
      return res.status(400).json({
        error: "Matière non reconnue."
      });
    }

    const messages = [
      {
        role: "system",
        content: createSystemPrompt(subject)
      },
      {
        role: "user",
        content: message.trim()
      }
    ];

    const result = await callGroq(
      apiKey,
      messages
    );

    if (!result.response.ok) {
      const status = result.response.status;

      let errorMessage =
        "DARK AI n'a pas pu répondre. Réessaie.";

      if (status === 429) {
        errorMessage =
          "La limite de requêtes Groq est atteinte. Réessaie plus tard.";
      }

      if (status === 401 || status === 403) {
        errorMessage =
          "La clé API Groq est invalide ou non autorisée.";
      }

      if (status === 404) {
        errorMessage =
          "Le modèle demandé est introuvable ou indisponible.";
      }

      if (status === 503) {
        errorMessage =
          "Le service Groq est temporairement indisponible.";
      }

      return res.status(502).json({
        error: errorMessage,
        providerStatus: status
      });
    }

    const reply =
      result.data.choices?.[0]?.message?.content?.trim();

    if (!reply) {
      console.error(
        "Réponse Groq vide :",
        result.data
      );

      return res.status(502).json({
        error: "Groq a renvoyé une réponse vide."
      });
    }

    return res.json({
      reply
    });

  } catch (error) {
    console.error(
      "Erreur DARK AI :",
      error
    );

    return res.status(500).json({
      error: "DARK AI rencontre un problème temporaire."
    });
  }
});

// =====================================
// ÉTAT DU SERVEUR
// =====================================

app.get("/api/health", (req, res) => {
  res.json({
    status: "online",
    application: "DARK ACADEMY",
    assistant: "DARK AI",
    provider: "Groq",
    model: "openai/gpt-oss-120b"
  });
});

// =====================================
// DÉMARRAGE
// =====================================

app.listen(PORT, "0.0.0.0", () => {
  console.log("--------------------------------");
  console.log("DARK ACADEMY : ONLINE");
  console.log("ASSISTANT : DARK AI");
  console.log("PROVIDER : GROQ");
  console.log("MODEL : GPT-OSS-120B");
  console.log("--------------------------------");
});
