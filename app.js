(function () {
  const EXAM_FILES = [
    // "bai11tin.html",
    // "bai12tin.html",
    "LichSu_Bai6.html",
    "LichSu_Bai7.html",
    "LichSu_Bai8.html",
    "LichSu_Bai9.html",
    "LichSu_ChuDe3.html",
    "LichSu_ChuDe3&4.html",
    "LichSu_CKI.html",
    "LichSu_GK1.html"
    // "GDQP_AN.html"
  ];

  const SUBMISSIONS_KEY = "simple_exam_submissions_v1";
  const SOUND_KEY = "simple_exam_sound_v1";
  const UNLOCK_KEY = "simple_exam_unlocked_v1";
  const ACCESS_PASS = "SaionjiKoharu";

  const $ = (id) => document.getElementById(id);

  const state = {
    quizzes: [],
    viewMode: "all",
    selectedSubject: "Tất cả",
    searchQuery: "",
    activeQuiz: null,
    questions: [],
    currentIndex: 0,
    answers: {}, // idx -> chosen index (mcq) or [bool|null, ...] (tf)
    flagged: {},
    reviewMode: false, // false = đang làm bài (chưa chấm), true = đã nộp / xem lại bài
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

  function playSelectTick() {
    if (!state.soundEnabled) return;
    const ctx = getCtx();
    if (!ctx) return;
    playTone(880, ctx.currentTime, 0.06, "sine", 0.08);
  }

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  function getSubmissions() {
    try {
      return JSON.parse(localStorage.getItem(SUBMISSIONS_KEY) || "{}");
    } catch {
      return {};
    }
  }

  function saveSubmission(fileName, record) {
    try {
      const all = getSubmissions();
      all[fileName] = record;
      localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(all));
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

  function isQuestionAnswered(idx) {
    const q = state.questions[idx];
    const ans = state.answers[idx];
    if (!q || ans === undefined || ans === null) return false;
    if (q.kind === "mcq") return typeof ans === "number";
    return Array.isArray(ans) && ans.some((v) => v !== null);
  }

  function evaluateQuestion(idx) {
    const q = state.questions[idx];
    const ans = state.answers[idx];
    if (!q) return { answered: false, correct: false, score: 0 };
    if (q.kind === "mcq") {
      const answered = typeof ans === "number";
      const correct = answered && ans === q.a;
      return { answered, correct, score: correct ? 1 : 0 };
    }
    const answered = Array.isArray(ans) && ans.some((v) => v !== null);
    if (!answered) {
      return { answered: false, correct: false, score: 0 };
    }
    const picks = ans.map((v) => (v === null || v === undefined ? false : v));
    let right = 0;
    q.items.forEach((it, ii) => {
      if (picks[ii] === it.a) right++;
    });
    return {
      answered,
      correct: right === q.items.length,
      score: right / q.items.length
    };
  }

  // ---------- HOME VIEW ----------
  function renderHome() {
    const subs = getSubmissions();
    const totalAll = state.quizzes.length;
    const doneAll = state.quizzes.filter((q) => Boolean(subs[q.name])).length;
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
    $("pillDone").textContent = `${doneAll}/${totalAll} đã nộp`;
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
      if (state.viewMode === "todo" && subs[item.name]) return false;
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
      const done = g.items.filter((i) => Boolean(subs[i.name])).length;
      const undone = total - done;
      const pct = total ? Math.round((done / total) * 100) : 0;

      const cards = g.items
        .map((item) => {
          const sub = subs[item.name];
          const isDone = Boolean(sub);
          return `
            <article class="hs-card">
              <div class="c-top">
                <span class="c-ico">📝</span>
                <span class="type-ot">Ôn tập</span>
                <span class="tp-live">Đang mở</span>
              </div>
              <h3 class="c-title">${escapeHtml(item.displayName)}</h3>
              <div class="c-meta">${isDone ? `Điểm: ${sub.score10}/10 · ${formatTimer(sub.durationSeconds || 0)}` : "Trắc nghiệm & Đúng/Sai"}</div>
              <div class="c-foot">
                <span class="me-pill ${isDone ? "me-done" : "me-todo"}">${isDone ? "✓ Đã nộp" : "○ Chưa làm"}</span>
                <div style="display:flex; gap:6px; align-items:center;">
                  ${
                    isDone
                      ? `<button class="act-ico" type="button" data-review-exam="${escapeHtml(item.name)}" title="Xem lại bài đã làm">👁 Xem lại</button>`
                      : ""
                  }
                  <button class="act-main" type="button" data-open-exam="${escapeHtml(item.name)}">
                    ${isDone ? "Làm lại" : "Làm bài"}
                  </button>
                </div>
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
      try {
        return new Function(`return (${match[1]})`)();
      } catch {
        return [];
      }
    }
  }

  async function openExam(fileName, reviewMode) {
    const quiz = state.quizzes.find((q) => q.name === fileName);
    if (!quiz) return;

    try {
      const res = await fetch(`./${encodeURIComponent(fileName)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();

      const mcq = extractArrayFromHtml(html, "mcqData").map((q) => ({ kind: "mcq", ...q }));
      const tf = extractArrayFromHtml(html, "tfData").map((q) => ({ kind: "tf", ...q }));
      const baseQuestions = [...mcq, ...tf].map((q, i) => ({ ...q, _origIdx: i }));

      function shuffleArray(arr) {
        const copy = arr.slice();
        for (let i = copy.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
      }

      function applyOptionOrder(baseQ, customOrder) {
        if (baseQ.kind === "mcq") {
          const defaultOrder = baseQ.opts.map((_, idx) => idx);
          const order = Array.isArray(customOrder) && customOrder.length === baseQ.opts.length
            ? customOrder
            : shuffleArray(defaultOrder);
          return {
            ...baseQ,
            opts: order.map((idx) => baseQ.opts[idx]),
            a: order.indexOf(baseQ.a),
            _optOrder: order
          };
        }
        const defaultOrder = baseQ.items.map((_, idx) => idx);
        const order = Array.isArray(customOrder) && customOrder.length === baseQ.items.length
          ? customOrder
          : shuffleArray(defaultOrder);
        return {
          ...baseQ,
          items: order.map((idx) => baseQ.items[idx]),
          _optOrder: order
        };
      }

      function buildRandomizedQuestions(list) {
        const mcqs = shuffleArray(list.filter((q) => q.kind === "mcq")).map((q) => applyOptionOrder(q, null));
        const tfs = shuffleArray(list.filter((q) => q.kind === "tf")).map((q) => applyOptionOrder(q, null));
        return [...mcqs, ...tfs];
      }

      const subs = getSubmissions();
      const prevSub = subs[fileName];

      state.activeQuiz = quiz;
      state.baseQuestions = baseQuestions;
      state.buildRandomizedQuestions = () => buildRandomizedQuestions(baseQuestions);

      if (prevSub && Array.isArray(prevSub.questionOrder) && prevSub.questionOrder.length === baseQuestions.length) {
        const savedOptOrders = Array.isArray(prevSub.optionOrders) ? prevSub.optionOrders : [];
        state.questions = prevSub.questionOrder.map((origIdx, pos) => {
          const baseQ = baseQuestions[origIdx];
          const ord = savedOptOrders[pos];
          return Array.isArray(ord) ? applyOptionOrder(baseQ, ord) : { ...baseQ };
        });
      } else if (prevSub && prevSub.answers) {
        state.questions = baseQuestions.map((q) => ({ ...q }));
      } else {
        state.questions = buildRandomizedQuestions(baseQuestions);
      }

      state.currentIndex = 0;
      state.flagged = {};
      state.reviewMode = Boolean(reviewMode);
      state.answers = prevSub && prevSub.answers ? JSON.parse(JSON.stringify(prevSub.answers)) : {};

      $("examSubjectLabel").textContent = quiz.subject;
      $("examTitleLabel").textContent = quiz.displayName;
      $("totalQBadge").textContent = `${state.questions.length} Câu hỏi`;

      $("homeView").classList.add("hidden");
      $("div-roomlearning").classList.remove("hidden");

      if (state.reviewMode) {
        clearInterval(state.timerId);
        state.timerSeconds = prevSub?.durationSeconds || 0;
        $("examTimer").textContent = `${formatTimer(state.timerSeconds)} (Xem lại)`;
      } else {
        startTimer();
      }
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
    let done = 0;
    for (let i = 0; i < state.questions.length; i++) {
      if (isQuestionAnswered(i)) done++;
    }
    $("doneCounter").textContent = `💠 Đã làm: ${done}/${state.questions.length}`;
  }

  function renderCurrentQuestion() {
    const idx = state.currentIndex;
    const q = state.questions[idx];
    if (!q) return;

    updateDoneCounter();
    $("soundToggleBtn").textContent = state.soundEnabled ? "🔊 Âm thanh" : "🔇 Tắt tiếng";
    $("flagQBtn").classList.toggle("xemlai", Boolean(state.flagged[idx]));
    $("submitExamBtn").classList.toggle("hidden", state.reviewMode);
    $("checkDsBtn").classList.add("hidden");

    if (q.kind === "mcq") {
      $("questionBox").innerHTML = `<b class="q-idx">Câu ${idx + 1}: </b><span>${escapeHtml(q.q)}</span>`;
      $("txtLoaiCauHoiTN").innerHTML = state.reviewMode
        ? `Chế độ <b>Xem lại bài</b> — Màu xanh là đáp án đúng, màu đỏ là đáp án bạn chọn sai.`
        : `Câu hỏi gồm 4 đáp án, HS chọn <b>một đáp án duy nhất</b> theo đề bài.`;

      const letters = ["A", "B", "C", "D"];
      const chosen = state.answers[idx];

      $("optionsGrid").innerHTML = q.opts
        .map((opt, oi) => {
          let cls = "tv-dapan";
          if (state.reviewMode) {
            if (oi === q.a) cls += " correct";
            else if (oi === chosen) cls += " wrong";
          } else if (oi === chosen) {
            cls += " selected";
          }
          return `
            <button type="button" class="${cls}" data-pick-mcq="${oi}" ${state.reviewMode ? "disabled" : ""}>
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
      $("txtLoaiCauHoiTN").innerHTML = state.reviewMode
        ? `Chế độ <b>Xem lại bài</b> — Hiển thị đáp án đúng/sai cho từng ý.`
        : `Câu hỏi 4 ý đúng sai, HS <b>chọn mỗi ý đúng hoặc sai</b> theo đề bài`;

      const tfLetters = ["A", "B", "C", "D"];
      const picks = state.answers[idx] || q.items.map(() => null);

      $("optionsGrid").innerHTML = q.items
        .map((it, ii) => {
          const rawVal = picks[ii];
          const val = rawVal === null || rawVal === undefined ? false : rawVal;
          let switchCls = "switch " + (val === true ? "is-true" : "is-false");

          let rowCls = "switch-row";
          if (state.reviewMode) {
            rowCls += val === it.a ? " graded-right" : " graded-wrong";
          }

          return `
            <div class="${rowCls}">
              <div class="switch-head">
                <button type="button" class="${switchCls}" data-toggle-tf="${ii}" ${state.reviewMode ? "disabled" : ""} style="border:none; background:transparent;">
                  <span class="slider">
                    <span style="color:white;">Đ</span>
                    <span style="color:black;">S</span>
                  </span>
                </button>
                <span>${tfLetters[ii]}.</span>
              </div>
              <span>${escapeHtml(it.t)}${
                state.reviewMode ? ` <b style="color:#0b649c;">(Đáp án: ${it.a ? "Đúng" : "Sai"})</b>` : ""
              }</span>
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
    if (state.reviewMode) return;
    state.answers[state.currentIndex] = oi;
    playSelectTick();
    renderCurrentQuestion();
  }

  function handleToggleTf(ii) {
    if (state.reviewMode) return;
    const idx = state.currentIndex;
    const q = state.questions[idx];
    if (!state.answers[idx]) state.answers[idx] = q.items.map(() => null);
    state.answers[idx][ii] = state.answers[idx][ii] === true ? false : true;
    playSelectTick();
    renderCurrentQuestion();
  }

  function submitExam() {
    if (!state.activeQuiz) return;
    clearInterval(state.timerId);

    let totalScore = 0;
    let rightCount = 0;
    state.questions.forEach((_, i) => {
      const res = evaluateQuestion(i);
      totalScore += res.score;
      if (res.correct) rightCount++;
    });

    const total = state.questions.length;
    const score10 = total ? Math.round((totalScore / total) * 100) / 10 : 0;

    saveSubmission(state.activeQuiz.name, {
      answers: state.answers,
      questionOrder: state.questions.map((q) => q._origIdx),
      optionOrders: state.questions.map((q) => q._optOrder || null),
      score10,
      rightCount,
      totalCount: total,
      durationSeconds: state.timerSeconds,
      submittedAt: new Date().toLocaleString("vi-VN")
    });

    state.reviewMode = true;
    playCorrect();
    renderCurrentQuestion();
    showExamInfoModal(true, score10, rightCount);
  }

  // ---------- PALETTE DRAWER (#div-left) ----------
  function renderPalette() {
    const f = state.paletteFilter;
    const items = state.questions
      .map((q, i) => ({ q, i }))
      .filter(({ i }) => {
        const done = isQuestionAnswered(i);
        if (f === "done") return done;
        if (f === "undone") return !done;
        if (f === "flagged") return Boolean(state.flagged[i]);
        return true;
      });

    $("div-cauhoi").innerHTML = items
      .map(({ q, i }) => {
        const done = isQuestionAnswered(i);
        let cls = "palette-item";
        if (state.reviewMode) {
          const res = evaluateQuestion(i);
          cls += res.correct ? " review-right" : " review-wrong";
        } else if (done) {
          cls += " dalam";
        }
        if (state.flagged[i]) cls += " xemlai";

        let suffix = "";
        if (done) {
          if (q.kind === "mcq") suffix = ` ${["A", "B", "C", "D"][state.answers[i]]}`;
          else suffix = ` ${state.answers[i].map((v) => (v === true ? "Đ" : "S")).join("")}`;
        }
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
    if (openBtn) return openExam(openBtn.dataset.openExam, false);

    const reviewBtn = e.target.closest("[data-review-exam]");
    if (reviewBtn) return openExam(reviewBtn.dataset.reviewExam, true);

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

  function getScoreTier(score10) {
    if (score10 >= 9) {
      return {
        label: "Mốc 9.0 – 10.0 · Thiên tài!",
        msg: "Xuất sắc! Đỉnh nóc kịch trần!",
        color: "#15803d",
        bg: "#dcfce7",
        cat: "happy",
        fallbackImg: "./assets/tier-5.jpg"
      };
    }
    if (score10 >= 7) {
      return {
        label: "Mốc 7.0 – 8.9 · Khá giỏi",
        msg: "Khá lắm! Tiếp tục phát huy nhé!",
        color: "#0369a1",
        bg: "#e0f2fe",
        cat: "thumbsup",
        fallbackImg: "./assets/tier-4.jpg"
      };
    }
    if (score10 >= 5) {
      return {
        label: "Mốc 5.0 – 6.9 · Trung bình",
        msg: "Tạm ổn rồi! Cố thêm chút nữa là lên top!",
        color: "#b45309",
        bg: "#fef3c7",
        cat: "smile",
        fallbackImg: "./assets/tier-3.jpg"
      };
    }
    if (score10 >= 3) {
      return {
        label: "Mốc 3.0 – 4.9 · Cần cố gắng",
        msg: "Hơi nguy hiểm rồi nha! Ôn kỹ lại nào!",
        color: "#c2410c",
        bg: "#ffedd5",
        cat: "baka",
        fallbackImg: "./assets/tier-2.jpg"
      };
    }
    return {
      label: "Mốc 0.0 – 2.9 · Toang rồi!",
      msg: "Toang thật rồi... Ôn bài ngay thôi!",
      color: "#b91c1c",
      bg: "#fee2e2",
      cat: "cry",
      fallbackImg: "./assets/tier-1.jpg"
    };
  }

  function showExamInfoModal(isSubmitted, score10, rightCount) {
    let done = 0;
    for (let i = 0; i < state.questions.length; i++) {
      if (isQuestionAnswered(i)) done++;
    }
    const total = state.questions.length;
    const subs = getSubmissions();
    const prev = state.activeQuiz ? subs[state.activeQuiz.name] : null;
    const showScore = isSubmitted || state.reviewMode;
    const finalScore = score10 !== undefined ? score10 : prev?.score10 ?? 0;

    let animeHtml = "";
    if (showScore) {
      const tier = getScoreTier(Number(finalScore));
      const gifSrc = `/api/gif?cat=${encodeURIComponent(tier.cat)}&t=${Date.now()}`;
      animeHtml = `
        <div class="anime-reaction-box">
          <img id="animeReactionImg" src="${gifSrc}" onerror="this.onerror=null;this.src='${tier.fallbackImg}';" alt="${escapeHtml(tier.label)}" />
          <div class="anime-reaction-title">${escapeHtml(tier.msg)}</div>
          <span class="anime-reaction-badge" style="background:${tier.bg}; color:${tier.color};">${escapeHtml(tier.label)}</span>
        </div>
      `;
    }

    $("infoModalTitle").textContent = state.activeQuiz.displayName;
    $("infoModalBody").innerHTML = `
      <div style="text-align:center; margin-bottom:10px;">
        <span class="bb-status-pill ${showScore ? "done" : ""}">
          ${showScore ? "✓ Đã nộp bài" : "✘ Chưa nộp bài"}
        </span>
      </div>
      ${animeHtml}
      <div class="bb-sec-title">TIẾN TRÌNH</div>
      <div class="bb-row">
        <div><span class="k">Đã làm:</span> <span class="v">${done}/${total} câu</span></div>
        ${
          showScore
            ? `<div><span class="k">Điểm số:</span> <span class="v" style="color:#198754; font-size:15px;">${finalScore} / 10</span></div>`
            : `<div><span class="k">Điểm:</span> <span class="v">Chờ nộp bài</span></div>`
        }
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
  $("submitExamBtn").addEventListener("click", submitExam);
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

  $("ddChamDiemBtn").addEventListener("click", (e) => {
    e.stopPropagation();
    $("ddMenu").classList.toggle("hidden");
  });

  document.addEventListener("click", () => $("ddMenu")?.classList.add("hidden"));

  // Làm bài lại: GIỮ NGUYÊN tất cả đáp án đã chọn để tiếp tục chỉnh sửa & làm lại
  $("btnLamBaiLai").addEventListener("click", () => {
    $("ddMenu").classList.add("hidden");
    state.reviewMode = false;
    state.currentIndex = 0;
    startTimer();
    renderCurrentQuestion();
  });

  // Làm bài mới: XÓA TẤT CẢ đáp án và RANDOM TRỘN lại câu hỏi để làm lại từ đầu
  $("btnLamBaiMoi").addEventListener("click", () => {
    $("ddMenu").classList.add("hidden");
    if (typeof state.buildRandomizedQuestions === "function") {
      state.questions = state.buildRandomizedQuestions();
    }
    state.answers = {};
    state.flagged = {};
    state.reviewMode = false;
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
