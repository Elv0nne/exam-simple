(function () {
  const EXAM_FILES = [
    "bai11tin.html",
    "bai12tin.html",
    "LichSu_Bai6.html",
    "LichSu_Bai7.html",
    "LichSu_Bai8.html",
    "LichSu_Bai9.html",
    "LichSu_ChuDe3.html",
    "LichSu_ChuDe3&4.html",
    "LichSu_CKI.html",
    "LichSu_GK1.html",
    "GDQP_AN.html"
  ];

  const DONE_STORAGE_KEY = "simple_exam_done_v1";
  const SOUND_KEY = "simple_exam_sound_v1";
  const UNLOCK_KEY = "simple_exam_unlocked_v1";
  const ACCESS_PASS = "SaionjiKoharu";

  const $ = (id) => document.getElementById(id);

  const state = {
    quizzes: [],
    activeQuiz: null,
    questions: [], // unified list: { kind: "mcq" | "tf", ... }
    currentIndex: 0,
    answers: {}, // idx -> chosen index (mcq) or array of booleans (tf)
    graded: {}, // idx -> { correct: boolean, score: number }
    timerSeconds: 0,
    timerId: null,
    soundEnabled: localStorage.getItem(SOUND_KEY) !== "0"
  };

  // ---------- Web Audio "tính tinh" ----------
  let audioCtx = null;
  function getCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function playTone(freq, start, dur, type, vol) {
    const ctx = getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(vol || 0.18, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  function playCorrect() {
    if (!state.soundEnabled) return;
    const ctx = getCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    playTone(1318.51, t, 0.14, "sine", 0.2);
    playTone(1760.0, t + 0.09, 0.28, "sine", 0.22);
  }

  function playWrong() {
    if (!state.soundEnabled) return;
    const ctx = getCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    playTone(250, t, 0.12, "triangle", 0.14);
    playTone(185, t + 0.1, 0.2, "triangle", 0.14);
  }

  // ---------- Helpers ----------
  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  function getDoneMap() {
    try {
      return JSON.parse(localStorage.getItem(DONE_STORAGE_KEY) || "{}");
    } catch {
      return {};
    }
  }

  function markExamDone(fileName) {
    try {
      const map = getDoneMap();
      map[fileName] = true;
      localStorage.setItem(DONE_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  }

  function formatBeautifiedPart(raw) {
    return raw
      .replace(/_/g, " ")
      .replace(/\bBai(\d+)\b/gi, "Bài $1")
      .replace(/\bChuDe(\d+)(?:&(\d+))?/gi, (_, a, b) => (b ? `Chủ Đề ${a} & ${b}` : `Chủ Đề ${a}`))
      .replace(/\bCKI\b/g, "Cuối Kỳ I (CKI)")
      .replace(/\bGK1\b/g, "Giữa Kỳ 1 (GK1)")
      .replace(/\s+/g, " ")
      .trim();
  }

  function classifyFile(filename) {
    const base = filename.replace(/\.html$/i, "");
    if (/^LichSu_/i.test(base)) {
      const detail = formatBeautifiedPart(base.replace(/^LichSu_/i, ""));
      return { subject: "Lịch sử", theme: "su", icon: "📜", displayName: detail ? `Lịch Sử - ${detail}` : "Lịch sử" };
    }
    if (/^GDQP_/i.test(base)) {
      return { subject: "GDQP - AN", theme: "gdqp", icon: "🛡️", displayName: "GDQP - AN" };
    }
    const tin = base.match(/^bai(\d+)tin(.*)$/i);
    if (tin) {
      return { subject: "Tin học", theme: "tin", icon: "💻", displayName: `Tin Học - Bài ${tin[1]}` };
    }
    return { subject: "Khác", theme: "other", icon: "📝", displayName: formatBeautifiedPart(base) };
  }

  function formatTimer(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  // ---------- HOME VIEW ----------
  function renderHome() {
    const doneMap = getDoneMap();
    const groups = new Map();

    state.quizzes.forEach((q) => {
      if (!groups.has(q.subject)) {
        groups.set(q.subject, { subject: q.subject, theme: q.theme, icon: q.icon, items: [] });
      }
      groups.get(q.subject).items.push(q);
    });

    let html = "";
    groups.forEach((group) => {
      const total = group.items.length;
      const doneCount = group.items.filter((i) => doneMap[i.name]).length;
      const undone = total - doneCount;
      const pct = total ? Math.round((doneCount / total) * 100) : 0;

      const cardsHtml = group.items
        .map((q) => {
          const isDone = Boolean(doneMap[q.name]);
          return `
            <article class="quiz-card">
              <div>
                <div class="card-tags">
                  <span class="tag-blue">📝 Ôn tập</span>
                  <span class="tag-green">• Đang mở</span>
                </div>
                <div class="card-title">${escapeHtml(q.displayName)}</div>
                <div class="card-sub">Trắc nghiệm &amp; Đúng/Sai</div>
              </div>
              <div class="card-footer">
                <span class="status-chip ${isDone ? "done" : ""}">${isDone ? "✓ Đã làm" : "○ Chưa làm"}</span>
                <button class="btn-do-exam" type="button" data-open-exam="${escapeHtml(q.name)}">
                  📝 Làm bài
                </button>
              </div>
            </article>
          `;
        })
        .join("");

      html += `
        <section class="subject-row-box">
          <div class="subject-summary ${group.theme}">
            <div>
              <div class="subj-head">
                <span class="subj-icon">${group.icon}</span>
                <span>${escapeHtml(group.subject)}</span>
              </div>
              <div class="subj-meta">${total} bài • Đang mở</div>
              <span class="subj-pill ${group.theme === "su" ? "pink" : ""}">${undone} cần làm</span>
            </div>
            <div>
              <div class="subj-progress">
                <div class="subj-progress-track"><div class="subj-progress-fill" style="width:${pct}%"></div></div>
                <span>${doneCount}/${total}</span>
              </div>
              <button class="subj-see-all" type="button" data-open-exam="${escapeHtml(group.items[0].name)}">Làm ngay →</button>
            </div>
          </div>
          <div class="cards-strip">${cardsHtml}</div>
        </section>
      `;
    });

    $("homeView").innerHTML = html;
  }

  // ---------- PARSE & OPEN EXAM ----------
  function extractArrayFromHtml(htmlText, varName) {
    const regex = new RegExp(`const\\s+${varName}\\s*=\\s*(\\[[\\s\\S]*?\\]);`);
    const match = htmlText.match(regex);
    if (!match) return [];
    try {
      return JSON.parse(match[1]);
    } catch {
      return [];
    }
  }

  async function openExam(fileName) {
    const quiz = state.quizzes.find((q) => q.name === fileName);
    if (!quiz) return;

    try {
      const res = await fetch(`./${encodeURIComponent(fileName)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();

      const mcq = extractArrayFromHtml(html, "mcqData").map((q) => ({ kind: "mcq", ...q }));
      const tf = extractArrayFromHtml(html, "tfData").map((q) => ({ kind: "tf", ...q }));

      state.activeQuiz = quiz;
      state.questions = [...mcq, ...tf];
      state.currentIndex = 0;
      state.answers = {};
      state.graded = {};

      $("examSubjectLabel").textContent = quiz.subject;
      $("examTitleLabel").textContent = quiz.displayName;
      $("totalQBadge").textContent = `${state.questions.length} Câu hỏi`;

      $("homeView").classList.add("hidden");
      $("examView").classList.remove("hidden");

      startTimer();
      renderCurrentQuestion();
    } catch (err) {
      alert(`Không thể tải bài tập ${fileName}: ${err.message}`);
    }
  }

  function startTimer() {
    clearInterval(state.timerId);
    state.timerSeconds = 0;
    $("examTimer").textContent = "00:00 ⏳";
    state.timerId = setInterval(() => {
      state.timerSeconds += 1;
      $("examTimer").textContent = `${formatTimer(state.timerSeconds)} ⏳`;
    }, 1000);
  }

  function closeExam() {
    clearInterval(state.timerId);
    $("examView").classList.add("hidden");
    $("homeView").classList.remove("hidden");
    renderHome();
  }

  // ---------- RENDER QUESTION (Screenshots 1 & 2) ----------
  function tableHTML(rows) {
    if (!rows || !rows.length) return "";
    const head = "<tr>" + rows[0].map((c) => `<th>${escapeHtml(c)}</th>`).join("") + "</tr>";
    const body = rows
      .slice(1)
      .map((r) => "<tr>" + r.map((c) => `<td>${escapeHtml(c)}</td>`).join("") + "</tr>")
      .join("");
    return `<div class="tf-table-wrap"><table class="tf-table">${head}${body}</table></div>`;
  }

  function updateDoneCounter() {
    const done = Object.keys(state.graded).length;
    $("doneCounter").textContent = `❖ Đã làm: ${done}/${state.questions.length}`;
    if (done === state.questions.length && state.questions.length > 0 && state.activeQuiz) {
      markExamDone(state.activeQuiz.name);
    }
  }

  function renderCurrentQuestion() {
    const idx = state.currentIndex;
    const q = state.questions[idx];
    if (!q) return;

    updateDoneCounter();
    $("soundToggleBtn").textContent = state.soundEnabled ? "🔊 Âm thanh: Bật" : "🔇 Âm thanh: Tắt";

    // Question Box
    if (q.kind === "mcq") {
      $("questionBox").innerHTML = `
        <div><span class="q-label">Câu ${idx + 1}:</span><span>${escapeHtml(q.q)}</span></div>
      `;
      $("answerHeader").innerHTML = `Câu hỏi gồm 4 đáp án, HS chọn <span class="hl-yellow">một đáp án duy nhất</span> theo đề bài.`;

      const letters = ["A", "B", "C", "D"];
      const graded = state.graded[idx];
      const chosen = state.answers[idx];

      $("optionsGrid").innerHTML = q.opts
        .map((opt, oi) => {
          let cls = "mcq-opt";
          if (graded) {
            if (oi === q.a) cls += " correct";
            else if (oi === chosen) cls += " wrong";
          }
          return `
            <button type="button" class="${cls}" data-pick-mcq="${oi}" ${graded ? "disabled" : ""}>
              <span class="mcq-circle">${letters[oi]}</span>
              <span>${escapeHtml(opt)}</span>
            </button>
          `;
        })
        .join("");

      $("gradeTFBtn").textContent = "ⓘ Xem lại";
    } else {
      $("questionBox").innerHTML = `
        <div><span class="q-label">Câu ${idx + 1}:</span><span>Chọn Đúng hoặc Sai cho mỗi ý sau:</span></div>
        <div class="q-passage">${escapeHtml(q.stem)}${tableHTML(q.table)}</div>
      `;
      $("answerHeader").innerHTML = `Câu hỏi 4 ý đúng sai, HS <span class="hl-yellow">chọn mỗi ý đúng hoặc sai</span> theo đề bài`;

      const tfLetters = ["A", "B", "C", "D"];
      const picks = state.answers[idx] || q.items.map(() => null);
      const graded = state.graded[idx];

      $("optionsGrid").innerHTML = q.items
        .map((it, ii) => {
          const val = picks[ii];
          let switchCls = "ds-switch ";
          let knobTxt = "?";
          if (val === true) {
            switchCls += "is-true";
            knobTxt = "Đ";
          } else if (val === false) {
            switchCls += "is-false";
            knobTxt = "S";
          } else {
            switchCls += "unset";
          }

          let rowCls = "tf-row";
          if (graded) {
            rowCls += val === it.a ? " graded-right" : " graded-wrong";
          }

          return `
            <div class="${rowCls}">
              <button type="button" class="${switchCls}" data-toggle-tf="${ii}" ${graded ? "disabled" : ""} title="Bấm để chọn Đúng / Sai">
                <span class="ds-knob">${knobTxt}</span>
              </button>
              <div>
                <span class="tf-letter-bold">${tfLetters[ii]}.</span>
                <span>${escapeHtml(it.t)}</span>
              </div>
            </div>
          `;
        })
        .join("");

      $("gradeTFBtn").textContent = graded ? "✓ Đã chấm" : "✓ Chấm câu này";
    }

    // Bottom Navigation
    $("prevQBtn").disabled = idx === 0;
    $("nextQBtn").disabled = idx >= state.questions.length - 1;
    $("nextQBtn").textContent = idx < state.questions.length - 1 ? `Câu ${idx + 2} ›` : "Hết bài";
  }

  function handlePickMcq(oi) {
    const idx = state.currentIndex;
    if (state.graded[idx]) return;
    const q = state.questions[idx];
    const isCorrect = oi === q.a;
    state.answers[idx] = oi;
    state.graded[idx] = { correct: isCorrect, score: isCorrect ? 1 : 0 };
    if (isCorrect) playCorrect();
    else playWrong();
    renderCurrentQuestion();
  }

  function handleToggleTf(ii) {
    const idx = state.currentIndex;
    if (state.graded[idx]) return;
    const q = state.questions[idx];
    if (!state.answers[idx]) state.answers[idx] = q.items.map(() => null);
    const cur = state.answers[idx][ii];
    // Cycle: null -> true (Đ) -> false (S) -> true (Đ)
    state.answers[idx][ii] = cur === true ? false : true;
    renderCurrentQuestion();
  }

  function gradeCurrentTf() {
    const idx = state.currentIndex;
    const q = state.questions[idx];
    if (!q || q.kind !== "tf" || state.graded[idx]) return;
    const picks = state.answers[idx] || q.items.map(() => null);
    if (picks.some((p) => p === null)) {
      alert("Vui lòng chọn Đúng hoặc Sai cho cả 4 ý trước khi chấm!");
      return;
    }
    let right = 0;
    q.items.forEach((it, ii) => {
      if (picks[ii] === it.a) right++;
    });
    state.graded[idx] = { correct: right === q.items.length, score: right / q.items.length };
    if (right > 0) playCorrect();
    else playWrong();
    renderCurrentQuestion();
  }

  // ---------- MODALS ----------
  function openModal(title, html) {
    $("modalTitle").textContent = title;
    $("modalBody").innerHTML = html;
    $("modalBackdrop").classList.remove("hidden");
  }

  $("closeModalBtn").addEventListener("click", () => $("modalBackdrop").classList.add("hidden"));

  $("openListBtn").addEventListener("click", () => {
    const btns = state.questions
      .map((_, i) => {
        const g = state.graded[i];
        let cls = "q-num-btn";
        if (i === state.currentIndex) cls += " current";
        else if (g) cls += g.correct ? " done-right" : " done-wrong";
        return `<button type="button" class="${cls}" data-jump-q="${i}">${i + 1}</button>`;
      })
      .join("");
    openModal(`Danh sách ${state.questions.length} câu hỏi`, `<div class="q-grid">${btns}</div>`);
  });

  $("openInfoBtn").addEventListener("click", () => {
    const done = Object.keys(state.graded).length;
    const totalScore = Object.values(state.graded).reduce((s, x) => s + x.score, 0);
    const score10 = state.questions.length ? Math.round((totalScore / state.questions.length) * 100) / 10 : 0;
    openModal(
      "Thông tin bài làm",
      `
        <div style="margin-top:12px; display:flex; flex-direction:column; gap:8px; font-size:0.95rem;">
          <div><strong>Bài:</strong> ${escapeHtml(state.activeQuiz.displayName)}</div>
          <div><strong>Đã làm:</strong> ${done} / ${state.questions.length} câu</div>
          <div><strong>Điểm tạm tính:</strong> <span style="color:#16a34a; font-weight:700;">${score10} / 10</span></div>
          <div><strong>Thời gian:</strong> ${formatTimer(state.timerSeconds)}</div>
        </div>
      `
    );
  });

  // ---------- EVENTS ----------
  document.addEventListener("click", (e) => {
    const openBtn = e.target.closest("[data-open-exam]");
    if (openBtn) return openExam(openBtn.dataset.openExam);

    const mcqBtn = e.target.closest("[data-pick-mcq]");
    if (mcqBtn) return handlePickMcq(Number(mcqBtn.dataset.pickMcq));

    const tfBtn = e.target.closest("[data-toggle-tf]");
    if (tfBtn) return handleToggleTf(Number(tfBtn.dataset.toggleTf));

    const jumpBtn = e.target.closest("[data-jump-q]");
    if (jumpBtn) {
      state.currentIndex = Number(jumpBtn.dataset.jumpQ);
      $("modalBackdrop").classList.add("hidden");
      renderCurrentQuestion();
    }
  });

  $("exitExamBtn").addEventListener("click", closeExam);
  $("prevQBtn").addEventListener("click", () => {
    if (state.currentIndex > 0) {
      state.currentIndex -= 1;
      renderCurrentQuestion();
    }
  });
  $("nextQBtn").addEventListener("click", () => {
    if (state.currentIndex < state.questions.length - 1) {
      state.currentIndex += 1;
      renderCurrentQuestion();
    }
  });
  $("gradeTFBtn").addEventListener("click", () => {
    const q = state.questions[state.currentIndex];
    if (q && q.kind === "tf") gradeCurrentTf();
    else $("openInfoBtn").click();
  });
  $("resetExamBtn").addEventListener("click", () => {
    state.answers = {};
    state.graded = {};
    state.currentIndex = 0;
    startTimer();
    renderCurrentQuestion();
  });
  $("soundToggleBtn").addEventListener("click", () => {
    state.soundEnabled = !state.soundEnabled;
    localStorage.setItem(SOUND_KEY, state.soundEnabled ? "1" : "0");
    if (state.soundEnabled) playCorrect();
    renderCurrentQuestion();
  });

  // ---------- LOCK SCREEN ----------
  function unlockApp() {
    try {
      localStorage.setItem(UNLOCK_KEY, "1");
    } catch {
      // ignore
    }
    $("lockScreen").classList.add("hidden");
    $("homeView").classList.remove("hidden");
    renderHome();
  }

  $("lockForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const val = $("lockPassInput").value;
    if (val === ACCESS_PASS) {
      $("lockError").classList.add("hidden");
      unlockApp();
    } else {
      $("lockError").classList.remove("hidden");
      $("lockPassInput").focus();
    }
  });

  // Init
  state.quizzes = EXAM_FILES.map((name) => ({ name, ...classifyFile(name) }));
  try {
    if (localStorage.getItem(UNLOCK_KEY) === "1") {
      unlockApp();
    }
  } catch {
    // stay on lock screen
  }
})();
