
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const PORT = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Sécurité et configuration
app.use(helmet({
  contentSecurityPolicy: false
}));

app.use(express.json({ limit: "20kb" }));

app.use(
  "/api/",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      error: "Trop de demandes. Réessaie dans quelques minutes."
    }
  })
);

// Servir l'interface
app.use(express.static(__dirname, {
  dotfiles: "deny",
  index: "index.html"
}));

// Matières autorisées
const subjects = [
  "auto",
  "Français",
  "Philosophie",
  "Anglais",
  "Espagnol"
];

// Instructions de DARK AI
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
- Pour les exercices, explique les étapes et encourage la compréhension.
- Ne prétends jamais connaître un détail du programme officiel si tu ne peux pas le vérifier.
- Si un cours précis est nécessaire, demande à l'élève de fournir son support.
- Réponds en français, sauf lorsqu'un exercice demande une autre langue.
- Ne fabrique jamais de références, de citations ou de règles scolaires.

MATIÈRE SÉLECTIONNÉE :
${subject === "auto" ? "À identifier automatiquement" : subject}

MESSAGE DE L'ÉLÈVE :
${message}
`;
}

// Route de discussion avec DARK AI
app.post("/api/chat", async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "La clé API Gemini n'est pas configurée sur le serveur."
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

    // Appel à l'API officielle Gemini Interactions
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
          input: createPrompt(message.trim(), subject),
          store: false
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Erreur Gemini :", response.status, data);

      return res.status(502).json({
        error: "Gemini n'a pas pu répondre. Vérifie la configuration de l'API."
      });
    }

    // Récupérer les blocs de texte de la réponse
    const reply = (data.steps || [])
      .filter(step => step.type === "model_output")
      .flatMap(step => step.content || [])
      .filter(item => item.type === "text")
      .map(item => item.text)
      .join("\n")
      .trim();

    if (!reply) {
      return res.status(502).json({
        error: "Gemini a renvoyé une réponse vide. Réessaie."
      });
    }

    return res.json({ reply });

  } catch (error) {
    console.error("Erreur serveur :", error);

    return res.status(500).json({
      error: "Une erreur interne est survenue."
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
    
