(function () {
  const app = document.getElementById("app");
  const PROGRESS_KEY = "camaristas-progress";

  function loadProgress() {
    try { return JSON.parse(localStorage.getItem(PROGRESS_KEY)) || {}; }
    catch { return {}; }
  }
  function saveProgress(p) {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
  }

  // ---------- Voz en inglés ----------
  // Audios pregrabados con la voz Ava (Premium), igual que en las otras apps; los genera
  // scripts/generar_audios.py. La voz del dispositivo solo suena si a una frase le falta su audio.
  const RECORDED = new Set(typeof AUDIO_FILES !== "undefined" ? AUDIO_FILES : []);
  let currentAudio = null;

  // Hash FNV-1a del texto: es el nombre del archivo de audio (el script usa esta misma función).
  function audioKey(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, "0");
  }

  // Respaldo: mejor voz en inglés del dispositivo (nunca las de efectos/robóticas).
  const NOVELTY_VOICES = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Wobble|Fred|Good News|Jester|Junior|Kathy|Organ|Superstar|Ralph|Trinoids|Whisper|Zarvox|Grandma|Grandpa|Rocko|Eddy|Flo|Reed|Sandy|Shelley)\b/i;
  const GOOD_VOICES = /^(Ava|Samantha|Allison|Susan|Zoe|Evan|Nathan|Tom|Joelle|Noelle|Serena|Daniel|Karen|Moira|Tessa)\b/i;
  function voiceScore(v) {
    let score = 0;
    if (NOVELTY_VOICES.test(v.name)) score -= 1000;
    if (/natural|neural|online/i.test(v.name)) score += 100;
    if (/google/i.test(v.name)) score += 90;
    if (/premium/i.test(v.name)) score += 80;
    if (/enhanced|mejorada/i.test(v.name)) score += 70;
    if (GOOD_VOICES.test(v.name)) score += 50;
    if (v.lang.replace("_", "-") === "en-US") score += 10;
    return score;
  }
  let englishVoice = null;
  function loadVoices() {
    englishVoice = speechSynthesis.getVoices()
      .filter((v) => v.lang.toLowerCase().startsWith("en"))
      .sort((a, b) => voiceScore(b) - voiceScore(a))[0] || null;
  }
  if ("speechSynthesis" in window) {
    loadVoices();
    speechSynthesis.onvoiceschanged = loadVoices;
  }

  function speak(text) {
    if (currentAudio) currentAudio.pause();
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    const key = audioKey(text);
    if (RECORDED.has(key)) {
      const audio = (currentAudio = new Audio(`audio/${key}.m4a`));
      audio.play().catch(() => {
        if (currentAudio !== audio) return;
        audio.load();
        audio.play().catch(() => speakWithDevice(text));
      });
      return;
    }
    speakWithDevice(text);
  }

  function speakWithDevice(text) {
    if (!("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    if (englishVoice) u.voice = englishVoice;
    u.rate = 0.95;
    speechSynthesis.speak(u);
  }

  function topicById(id) {
    return TOPICS.find((t) => t.id === id);
  }

  // Color de cada tarjeta del menú: [degradado claro, degradado oscuro, borde 3D].
  const CARD_COLORS = [
    ["#4fa3e3", "#2f7fc4", "#1f5f96"], // azul
    ["#f28c6b", "#e0623f", "#b0472b"], // coral
    ["#3cc0b4", "#1f9a8f", "#16736b"], // turquesa
    ["#9b7be0", "#7957c7", "#5a3e9c"], // morado
    ["#f5b942", "#e39a1c", "#b27614"], // ámbar
    ["#5b6fd6", "#3f51b5", "#2e3c8a"], // índigo
    ["#ef6f9a", "#d94a7a", "#a8355d"], // rosa
    ["#6cc070", "#43a047", "#2f7a33"], // verde
    ["#4cc3d9", "#2399b0", "#1a7385"], // cian
    ["#c98a5e", "#a8693f", "#7f4e2e"], // canela
  ];

  // ---------------- vistas ----------------

  function renderHome() {
    const progress = loadProgress();
    app.innerHTML = `
      <p class="intro">Elige un tema para estudiar frases en inglés que usas todos los días en tu trabajo.</p>
      <div class="topic-grid">
        ${TOPICS.map((t, i) => {
          const best = progress[t.id];
          const done = best !== undefined;
          const [c1, c2, edge] = CARD_COLORS[i % CARD_COLORS.length];
          return `
          <div class="topic-card ${done ? "done" : ""}" data-id="${t.id}" style="--c1:${c1};--c2:${c2};--edge:${edge}">
            <span class="topic-icon">${t.icon}</span>
            <span class="topic-name">${t.title}</span>
            <span class="topic-score ${done ? "" : "empty"}">${done ? `✅ Mejor: ${best}%` : "Sin empezar"}</span>
          </div>`;
        }).join("")}
      </div>
    `;
    app.querySelectorAll(".topic-card").forEach((card) => {
      card.addEventListener("click", () => { location.hash = `lesson/${card.dataset.id}`; });
    });
  }

  function renderLesson(topicId) {
    const topic = topicById(topicId);
    if (!topic) { location.hash = ""; return; }
    app.innerHTML = `
      <a class="back-link" id="back">← Volver a temas</a>
      <div class="lesson-title">${topic.icon} ${topic.title}</div>
      <p class="intro" style="margin-top:4px">Lee cada frase y toca 🔊 para escuchar la pronunciación.</p>
      ${topic.phrases.map((p) => `
        <div class="phrase-card">
          <div class="phrase-text">
            <div class="es">${p.es}</div>
            <div class="en">${p.en}</div>
          </div>
          <button class="speak-btn" data-en="${p.en.replace(/"/g, "&quot;")}">🔊</button>
        </div>
      `).join("")}
      <button class="btn" id="start-quiz">Empezar quiz de este tema →</button>
    `;
    app.querySelector("#back").addEventListener("click", () => { location.hash = ""; });
    app.querySelector("#start-quiz").addEventListener("click", () => { location.hash = `quiz/${topicId}`; });
    app.querySelectorAll(".speak-btn").forEach((btn) => {
      btn.addEventListener("click", () => speak(btn.dataset.en));
    });
  }

  function renderQuiz(topicId) {
    const topic = topicById(topicId);
    if (!topic) { location.hash = ""; return; }
    const quiz = topic.quiz;
    let index = 0;
    let correctCount = 0;
    let answered = false;

    function paintQuestion() {
      const item = quiz[index];
      answered = false;
      app.innerHTML = `
        <a class="back-link" id="back">← Salir del quiz</a>
        <div class="quiz-progress">Pregunta ${index + 1} de ${quiz.length} · ${topic.title}</div>
        <div class="quiz-question">${item.q}</div>
        ${item.options.map((opt, i) => `<button class="quiz-option" data-i="${i}">${opt}</button>`).join("")}
      `;
      app.querySelector("#back").addEventListener("click", () => { location.hash = `lesson/${topicId}`; });
      app.querySelectorAll(".quiz-option").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (answered) return;
          answered = true;
          const chosen = Number(btn.dataset.i);
          const isCorrect = chosen === item.correct;
          if (isCorrect) correctCount++;
          app.querySelectorAll(".quiz-option").forEach((b, i) => {
            b.disabled = true;
            if (i === item.correct) b.classList.add("correct");
            else if (i === chosen) b.classList.add("incorrect");
          });
          setTimeout(() => {
            if (index < quiz.length - 1) {
              index++;
              paintQuestion();
            } else {
              finishQuiz();
            }
          }, 900);
        });
      });
    }

    function finishQuiz() {
      const pct = Math.round((correctCount / quiz.length) * 100);
      const progress = loadProgress();
      const prevBest = progress[topicId] || 0;
      progress[topicId] = Math.max(prevBest, pct);
      saveProgress(progress);

      let msg = "¡Sigue practicando!";
      if (pct === 100) msg = "¡Perfecto! 🎉";
      else if (pct >= 80) msg = "¡Muy bien! 👏";
      else if (pct >= 50) msg = "Vas bien, repasa un poco más.";

      app.innerHTML = `
        <div class="result-score">${correctCount} / ${quiz.length}</div>
        <div class="result-label">${pct}% correcto — ${msg}</div>
        <button class="btn" id="retry">Repetir quiz</button>
        <button class="btn secondary" id="to-lesson">Repasar frases otra vez</button>
        <button class="btn secondary" id="to-home">Volver a temas</button>
      `;
      app.querySelector("#retry").addEventListener("click", () => { location.hash = `quiz/${topicId}`; });
      app.querySelector("#to-lesson").addEventListener("click", () => { location.hash = `lesson/${topicId}`; });
      app.querySelector("#to-home").addEventListener("click", () => { location.hash = ""; });
    }

    paintQuestion();
  }

  // ---------------- router ----------------

  function route() {
    const hash = location.hash.replace(/^#\/?/, "");
    const [view, param] = hash.split("/");
    window.scrollTo(0, 0);
    if (view === "lesson" && param) return renderLesson(param);
    if (view === "quiz" && param) return renderQuiz(param);
    return renderHome();
  }

  window.addEventListener("hashchange", route);
  route();
})();
