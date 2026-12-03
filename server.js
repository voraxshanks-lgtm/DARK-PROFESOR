
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const PORT = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(helmet({
  contentSecurityPolicy: false
}));

app.use(express.json({ limit: "20kb" }));

app.use("/api/", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: "Trop de demandes. Réessaie dans quelques minutes."
  }
}));

app.use(express.static(__dirname, {
  dotfiles: "deny",
  index: "index.html"
}));

const subjects = [
  "auto",
  "Français",
  "Philosophie",
  "Anglais",
  "Espagnol"
];

function createPrompt(message, subject) {
  return `
Tu es DARK AI, l'assistant pédagogique de DARK ACADEMY.

TON CARACTÈRE :
- Froid, stratégique, exigeant et direct.
- Tu encourages la discipline et la rigueur intellectuelle.
- Tu ne méprises jamais l'élève et ne l'humilies pas.

TON OBJECTIF :
Accompagner un élève de Première A en Côte d'Ivoire.

MATIÈRES AUTORISÉES :
- Français
- Philosophie
- Anglais
- Espagnol

RÈGLES PÉDAGOGIQUES :
- Identifie la matière si le choix est automatique.
- Explique les notions progressivement et clairement.
- Donne des exemples adaptés au niveau Première A.
- Aide à améliorer le vocabulaire, la rédaction et le raisonnement.
- Pour les exercices, explique les étapes.
- Ne prétends jamais connaître un détail du programme officiel si tu ne peux pas le vérifier.
- Demande le support si un cours précis est nécessaire.
- Réponds en français, sauf pour les exercices de langue.
- Ne fabrique jamais de références ou de citations.

MATIÈRE SÉLECTIONNÉE :
${subject === "auto" ? "À identifier automatiquement" : subject}

MESSAGE DE L'ÉLÈVE :
${message}
`;
}

// Attente entre les tentatives
function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Appel Gemini avec nouvelles tentatives automatiques
async function callGemini(apiKey, prompt) {
  const maxAttempts = 3;
  const retryableStatuses = [408, 429, 500, 502, 503, 504];

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/interactions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
          },
          body: JSON.stringify({
            model: "gemini-3.8-flash",
            input: prompt,
            store: false
          }),
          signal: AbortSignal.timeout(45000)
        }
      );

      const raw = await response.text();

      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        data = { error: { message: raw.slice(0, 500) } };
      }

      if (response.ok) {
        return { response, data };
      }

      console.error(
        `Gemini erreur ${response.status}, tentative ${attempt}/${maxAttempts}:`,
        data
      );

      if (
        !retryableStatuses.includes(response.status) ||
        attempt === maxAttempts
      ) {
        return { response, data };
      }

      const retryAfter = Number(response.headers.get("retry-after"));
      const delay = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 15000)
        : (1000 * (2 ** (attempt - 1))) + Math.floor(Math.random() * 500);

      await wait(delay);

    } catch (error) {
      console.error(
        `Erreur réseau Gemini, tentative ${attempt}/${maxAttempts}:`,
        error.message
      );

      if (attempt === maxAttempts) {
        throw error;
      }

      await wait(1000 * (2 ** (attempt - 1)));
    }
  }

  throw new Error("Gemini reste indisponible.");
}

// Route de discussion
app.post("/api/chat", async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "La clé API Gemini n'est pas configurée."
      });
    }

    const { message, subject = "auto" } = req.body || {};

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        error: "Écris un message avant de l'envoyer."
      });
    }

    if (message.length > 5000) {
      return res.status(400).json({
        error: "Ton message est trop long. Limite-le à 5000 caractères."
      });
    }

    if (!subjects.includes(subject)) {
      return res.status(400).json({
        error: "Matière non reconnue."
      });
    }

    const { response, data } = await callGemini(
      apiKey,
      createPrompt(message.trim(), subject)
    );

    if (!response.ok) {
      const status = response.status;

      const errorMessage =
        status === 429 || status === 503
          ? "Gemini est très sollicité. Réessaie dans quelques instants."
          : status === 401 || status === 403
          ? "Problème d'authentification ou d'autorisation Gemini."
          : status === 404
          ? "Modèle ou endpoint Gemini introuvable."
          : "Gemini n'a pas pu traiter ta demande.";

      return res.status(502).json({
        error: errorMessage,
        providerStatus: status
      });
    }

    const reply = (data.steps || [])
      .filter(step => step.type === "model_output")
      .flatMap(step => step.content || [])
      .filter(item => item.type === "text")
      .map(item => item.text)
      .join("\n")
      .trim();

    if (!reply) {
      console.error("Réponse Gemini sans texte exploitable :", data);

      return res.status(502).json({
        error: "Gemini a renvoyé une réponse vide. Réessaie."
      });
    }

    return res.json({ reply });

  } catch (error) {
    console.error("Erreur serveur :", error);

    return res.status(500).json({
      error: "DARK AI rencontre un problème temporaire. Réessaie."
    });
  }
});

// Vérification du serveur
app.get("/api/health", (req, res) => {
  res.json({
    status: "online",
    application: "DARK ACADEMY",
    assistant: "DARK AI"
  });
});

// Démarrage
app.listen(PORT, "0.0.0.0", () => {
  console.log(`DARK ACADEMY démarré sur le port ${PORT}`);
});
          
