/* ============ 语文学科模块 · 全部逻辑 ============
 * 全局对象：ChiMod（renderHome / renderTopic / renderPractice / renderChallenge / renderResult / renderWrong / renderMe / onAct / nav / clearAll）
 * 内部：ChiSession（练习/闯关/错题重练 统一会话引擎）、ChiStore（3 个独立 localStorage 命名空间）
 *
 * 契约与红线（与 MathMod 镜像，仅前缀 ch / 全局名 ChiMod，绝不用 Chinese / Ch）：
 *  1) 模块挂载 window.ChiMod，供 app.js 路由分发（ch-* 统一转发，范式同 mth-/ex-/game-/path-）。
 *  2) TTS.speak 仅在「🔊 读题（ch-play）」点击手势内【同步】调用，
 *     绝不包 setTimeout / async / Promise 移出手势（TTS 红线）。
 *  3) timer 超时只做【纯视觉】反馈 + clearInterval，绝不调用 TTS（独立红线，语文题目前无 timer 字段）。
 *  4) 复用现有 topbar / toast / Data / TTS，零破坏现有模块（英语/数学）。
 *  5) 题型 type：choose（选择）/ fill（填空/组词/成语/补全）/ match（拼音归类连线）/ read（阅读短文+小题）/ stroke（笔顺动画+书写）。
 *     新增字段 audio（TTS 文本）/ stroke（笔顺 SVG 数据）/ passage+questions（阅读小题）。
 *  6) 取不到题 -> 渲染「📭 暂时没有题目」降级卡片。
 *  7) 持久化命名空间：wrongbook_ch / ch_progress / ch_challenge（互不干扰英语/数学）。
 */
(function () {
  'use strict';

  /* ----------------------------- 基础工具 ----------------------------- */
  /** HTML 转义，避免题目/选项里的 & < > " ' 破坏结构（figure/笔顺 SVG 按可信本地数据原样注入，不转义）。 */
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
  /** 判分归一化：去首尾空格 + 转小写（fill/stroke 题忽略大小写与首尾空格）。 */
  function norm(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
  /** 主读题播报文本：优先 item.audio（往往是干净的拼音/汉字），否则题干。 */
  function playTextOf(item) { return item.audio || item.question || ''; }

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
  // 语文知识点（与生成脚本一致）：拼音 / 识字 / 词语 / 古诗文 / 阅读。
  const CH_TOPICS = {
    pinyin: { label: '拼音', ic: '🔤' },
    shizi: { label: '识字', ic: '✏️' },
    ciyu: { label: '词语', ic: '📝' },
    gushi: { label: '古诗文', ic: '📜' },
    yuedu: { label: '阅读', ic: '📖' },
  };
  const TOPIC_ORDER = ['pinyin', 'shizi', 'ciyu', 'gushi', 'yuedu'];
  function gradeLabel(g) { const x = GRADES.find((o) => o.id === g); return x ? x.label : g; }
  function topicLabel(g, t) {
    const x = CH_TOPICS[t];
    return x ? x.label : t;
  }
  /** 底部导航高亮：练习/闯关/错题重练时，若当前知识点在导航项里则高亮，否则不高亮。 */
  function navActiveForTopic(topic) {
    return (CH_TOPICS[topic] && topic) || '';
  }

  /* ----------------------------- 持久化 ChiStore（3 个独立命名空间） ----------------------------- */
  const ChiStore = {
    KEY_WRONG: 'wrongbook_ch',     // 错题本
    KEY_PROGRESS: 'ch_progress',    // 练习进度统计
    KEY_CHALLENGE: 'ch_challenge',  // 闯关星级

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
    /** 重置语文全部数据（供「清空我的进度」/ 全局 reset 调用）。 */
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
    if (item.passage) base.passage = item.passage;
    if (item.questions) base.questions = item.questions;
    if (item.stroke) base.stroke = item.stroke;
    return base;
  }

  /* ----------------------------- 题型可计分数量 ----------------------------- */
  function scorableOf(item) { return 1; }

  /* ----------------------------- 运行时题目状态初始化 ----------------------------- */
  function initState(item) {
    if (item.type === 'match') {
      return { wrong: 0, selLeft: null, pairs: (item.pairs || []).map(() => ({ done: false })) };
    }
    if (item.type === 'read') {
      return { answered: false, correct: false, rqAns: {}, rqCorrect: {} };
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
   * @param {Array} rawItems 原始题目（来自 Data.chExercises / 错题本）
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

  /* ----------------------------- 会话引擎 ChiSession ----------------------------- */
  class ChiSession {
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
        if (ChiStore.getWrongBook().some((w) => w.id === item.id)) ChiStore.removeWrong(item.id);
      } else {
        this.combo = 0;
        if (!this.wrongItems.some((w) => w.id === item.id)) this.wrongItems.push(item);
        ChiStore.addWrong(snapshot(item));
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
  let activeTimerId = null;    // 限时计时器（仅 setInterval 更新宽度；超时反馈纯视觉，不调 TTS）

  /* ============================ 通用渲染片段 ============================ */
  /** 限时计时器：每 100ms 更新进度条宽度；超时 clearInterval + 自动判错（纯视觉，不调用 TTS）。语文题目前无 timer 字段，故基本为防御性实现。 */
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
      const bar = document.querySelector('#view .ch-timer-bar');
      const wrap = document.querySelector('#view .ch-timer');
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
    return topbar({ title: '', back: backHash || '#/ch', cls: 'ch' }) +
      `<div class="main ch-page"><div class="ch-empty"><div class="ch-empty-ic">${ic}</div>` +
      `<div class="h-title">${xEsc(title)}</div>` +
      (sub ? `<div class="muted">${xEsc(sub)}</div>` : '') + `</div></div>` + nav('');
  }

  /** 下一题 / 看结果 按钮（依是否最后一题切换文案与颜色）。 */
  function nextBtnHTML() {
    const last = activeSession && activeSession.isLast();
    return `<button class="btn ${last ? 'green' : 'orange'}" data-act="ch-next">${last ? '看结果 🎉' : '下一题 →'}</button>`;
  }

  /* ============================ 首页 renderHome ============================ */
  async function renderHome(view) {
    activeView = view;
    activeSession = null;
    clearActiveTimer();
    if (homeMode === 'challenge') {
      view.innerHTML = topbar({ title: '📚 语文', back: '#/ch', cls: 'ch' }) +
        '<div class="main ch-page">' +
        `<div class="ch-pick-title"><button class="ch-chip" data-act="ch-home-menu">‹ 返回</button></div>` +
        `<div class="ch-pick-title">🏆 闯关模式</div>` +
        `<div id="ch-challenge-list" class="ch-level-grid"></div>` +
        '</div>' + nav('');
      await renderChallengeList(view);
      return;
    }

    const wrongN = ChiStore.wrongCount();
    let html = topbar({ title: '📚 语文', cls: 'ch' }) + '<div class="main ch-page">';
    html += `<div class="ch-hero"><div class="hello">📚 语文乐园</div>` +
      `<div class="sub">拼音·识字·词语·古诗文·阅读，听发音、练笔顺，错题自动收藏！</div></div>`;
    html += `<div class="ch-mode-grid">
      <div class="ch-mode" data-act="ch-mode" data-mode="challenge">
        <div class="ch-mode-ic">🏆</div>
        <div class="ch-mode-body"><div class="ch-mode-title">闯关模式</div><div class="ch-mode-meta">27 关 · 小学到初中</div></div>
      </div>
      <div class="ch-mode" data-act="ch-mode" data-mode="wrong">
        <div class="ch-mode-ic">📕</div>
        <div class="ch-mode-body"><div class="ch-mode-title">错题本${wrongN ? ' (' + wrongN + ')' : ''}</div><div class="ch-mode-meta">${wrongN ? wrongN + ' 道待巩固' : '还没有错题'}</div></div>
      </div>
    </div>`;

    if (!homeSel) {
      html += `<div class="ch-pick-title">选择年级</div>`;
      html += `<div class="ch-chip-wrap">` +
        GRADES.map((g) => `<button class="ch-chip grade" data-act="ch-pick-grade" data-grade="${g.id}">${g.label}</button>`).join('') +
        `</div>`;
    } else {
      html += `<div class="ch-pick-title"><button class="ch-chip" data-act="ch-home-grades">‹ 全部年级</button></div>`;
      html += `<div class="ch-pick-title">${gradeLabel(homeSel)} · 选择知识点</div>`;
      let topics = [];
      try {
        const d = await Data.chExercises(homeSel);
        topics = Object.keys((d && d.topics) || {});
      } catch (e) { topics = []; }
      topics = TOPIC_ORDER.filter((tp) => topics.indexOf(tp) >= 0);
      html += `<div class="ch-chip-wrap">` +
        topics.map((tp) => `<button class="ch-chip" data-act="ch-pick-topic" data-grade="${homeSel}" data-topic="${tp}">${CH_TOPICS[tp].ic} ${CH_TOPICS[tp].label}</button>`).join('') +
        `</div>`;
      if (!topics.length) {
        html += `<div class="muted">这个年级暂时没有题目，换一个年级试试～</div>`;
      }
    }
    html += '</div>' + nav('home');
    view.innerHTML = html;
  }

  /** 首页「闯关模式」关卡列表（异步拉取 challenge 配置）。 */
  async function renderChallengeList(view) {
    const el = document.getElementById('ch-challenge-list');
    if (!el) return;
    el.innerHTML = '加载中…';
    let levels = [];
    try {
      const d = await Data.chChallenge();
      levels = (d && d.levels) || [];
    } catch (e) { levels = []; }
    if (!levels.length) { el.innerHTML = `<div class="ch-empty">📭 暂时没有关卡</div>`; return; }

    const bands = [
      ['小学', GRADES.filter((g) => g.band === '小学')],
      ['初中', GRADES.filter((g) => g.band === '初中')],
    ];
    let out = '';
    for (const [band, gs] of bands) {
      out += `<div class="ch-grade-group">${band}</div>`;
      for (const g of gs) {
        for (const l of levels.filter((x) => x.grade === g.id)) {
          const stars = ChiStore.getStars(l.id);
          const starStr = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
          out += `<div class="ch-level" data-act="ch-start-challenge" data-grade="${l.grade}" data-level="${l.level}">
            <div class="ch-level-ic">${g.band === '小学' ? '📚' : '🏫'}</div>
            <div class="ch-level-body">
              <div class="ch-level-title">${xEsc(l.title)}</div>
              <div class="ch-level-meta">${l.count} 题</div>
              <div class="ch-level-stars">${starStr}</div>
            </div>
          </div>`;
        }
      }
    }
    el.innerHTML = out;
  }

  /* ============================ 知识点页 renderTopic（底部导航 拼音/识字/词语/古诗 进入） ============================ */
  async function renderTopic(view, t) {
    activeView = view;
    homeMode = 'menu'; homeSel = null;
    clearActiveTimer();
    const meta = CH_TOPICS[t] ? CH_TOPICS[t].label : '语文';
    let html = topbar({ title: '📚 语文 · ' + meta, back: '#/ch', cls: 'ch' }) + '<div class="main ch-page">';
    html += `<div class="ch-pick-title">选择年级</div>`;
    html += `<div class="ch-chip-wrap">` +
      GRADES.map((g) => `<button class="ch-chip grade" data-act="ch-topic-grade" data-grade="${g.id}" data-topic="${t}">${g.label}</button>`).join('') +
      `</div>`;
    html += `<div class="muted" style="margin-top:8px">选好年级，开始「${xEsc(meta)}」练习～</div>`;
    html += '</div>' + nav(navActiveForTopic(t));
    view.innerHTML = html;
  }

  /* ============================ 自由练习 renderPractice ============================ */
  async function renderPractice(view, grade, topic) {
    activeView = view;
    homeMode = 'menu'; homeSel = null;
    clearActiveTimer();
    view.innerHTML = topbar({ title: gradeLabel(grade) + '·' + topicLabel(grade, topic), back: '#/ch', cls: 'ch' }) +
      '<div class="main ch-page"><div class="ch-qcard"><div class="ch-progress">⏳ 正在准备题目…</div></div></div>' +
      nav(navActiveForTopic(topic));

    let data = null;
    try { data = await Data.chExercises(grade); } catch (e) { data = null; }
    const items = (data && data.topics && data.topics[topic]) || [];
    if (!items.length) {
      view.innerHTML = emptyView('📭', '暂时没有题目', '这个知识点在' + gradeLabel(grade) + '还没有题目，换个年级或知识点吧～', '#/ch');
      return;
    }

    const session = new ChiSession();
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
    view.innerHTML = topbar({ title: '🏆 闯关', back: '#/ch', cls: 'ch' }) +
      '<div class="main ch-page"><div class="ch-qcard"><div class="ch-progress">⏳ 正在准备关卡…</div></div></div>' +
      nav('');

    let cfg = null;
    let data = null;
    try {
      const cd = await Data.chChallenge();
      cfg = (cd.levels || []).find((l) => l.grade === grade && l.level === Number(level));
    } catch (e) { cfg = null; }
    if (!cfg) { view.innerHTML = emptyView('🧩', '关卡不见了', '这个关卡暂时打不开，回到语文首页再试～', '#/ch'); return; }

    try { data = await Data.chExercises(grade); } catch (e) { data = null; }

    let pool = [];
    (cfg.topics || []).forEach((tp) => {
      const arr = (data && data.topics && data.topics[tp]) || [];
      pool = pool.concat(arr);
    });
    if (cfg.types && cfg.types.length) pool = pool.filter((q) => cfg.types.indexOf(q.type) !== -1);
    if (!pool.length) { view.innerHTML = emptyView('📭', '暂时没有题目', '这一关还没有题目，换个关卡吧～', '#/ch'); return; }

    const session = new ChiSession();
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
    const list = ChiStore.getWrongBook();
    if (!list.length) { location.hash = '#/ch/wrong'; return; }
    activeView = view;
    homeMode = 'menu'; homeSel = null;
    clearActiveTimer();
    view.innerHTML = topbar({ title: '📕 错题重练', back: '#/ch/wrong', cls: 'ch' }) +
      '<div class="main ch-page"><div class="ch-qcard"><div class="ch-progress">⏳ 正在准备错题…</div></div></div>' +
      nav('me');
    const session = new ChiSession();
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
    let inner = `<div class="ch-qcard">`;
    // 限时计时条（仅 timer 字段存在时渲染；语文题目前无）
    if (Number(item.timer) > 0) {
      inner += `<div class="ch-timer" data-timer="${item.timer}"><div class="ch-timer-bar" style="width:100%"></div></div>`;
    }
    inner += `<div class="ch-progress"><span>第 ${idx + 1} / ${total} 题${item.point ? ' · ' + xEsc(item.point) : ''}</span>` +
      `<span class="ch-combo">🔥 连击 ${s.combo}</span></div>`;
    inner += renderItemBody(item);
    inner += `<div id="chfb"></div></div>`;

    const navActive = (s.mode === 'challenge' || s.mode === 'wrong') ? '' : navActiveForTopic(s.topic);
    view.innerHTML = topbar({ title: s.meta, back: '#/ch', cls: 'ch' }) +
      '<div class="main ch-page">' + inner + '</div>' + nav(navActive);

    // 填空题/笔顺题自动聚焦输入框（仅视觉聚焦，不自动发声，TTS 红线安全）
    if (item.type === 'fill' || item.type === 'stroke') {
      const inp = document.getElementById('chfill');
      if (inp) {
        try { inp.focus(); } catch (e) {}
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); onSubmit(); }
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
      case 'stroke': return bodyStroke(item);
      case 'read': return bodyRead(item);
      default: return `<div class="ch-q">${xEsc(item.question || '')}</div>`;
    }
  }

  function bodyChoose(item) {
    let h = `<div class="ch-q">${xEsc(item.question)}</div>`;
    // 图形 figure（内联 SVG，可信本地数据原样注入）
    if (item.figure) h += `<div class="ch-figure">${item.figure}</div>`;
    // 🔊 读题（点击手势内同步 TTS）
    h += `<div class="ch-play-row"><button class="ch-play" data-act="ch-play" data-text="${xEsc(playTextOf(item))}">🔊 读题</button></div>`;
    h += `<div class="ch-opts">` +
      item.options.map((o, i) => `<button class="ch-opt" data-act="ch-opt" data-i="${i}">${xEsc(o)}</button>`).join('') +
      `</div>`;
    return h;
  }

  function bodyFill(item) {
    let h = `<div class="ch-q">${xEsc(item.question)}</div>`;
    if (item.figure) h += `<div class="ch-figure">${item.figure}</div>`;
    h += `<div class="ch-play-row"><button class="ch-play" data-act="ch-play" data-text="${xEsc(playTextOf(item))}">🔊 读题</button></div>`;
    h += `<input class="ch-fill-input" id="chfill" type="text" inputmode="text" placeholder="输入答案…" autocomplete="off" />`;
    h += `<div class="ch-actions"><button class="btn orange" data-act="ch-submit">提交</button></div>`;
    return h;
  }

  function bodyStroke(item) {
    const st = item.stroke || {};
    const paths = (st.paths || []).map((d) => `<path class="stk" d="${xEsc(d)}" pathLength="1"></path>`).join('');
    let h = `<div class="ch-q">${xEsc(item.question)}</div>`;
    // 🔊 读字 + ▶ 播笔顺（两者均为点击手势内同步操作，不涉 TTS 红线之外逻辑）
    h += `<div class="ch-play-row">` +
      `<button class="ch-play" data-act="ch-play" data-text="${xEsc(item.answer)}">🔊 读一读</button>` +
      `<button class="ch-stroke-play" data-act="ch-stroke-play">▶ 播放笔顺</button></div>`;
    // 初始带 .play 自动播放一次；pathLength="1" 配合 CSS stroke-dasharray:1 形成书写动画
    h += `<div class="ch-stroke play"><svg viewBox="${xEsc(st.viewBox || '0 0 200 200')}">${paths}</svg></div>`;
    h += `<input class="ch-fill-input" id="chfill" type="text" inputmode="text" placeholder="写出这个字…" autocomplete="off" />`;
    h += `<div class="ch-actions"><button class="btn orange" data-act="ch-submit">提交</button></div>`;
    return h;
  }

  function bodyMatch(item) {
    const pairs = item.pairs || [];
    const rightOrder = shuffle(pairs.map((_, i) => i)); // 右侧打乱，但保留原始索引 data-i
    let h = `<div class="ch-q">${xEsc(item.question || '把左右两边连起来')}</div>`;
    h += `<div class="ch-play-row"><button class="ch-play" data-act="ch-play" data-text="${xEsc(playTextOf(item))}">🔊 读题</button></div>`;
    h += `<div class="ch-match">`;
    h += `<div class="ch-match-col">` + pairs.map((p, i) => `
      <div class="ch-match-item" data-act="ch-match" data-side="left" data-i="${i}">
        ${p.leftEmoji ? `<span class="ch-match-emoji">${p.leftEmoji}</span>` : ''}
        ${p.audio ? `<button class="ch-play sm" data-act="ch-play" data-text="${xEsc(p.audio)}">🔊</button>` : ''}
        <span class="ch-match-num">${i + 1}</span>
        <span>${xEsc(p.left)}</span>
      </div>`).join('') + `</div>`;
    h += `<div class="ch-match-col">` + rightOrder.map((oi) => {
      const p = pairs[oi];
      return `<div class="ch-match-item" data-act="ch-match" data-side="right" data-i="${oi}"><span>${xEsc(p.right)}</span></div>`;
    }).join('') + `</div>`;
    h += `</div>`;
    return h;
  }

  function bodyRead(item) {
    const qs = item.questions || [];
    let h = `<div class="ch-q">${xEsc(item.point || '阅读短文')}</div>`;
    h += `<div class="ch-play-row"><button class="ch-play" data-act="ch-play" data-text="${xEsc(item.passage)}">🔊 听短文</button></div>`;
    h += `<div class="ch-passage">${xEsc(item.passage)}</div>`;
    h += qs.map((q, qi) => `
      <div class="ch-rq" data-qi="${qi}">
        <div class="ch-q">${qi + 1}. ${xEsc(q.question)}</div>
        <div class="ch-rq-opts">
          ${q.options.map((o, oi) => `<button class="ch-rq-opt" data-act="ch-rq" data-qi="${qi}" data-oi="${oi}">${xEsc(o)}</button>`).join('')}
        </div>
      </div>`).join('');
    h += `<div class="ch-actions"><button class="btn orange" data-act="ch-submit" disabled>提交</button></div>`;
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
    const fb = document.getElementById('chfb');
    const opts = Array.from(document.querySelectorAll('#view .ch-opt[data-act="ch-opt"]'));
    opts.forEach((el) => {
      const oi = +el.dataset.i;
      el.disabled = true;
      if (oi === item.answer) el.classList.add('correct');
      else if (!correct && oi === i) el.classList.add('wrong');
    });
    let html = correct
      ? `<div class="quiz-fb ok">✅ 答对啦！</div>`
      : `<div class="quiz-fb no">💡 正确答案：${xEsc(item.options[item.answer])}</div>`;
    if (item.explain) html += `<div class="ch-explain">${xEsc(item.explain)}</div>`;
    html += nextBtnHTML();
    if (fb) fb.innerHTML = html;
  }

  /** 超时反馈（纯视觉，不调用 TTS）。 */
  function showTimeoutFeedback(item) {
    const fb = document.getElementById('chfb');
    const opts = Array.from(document.querySelectorAll('#view .ch-opt[data-act="ch-opt"]'));
    if (opts.length) {
      opts.forEach((el) => {
        el.disabled = true;
        if (+el.dataset.i === item.answer) el.classList.add('correct');
      });
    }
    const inp = document.getElementById('chfill');
    if (inp) inp.disabled = true;
    let ans = (item.options && item.options[item.answer] != null) ? item.options[item.answer]
      : (typeof item.answer !== 'undefined' ? item.answer
        : (item.accept && item.accept[0] ? item.accept[0] : ''));
    let html = `<div class="quiz-fb no">⏰ 时间到！正确答案：${xEsc(ans)}</div>`;
    if (item.explain) html += `<div class="ch-explain">${xEsc(item.explain)}</div>`;
    html += nextBtnHTML();
    if (fb) fb.innerHTML = html;
  }

  /** 阅读小题点击选项（逐题即时反馈，全部答完启用「提交」）。 */
  function onRQ(t) {
    const s = activeSession;
    if (!s) return;
    const item = s.current();
    if (!item || item._state.answered) return;
    const qi = +t.dataset.qi;
    const oi = +t.dataset.oi;
    if (item._state.rqAns[qi] != null) return; // 该小题已作答
    const q = (item.questions || [])[qi];
    if (!q) return;
    const correct = (oi === q.answer);
    const group = document.querySelectorAll(`#view .ch-rq[data-qi="${qi}"] .ch-rq-opt`);
    group.forEach((el) => {
      el.disabled = true;
      const o = +el.dataset.oi;
      if (o === q.answer) el.classList.add('correct');
      else if (!correct && o === oi) el.classList.add('wrong');
    });
    item._state.rqAns[qi] = oi;
    item._state.rqCorrect[qi] = correct;
    // 全部小题答完 -> 启用「提交」
    const qs = item.questions || [];
    if (qs.every((_, i) => item._state.rqAns[i] != null)) {
      const b = document.querySelector('#view [data-act="ch-submit"]');
      if (b) b.disabled = false;
    }
  }

  /** 填空题 / 笔顺题 / 阅读题 提交。 */
  function onSubmit() {
    const s = activeSession;
    if (!s) return;
    const item = s.current();
    if (!item || item._state.answered) return;
    clearActiveTimer();

    // —— 阅读题：所有小题均需作答 ——
    if (item.type === 'read') {
      const qs = item.questions || [];
      const allAnswered = qs.every((_, i) => item._state.rqAns[i] != null);
      if (!allAnswered) { if (window.toast) toast('请先做完每一道小题'); return; }
      const allOk = qs.every((_, i) => item._state.rqCorrect[i] === true);
      item._state.answered = true;
      item._state.correct = allOk;
      s.event(allOk, item);
      const correctCount = qs.filter((_, i) => item._state.rqCorrect[i] === true).length;
      let html = allOk
        ? `<div class="quiz-fb ok">✅ 全部答对啦！</div>`
        : `<div class="quiz-fb no">💡 答对 ${correctCount}/${qs.length} 道，再读读短文～</div>`;
      if (item.explain) html += `<div class="ch-explain">${xEsc(item.explain)}</div>`;
      html += nextBtnHTML();
      const fb = document.getElementById('chfb');
      if (fb) fb.innerHTML = html;
      return;
    }

    // —— 填空 / 笔顺 ——
    const inp = document.getElementById('chfill');
    const val = inp ? inp.value : '';
    const ok = (item.accept || [item.answer]).some((a) => norm(val) === norm(a));
    item._state.answered = true;
    item._state.correct = ok;
    item._state.userAnswer = val;
    s.event(ok, item);
    const fb = document.getElementById('chfb');
    if (inp) inp.disabled = true;
    const correctAns = (item.accept && item.accept[0]) ? item.accept[0] : item.answer;
    let html = ok
      ? `<div class="quiz-fb ok">✅ 答对啦！</div>`
      : `<div class="quiz-fb no">💡 正确答案：${xEsc(correctAns)}</div>`;
    if (item.explain) html += `<div class="ch-explain">${xEsc(item.explain)}</div>`;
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
      document.querySelectorAll('#view .ch-match-col .ch-match-item').forEach((el) => el.classList.remove('sel'));
      t.classList.add('sel');
      return;
    }
    // side === 'right'
    if (st.selLeft == null) { if (window.toast) toast('先点左边的词'); return; }
    const li = st.selLeft;
    if (st.pairs[li].done) return;
    const leftEl = document.querySelector(`#view .ch-match-col [data-side="left"][data-i="${li}"]`);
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
    const fb = document.getElementById('chfb');
    let html = ok
      ? `<div class="quiz-fb ok">✅ 全部连对啦！</div>`
      : `<div class="quiz-fb no">💡 有连错的地方，再看看：${xEsc(item.explain || '')}</div>`;
    if (item.explain && ok) html += `<div class="ch-explain">${xEsc(item.explain)}</div>`;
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
    if (!s) { location.hash = '#/ch/result'; return; }
    const total = s.totalScorable();
    const correct = s.correct;
    const acc = total ? correct / total : 0;
    const timeMs = Date.now() - s.startTime;
    let stars;
    if (s.mode === 'practice') {
      ChiStore.recordSession(s.grade, s.topic, correct, total);
    } else if (s.mode === 'challenge') {
      stars = s.computeStars(acc, s.maxCombo, s.levelRule);
      ChiStore.setStars(s.levelId, stars);
      ChiStore.unlock(s.levelId);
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
    location.hash = '#/ch/result';
  }

  /* ============================ 结果页 renderResult ============================ */
  async function renderResult(view) {
    activeView = view;
    clearActiveTimer();
    const r = lastResult;
    if (!r) {
      view.innerHTML = emptyView('📊', '还没有成绩', '先去做几道题吧～', '#/ch');
      return;
    }
    const title = r.mode === 'challenge' ? '🏆 闯关结果' : (r.mode === 'wrong' ? '📕 错题重练结果' : '📊 练习结果');
    const starHTML = r.mode === 'challenge'
      ? `<div class="ch-result-stars">${'⭐'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</div>`
      : '';
    const secs = Math.round((r.timeMs || 0) / 1000);
    let html = topbar({ title, back: '#/ch', cls: 'ch' }) +
      `<div class="main ch-page"><div class="ch-result"><div class="ch-result-card">
        <div class="ch-result-title">${title}</div>
        ${starHTML}
        <div class="ch-result-score">${r.correct}<small> / ${r.total}</small></div>
        <div class="ch-result-row">正确率 ${Math.round(r.acc * 100)}%</div>
        <div class="ch-result-row">🔥 最高连击 ${r.maxCombo}</div>
        <div class="ch-result-row">⏱️ 用时 ${secs} 秒</div>
        <div class="ch-result-row">❌ 错题 ${r.wrong ? r.wrong.length : 0} 道</div>
        <div class="ch-result-actions">
          <button class="btn orange" data-act="ch-again">再来一组</button>
          <button class="btn ghost" data-act="ch-result-wrong">看错题</button>
          <button class="btn ghost" data-act="ch-home">回语文首页</button>
        </div>
      </div></div></div>` + nav('');
    view.innerHTML = html;
  }

  /* ============================ 错题本 renderWrong ============================ */
  async function renderWrong(view) {
    activeView = view;
    clearActiveTimer();
    const list = ChiStore.getWrongBook();
    let html = topbar({ title: '📕 错题本', back: '#/ch', cls: 'ch' }) + '<div class="main ch-page">';
    if (!list.length) {
      html += `<div class="ch-empty"><div class="ch-empty-ic">📕</div>` +
        `<div class="h-title">还没有错题</div><div class="muted">做错的题会自动出现在这里，多做几道吧～</div>` +
        `<button class="btn ghost" data-act="ch-home" style="margin-top:16px">← 回语文首页</button></div></div>` + nav('me');
      view.innerHTML = html;
      return;
    }
    html += `<div class="ch-pick-title">📕 错题本 <span class="ch-wrong-times">${list.length}</span></div>`;
    html += `<div class="ch-actions" style="margin-bottom:12px">
      <button class="btn orange" data-act="ch-wrong-redo-all">🔄 重练全部错题</button>
      <button class="btn ghost" data-act="ch-wrong-clear">🧹 清空错题本</button>
    </div>`;
    html += `<div class="ch-wrong-list">` + list.map((w) => {
      let ans = '';
      if (w.type === 'fill' || w.type === 'stroke') ans = (w.accept && w.accept[0]) ? w.accept[0] : w.answer;
      else if (w.type === 'choose') ans = (w.options && w.options[w.answer]) || '';
      else if (w.type === 'match') ans = (w.pairs || []).map((p) => p.left + '=' + p.right).join('，');
      else if (w.type === 'read') ans = '共 ' + ((w.questions && w.questions.length) || 0) + ' 道小题';
      return `<div class="ch-wrong-item">
        ${w.figure ? `<div class="ch-figure">${w.figure}</div>` : ''}
        <div class="ch-wrong-q">${xEsc(w.question)}</div>
        <div class="ch-wrong-meta">${gradeLabel(w.grade)}·${topicLabel(w.grade, w.topic)}·${xEsc(w.point || '')}${w.times ? `<span class="ch-wrong-times">错 ${w.times} 次</span>` : ''}</div>
        <div class="ch-wrong-ans">正确答案：${xEsc(ans)}</div>
        ${w.explain ? `<div class="ch-wrong-explain">${xEsc(w.explain)}</div>` : ''}
        <div class="ch-actions"><button class="btn ghost" data-act="ch-wrong-del" data-id="${xEsc(w.id)}">删除</button></div>
      </div>`;
    }).join('') + `</div>`;
    html += '</div>' + nav('me');
    view.innerHTML = html;
  }

  /* ============================ 我的 renderMe ============================ */
  async function renderMe(view) {
    activeView = view;
    clearActiveTimer();
    const p = ChiStore.getProgress();
    const starsMap = ChiStore.getChallenge().stars || {};
    const totalStars = Object.keys(starsMap).reduce((a, k) => a + (starsMap[k] || 0), 0);
    const wrongN = ChiStore.wrongCount();
    let html = topbar({ title: '⭐ 我的语文', back: '#/ch', cls: 'ch' }) + '<div class="main ch-page">';
    html += `<div class="ch-hero"><div class="hello">⭐ 我的进步</div><div class="sub">坚持每天练一练，语文越来越棒！</div></div>`;
    html += `<div class="ch-result-card" style="margin-bottom:12px">
      <div class="ch-result-row">📝 练习次数 <b>${p.sessions || 0}</b></div>
      <div class="ch-result-row">✅ 累计答对 <b>${p.correct || 0}</b> / ${p.total || 0}</div>
      <div class="ch-result-row">🏆 闯关星星 <b>${totalStars}</b> ⭐</div>
      <div class="ch-result-row">📕 错题本 <b>${wrongN}</b> 道</div>
    </div>`;
    const bg = p.byGrade || {};
    const rows = GRADES.filter((g) => bg[g.id]).map((g) => {
      const d = bg[g.id];
      const acc = d.total ? Math.round(d.correct / d.total * 100) : 0;
      return `<div class="ch-wrong-item"><div class="ch-wrong-q">${g.label}</div><div class="ch-wrong-meta">练习 ${d.sessions || 0} 次 · 正确率 ${acc}%</div></div>`;
    }).join('');
    if (rows) {
      html += `<div class="ch-pick-title">各年级练习</div>` + rows;
    }
    html += `<div class="ch-actions" style="margin-top:12px"><button class="btn ghost" data-act="ch-clear-all">🧹 清空语文进度</button></div>`;
    html += '</div>' + nav('me');
    view.innerHTML = html;
  }

  /* ============================ 事件分发 onAct ============================ */
  function onAct(act, t, e) {
    try {
      /* —— TTS：仅在点击手势内【同步】调用，绝不包定时器/异步（红线） —— */
      if (act === 'ch-play') {
        if (t.dataset.text) TTS.speak(t.dataset.text);
      }
      /* —— 首页交互 —— */
      else if (act === 'ch-mode') {
        const mode = t.dataset.mode;
        if (mode === 'challenge') { homeMode = 'challenge'; homeSel = null; renderHome(activeView); }
        else if (mode === 'wrong') { location.hash = '#/ch/wrong'; }
      }
      else if (act === 'ch-pick-grade') { homeSel = t.dataset.grade; renderHome(activeView); }
      else if (act === 'ch-home-grades') { homeSel = null; renderHome(activeView); }
      else if (act === 'ch-home-menu') { homeMode = 'menu'; homeSel = null; renderHome(activeView); }
      else if (act === 'ch-pick-topic') {
        location.hash = '#/ch/practice/' + t.dataset.grade + '/' + t.dataset.topic;
      }
      else if (act === 'ch-topic-grade') {
        location.hash = '#/ch/practice/' + t.dataset.grade + '/' + t.dataset.topic;
      }
      else if (act === 'ch-start-challenge') {
        location.hash = '#/ch/challenge/' + t.dataset.grade + '/' + t.dataset.level;
      }
      /* —— 作答 —— */
      else if (act === 'ch-opt') { onOpt(t); }
      else if (act === 'ch-rq') { onRQ(t); }
      else if (act === 'ch-submit') { onSubmit(); }
      else if (act === 'ch-match') { onMatch(t); }
      else if (act === 'ch-stroke-play') {
        // 重播笔顺动画：同步 DOM 操作，绝无 setTimeout/async/Promise
        const wrap = document.querySelector('#view .ch-stroke');
        if (wrap) { wrap.classList.remove('play'); void wrap.offsetWidth; wrap.classList.add('play'); }
      }
      else if (act === 'ch-next') { onNext(); }
      /* —— 结果页 —— */
      else if (act === 'ch-again') {
        const r = lastResult;
        if (!r) { location.hash = '#/ch'; return; }
        if (r.mode === 'challenge') location.hash = '#/ch/challenge/' + r.grade + '/' + r.levelNum;
        else if (r.mode === 'practice') location.hash = '#/ch/practice/' + r.grade + '/' + r.topic;
        else location.hash = '#/ch/wrong';
      }
      else if (act === 'ch-result-wrong') { location.hash = '#/ch/wrong'; }
      else if (act === 'ch-home') { homeMode = 'menu'; homeSel = null; location.hash = '#/ch'; }
      else if (act === 'ch-hall') { location.hash = '#/'; }
      /* —— 错题本 —— */
      else if (act === 'ch-wrong-del') { ChiStore.removeWrong(t.dataset.id); renderWrong(activeView); }
      else if (act === 'ch-wrong-clear') { ChiStore.clearWrong(); renderWrong(activeView); }
      else if (act === 'ch-wrong-redo-all') { startWrongRedo(activeView); }
      /* —— 我的 —— */
      else if (act === 'ch-clear-all') {
        if (confirm('确定清空语文的学习进度吗？错题、闯关星星都会清空哦～')) {
          ChiStore.clearAll();
          renderMe(activeView);
        }
      }
    } catch (err) {
      console.warn('ChiMod.onAct error:', err);
    }
  }

  /* ============================ 语文底部导航（独立 8 项，不改动全局 bottomnav） ============================ */
  const NAV = [
    { id: 'home', ic: '📚', label: '语文', act: 'nav', hash: '#/ch' },
    { id: 'pinyin', ic: '🔤', label: '拼音', act: 'nav', hash: '#/ch/pinyin' },
    { id: 'shizi', ic: '✏️', label: '识字', act: 'nav', hash: '#/ch/shizi' },
    { id: 'ciyu', ic: '📝', label: '词语', act: 'nav', hash: '#/ch/ciyu' },
    { id: 'gushi', ic: '📜', label: '古诗', act: 'nav', hash: '#/ch/gushi' },
    { id: 'me', ic: '⭐', label: '我的', act: 'nav', hash: '#/ch/me' },
    { id: 'hall', ic: '🏠', label: '大厅', act: 'nav', hash: '#/' },
    { id: 'math', ic: '🔢', label: '数学', act: 'nav', hash: '#/math' },
  ];
  function nav(active) {
    return `<nav class="ch-nav">` + NAV.map((n) =>
      `<button data-act="${n.act}"${n.hash ? ` data-hash="${n.hash}"` : ''}${n.mode ? ` data-mode="${n.mode}"` : ''} class="${n.id === active ? 'active' : ''}">` +
      `<span class="ic">${n.ic}</span><span>${n.label}</span></button>`).join('') + `</nav>`;
  }

  /* ============================ 对外暴露 ============================ */
  window.ChiMod = {
    renderHome,
    renderTopic,
    renderPractice,
    renderChallenge,
    renderResult,
    renderWrong,
    renderMe,
    onAct,
    nav,
    NAV,
    clearAll: () => ChiStore.clearAll(),
  };
})();
