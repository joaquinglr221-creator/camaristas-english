(function () {
  const app = document.getElementById("app");
  const PROGRESS_KEY = "camaristas-progress";
  const PHOTOS = typeof IMAGES !== "undefined" ? IMAGES : {};

  function loadProgress() {
    try { return JSON.parse(localStorage.getItem(PROGRESS_KEY)) || {}; }
    catch { return {}; }
  }
  function saveProgress(p) {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
  }

  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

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

  // Cualquier botón con data-speak reproduce su texto.
  app.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-speak]");
    if (!btn) return;
    e.stopPropagation();
    speak(btn.dataset.speak);
  });

  const topicById = (id) => TOPICS.find((t) => t.id === id);
  const sectionById = (id) => VOCAB.find((s) => s.id === id);

  // Foto de Canva de la palabra; mientras no exista, el icono de su sección.
  function wordPicture(word, section, cls = "word-pic") {
    const src = PHOTOS[word.en];
    return src
      ? `<div class="${cls}"><img src="${src}" alt="${esc(word.en)}" loading="lazy"></div>`
      : `<div class="${cls} placeholder"><span>${section.icon}</span></div>`;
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

  // Tarjetas 3D del menú (temas de frases o secciones de vocabulario).
  function menuGrid(items, hashPrefix, progressPrefix, subtitle) {
    const progress = loadProgress();
    return `
      <div class="topic-grid">
        ${items.map((t, i) => {
          const best = progress[progressPrefix + t.id];
          const done = best !== undefined;
          const [c1, c2, edge] = CARD_COLORS[i % CARD_COLORS.length];
          return `
          <div class="topic-card ${done ? "done" : ""}" data-hash="${hashPrefix}${t.id}" style="--c1:${c1};--c2:${c2};--edge:${edge}">
            <span class="topic-icon">${t.icon}</span>
            <span class="topic-name">${t.title}</span>
            ${subtitle ? `<span class="topic-sub">${subtitle(t)}</span>` : ""}
            <span class="topic-score ${done ? "" : "empty"}">${done ? `✅ Mejor: ${best}%` : "Sin empezar"}</span>
          </div>`;
        }).join("")}
      </div>`;
  }
  function bindMenu() {
    app.querySelectorAll(".topic-card").forEach((card) => {
      card.addEventListener("click", () => { location.hash = card.dataset.hash; });
    });
  }

  // ---------------- Frases ----------------

  // Menú principal: dos recuadros grandes, Frases y Vocabulario.
  function renderHome() {
    const totalWords = VOCAB.reduce((n, s) => n + s.words.length, 0);
    const items = [
      { hash: "frases", icon: "💬", title: "Frases de servicio", sub: `${TOPICS.length} temas, de la entrada a la despedida` },
      { hash: "vocab", icon: "📚", title: "Vocabulario", sub: `${VOCAB.length} secciones · ${totalWords} palabras de la habitación` },
    ];
    app.innerHTML = `
      <section class="hero">
        <h1>Housekeeping Service Excellence App</h1>
        <p>Estudia a tu ritmo el inglés que usas en tu trabajo.</p>
      </section>
      <div class="main-menu">
        ${items.map((it, i) => {
          const [c1, c2, edge] = CARD_COLORS[i];
          return `
          <div class="topic-card main-card" data-hash="${it.hash}" style="--c1:${c1};--c2:${c2};--edge:${edge}">
            <span class="topic-icon">${it.icon}</span>
            <span class="main-text">
              <span class="topic-name">${it.title}</span>
              <span class="topic-sub">${it.sub}</span>
            </span>
            <span class="main-arrow">›</span>
          </div>`;
        }).join("")}
      </div>
    `;
    bindMenu();
  }

  function renderTopics() {
    app.innerHTML = `
      <a class="back-link" href="#">← Inicio</a>
      <div class="lesson-title">💬 Frases de servicio</div>
      <p class="intro">Elige un tema para estudiar frases en inglés que usas todos los días en tu trabajo.</p>
      ${menuGrid(TOPICS, "lesson/", "", null)}
    `;
    bindMenu();
  }

  function renderLesson(topicId) {
    const topic = topicById(topicId);
    if (!topic) { location.hash = ""; return; }
    app.innerHTML = `
      <a class="back-link" href="#frases">← Volver a temas</a>
      <div class="lesson-title">${topic.icon} ${topic.title}</div>
      <p class="intro" style="margin-top:4px">Lee cada frase y toca 🔊 para escuchar la pronunciación.</p>
      ${topic.phrases.map((p) => `
        <div class="phrase-card">
          <div class="phrase-text">
            <div class="es">${p.es}</div>
            <div class="en">${p.en}</div>
          </div>
          <button class="speak-btn" data-speak="${esc(p.en)}">🔊</button>
        </div>
      `).join("")}
      <a class="btn" href="#quiz/${topicId}">Empezar quiz de este tema →</a>
    `;
  }

  // ---------------- Vocabulario ----------------

  function renderVocabHome() {
    app.innerHTML = `
      <a class="back-link" href="#">← Inicio</a>
      <div class="lesson-title">📚 Vocabulario</div>
      <p class="intro">Todo lo que encuentras en la habitación, por sección. Toca una para ver las palabras con su foto y audio.</p>
      ${menuGrid(VOCAB, "vocab/", "v:", (s) => `${s.words.length} palabras`)}
    `;
    bindMenu();
  }

  function renderVocabSection(id) {
    const section = sectionById(id);
    if (!section) { location.hash = "vocab"; return; }
    app.innerHTML = `
      <a class="back-link" href="#vocab">← Volver a secciones</a>
      <div class="lesson-title">${section.icon} ${section.title}</div>
      <div class="practice-row">
        <a class="btn" href="#cards/${id}">🃏 Tarjetas</a>
        <a class="btn" href="#vquiz/${id}">📝 Quiz</a>
      </div>
      ${section.words.map((w) => `
        <div class="word-card">
          ${wordPicture(w, section)}
          <div class="word-body">
            <div class="word-top">
              <div>
                <div class="word-en">${esc(w.en)}</div>
                <div class="word-pron">🗣️ ${esc(w.pron)}</div>
                <div class="word-es">${esc(w.es)}</div>
              </div>
              <button class="speak-btn" data-speak="${esc(w.en)}" aria-label="Escuchar palabra">🔊</button>
            </div>
            <div class="word-ex">
              <button class="speak-btn small" data-speak="${esc(w.ex)}" aria-label="Escuchar frase">🔊</button>
              <div><div class="ex-en">${esc(w.ex)}</div><div class="ex-es">${esc(w.exEs)}</div></div>
            </div>
          </div>
        </div>
      `).join("")}
      <a class="btn" href="#vquiz/${id}">Empezar quiz de esta sección →</a>
    `;
  }

  // Tarjetas que se voltean: al frente la foto y el español; atrás el inglés con su audio.
  function renderCards(id) {
    const section = sectionById(id);
    if (!section) { location.hash = "vocab"; return; }
    const deck = shuffle(section.words);
    let i = 0;

    function paint() {
      const w = deck[i];
      app.innerHTML = `
        <a class="back-link" href="#vocab/${id}">← Volver a ${section.title}</a>
        <div class="quiz-progress">Tarjeta ${i + 1} de ${deck.length} · Toca la tarjeta para voltearla</div>
        <div class="flip-scene">
          <div class="flip-card" id="card">
            <div class="flip-face front">
              ${PHOTOS[w.en] ? wordPicture(w, section, "flip-pic") : ""}
              <div class="flip-es">${esc(w.es)}</div>
              <div class="flip-hint">¿Cómo se dice en inglés?</div>
            </div>
            <div class="flip-face back">
              <div class="flip-en">${esc(w.en)}</div>
              <div class="word-pron">🗣️ ${esc(w.pron)}</div>
              <button class="speak-btn big" data-speak="${esc(w.en)}">🔊</button>
              <div class="flip-ex">
                <button class="speak-btn ex-speak" data-speak="${esc(w.ex)}" aria-label="Escuchar la frase">🔊</button>
                <span>${esc(w.ex)}</span>
              </div>
            </div>
          </div>
        </div>
        <div class="practice-row">
          <button class="btn secondary" id="prev" ${i === 0 ? "disabled" : ""}>← Anterior</button>
          <button class="btn" id="next">${i < deck.length - 1 ? "Siguiente →" : "Terminar ✓"}</button>
        </div>
      `;
      const card = app.querySelector("#card");
      card.addEventListener("click", (e) => {
        if (e.target.closest("[data-speak]")) return; // los botones 🔊 solo suenan, no voltean la tarjeta
        card.classList.toggle("flipped");
        if (card.classList.contains("flipped")) speak(w.en);
      });
      app.querySelector("#prev").addEventListener("click", () => { if (i > 0) { i--; paint(); } });
      app.querySelector("#next").addEventListener("click", () => {
        if (i < deck.length - 1) { i++; paint(); }
        else location.hash = `vocab/${id}`;
      });
    }
    paint();
  }

  // Quiz de vocabulario: 10 preguntas al azar, de cuatro tipos (español→inglés, inglés→español,
  // escuchar y elegir, y foto→inglés cuando la palabra ya tiene foto de Canva).
  function vocabQuestions(section) {
    const words = shuffle(section.words).slice(0, 10);
    return words.map((w, n) => {
      const others = shuffle(section.words.filter((o) => o !== w)).slice(0, 3);
      const types = ["es-en", "en-es", "listen"];
      if (PHOTOS[w.en]) types.push("photo");
      const type = types[n % types.length];
      const opts = shuffle([w, ...others]);
      const correct = opts.indexOf(w);
      if (type === "en-es") {
        return { q: `¿Qué significa <b>"${esc(w.en)}"</b>?`, options: opts.map((o) => o.es), correct, speak: w.en };
      }
      if (type === "listen") {
        return { q: "Escucha y elige la palabra correcta:", options: opts.map((o) => o.en), correct, speak: w.en, autoplay: true };
      }
      if (type === "photo") {
        return { q: `¿Qué es esto en inglés?${wordPicture(w, section, "quiz-pic")}`, options: opts.map((o) => o.en), correct };
      }
      return { q: `¿Cómo se dice <b>"${esc(w.es)}"</b> en inglés?`, options: opts.map((o) => o.en), correct };
    });
  }

  // ---------------- Quiz (frases y vocabulario) ----------------

  function runQuiz({ questions, title, progressKey, backHash, backLabel, retryHash }) {
    let index = 0;
    let correctCount = 0;
    let answered = false;

    function paintQuestion() {
      const item = questions[index];
      answered = false;
      app.innerHTML = `
        <a class="back-link" href="#${backHash}">← Salir del quiz</a>
        <div class="quiz-progress">Pregunta ${index + 1} de ${questions.length} · ${title}</div>
        <div class="quiz-question">${item.q}</div>
        ${item.speak ? `<button class="speak-btn big quiz-speak" data-speak="${esc(item.speak)}">🔊</button>` : ""}
        ${item.options.map((opt, i) => `<button class="quiz-option" data-i="${i}">${esc(opt)}</button>`).join("")}
      `;
      if (item.autoplay) speak(item.speak);
      app.querySelectorAll(".quiz-option").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (answered) return;
          answered = true;
          const chosen = Number(btn.dataset.i);
          if (chosen === item.correct) correctCount++;
          app.querySelectorAll(".quiz-option").forEach((b, i) => {
            b.disabled = true;
            if (i === item.correct) b.classList.add("correct");
            else if (i === chosen) b.classList.add("incorrect");
          });
          setTimeout(() => {
            if (index < questions.length - 1) { index++; paintQuestion(); }
            else finishQuiz();
          }, 900);
        });
      });
    }

    function finishQuiz() {
      const pct = Math.round((correctCount / questions.length) * 100);
      const progress = loadProgress();
      progress[progressKey] = Math.max(progress[progressKey] || 0, pct);
      saveProgress(progress);

      let msg = "¡Sigue practicando!";
      if (pct === 100) msg = "¡Perfecto! 🎉";
      else if (pct >= 80) msg = "¡Muy bien! 👏";
      else if (pct >= 50) msg = "Vas bien, repasa un poco más.";

      app.innerHTML = `
        <div class="result-score">${correctCount} / ${questions.length}</div>
        <div class="result-label">${pct}% correcto — ${msg}</div>
        <button class="btn" id="retry">Repetir quiz</button>
        <a class="btn secondary" href="#${backHash}">${backLabel}</a>
      `;
      // Mismo hash: se repinta a mano para volver a empezar (con preguntas nuevas en vocabulario).
      app.querySelector("#retry").addEventListener("click", route);
    }

    paintQuestion();
  }

  // ---------------- router ----------------

  function route() {
    const hash = location.hash.replace(/^#\/?/, "");
    const [view, param] = hash.split("/");
    window.scrollTo(0, 0);
    if (view === "frases") return renderTopics();
    if (view === "lesson" && param) return renderLesson(param);
    if (view === "quiz" && param) {
      const topic = topicById(param);
      if (!topic) { location.hash = ""; return; }
      return runQuiz({ questions: topic.quiz, title: topic.title, progressKey: param,
        backHash: `lesson/${param}`, backLabel: "Repasar frases otra vez" });
    }
    if (view === "vocab" && param) return renderVocabSection(param);
    if (view === "vocab") return renderVocabHome();
    if (view === "cards" && param) return renderCards(param);
    if (view === "vquiz" && param) {
      const section = sectionById(param);
      if (!section) { location.hash = "vocab"; return; }
      return runQuiz({ questions: vocabQuestions(section), title: section.title, progressKey: "v:" + param,
        backHash: `vocab/${param}`, backLabel: "Repasar palabras otra vez" });
    }
    return renderHome();
  }

  window.addEventListener("hashchange", route);
  route();
})();
