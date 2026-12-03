
/* =========================================
   DARK ACADEMY
   FRONTEND CONTROLLER
========================================= */

"use strict";

// ========================================
// CONFIGURATION
// ========================================

const API = {
    chat: "/api/chat"
};

const STORAGE = {
    goals: "dark_academy_goals",
    grades: "dark_academy_grades"
};

// ========================================
// DOM ELEMENTS
// ========================================

const elements = {
    sidebar: document.getElementById("sidebar"),
    menuToggle: document.getElementById("menuToggle"),

    navLinks: document.querySelectorAll(".nav-link"),
    pages: document.querySelectorAll(".page"),
    pageTitle: document.getElementById("pageTitle"),

    sendMessage: document.getElementById("sendMessage"),
    userMessage: document.getElementById("userMessage"),
    chatMessages: document.getElementById("chatMessages"),
    subjectSelect: document.getElementById("subjectSelect"),

    goalForm: document.getElementById("goalForm"),
    goalInput: document.getElementById("goalInput"),
    goalList: document.getElementById("goalList"),

    timerDisplay: document.getElementById("timerDisplay"),
    startTimer: document.getElementById("startTimer"),
    resetTimer: document.getElementById("resetTimer"),

    motivationText: document.getElementById("motivationText"),
    newMotivation: document.getElementById("newMotivation"),

    gradeForm: document.getElementById("gradeForm"),
    gradeSubject: document.getElementById("gradeSubject"),
    gradeValue: document.getElementById("gradeValue"),
    gradeList: document.getElementById("gradeList"),
    generalAverage: document.getElementById("generalAverage")
};

// ========================================
// STORAGE HELPERS
// ========================================

function loadStorage(key, fallback = []) {
    try {
        const value = localStorage.getItem(key);

        if (!value) return fallback;

        const parsed = JSON.parse(value);

        return Array.isArray(parsed) ? parsed : fallback;

    } catch (error) {
        console.error("Erreur de lecture :", error);
        return fallback;
    }
}

function saveStorage(key, data) {
    try {
        localStorage.setItem(key, JSON.stringify(data));
    } catch (error) {
        console.error("Erreur de sauvegarde :", error);
        alert("Impossible d'enregistrer les données sur cet appareil.");
    }
}

// ========================================
// APPLICATION STATE
// ========================================

let goals = loadStorage(STORAGE.goals);
let grades = loadStorage(STORAGE.grades);

let timerSeconds = 25 * 60;
let timerInterval = null;

// ========================================
// NAVIGATION
// ========================================

const pageNames = {
    home: "Tableau de bord",
    ai: "DARK AI",
    discipline: "Discipline",
    motivation: "Motivation",
    progress: "Progression"
};

function navigateTo(pageId) {

    const targetPage = document.getElementById(pageId);

    if (!targetPage) return;

    elements.pages.forEach(page => {
        page.classList.remove("active");
    });

    targetPage.classList.add("active");

    elements.navLinks.forEach(link => {
        link.classList.toggle(
            "active",
            link.dataset.page === pageId
        );
    });

    elements.pageTitle.textContent =
        pageNames[pageId] || "DARK ACADEMY";

    elements.sidebar.classList.remove("open");

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

elements.navLinks.forEach(link => {

    link.addEventListener("click", () => {
        navigateTo(link.dataset.page);
    });

});

document.querySelectorAll("[data-go]").forEach(button => {

    button.addEventListener("click", () => {

        const subject = button.dataset.subject;

        if (subject && elements.subjectSelect) {
            elements.subjectSelect.value = subject;
        }

        navigateTo(button.dataset.go);

    });

});

// ========================================
// MOBILE MENU
// ========================================

if (elements.menuToggle) {

    elements.menuToggle.addEventListener("click", () => {
        elements.sidebar.classList.toggle("open");
    });

}

document.addEventListener("click", event => {

    if (!elements.sidebar || !elements.menuToggle) return;

    const clickedInside =
        elements.sidebar.contains(event.target) ||
        elements.menuToggle.contains(event.target);

    if (!clickedInside) {
        elements.sidebar.classList.remove("open");
    }

});

// ========================================
// DARK AI — CHAT INTERFACE
// ========================================

function addMessage(content, sender = "ai") {

    const message = document.createElement("div");

    message.className =
        sender === "user"
            ? "message user-message"
            : "message ai-message";

    if (sender === "ai") {

        const avatar = document.createElement("div");
        avatar.className = "message-avatar";

        const icon = document.createElement("i");
        icon.className = "fas fa-brain";

        avatar.appendChild(icon);

        message.appendChild(avatar);
    }

    const messageContent = document.createElement("div");
    messageContent.className = "message-content";

    const name = document.createElement("strong");

    name.textContent =
        sender === "user" ? "TOI" : "DARK AI";

    const paragraph = document.createElement("p");

    // textContent empêche l'interprétation de HTML envoyé par l'IA.
    paragraph.textContent = content;

    messageContent.appendChild(name);
    messageContent.appendChild(paragraph);

    message.appendChild(messageContent);

    elements.chatMessages.appendChild(message);

    elements.chatMessages.scrollTop =
        elements.chatMessages.scrollHeight;

    return message;
}

function showTyping() {

    const message = addMessage("DARK AI réfléchit...", "ai");

    message.classList.add("typing-message");

    return message;
}

async function sendToAI() {

    const question = elements.userMessage.value.trim();

    if (!question) return;

    const subject =
        elements.subjectSelect.value || "auto";

    addMessage(question, "user");

    elements.userMessage.value = "";

    elements.sendMessage.disabled = true;

    const typing = showTyping();

    try {

        const response = await fetch(API.chat, {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                message: question,
                subject: subject
            })

        });

        const data = await response.json();

        if (!response.ok) {

            throw new Error(
                data.error || "Le serveur a rencontré une erreur."
            );

        }

        typing.remove();

        addMessage(
            data.reply || "Je n'ai pas reçu de réponse exploitable.",
            "ai"
        );

    } catch (error) {

        console.error("Erreur DARK AI :", error);

        typing.remove();

        addMessage(
            "Connexion impossible avec DARK AI. Vérifie que le serveur est démarré et que ta connexion Internet fonctionne. Détail : " +
            error.message,
            "ai"
        );

    } finally {

        elements.sendMessage.disabled = false;

        elements.userMessage.focus();

    }
}

if (elements.sendMessage) {

    elements.sendMessage.addEventListener("click", sendToAI);

}

if (elements.userMessage) {

    elements.userMessage.addEventListener("keydown", event => {

        if (
            event.key === "Enter" &&
            !event.shiftKey
        ) {

            event.preventDefault();

            sendToAI();

        }

    });

}

// ========================================
// QUICK PROMPTS
// ========================================

document.querySelectorAll("[data-prompt]").forEach(button => {

    button.addEventListener("click", () => {

        elements.userMessage.value = button.dataset.prompt;

        sendToAI();

    });

});

// ========================================
// DISCIPLINE — TIMER
// ========================================

function updateTimerDisplay() {

    const minutes = Math.floor(timerSeconds / 60);

    const seconds = timerSeconds % 60;

    elements.timerDisplay.textContent =
        String(minutes).padStart(2, "0") +
        ":" +
        String(seconds).padStart(2, "0");

}

function stopTimer() {

    if (timerInterval !== null) {

        clearInterval(timerInterval);

        timerInterval = null;

    }

    elements.startTimer.textContent = "REPRENDRE";

}

function startTimerFunction() {

    if (timerInterval !== null) return;

    if (timerSeconds <= 0) {
        timerSeconds = 25 * 60;
    }

    elements.startTimer.textContent = "EN COURS...";

    timerInterval = setInterval(() => {

        timerSeconds--;

        updateTimerDisplay();

        if (timerSeconds <= 0) {

            stopTimer();

            elements.startTimer.textContent = "RECOMMENCER";

            alert("Session terminée. Prends une courte pause avant de reprendre.");

        }

    }, 1000);

}

if (elements.startTimer) {

    elements.startTimer.addEventListener(
        "click",
        startTimerFunction
    );

}

if (elements.resetTimer) {

    elements.resetTimer.addEventListener("click", () => {

        stopTimer();

        timerSeconds = 25 * 60;

        elements.startTimer.textContent = "DÉMARRER";

        updateTimerDisplay();

    });

}

updateTimerDisplay();

// ========================================
// DISCIPLINE — DAILY GOALS
// ========================================

function renderGoals() {

    elements.goalList.innerHTML = "";

    goals.forEach((goal, index) => {

        const item = document.createElement("li");

        if (goal.completed) {
            item.classList.add("completed");
        }

        const checkbox = document.createElement("input");

        checkbox.type = "checkbox";
        checkbox.checked = Boolean(goal.completed);
        checkbox.setAttribute(
            "aria-label",
            "Marquer comme terminé"
        );

        checkbox.addEventListener("change", () => {

            goals[index].completed = checkbox.checked;

            saveStorage(STORAGE.goals, goals);

            renderGoals();

        });

        const text = document.createElement("span");

        text.textContent = goal.text;

        const removeButton = document.createElement("button");

        removeButton.type = "button";
        removeButton.innerHTML = '<i class="fas fa-trash"></i>';
        removeButton.setAttribute(
            "aria-label",
            "Supprimer cet objectif"
        );

        removeButton.addEventListener("click", () => {

            goals.splice(index, 1);

            saveStorage(STORAGE.goals, goals);

            renderGoals();

        });

        item.appendChild(checkbox);
        item.appendChild(text);
        item.appendChild(removeButton);

        elements.goalList.appendChild(item);

    });

}

if (elements.goalForm) {

    elements.goalForm.addEventListener("submit", event => {

        event.preventDefault();

        const text = elements.goalInput.value.trim();

        if (!text) return;

        goals.push({
            text: text,
            completed: false
        });

        saveStorage(STORAGE.goals, goals);

        elements.goalInput.value = "";

        renderGoals();

    });

}

renderGoals();

// ========================================
// MOTIVATION
// ========================================

const motivations = [

    "Tu as déjà perdu assez de temps. Aujourd'hui, consacre du temps à tes objectifs.",

    "Tu veux progresser ? Alors transforme tes intentions en travail concret.",

    "La discipline ne dépend pas de ton humeur. Elle dépend de tes décisions.",

    "Une page étudiée aujourd'hui vaut mieux qu'un programme abandonné demain.",

    "Les résultats se construisent progressivement. Ne néglige aucune séance de travail.",

    "Tu n'as pas besoin d'être parfait. Tu dois être régulier et apprendre de tes erreurs.",

    "Ton avenir mérite une attention que les distractions ne méritent pas.",

    "Travaille avec méthode. Évalue tes résultats. Corrige tes faiblesses."

];

if (elements.newMotivation) {

    elements.newMotivation.addEventListener("click", () => {

        const current = elements.motivationText.textContent;

        let next;

        do {

            next = motivations[
                Math.floor(Math.random() * motivations.length)
            ];

        } while (
            motivations.length > 1 &&
            next === current
        );

        elements.motivationText.textContent = next;

    });

}

// ========================================
// PROGRESSION — GRADES
// ========================================

function renderGrades() {

    elements.gradeList.innerHTML = "";

    if (grades.length === 0) {

        elements.generalAverage.textContent = "-- / 20";

        const empty = document.createElement("p");

        empty.textContent = "Aucune note enregistrée pour le moment.";

        empty.style.color = "var(--muted)";
        empty.style.fontSize = "11px";
        empty.style.marginTop = "15px";

        elements.gradeList.appendChild(empty);

        return;

    }

    const total = grades.reduce(
        (sum, grade) => sum + Number(grade.value),
        0
    );

    const average = total / grades.length;

    elements.generalAverage.textContent =
        average.toFixed(2) + " / 20";

    grades.forEach((grade, index) => {

        const item = document.createElement("div");

        item.className = "grade-item";

        const subject = document.createElement("span");

        subject.textContent = grade.subject;

        const value = document.createElement("strong");

        value.textContent = grade.value + " / 20";

        value.style.color = "var(--primary-light)";

        const removeButton = document.createElement("button");

        removeButton.type = "button";
        removeButton.innerHTML = '<i class="fas fa-trash"></i>';

        removeButton.setAttribute(
            "aria-label",
            "Supprimer cette note"
        );

        removeButton.addEventListener("click", () => {

            grades.splice(index, 1);

            saveStorage(STORAGE.grades, grades);

            renderGrades();

        });

        item.appendChild(subject);
        item.appendChild(value);
        item.appendChild(removeButton);

        elements.gradeList.appendChild(item);

    });

}

if (elements.gradeForm) {

    elements.gradeForm.addEventListener("submit", event => {

        event.preventDefault();

        const subject = elements.gradeSubject.value;

        const value = Number(elements.gradeValue.value);

        if (
            !subject ||
            !Number.isFinite(value) ||
            value < 0 ||
            value > 20
        ) {

            alert("Entre une matière et une note valide entre 0 et 20.");

            return;

        }

        grades.push({
            subject: subject,
            value: value
        });

        saveStorage(STORAGE.grades, grades);

        elements.gradeValue.value = "";

        renderGrades();

    });

}

renderGrades();

// ========================================
// INITIALIZATION
// ========================================

navigateTo("home");

console.log("DARK ACADEMY : interface initialisée.");
  
