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
    viewMode: "all", // "all" | "todo"
    selectedSubject: "Tất cả",
    searchQuery: "",
    activeQuiz: null,
    questions: [],
    currentIndex: 0,
    answers: {},
    graded: {},
    flagged: {},
    paletteFilter: "all",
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
      return { subject: "Lịch sử", hue: 340, icon: "📜", displayName: detail ? `Lịch Sử - ${detail}` : "Lịch sử" };
    }
    if (/^GDQP_/i.test(base)) {
      return { subject: "GDQP - AN", hue: 155, icon: "🛡️", displayName: "GDQP - AN" };
    }
    const tin = base.match(/^bai(\d+)tin(.*)$/i);
    if (tin) {
      return { subject: "Tin học", hue: 245, icon: "💻", displayName: `Tin Học - Bài ${tin[1]}` };
    }
    return { subject: "Khác", hue: 210, icon: "📝", displayName: formatBeautifiedPart(base) };
  }

  function formatTimer(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  // ---------- HOME VIEW ----------
  function renderHome() {
    const doneMap = getDoneMap();
    const totalAll = state.quizzes.length;
    const doneAll = state.quizzes.filter((q) => doneMap[q.name]).length;
    const todoAll = totalAll - doneAll;

    const now = new Date();
    $("todayDateLabel").textContent = now.toLocaleDateString("vi-VN", {
      weekday: "short",
      day: "2-digit",
      month: "2-digit"
    });
    $("homeSubText").innerHTML =
      todoAll > 0
        ? `Bạn có <b>${todoAll} bài</b> đang chờ hoàn thành. Cố lên nhé!`
        : `Tuyệt vời! Bạn đã hoàn thành tất cả <b>${totalAll} bài</b>.`;
    $("pillTodo").textContent = `⚡ ${todoAll} cần làm`;
    $("pillDone").textContent = `${doneAll}/${totalAll} đã làm`;
    $("segTodoBadge").textContent = todoAll;

    const subjects = ["Tất cả", ...Array.from(new Set(state.quizzes.map((q) => q.subject)))];
    $("subjectChips").innerHTML = subjects
      .map(
        (s) => `
        <button type="button" class="chip ${state.selectedSubject === s ? "active" : ""}" data-subj-chip="${escapeHtml(s)}">
          ${escapeHtml(s)}
        </button>
      `
      )
      .join("");

    const q = state.searchQuery.trim().toLowerCase();
    const filtered = state.quizzes.filter((item) => {
      if (state.viewMode === "todo" && doneMap[item.name]) return false;
      if (state.selectedSubject !== "Tất cả" && item.subject !== state.selectedSubject) return false;
      if (q && !`${item.displayName} ${item.subject}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const groups = new Map();
    filtered.forEach((item) => {
      if (!groups.has(item.subject)) {
        groups.set(item.subject, { subject: item.subject, hue: item.hue, icon: item.icon, items: [] });
      }
      groups.get(item.subject).items.push(item);
    });

    if (groups.size === 0) {
      $("lanesContainer").innerHTML = `<div style="padding:32px; text-align:center; color:var(--muted);">Không có bài tập nào phù hợp.</div>`;
      return;
    }

    let html = "";
    groups.forEach((g) => {
      const total = g.items.length;
      const done = g.items.filter((i) => doneMap[i.name]).length;
      const undone = total - done;
      const pct = total ? Math.round((done / total) * 100) : 0;

      const cards = g.items
        .map((item) => {
          const isDone = Boolean(doneMap[item.name]);
          return `
            <article class="hs-card">
              <div class="c-top">
                <span class="c-ico">📝</span>
                <span class="type-ot">Ôn tập</span>
                <span class="tp-live">Đang mở</span>
              </div>
              <h3 class="c-title">${escapeHtml(item.displayName)}</h3>
              <div class="c-meta">Trắc nghiệm &amp; Đúng/Sai</div>
              <div class="c-foot">
                <span class="me-pill ${isDone ? "me-done" : "me-todo"}">${isDone ? "✓ Đã làm" : "○ Chưa làm"}</span>
                <button class="act-main" type="button" data-open-exam="${escapeHtml(item.name)}">
                  ${isDone ? "Làm lại" : "Làm bài"}
                </button>
              </div>
              <div class="c-prog"><span style="width:${isDone ? 100 : 25}%"></span></div>
            </article>
          `;
        })
        .join("");

      html += `
        <section class="lane" style="--h:${g.hue}">
          <div class="lane-head">
            <div>
              <div class="sec-top">
                <span class="sec-ico">${g.icon}</span>
                <span class="sec-name">${escapeHtml(g.subject)}</span>
              </div>
              <div class="lh-sub">${total} bài · đang mở</div>
              <span class="tag-todo">${undone} cần làm</span>
            </div>
            <div>
              <div class="sec-prog">
                <div class="sec-prog-track"><div class="sec-prog-fill" style="width:${pct}%"></div></div>
                <span>${done}/${total}</span>
              </div>
              <button class="lh-all" type="button" data-subj-chip="${escapeHtml(g.subject)}">Xem tất cả →</button>
            </div>
          </div>
          <div class="lane-track">${cards}</div>
        </section>
      `;
    });

    $("lanesContainer").innerHTML = html;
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
      state.flagged = {};

      $("examSubjectLabel").textContent = quiz.subject;
      $("examTitleLabel").textContent = quiz.displayName;
      $("totalQBadge").textContent = `${state.questions.length} Câu hỏi`;

      $("homeView").classList.add("hidden");
      $("div-roomlearning").classList.remove("hidden");

      startTimer();
      renderCurrentQuestion();
    } catch (err) {
      alert(`Không thể tải bài tập ${fileName}: ${err.message}`);
    }
  }

  function startTimer() {
    clearInterval(state.timerId);
    state.timerSeconds = 0;
    $("examTimer").textContent = "00:00 ⌛";
    state.timerId = setInterval(() => {
      state.timerSeconds += 1;
      $("examTimer").textContent = `${formatTimer(state.timerSeconds)} ⌛`;
    }, 1000);
  }

  function closeExam() {
    clearInterval(state.timerId);
    $("div-roomlearning").classList.add("hidden");
    $("homeView").classList.remove("hidden");
    renderHome();
  }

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
    $("doneCounter").textContent = `💠 Đã làm: ${done}/${state.questions.length}`;
    if (done === state.questions.length && state.questions.length > 0 && state.activeQuiz) {
      markExamDone(state.activeQuiz.name);
    }
  }

  function renderCurrentQuestion() {
    const idx = state.currentIndex;
    const q = state.questions[idx];
    if (!q) return;

    updateDoneCounter();
    $("soundToggleBtn").textContent = state.soundEnabled ? "🔊 Âm thanh" : "🔇 Tắt tiếng";
    $("flagQBtn").classList.toggle("xemlai", Boolean(state.flagged[idx]));

    if (q.kind === "mcq") {
      $("checkDsBtn").classList.add("hidden");
      $("questionBox").innerHTML = `<b class="q-idx">Câu ${idx + 1}: </b><span>${escapeHtml(q.q)}</span>`;
      $("txtLoaiCauHoiTN").innerHTML = `Câu hỏi gồm 4 đáp án, HS chọn <b>một đáp án duy nhất</b> theo đề bài.`;

      const letters = ["A", "B", "C", "D"];
      const graded = state.graded[idx];
      const chosen = state.answers[idx];

      $("optionsGrid").innerHTML = q.opts
        .map((opt, oi) => {
          let cls = "tv-dapan";
          if (graded) {
            if (oi === q.a) cls += " correct";
            else if (oi === chosen) cls += " wrong";
          }
          return `
            <button type="button" class="${cls}" data-pick-mcq="${oi}" ${graded ? "disabled" : ""}>
              <span class="tv-radio-tn">${letters[oi]}</span>
              <span>${escapeHtml(opt)}</span>
            </button>
          `;
        })
        .join("");
    } else {
      $("questionBox").innerHTML = `
        <div><b class="q-idx">Câu ${idx + 1}: </b><span>Chọn Đúng hoặc Sai cho mỗi ý sau:</span></div>
        <div class="q-passage">${escapeHtml(q.stem)}${tableHTML(q.table)}</div>
      `;
      $("txtLoaiCauHoiTN").innerHTML = `Câu hỏi 4 ý đúng sai, HS <b>chọn mỗi ý đúng hoặc sai</b> theo đề bài`;

      const tfLetters = ["A", "B", "C", "D"];
      const picks = state.answers[idx] || q.items.map(() => null);
      const graded = state.graded[idx];

      $("checkDsBtn").classList.remove("hidden");
      $("checkDsBtn").disabled = Boolean(graded) || picks.some((p) => p === null);
      $("checkDsBtn").textContent = graded ? "✓ Đã kiểm tra" : "✓ Kiểm tra đáp án";

      $("optionsGrid").innerHTML = q.items
        .map((it, ii) => {
          const val = picks[ii];
          let switchCls = "switch ";
          if (val === true) switchCls += "is-true";
          else if (val === false) switchCls += "is-false";
          else switchCls += "unset";

          let rowCls = "switch-row";
          if (graded) rowCls += val === it.a ? " graded-right" : " graded-wrong";

          return `
            <div class="${rowCls}">
              <div class="switch-head">
                <button type="button" class="${switchCls}" data-toggle-tf="${ii}" ${graded ? "disabled" : ""} style="border:none; background:transparent;">
                  <span class="slider">
                    <span style="color:white;">Đ</span>
                    <span style="color:black;">S</span>
                  </span>
                </button>
                <span>${tfLetters[ii]}.</span>
              </div>
              <span>${escapeHtml(it.t)}</span>
            </div>
          `;
        })
        .join("");
    }

    $("prevQBtn").disabled = idx === 0;
    $("prevQBtn").textContent = idx > 0 ? `‹ Câu ${idx}` : "‹";
    $("nextQBtn").disabled = idx >= state.questions.length - 1;
    $("nextQBtn").textContent = idx < state.questions.length - 1 ? `Câu ${idx + 2} ›` : "Hết bài";
  }

  function handlePickMcq(oi) {
    const idx = state.currentIndex;
    if (state.graded[idx]) return;
    const q = state.questions[idx];
    const isCorrect = oi === q.a;
    state.answers[idx] = oi;
    state.graded[idx] = { correct: isCorrect, score: isCorrect ? 1 : 0, label: ["A", "B", "C", "D"][oi] };
    if (isCorrect) playCorrect();
    else playWrong();
    renderCurrentQuestion();
  }

  function handleToggleTf(ii) {
    const idx = state.currentIndex;
    if (state.graded[idx]) return;
    const q = state.questions[idx];
    if (!state.answers[idx]) state.answers[idx] = q.items.map(() => null);
    state.answers[idx][ii] = state.answers[idx][ii] === true ? false : true;
    renderCurrentQuestion();
  }

  function gradeCurrentTf() {
    const idx = state.currentIndex;
    const q = state.questions[idx];
    if (!q || q.kind !== "tf" || state.graded[idx]) return;
    const picks = state.answers[idx] || q.items.map(() => null);
    if (picks.some((p) => p === null)) return;

    let right = 0;
    q.items.forEach((it, k) => {
      if (picks[k] === it.a) right++;
    });
    const label = picks.map((v) => (v ? "Đ" : "S")).join("");
    state.graded[idx] = { correct: right === q.items.length, score: right / q.items.length, label };
    if (right > 0) playCorrect();
    else playWrong();
    renderCurrentQuestion();
  }

  // ---------- PALETTE DRAWER (#div-left) ----------
  function renderPalette() {
    const f = state.paletteFilter;
    const items = state.questions
      .map((q, i) => ({ q, i }))
      .filter(({ i }) => {
        const done = Boolean(state.graded[i]);
        if (f === "done") return done;
        if (f === "undone") return !done;
        if (f === "flagged") return Boolean(state.flagged[i]);
        return true;
      });

    $("div-cauhoi").innerHTML = items
      .map(({ i }) => {
        const g = state.graded[i];
        let cls = "palette-item";
        if (g) cls += " dalam";
        if (state.flagged[i]) cls += " xemlai";
        const suffix = g ? ` ${g.label}` : "";
        return `<button type="button" class="${cls}" data-jump-q="${i}">${i + 1}${escapeHtml(suffix)}</button>`;
      })
      .join("");
  }

  function openPalette() {
    renderPalette();
    $("paletteOverlay").classList.remove("hidden");
    $("div-left").classList.remove("hidden");
  }

  function closePalette() {
    $("paletteOverlay").classList.add("hidden");
    $("div-left").classList.add("hidden");
  }

  // ---------- EVENTS ----------
  document.addEventListener("click", (e) => {
    const openBtn = e.target.closest("[data-open-exam]");
    if (openBtn) return openExam(openBtn.dataset.openExam);

    const chipBtn = e.target.closest("[data-subj-chip]");
    if (chipBtn) {
      state.selectedSubject = chipBtn.dataset.subjChip;
      renderHome();
      return;
    }

    const mcqBtn = e.target.closest("[data-pick-mcq]");
    if (mcqBtn) return handlePickMcq(Number(mcqBtn.dataset.pickMcq));

    const tfBtn = e.target.closest("[data-toggle-tf]");
    if (tfBtn) return handleToggleTf(Number(tfBtn.dataset.toggleTf));

    const jumpBtn = e.target.closest("[data-jump-q]");
    if (jumpBtn) {
      state.currentIndex = Number(jumpBtn.dataset.jumpQ);
      closePalette();
      renderCurrentQuestion();
    }
  });

  $("segAllBtn").addEventListener("click", () => {
    state.viewMode = "all";
    $("segAllBtn").classList.add("active");
    $("segTodoBtn").classList.remove("active");
    renderHome();
  });

  $("segTodoBtn").addEventListener("click", () => {
    state.viewMode = "todo";
    $("segTodoBtn").classList.add("active");
    $("segAllBtn").classList.remove("active");
    renderHome();
  });

  $("searchInput").addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderHome();
  });

  $("exitExamBtn").addEventListener("click", closeExam);
  $("sidebarCollapse").addEventListener("click", openPalette);
  $("dismiss").addEventListener("click", closePalette);
  $("paletteOverlay").addEventListener("click", closePalette);

  document.querySelectorAll('input[name="pFilter"]').forEach((r) => {
    r.addEventListener("change", (e) => {
      state.paletteFilter = e.target.value;
      renderPalette();
    });
  });

  function showExamInfoModal(isSubmitted) {
    const done = Object.keys(state.graded).length;
    const total = state.questions.length;
    const totalScore = Object.values(state.graded).reduce((s, x) => s + x.score, 0);
    const score10 = total ? Math.round((totalScore / total) * 100) / 10 : 0;
    const allDone = isSubmitted || (done === total && total > 0);

    $("infoModalTitle").textContent = state.activeQuiz.displayName;
    $("infoModalBody").innerHTML = `
      <div style="text-align:center; margin-bottom:10px;">
        <span class="bb-status-pill ${allDone ? "done" : ""}">
          ${allDone ? "✓ Đã hoàn thành" : "✘ Chưa nộp bài"}
        </span>
      </div>
      <div class="bb-sec-title">TIẾN TRÌNH</div>
      <div class="bb-row">
        <div><span class="k">Đã làm:</span> <span class="v">${done}/${total} câu</span></div>
        <div><span class="k">Điểm hiện tại:</span> <span class="v" style="color:#198754;">${score10}/10</span></div>
      </div>
      <div class="bb-sec-title">THỜI GIAN</div>
      <div class="bb-row">
        <div><span class="k">Giới hạn:</span> <span class="v">Không quy định</span></div>
        <div><span class="k">Đã dùng:</span> <span class="v">${formatTimer(state.timerSeconds)}</span></div>
      </div>
    `;
    $("infoModalBackdrop").classList.remove("hidden");
  }

  $("openInfoBtn").addEventListener("click", () => showExamInfoModal(false));
  $("submitExamBtn").addEventListener("click", () => {
    if (state.activeQuiz) markExamDone(state.activeQuiz.name);
    showExamInfoModal(true);
  });
  $("closeInfoModalBtn").addEventListener("click", () => $("infoModalBackdrop").classList.add("hidden"));
  $("closeInfoXBtn").addEventListener("click", () => $("infoModalBackdrop").classList.add("hidden"));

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

  $("flagQBtn").addEventListener("click", () => {
    const idx = state.currentIndex;
    state.flagged[idx] = !state.flagged[idx];
    renderCurrentQuestion();
  });

  $("checkDsBtn").addEventListener("click", gradeCurrentTf);

  $("ddChamDiemBtn").addEventListener("click", (e) => {
    e.stopPropagation();
    $("ddMenu").classList.toggle("hidden");
  });

  document.addEventListener("click", () => $("ddMenu")?.classList.add("hidden"));

  function resetAllExam() {
    $("ddMenu").classList.add("hidden");
    state.answers = {};
    state.graded = {};
    state.flagged = {};
    state.currentIndex = 0;
    startTimer();
    renderCurrentQuestion();
  }

  $("btnLamBaiLai").addEventListener("click", resetAllExam);
  $("btnLamBaiMoi").addEventListener("click", resetAllExam);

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
    if ($("lockPassInput").value === ACCESS_PASS) {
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
