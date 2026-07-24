/* ============ 数学学科模块 · 全部逻辑 ============
 * 全局对象：MathMod（renderHome / renderPractice / renderChallenge / renderResult / renderWrong / onAct / nav / clearAll）
 * 内部：MathSession（练习/闯关/错题重练 统一会话引擎）、MathStore（3 个独立 localStorage 命名空间）
 *
 * 契约与红线：
 *  1) 模块挂载 window.MathMod，供 app.js 路由分发（mth-* 统一转发，范式同 ex-/game-/path-）。
 *  2) TTS.speak 仅在「🔊 读题（mth-play）」点击手势内【同步】调用，
 *     绝不包 setTimeout / async / Promise 移出手势（TTS 红线）。
 *  3) timer 超时只做【纯视觉】反馈 + clearInterval，绝不调用 TTS（独立红线）。
 *  4) 复用现有 topbar / toast / Data / TTS，零破坏现有模块。
 *  5) 题型 type：choose（选择/比大小）/ fill（填空/数字/方程）/ match（算式—结果/图形—名称连线）。
 *     新增字段 figure（内联 SVG，声明式、离线可用）/ timer（限时秒，仅低段口算）。
 *  6) 取不到题 -> 渲染「📭 暂时没有题目」降级卡片。
 *  7) 持久化命名空间：wrongbook_math / math_progress / math_challenge（与英语 wrongbook_exercises / ex_* 互不干扰）。
 */
(function () {
  'use strict';

  /* ----------------------------- 基础工具 ----------------------------- */
  /** HTML 转义，避免题目/选项里的 & < > " ' 破坏结构（figure SVG 字符串本身按可信本地数据原样注入，不转义）。 */
  function xEsc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }
  /** 数值夹紧。 */
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  /** Fisher–Yates 洗牌（原地，返回同一数组）。 */
  function shuffle(a) {
    a = a || [];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  /** 判分归一化：去首尾空格 + 转小写（fill 题忽略大小写与首尾空格）。 */
  function norm(s) { return String(s == null ? '' : s).trim().toLowerCase(); }

  /* ----------------------------- 年级 / 学段 / 知识点 元信息 ----------------------------- */
  const GRADES = [
    { id: 'p1', label: '一年级', band: '小学' },
    { id: 'p2', label: '二年级', band: '小学' },
    { id: 'p3', label: '三年级', band: '小学' },
    { id: 'p4', label: '四年级', band: '小学' },
    { id: 'p5', label: '五年级', band: '小学' },
    { id: 'p6', label: '六年级', band: '小学' },
    { id: 'm7', label: '初一', band: '初中' },
    { id: 'm8', label: '初二', band: '初中' },
    { id: 'm9', label: '初三', band: '初中' },
  ];
  // 小学与初中的知识点不同，按年级给出 topic 元信息。
  const TOPICS_BY_GRADE = {
    p1: [{ id: 'arith', label: '口算', ic: '🧮' }, { id: 'number', label: '比大小', ic: '🔢' }, { id: 'shape', label: '图形', ic: '🔺' }, { id: 'word', label: '应用题', ic: '📐' }],
    p2: [{ id: 'arith', label: '口算', ic: '🧮' }, { id: 'number', label: '比大小', ic: '🔢' }, { id: 'shape', label: '图形', ic: '🔺' }, { id: 'word', label: '应用题', ic: '📐' }],
    p3: [{ id: 'arith', label: '口算', ic: '🧮' }, { id: 'number', label: '比大小', ic: '🔢' }, { id: 'shape', label: '图形', ic: '🔺' }, { id: 'word', label: '应用题', ic: '📐' }],
    p4: [{ id: 'arith', label: '口算', ic: '🧮' }, { id: 'number', label: '比大小', ic: '🔢' }, { id: 'shape', label: '图形', ic: '🔺' }, { id: 'word', label: '应用题', ic: '📐' }],
    p5: [{ id: 'arith', label: '口算', ic: '🧮' }, { id: 'number', label: '比大小', ic: '🔢' }, { id: 'shape', label: '图形', ic: '🔺' }, { id: 'word', label: '应用题', ic: '📐' }],
    p6: [{ id: 'arith', label: '口算', ic: '🧮' }, { id: 'number', label: '比大小', ic: '🔢' }, { id: 'shape', label: '图形', ic: '🔺' }, { id: 'word', label: '应用题', ic: '📐' }],
    m7: [{ id: 'expr', label: '数与式', ic: '🔢' }, { id: 'equation', label: '方程', ic: '📐' }, { id: 'function', label: '函数', ic: '📈' }, { id: 'geometry', label: '几何', ic: '📏' }, { id: 'stats', label: '统计', ic: '📊' }],
    m8: [{ id: 'expr', label: '数与式', ic: '🔢' }, { id: 'equation', label: '方程', ic: '📐' }, { id: 'function', label: '函数', ic: '📈' }, { id: 'geometry', label: '几何', ic: '📏' }, { id: 'stats', label: '统计', ic: '📊' }],
    m9: [{ id: 'expr', label: '数与式', ic: '🔢' }, { id: 'equation', label: '方程', ic: '📐' }, { id: 'function', label: '函数', ic: '📈' }, { id: 'geometry', label: '几何', ic: '📏' }, { id: 'stats', label: '统计', ic: '📊' }],
  };
  function gradeLabel(g) { const x = GRADES.find((o) => o.id === g); return x ? x.label : g; }
  function topicLabel(g, t) {
    const list = TOPICS_BY_GRADE[g] || [];
    const x = list.find((o) => o.id === t);
    return x ? x.label : t;
  }

  /* ----------------------------- 持久化 MathStore（3 个独立命名空间） ----------------------------- */
  const MathStore = {
    KEY_WRONG: 'wrongbook_math',    // 错题本
    KEY_PROGRESS: 'math_progress',   // 练习进度统计
    KEY_CHALLENGE: 'math_challenge', // 闯关星级

    _read(key, def) {
      try {
        const v = localStorage.getItem(key);
        return v ? JSON.parse(v) : def;
      } catch (e) { return def; }
    },
    _write(key, val) {
      try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
    },

    /* —— 错题本 —— */
    getWrongBook() { return this._read(this.KEY_WRONG, { items: [] }).items || []; },
    wrongCount() { return this.getWrongBook().length; },
    /** 加入错题；同一 id 只保留一条，并记录累计答错次数 times。 */
    addWrong(item) {
      const list = this.getWrongBook();
      const found = list.find((w) => w.id === item.id);
      if (found) found.times = (found.times || 1) + 1;
      else list.push(item);
      this._write(this.KEY_WRONG, { items: list });
      return list;
    },
    removeWrong(id) {
      const list = this.getWrongBook().filter((w) => w.id !== id);
      this._write(this.KEY_WRONG, { items: list });
      return list;
    },
    clearWrong() { this._write(this.KEY_WRONG, { items: [] }); },

    /* —— 练习进度 —— */
    getProgress() {
      return this._read(this.KEY_PROGRESS, { sessions: 0, correct: 0, total: 0, byGrade: {} });
    },
    recordSession(grade, topic, correct, total) {
      const d = this.getProgress();
      d.sessions = (d.sessions || 0) + 1;
      d.correct = (d.correct || 0) + correct;
      d.total = (d.total || 0) + total;
      d.byGrade = d.byGrade || {};
      const g = (d.byGrade[grade] = d.byGrade[grade] || { sessions: 0, correct: 0, total: 0, topics: {} });
      g.sessions += 1; g.correct += correct; g.total += total;
      g.topics[topic] = true;
      this._write(this.KEY_PROGRESS, d);
      return d;
    },

    /* —— 闯关星级 —— */
    getChallenge() { return this._read(this.KEY_CHALLENGE, { stars: {}, unlockedLevels: [] }); },
    getStars(levelId) { return this.getChallenge().stars[levelId] || 0; },
    setStars(levelId, n) {
      const d = this.getChallenge();
      d.stars = d.stars || {};
      d.stars[levelId] = Math.max(d.stars[levelId] || 0, clamp(n, 0, 3));
      this._write(this.KEY_CHALLENGE, d);
      return d.stars[levelId];
    },
    unlock(levelId) {
      const d = this.getChallenge();
      d.unlockedLevels = d.unlockedLevels || [];
      if (d.unlockedLevels.indexOf(levelId) === -1) d.unlockedLevels.push(levelId);
      this._write(this.KEY_CHALLENGE, d);
    },
    /** 重置数学全部数据（供「清空我的进度」调用）。 */
    clearAll() {
      this._write(this.KEY_WRONG, { items: [] });
      this._write(this.KEY_PROGRESS, { sessions: 0, correct: 0, total: 0, byGrade: {} });
      this._write(this.KEY_CHALLENGE, { stars: {}, unlockedLevels: [] });
    },
  };

  /* ----------------------------- 题目 -> 可入库错题快照 ----------------------------- */
  /** 从题目对象萃取「错题本 / 结果页」所需字段（剔除运行时 _state）。 */
  function snapshot(item) {
    const base = {
      id: item.id, type: item.type, grade: item.grade, topic: item.topic,
      point: item.point, question: item.question, explain: item.explain,
    };
    if (item.figure) base.figure = item.figure;
    if (item.options) base.options = item.options;
    if (typeof item.answer !== 'undefined') base.answer = item.answer;
    if (item.accept) base.accept = item.accept;
    if (item.pairs) base.pairs = item.pairs;
    return base;
  }

  /* ----------------------------- 题型可计分数量 ----------------------------- */
  function scorableOf(item) { return 1; }

  /* ----------------------------- 运行时题目状态初始化 ----------------------------- */
  function initState(item) {
    if (item.type === 'match') {
      return { wrong: 0, selLeft: null, pairs: (item.pairs || []).map(() => ({ done: false })) };
    }
    return { answered: false, correct: false, userAnswer: null };
  }
  /** 深拷贝题目并挂上运行时状态，避免污染源数据（Data 缓存）。 */
  function cloneItem(it) {
    const c = JSON.parse(JSON.stringify(it));
    c._state = initState(c);
    return c;
  }

  /* ----------------------------- 组卷 ----------------------------- */
  /**
   * 从原始题目数组构建会话队列。
   * @param {Array} rawItems 原始题目（来自 Data.mathExercises / 错题本）
   * @param {Object} [opts] { shuffle:boolean, maxScorable:number }
   */
  function buildQueue(rawItems, opts) {
    opts = opts || {};
    let items = (rawItems || []).map(cloneItem);
    if (opts.shuffle) shuffle(items);
    if (opts.maxScorable) {
      const out = [];
      let acc = 0;
      for (const it of items) {
        out.push(it);
        acc += scorableOf(it);
        if (acc >= opts.maxScorable) break;
      }
      items = out;
    }
    return items;
  }

  /* ----------------------------- 会话引擎 MathSession ----------------------------- */
  class MathSession {
    constructor() {
      this.queue = [];
      this.qidx = 0;
      this.correct = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.wrongItems = [];
      this.startTime = Date.now();
      this.mode = 'practice';
      this.grade = '';
      this.topic = '';
      this.levelId = '';
      this.levelNum = 0;
      this.levelRule = null;
      this.meta = '';
    }
    current() { return this.queue[this.qidx]; }
    isLast() { return this.qidx >= this.queue.length - 1; }
    totalScorable() { return this.queue.reduce((s, it) => s + scorableOf(it), 0); }

    /**
     * 记录一次「小题事件」结果。
     * 正确：记分 + 连对 +1；若该 id 曾在错题本，答对即从错题本移除。
     * 错误：连击清零 + 入错题本（按 id 去重）。
     */
    event(isCorrect, item) {
      if (isCorrect) {
        this.correct += 1;
        this.combo += 1;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        if (MathStore.getWrongBook().some((w) => w.id === item.id)) MathStore.removeWrong(item.id);
      } else {
        this.combo = 0;
        if (!this.wrongItems.some((w) => w.id === item.id)) this.wrongItems.push(item);
        MathStore.addWrong(snapshot(item));
      }
    }
    /** 星级计算：基础按 starRule 正确率阈值，最高连对 ≥3 额外 +1 星（封顶 3）。 */
    computeStars(acc, maxCombo, rule) {
      rule = rule || { three: 1.0, two: 0.7, one: 0.5 };
      let base = acc >= rule.three ? 3 : (acc >= rule.two ? 2 : (acc >= rule.one ? 1 : 0));
      if (base > 0 && maxCombo >= 3) base = Math.min(3, base + 1);
      return base;
    }
  }

  /* ----------------------------- 模块级状态 ----------------------------- */
  let activeView = null;       // 当前 #view 元素
  let activeSession = null;    // 当前会话
  let lastResult = null;       // 结算数据（供 renderResult 读取）
  let homeMode = 'menu';       // menu | challenge（首页交互状态）
  let homeSel = null;          // 首页已选年级
  let activeTimerId = null;    // 限时口算计时器（仅 setInterval 更新宽度；超时反馈纯视觉，不调 TTS）

  /* ============================ 通用渲染片段 ============================ */
  /** 限时计时器：每 100ms 更新进度条宽度；超时 clearInterval + 自动判错（纯视觉，不调用 TTS）。 */
  function clearActiveTimer() {
    if (activeTimerId) { clearInterval(activeTimerId); activeTimerId = null; }
  }
  function startTimer(item) {
    clearActiveTimer();
    const dur = Number(item.timer) || 0;
    if (!dur) return;
    const qidx = activeSession ? activeSession.qidx : -1;
    const start = Date.now();
    const tick = () => {
      const s = activeSession;
      if (!s || s.qidx !== qidx) { clearActiveTimer(); return; } // 已离开本题/页面，停止
      const elapsed = (Date.now() - start) / 1000;
      const left = Math.max(0, 1 - elapsed / dur);
      const bar = document.querySelector('#view .mth-timer-bar');
      const wrap = document.querySelector('#view .mth-timer');
      if (bar) bar.style.width = (left * 100) + '%';
      if (wrap) wrap.classList.toggle('low', left <= 0.3);
      if (elapsed >= dur) {
        clearActiveTimer();
        onTimeout(item); // 超时自动判错：纯视觉反馈，绝不在 setInterval 回调里调用 TTS
      }
    };
    activeTimerId = setInterval(tick, 100);
  }
  /** 超时自动判错（纯视觉，不碰 TTS 红线）。 */
  function onTimeout(item) {
    const s = activeSession;
    if (!s) return;
    const curr = s.current();
    if (!curr || curr._state.answered) return;
    curr._state.answered = true;
    curr._state.correct = false;
    s.event(false, curr);
    showTimeoutFeedback(curr);
  }

  /** 降级空态（整页）。 */
  function emptyView(ic, title, sub, backHash) {
    return topbar({ title: '', back: backHash || '#/math' }) +
      `<div class="main mth-page"><div class="mth-empty"><div class="mth-empty-ic">${ic}</div>` +
      `<div class="h-title">${xEsc(title)}</div>` +
      (sub ? `<div class="muted">${xEsc(sub)}</div>` : '') + `</div></div>` + nav('home');
  }

  /** 下一题 / 看结果 按钮（依是否最后一题切换文案与颜色）。 */
  function nextBtnHTML() {
    const last = activeSession && activeSession.isLast();
    return `<button class="btn ${last ? 'green' : 'orange'}" data-act="mth-next">${last ? '看结果 🎉' : '下一题 →'}</button>`;
  }

  /* ============================ 首页 renderHome ============================ */
  async function renderHome(view) {
    activeView = view;
    activeSession = null;
    clearActiveTimer();
    if (homeMode === 'challenge') {
      view.innerHTML = topbar({ title: '🔢 数学', back: '#/math' }) +
        '<div class="main mth-page">' +
        `<div class="mth-pick-title"><button class="mth-chip" data-act="mth-home-menu">‹ 返回</button></div>` +
        `<div class="mth-pick-title">🏆 闯关模式</div>` +
        `<div id="mth-challenge-list" class="mth-level-grid"></div>` +
        '</div>' + nav('challenge');
      await renderChallengeList(view);
      return;
    }

    const wrongN = MathStore.wrongCount();
    let html = topbar({ title: '🔢 数学' }) + '<div class="main mth-page">';
    html += `<div class="mth-hero"><div class="hello">🔢 数学练习</div>` +
      `<div class="sub">选年级、挑知识点，做题听发音，错题自动收藏！</div></div>`;
    html += `<div class="mth-mode-grid">
      <div class="mth-mode" data-act="mth-mode" data-mode="challenge">
        <div class="mth-mode-ic">🏆</div>
        <div class="mth-mode-body"><div class="mth-mode-title">闯关模式</div><div class="mth-mode-meta">27 关 · 小学到初中</div></div>
      </div>
      <div class="mth-mode" data-act="mth-mode" data-mode="wrong">
        <div class="mth-mode-ic">📕</div>
        <div class="mth-mode-body"><div class="mth-mode-title">错题本${wrongN ? ' (' + wrongN + ')' : ''}</div><div class="mth-mode-meta">${wrongN ? wrongN + ' 道待巩固' : '还没有错题'}</div></div>
      </div>
    </div>`;

    if (!homeSel) {
      html += `<div class="mth-pick-title">选择年级</div>`;
      html += `<div class="mth-chip-wrap">` +
        GRADES.map((g) => `<button class="mth-chip grade" data-act="mth-pick-grade" data-grade="${g.id}">${g.label}</button>`).join('') +
        `</div>`;
    } else {
      html += `<div class="mth-pick-title"><button class="mth-chip" data-act="mth-home-grades">‹ 全部年级</button></div>`;
      html += `<div class="mth-pick-title">${gradeLabel(homeSel)} · 选择知识点</div>`;
      html += `<div class="mth-chip-wrap">` +
        (TOPICS_BY_GRADE[homeSel] || []).map((t) => `<button class="mth-chip" data-act="mth-pick-topic" data-grade="${homeSel}" data-topic="${t.id}">${t.ic} ${t.label}</button>`).join('') +
        `</div>`;
    }
    html += '</div>' + nav('home');
    view.innerHTML = html;
  }

  /** 首页「闯关模式」关卡列表（异步拉取 challenge 配置）。 */
  async function renderChallengeList(view) {
    const el = document.getElementById('mth-challenge-list');
    if (!el) return;
    el.innerHTML = '加载中…';
    let levels = [];
    try {
      const d = await Data.mathChallenge();
      levels = (d && d.levels) || [];
    } catch (e) { levels = []; }
    if (!levels.length) { el.innerHTML = `<div class="mth-empty">📭 暂时没有关卡</div>`; return; }

    const bands = [
      ['小学', GRADES.filter((g) => g.band === '小学')],
      ['初中', GRADES.filter((g) => g.band === '初中')],
    ];
    let out = '';
    for (const [band, gs] of bands) {
      out += `<div class="mth-grade-group">${band}</div>`;
      for (const g of gs) {
        for (const l of levels.filter((x) => x.grade === g.id)) {
          const stars = MathStore.getStars(l.id);
          const starStr = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
          out += `<div class="mth-level" data-act="mth-start-challenge" data-grade="${l.grade}" data-level="${l.level}">
            <div class="mth-level-ic">${g.band === '小学' ? '📚' : '🏫'}</div>
            <div class="mth-level-body">
              <div class="mth-level-title">${xEsc(l.title)}</div>
              <div class="mth-level-meta">${l.count} 题</div>
              <div class="mth-level-stars">${starStr}</div>
            </div>
          </div>`;
        }
      }
    }
    el.innerHTML = out;
  }

  /* ============================ 自由练习 renderPractice ============================ */
  async function renderPractice(view, grade, topic) {
    activeView = view;
    homeMode = 'menu'; homeSel = null;
    clearActiveTimer();
    view.innerHTML = topbar({ title: gradeLabel(grade) + '·' + topicLabel(grade, topic), back: '#/math' }) +
      '<div class="main mth-page"><div class="mth-qcard"><div class="mth-progress">⏳ 正在准备题目…</div></div></div>' +
      nav('practice');

    let data = null;
    try { data = await Data.mathExercises(grade); } catch (e) { data = null; }
    const items = (data && data.topics && data.topics[topic]) || [];
    if (!items.length) {
      view.innerHTML = emptyView('📭', '暂时没有题目', '这个知识点还没有题目，换个试试吧～', '#/math');
      return;
    }

    const session = new MathSession();
    session.mode = 'practice';
    session.grade = grade;
    session.topic = topic;
    session.meta = gradeLabel(grade) + '·' + topicLabel(grade, topic);
    session.queue = buildQueue(items, { shuffle: true });
    activeSession = session;
    renderQuestion();
  }

  /* ============================ 闯关 renderChallenge ============================ */
  async function renderChallenge(view, grade, level) {
    activeView = view;
    homeMode = 'menu'; homeSel = null;
    clearActiveTimer();
    view.innerHTML = topbar({ title: '🏆 闯关', back: '#/math' }) +
      '<div class="main mth-page"><div class="mth-qcard"><div class="mth-progress">⏳ 正在准备关卡…</div></div></div>' +
      nav('challenge');

    let cfg = null;
    let data = null;
    try {
      const cd = await Data.mathChallenge();
      cfg = (cd.levels || []).find((l) => l.grade === grade && l.level === Number(level));
    } catch (e) { cfg = null; }
    if (!cfg) { view.innerHTML = emptyView('🧩', '关卡不见了', '这个关卡暂时打不开，回到数学首页再试～', '#/math'); return; }

    try { data = await Data.mathExercises(grade); } catch (e) { data = null; }

    let pool = [];
    (cfg.topics || []).forEach((tp) => {
      const arr = (data && data.topics && data.topics[tp]) || [];
      pool = pool.concat(arr);
    });
    if (cfg.types && cfg.types.length) pool = pool.filter((q) => cfg.types.indexOf(q.type) !== -1);
    if (!pool.length) { view.innerHTML = emptyView('📭', '暂时没有题目', '这一关还没有题目，换个关卡吧～', '#/math'); return; }

    const session = new MathSession();
    session.mode = 'challenge';
    session.grade = grade;
    session.topic = (cfg.topics || []).join('/');
    session.levelId = cfg.id;
    session.levelNum = cfg.level;
    session.levelRule = cfg.starRule;
    session.meta = cfg.title;
    session.queue = buildQueue(pool, { shuffle: true, maxScorable: cfg.count });
    activeSession = session;
    renderQuestion();
  }

  /* ============================ 错题重练（从错题本组卷） ============================ */
  function startWrongRedo(view) {
    const list = MathStore.getWrongBook();
    if (!list.length) { location.hash = '#/math/wrong'; return; }
    activeView = view;
    homeMode = 'menu'; homeSel = null;
    clearActiveTimer();
    view.innerHTML = topbar({ title: '📕 错题重练', back: '#/math/wrong' }) +
      '<div class="main mth-page"><div class="mth-qcard"><div class="mth-progress">⏳ 正在准备错题…</div></div></div>' +
      nav('wrong');
    const session = new MathSession();
    session.mode = 'wrong';
    session.grade = 'mixed';
    session.topic = 'wrong';
    session.meta = '错题重练';
    session.queue = buildQueue(list, { shuffle: true });
    activeSession = session;
    renderQuestion();
  }

  /* ============================ 单题渲染 renderQuestion ============================ */
  function renderQuestion() {
    const view = activeView;
    const s = activeSession;
    if (!view || !s) return;
    clearActiveTimer();
    const item = s.current();
    if (!item) { finishSession(); return; }

    const idx = s.qidx;
    const total = s.queue.length;
    let inner = `<div class="mth-qcard">`;
    // 限时计时条（仅 timer 字段存在时渲染）
    if (Number(item.timer) > 0) {
      inner += `<div class="mth-timer" data-timer="${item.timer}"><div class="mth-timer-bar" style="width:100%"></div></div>`;
    }
    inner += `<div class="mth-progress"><span>第 ${idx + 1} / ${total} 题${item.point ? ' · ' + xEsc(item.point) : ''}</span>` +
      `<span class="mth-combo">🔥 连击 ${s.combo}</span></div>`;
    inner += renderItemBody(item);
    inner += `<div id="mthfb"></div></div>`;

    const navActive = s.mode === 'challenge' ? 'challenge' : (s.mode === 'wrong' ? 'wrong' : 'practice');
    view.innerHTML = topbar({ title: s.meta, back: '#/math' }) +
      '<div class="main mth-page">' + inner + '</div>' + nav(navActive);

    // 填空题自动聚焦输入框（仅视觉聚焦，不自动发声，TTS 红线安全）
    if (item.type === 'fill') {
      const inp = document.getElementById('mthfill');
      if (inp) {
        try { inp.focus(); } catch (e) {}
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); submitFill(); }
        });
      }
    }
    // 启动限时计时（若有）
    if (Number(item.timer) > 0) startTimer(item);
  }

  /** 根据题目类型生成题干 + 作答区（不含反馈区）。 */
  function renderItemBody(item) {
    switch (item.type) {
      case 'choose': return bodyChoose(item);
      case 'fill': return bodyFill(item);
      case 'match': return bodyMatch(item);
      default: return `<div class="mth-q">${xEsc(item.question || '')}</div>`;
    }
  }

  function bodyChoose(item) {
    let h = `<div class="mth-q">${xEsc(item.question)}</div>`;
    // 图形 figure（内联 SVG，可信本地数据原样注入）
    if (item.figure) h += `<div class="mth-figure">${item.figure}</div>`;
    // 🔊 读题（点击手势内同步 TTS）
    h += `<div class="mth-play-row"><button class="mth-play" data-act="mth-play" data-text="${xEsc(item.question)}">🔊 读题</button></div>`;
    h += `<div class="mth-opts">` +
      item.options.map((o, i) => `<button class="mth-opt" data-act="mth-opt" data-i="${i}">${xEsc(o)}</button>`).join('') +
      `</div>`;
    return h;
  }

  function bodyFill(item) {
    let h = `<div class="mth-q">${xEsc(item.question)}</div>`;
    if (item.figure) h += `<div class="mth-figure">${item.figure}</div>`;
    h += `<div class="mth-play-row"><button class="mth-play" data-act="mth-play" data-text="${xEsc(item.question)}">🔊 读题</button></div>`;
    h += `<input class="mth-fill-input" id="mthfill" type="text" inputmode="text" placeholder="输入答案…" autocomplete="off" />`;
    h += `<div class="mth-actions"><button class="btn orange" data-act="mth-submit">提交</button></div>`;
    return h;
  }

  function bodyMatch(item) {
    const pairs = item.pairs || [];
    const rightOrder = shuffle(pairs.map((_, i) => i)); // 右侧打乱，但保留原始索引 data-i
    let h = `<div class="mth-q">${xEsc(item.question || '把左右两边连起来')}</div>`;
    h += `<div class="mth-play-row"><button class="mth-play" data-act="mth-play" data-text="${xEsc(item.question || '连线题')}">🔊 读题</button></div>`;
    h += `<div class="mth-match">`;
    h += `<div class="mth-match-col">` + pairs.map((p, i) => `
      <div class="mth-match-item" data-act="mth-match" data-side="left" data-i="${i}">
        ${p.leftEmoji ? `<span class="mth-match-emoji">${p.leftEmoji}</span>` : ''}
        <span class="mth-match-num">${i + 1}</span>
        <span>${xEsc(p.left)}</span>
      </div>`).join('') + `</div>`;
    h += `<div class="mth-match-col">` + rightOrder.map((oi) => {
      const p = pairs[oi];
      return `<div class="mth-match-item" data-act="mth-match" data-side="right" data-i="${oi}"><span>${xEsc(p.right)}</span></div>`;
    }).join('') + `</div>`;
    h += `</div>`;
    return h;
  }

  /* ============================ 判分 / 反馈 ============================ */
  /** 单题（choose）点击选项。 */
  function onOpt(t) {
    const s = activeSession;
    if (!s) return;
    const item = s.current();
    if (!item || item._state.answered) return;
    clearActiveTimer();
    const i = +t.dataset.i;
    const correct = (i === item.answer);
    item._state.answered = true;
    item._state.correct = correct;
    item._state.userAnswer = i;
    s.event(correct, item);
    showSingleFeedback(item, i, correct);
  }

  function showSingleFeedback(item, i, correct) {
    const fb = document.getElementById('mthfb');
    const opts = Array.from(document.querySelectorAll('#view .mth-opt[data-act="mth-opt"]'));
    opts.forEach((el) => {
      const oi = +el.dataset.i;
      el.disabled = true;
      if (oi === item.answer) el.classList.add('correct');
      else if (!correct && oi === i) el.classList.add('wrong');
    });
    let html = correct
      ? `<div class="quiz-fb ok">✅ 答对啦！</div>`
      : `<div class="quiz-fb no">💡 正确答案：${xEsc(item.options[item.answer])}</div>`;
    if (item.explain) html += `<div class="mth-explain">${xEsc(item.explain)}</div>`;
    html += nextBtnHTML();
    if (fb) fb.innerHTML = html;
  }

  /** 超时反馈（纯视觉，不调用 TTS）。 */
  function showTimeoutFeedback(item) {
    const fb = document.getElementById('mthfb');
    const opts = Array.from(document.querySelectorAll('#view .mth-opt[data-act="mth-opt"]'));
    if (opts.length) {
      opts.forEach((el) => {
        el.disabled = true;
        if (+el.dataset.i === item.answer) el.classList.add('correct');
      });
    }
    const inp = document.getElementById('mthfill');
    if (inp) inp.disabled = true;
    let ans = (item.options && item.options[item.answer] != null) ? item.options[item.answer]
      : (typeof item.answer !== 'undefined' ? item.answer
        : (item.accept && item.accept[0] ? item.accept[0] : ''));
    let html = `<div class="quiz-fb no">⏰ 时间到！正确答案：${xEsc(ans)}</div>`;
    if (item.explain) html += `<div class="mth-explain">${xEsc(item.explain)}</div>`;
    html += nextBtnHTML();
    if (fb) fb.innerHTML = html;
  }

  /** 填空题提交。 */
  function submitFill() {
    const s = activeSession;
    if (!s) return;
    const item = s.current();
    if (!item || item._state.answered) return;
    clearActiveTimer();
    const inp = document.getElementById('mthfill');
    const val = inp ? inp.value : '';
    const ok = (item.accept || [item.answer]).some((a) => norm(val) === norm(a));
    item._state.answered = true;
    item._state.correct = ok;
    item._state.userAnswer = val;
    s.event(ok, item);
    const fb = document.getElementById('mthfb');
    if (inp) inp.disabled = true;
    const correctAns = (item.accept && item.accept[0]) ? item.accept[0] : item.answer;
    let html = ok
      ? `<div class="quiz-fb ok">✅ 答对啦！</div>`
      : `<div class="quiz-fb no">💡 正确答案：${xEsc(correctAns)}</div>`;
    if (item.explain) html += `<div class="mth-explain">${xEsc(item.explain)}</div>`;
    html += nextBtnHTML();
    if (fb) fb.innerHTML = html;
  }

  /** 连线题：左列选词 + 右列选义。 */
  function onMatch(t) {
    const s = activeSession;
    if (!s) return;
    const item = s.current();
    const st = item._state;
    const side = t.dataset.side;
    const i = +t.dataset.i;
    if (side === 'left') {
      if (st.pairs[i].done) return;
      st.selLeft = i;
      document.querySelectorAll('#view .mth-match-col .mth-match-item').forEach((el) => el.classList.remove('sel'));
      t.classList.add('sel');
      return;
    }
    // side === 'right'
    if (st.selLeft == null) { if (window.toast) toast('先点左边的算式'); return; }
    const li = st.selLeft;
    if (st.pairs[li].done) return;
    const leftEl = document.querySelector(`#view .mth-match-col [data-side="left"][data-i="${li}"]`);
    const rightEl = t;
    if (i === li) {
      st.pairs[li].done = true;
      if (leftEl) { leftEl.classList.add('matched'); leftEl.classList.remove('sel'); }
      rightEl.classList.add('matched');
      st.selLeft = null;
      if (st.pairs.every((p) => p.done)) completeMatch(item);
    } else {
      st.wrong += 1;
      s.combo = 0;
      if (leftEl) leftEl.classList.add('wrong');
      rightEl.classList.add('wrong');
      setTimeout(() => {
        if (leftEl) leftEl.classList.remove('wrong');
        if (rightEl) rightEl.classList.remove('wrong');
      }, 480);
      st.selLeft = null;
      if (leftEl) leftEl.classList.remove('sel');
    }
  }

  function completeMatch(item) {
    const st = item._state;
    const ok = (st.wrong === 0);
    activeSession.event(ok, item);
    const fb = document.getElementById('mthfb');
    let html = ok
      ? `<div class="quiz-fb ok">✅ 全部连对啦！</div>`
      : `<div class="quiz-fb no">💡 有连错的地方，再看看：${xEsc(item.explain || '')}</div>`;
    if (item.explain && ok) html += `<div class="mth-explain">${xEsc(item.explain)}</div>`;
    html += nextBtnHTML();
    if (fb) fb.innerHTML = html;
  }

  /* ============================ 进度推进 / 结算 ============================ */
  function onNext() {
    const s = activeSession;
    if (!s) return;
    clearActiveTimer();
    s.qidx += 1;
    if (s.qidx < s.queue.length) renderQuestion();
    else finishSession();
  }

  function finishSession() {
    const s = activeSession;
    clearActiveTimer();
    if (!s) { location.hash = '#/math/result'; return; }
    const total = s.totalScorable();
    const correct = s.correct;
    const acc = total ? correct / total : 0;
    const timeMs = Date.now() - s.startTime;
    let stars;
    if (s.mode === 'practice') {
      MathStore.recordSession(s.grade, s.topic, correct, total);
    } else if (s.mode === 'challenge') {
      stars = s.computeStars(acc, s.maxCombo, s.levelRule);
      MathStore.setStars(s.levelId, stars);
      MathStore.unlock(s.levelId);
    }
    lastResult = {
      mode: s.mode,
      grade: s.grade,
      topic: s.topic,
      levelId: s.levelId,
      levelNum: s.levelNum,
      correct,
      total,
      acc,
      maxCombo: s.maxCombo,
      timeMs,
      stars: (s.mode === 'challenge') ? stars : undefined,
      wrong: s.wrongItems.map(snapshot),
    };
    activeSession = null;
    location.hash = '#/math/result';
  }

  /* ============================ 结果页 renderResult ============================ */
  async function renderResult(view) {
    activeView = view;
    clearActiveTimer();
    const r = lastResult;
    if (!r) {
      view.innerHTML = emptyView('📊', '还没有成绩', '先去做几道题吧～', '#/math');
      return;
    }
    const title = r.mode === 'challenge' ? '🏆 闯关结果' : (r.mode === 'wrong' ? '📕 错题重练结果' : '📊 练习结果');
    const starHTML = r.mode === 'challenge'
      ? `<div class="mth-result-stars">${'⭐'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</div>`
      : '';
    const secs = Math.round((r.timeMs || 0) / 1000);
    let html = topbar({ title, back: '#/math' }) +
      `<div class="main mth-page"><div class="mth-result"><div class="mth-result-card">
        <div class="mth-result-title">${title}</div>
        ${starHTML}
        <div class="mth-result-score">${r.correct}<small> / ${r.total}</small></div>
        <div class="mth-result-row">正确率 ${Math.round(r.acc * 100)}%</div>
        <div class="mth-result-row">🔥 最高连击 ${r.maxCombo}</div>
        <div class="mth-result-row">⏱️ 用时 ${secs} 秒</div>
        <div class="mth-result-row">❌ 错题 ${r.wrong ? r.wrong.length : 0} 道</div>
        <div class="mth-result-actions">
          <button class="btn orange" data-act="mth-again">再来一组</button>
          <button class="btn ghost" data-act="mth-result-wrong">看错题</button>
          <button class="btn ghost" data-act="mth-home">回数学首页</button>
        </div>
      </div></div></div>` + nav('home');
    view.innerHTML = html;
  }

  /* ============================ 错题本 renderWrong ============================ */
  async function renderWrong(view) {
    activeView = view;
    clearActiveTimer();
    const list = MathStore.getWrongBook();
    let html = topbar({ title: '📕 错题本', back: '#/math' }) + '<div class="main mth-page">';
    if (!list.length) {
      html += `<div class="mth-empty"><div class="mth-empty-ic">📕</div>` +
        `<div class="h-title">还没有错题</div><div class="muted">做错的题会自动出现在这里，多做几道吧～</div>` +
        `<button class="btn ghost" data-act="mth-home" style="margin-top:16px">← 回数学首页</button></div></div>` + nav('wrong');
      view.innerHTML = html;
      return;
    }
    html += `<div class="mth-pick-title">📕 错题本 <span class="mth-wrong-times">${list.length}</span></div>`;
    html += `<div class="mth-actions" style="margin-bottom:12px">
      <button class="btn orange" data-act="mth-wrong-redo-all">🔄 重练全部错题</button>
      <button class="btn ghost" data-act="mth-wrong-clear">🧹 清空错题本</button>
    </div>`;
    html += `<div class="mth-wrong-list">` + list.map((w) => {
      let ans = '';
      if (w.type === 'fill') ans = (w.accept && w.accept[0]) ? w.accept[0] : w.answer;
      else if (w.type === 'choose') ans = (w.options && w.options[w.answer]) || '';
      else if (w.type === 'match') ans = (w.pairs || []).map((p) => p.left + '=' + p.right).join('，');
      return `<div class="mth-wrong-item">
        ${w.figure ? `<div class="mth-figure">${w.figure}</div>` : ''}
        <div class="mth-wrong-q">${xEsc(w.question)}</div>
        <div class="mth-wrong-meta">${gradeLabel(w.grade)}·${topicLabel(w.grade, w.topic)}·${xEsc(w.point || '')}${w.times ? `<span class="mth-wrong-times">错 ${w.times} 次</span>` : ''}</div>
        <div class="mth-wrong-ans">正确答案：${xEsc(ans)}</div>
        ${w.explain ? `<div class="mth-wrong-explain">${xEsc(w.explain)}</div>` : ''}
        <div class="mth-actions"><button class="btn ghost" data-act="mth-wrong-del" data-id="${xEsc(w.id)}">删除</button></div>
      </div>`;
    }).join('') + `</div>`;
    html += '</div>' + nav('wrong');
    view.innerHTML = html;
  }

  /* ============================ 事件分发 onAct ============================ */
  function onAct(act, t, e) {
    try {
      /* —— TTS：仅在点击手势内【同步】调用，绝不包定时器/异步（红线） —— */
      if (act === 'mth-play') {
        if (t.dataset.text) TTS.speak(t.dataset.text);
      }
      /* —— 首页交互 —— */
      else if (act === 'mth-mode') {
        const mode = t.dataset.mode;
        if (mode === 'challenge') { homeMode = 'challenge'; homeSel = null; renderHome(activeView); }
        else if (mode === 'wrong') { location.hash = '#/math/wrong'; }
      }
      else if (act === 'mth-pick-grade') { homeSel = t.dataset.grade; renderHome(activeView); }
      else if (act === 'mth-home-grades') { homeSel = null; renderHome(activeView); }
      else if (act === 'mth-home-menu') { homeMode = 'menu'; homeSel = null; renderHome(activeView); }
      else if (act === 'mth-pick-topic') {
        location.hash = '#/math/practice/' + t.dataset.grade + '/' + t.dataset.topic;
      }
      else if (act === 'mth-start-challenge') {
        location.hash = '#/math/challenge/' + t.dataset.grade + '/' + t.dataset.level;
      }
      else if (act === 'mth-nav-mode') {
        homeMode = (t.dataset.mode === 'challenge') ? 'challenge' : 'menu';
        homeSel = null;
        renderHome(activeView);
      }
      /* —— 作答 —— */
      else if (act === 'mth-opt') { onOpt(t); }
      else if (act === 'mth-submit') { submitFill(); }
      else if (act === 'mth-match') { onMatch(t); }
      else if (act === 'mth-next') { onNext(); }
      /* —— 结果页 —— */
      else if (act === 'mth-again') {
        const r = lastResult;
        if (!r) { location.hash = '#/math'; return; }
        if (r.mode === 'challenge') location.hash = '#/math/challenge/' + r.grade + '/' + r.levelNum;
        else if (r.mode === 'practice') location.hash = '#/math/practice/' + r.grade + '/' + r.topic;
        else location.hash = '#/math/wrong';
      }
      else if (act === 'mth-result-wrong') { location.hash = '#/math/wrong'; }
      else if (act === 'mth-home') { homeMode = 'menu'; homeSel = null; location.hash = '#/math'; }
      else if (act === 'mth-hall') { location.hash = '#/'; }
      /* —— 错题本 —— */
      else if (act === 'mth-wrong-del') { MathStore.removeWrong(t.dataset.id); renderWrong(activeView); }
      else if (act === 'mth-wrong-clear') { MathStore.clearWrong(); renderWrong(activeView); }
      else if (act === 'mth-wrong-redo-all') { startWrongRedo(activeView); }
    } catch (err) {
      console.warn('MathMod.onAct error:', err);
    }
  }

  /* ============================ 数学底部导航（独立 6 项，不改动全局 bottomnav） ============================ */
  const NAV = [
    { id: 'home', ic: '🔢', label: '数学', act: 'nav', hash: '#/math' },
    { id: 'practice', ic: '✏️', label: '练习', act: 'mth-nav-mode', mode: 'practice' },
    { id: 'challenge', ic: '🏆', label: '闯关', act: 'mth-nav-mode', mode: 'challenge' },
    { id: 'wrong', ic: '📕', label: '错题', act: 'nav', hash: '#/math/wrong' },
    { id: 'en', ic: '🔤', label: '英语', act: 'nav', hash: '#/en' },
    { id: 'hall', ic: '🏠', label: '大厅', act: 'nav', hash: '#/' },
  ];
  function nav(active) {
    return `<nav class="mth-nav">` + NAV.map((n) =>
      `<button data-act="${n.act}"${n.hash ? ` data-hash="${n.hash}"` : ''}${n.mode ? ` data-mode="${n.mode}"` : ''} class="${n.id === active ? 'active' : ''}">` +
      `<span class="ic">${n.ic}</span><span>${n.label}</span></button>`).join('') + `</nav>`;
  }

  /* ============================ 对外暴露 ============================ */
  window.MathMod = {
    renderHome,
    renderPractice,
    renderChallenge,
    renderResult,
    renderWrong,
    onAct,
    nav,
    NAV,
    clearAll: () => MathStore.clearAll(),
  };
})();
