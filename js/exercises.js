/* ============ 英语练习题模块 · 全部逻辑 ============
 * 全局对象：Exercises（renderHome / renderPractice / renderChallenge / renderResult / renderWrong / onAct）
 * 内部：Session（练习/闯关/错题重练 统一会话引擎）、ExStore（3 个独立 localStorage 命名空间）
 *
 * 契约与红线：
 *  1) 模块挂载 window.Exercises，供 app.js 路由分发（ex-* 统一转发，范式同 game-/path-）。
 *  2) TTS.speak 仅在「🔊 听一听 / 再听」按钮（点击手势）内【同步】调用，
 *     绝不包 setTimeout / async / Promise 移出手势（TTS 红线）。
 *  3) 复用现有 topbar / bottomnav / toast / Data / TTS，零破坏现有模块。
 *  4) 题型 type：choose / listen（共用 options[]+answer 索引）/ fill（answer+accept[]，判分忽略大小写与首尾空格）/
 *     match（pairs[] 内隐映射）/ reading（passage + questions[]）。
 *  5) 取不到题 → 渲染「📭 暂时没有题目」降级卡片。
 *  6) 持久化命名空间：wrongbook_exercises / ex_progress / ex_challenge（与现有 ek_progress_v1 / engame_* 互不干扰）。
 */
(function () {
  'use strict';

  /* ----------------------------- 基础工具 ----------------------------- */
  /** HTML 转义，避免题目/选项里的 & < > " ' 破坏结构。 */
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
  const TOPICS = [
    { id: 'vocab', label: '词汇', ic: '📘' },
    { id: 'grammar', label: '语法', ic: '📐' },
    { id: 'listening', label: '听力', ic: '🎧' },
    { id: 'reading', label: '阅读', ic: '📖' },
  ];
  function gradeLabel(g) { const x = GRADES.find((o) => o.id === g); return x ? x.label : g; }
  function topicLabel(t) { const x = TOPICS.find((o) => o.id === t); return x ? x.label : t; }

  /* ----------------------------- 持久化 ExStore（3 个独立命名空间） ----------------------------- */
  const ExStore = {
    KEY_WRONG: 'wrongbook_exercises',   // 错题本
    KEY_PROGRESS: 'ex_progress',         // 练习进度统计
    KEY_CHALLENGE: 'ex_challenge',       // 闯关星级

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
    getWrongBook() { return this._read(this.KEY_WRONG, []); },
    wrongCount() { return this.getWrongBook().length; },
    /** 加入错题；同一 id 只保留一条，并记录累计答错次数 times。 */
    addWrong(item) {
      const list = this.getWrongBook();
      const found = list.find((w) => w.id === item.id);
      if (found) found.times = (found.times || 1) + 1;
      else list.push(item);
      this._write(this.KEY_WRONG, list);
      return list;
    },
    removeWrong(id) {
      const list = this.getWrongBook().filter((w) => w.id !== id);
      this._write(this.KEY_WRONG, list);
      return list;
    },
    clearWrong() { this._write(this.KEY_WRONG, []); },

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
  };

  /* ----------------------------- 题目 -> 可入库错题快照 ----------------------------- */
  /** 从题目对象萃取「错题本 / 结果页」所需字段（剔除运行时 _state）。 */
  function snapshot(item) {
    const base = {
      id: item.id, type: item.type, grade: item.grade, topic: item.topic,
      point: item.point, question: item.question, explain: item.explain, audio: item.audio,
    };
    if (item.options) base.options = item.options;
    if (typeof item.answer !== 'undefined') base.answer = item.answer;
    if (item.accept) base.accept = item.accept;
    if (item.pairs) base.pairs = item.pairs;
    if (item.passage) base.passage = item.passage;
    if (item.questions) base.questions = item.questions;
    return base;
  }

  /* ----------------------------- 题型可计分数量 ----------------------------- */
  function scorableOf(item) {
    return item.type === 'reading' ? (item.questions ? item.questions.length : 0) : 1;
  }

  /* ----------------------------- 运行时题目状态初始化 ----------------------------- */
  function initState(item) {
    if (item.type === 'reading') {
      return { subs: (item.questions || []).map(() => ({ answered: false, correct: false })), done: false };
    }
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
   * @param {Array} rawItems 原始题目（来自 Data.exercises / 错题本）
   * @param {Object} [opts] { shuffle:boolean, maxScorable:number }
   *   maxScorable：累计可计分题数达到即停止（用于闯关 count 软上限；reading 一篇含多小题）。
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

  /* ----------------------------- 会话引擎 Session ----------------------------- */
  class Session {
    constructor() {
      this.queue = [];
      this.qidx = 0;
      this.correct = 0;       // 已答对的可计分小题数
      this.combo = 0;         // 当前连对
      this.maxCombo = 0;      // 最高连对
      this.wrongItems = [];   // 本次答错题目（去重，按 id）
      this.startTime = Date.now();
      // 元信息
      this.mode = 'practice'; // practice | challenge | wrong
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
     * 记录一次「小题事件」结果（单题 / 阅读小题 / 连线整体）。
     * 正确：记分 + 连对 +1；若该 id 曾在错题本，答对即从错题本移除。
     * 错误：连击清零 + 入错题本（按 id 去重）。
     */
    event(isCorrect, item) {
      if (isCorrect) {
        this.correct += 1;
        this.combo += 1;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        if (ExStore.getWrongBook().some((w) => w.id === item.id)) ExStore.removeWrong(item.id);
      } else {
        this.combo = 0;
        if (!this.wrongItems.some((w) => w.id === item.id)) this.wrongItems.push(item);
        ExStore.addWrong(snapshot(item));
      }
    }
  }

  /* ----------------------------- 模块级状态 ----------------------------- */
  let activeView = null;       // 当前 #view 元素
  let activeSession = null;    // 当前会话
  let lastResult = null;       // 结算数据（供 renderResult 读取）
  let homeMode = 'menu';       // menu | challenge（首页交互状态）
  let homeSel = null;          // 首页已选年级（用于知识点选择）

  /* ============================ 通用渲染片段 ============================ */
  /** 降级空态（整页）。 */
  function emptyView(ic, title, backHash) {
    return topbar({ title: '', back: backHash || '#/exercises' }) +
      '<div class="main ex-page">' + emptyInner(ic, title) + '</div>' + bottomnav('exercises');
  }
  /** 降级空态（内容块）。 */
  function emptyInner(ic, title, sub) {
    return `<div class="ex-empty"><div class="ex-empty-ic">${ic}</div>` +
      `<div class="h-title">${xEsc(title)}</div>` +
      (sub ? `<div class="muted">${xEsc(sub)}</div>` : '') + `</div>`;
  }
  /** 下一题 / 看结果 按钮（依是否最后一题切换文案与颜色）。 */
  function nextBtnHTML() {
    const last = activeSession && activeSession.isLast();
    return `<button class="btn ${last ? 'green' : 'orange'}" data-act="ex-next">${last ? '看结果 🎉' : '下一题 →'}</button>`;
  }

  /* ============================ 首页 renderHome ============================ */
  async function renderHome(view) {
    activeView = view;
    activeSession = null;
    if (homeMode === 'challenge') {
      view.innerHTML = topbar({ title: '📝 英语练习', back: '#/exercises' }) +
        '<div class="main ex-page">' +
        `<div class="ex-pick-title"><button class="ex-chip" data-act="ex-home-menu">‹ 返回</button></div>` +
        `<div class="ex-pick-title">🏆 闯关模式</div>` +
        `<div id="ex-challenge-list" class="ex-level-grid"></div>` +
        '</div>' + bottomnav('exercises');
      await renderChallengeList(view);
      return;
    }

    const wrongN = ExStore.wrongCount();
    let html = topbar({ title: '📝 英语练习' }) + '<div class="main ex-page">';
    html += `<div class="ex-hero"><div class="hello">📝 英语练习</div>` +
      `<div class="sub">选年级、挑知识点，做题听发音，错题自动收藏！</div></div>`;
    html += `<div class="ex-mode-grid">
      <div class="ex-mode" data-act="ex-mode" data-mode="challenge">
        <div class="ex-mode-ic">🏆</div>
        <div class="ex-mode-body"><div class="ex-mode-title">闯关模式</div><div class="ex-mode-meta">27 关 · 小学到初中</div></div>
      </div>
      <div class="ex-mode" data-act="ex-mode" data-mode="wrong">
        <div class="ex-mode-ic">📕</div>
        <div class="ex-mode-body"><div class="ex-mode-title">错题本${wrongN ? ' (' + wrongN + ')' : ''}</div><div class="ex-mode-meta">${wrongN ? wrongN + ' 道待巩固' : '还没有错题'}</div></div>
      </div>
    </div>`;

    if (!homeSel) {
      html += `<div class="ex-pick-title">选择年级</div>`;
      html += `<div class="ex-chip-wrap">` +
        GRADES.map((g) => `<button class="ex-chip grade" data-act="ex-pick-grade" data-grade="${g.id}">${g.label}</button>`).join('') +
        `</div>`;
    } else {
      html += `<div class="ex-pick-title"><button class="ex-chip" data-act="ex-home-grades">‹ 全部年级</button></div>`;
      html += `<div class="ex-pick-title">${gradeLabel(homeSel)} · 选择知识点</div>`;
      html += `<div class="ex-chip-wrap">` +
        TOPICS.map((t) => `<button class="ex-chip" data-act="ex-pick-topic" data-grade="${homeSel}" data-topic="${t.id}">${t.ic} ${t.label}</button>`).join('') +
        `</div>`;
    }
    html += '</div>' + bottomnav('exercises');
    view.innerHTML = html;
  }

  /** 首页「闯关模式」关卡列表（异步拉取 challenge 配置）。 */
  async function renderChallengeList(view) {
    const el = document.getElementById('ex-challenge-list');
    if (!el) return;
    el.innerHTML = '加载中…';
    let levels = [];
    try {
      const d = await Data.challenge();
      levels = (d && d.levels) || [];
    } catch (e) { levels = []; }
    if (!levels.length) { el.innerHTML = emptyInner('📭', '暂时没有关卡'); return; }

    const bands = [
      ['小学', GRADES.filter((g) => g.band === '小学')],
      ['初中', GRADES.filter((g) => g.band === '初中')],
    ];
    let out = '';
    for (const [band, gs] of bands) {
      out += `<div class="ex-grade-group">${band}</div>`;
      for (const g of gs) {
        for (const l of levels.filter((x) => x.grade === g.id)) {
          const stars = ExStore.getStars(l.id);
          const starStr = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
          out += `<div class="ex-level" data-act="ex-start-challenge" data-grade="${l.grade}" data-level="${l.level}">
            <div class="ex-level-ic">${g.band === '小学' ? '📚' : '🏫'}</div>
            <div class="ex-level-body">
              <div class="ex-level-title">${xEsc(l.title)}</div>
              <div class="ex-level-meta">${l.count} 题</div>
              <div class="ex-level-stars">${starStr}</div>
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
    view.innerHTML = topbar({ title: gradeLabel(grade) + '·' + topicLabel(topic), back: '#/exercises' }) +
      '<div class="main ex-page"><div class="ex-qcard"><div class="ex-progress">⏳ 正在准备题目…</div></div></div>' +
      bottomnav('exercises');

    let data = null;
    try { data = await Data.exercises(grade); } catch (e) { data = null; }
    const items = (data && data.topics && data.topics[topic]) || [];
    // 降级：取不到题
    if (!items.length) {
      view.innerHTML = emptyView('📭', '暂时没有题目', '#/exercises');
      return;
    }

    const session = new Session();
    session.mode = 'practice';
    session.grade = grade;
    session.topic = topic;
    session.meta = gradeLabel(grade) + '·' + topicLabel(topic);
    session.queue = buildQueue(items, { shuffle: true });
    activeSession = session;
    renderQuestion();
  }

  /* ============================ 闯关 renderChallenge ============================ */
  async function renderChallenge(view, grade, level) {
    activeView = view;
    homeMode = 'menu'; homeSel = null;
    view.innerHTML = topbar({ title: '🏆 闯关', back: '#/exercises' }) +
      '<div class="main ex-page"><div class="ex-qcard"><div class="ex-progress">⏳ 正在准备关卡…</div></div></div>' +
      bottomnav('exercises');

    let cfg = null;
    let data = null;
    try {
      const cd = await Data.challenge();
      cfg = (cd.levels || []).find((l) => l.grade === grade && l.level === Number(level));
    } catch (e) { cfg = null; }
    if (!cfg) { view.innerHTML = emptyView('🧩', '关卡不见了', '#/exercises'); return; }

    try { data = await Data.exercises(grade); } catch (e) { data = null; }

    // 按关卡 topics 收集题目，必要时按 types 过滤
    let pool = [];
    (cfg.topics || []).forEach((tp) => {
      const arr = (data && data.topics && data.topics[tp]) || [];
      pool = pool.concat(arr);
    });
    if (cfg.types && cfg.types.length) pool = pool.filter((q) => cfg.types.indexOf(q.type) !== -1);
    // 降级：取不到题
    if (!pool.length) { view.innerHTML = emptyView('📭', '暂时没有题目', '#/exercises'); return; }

    const session = new Session();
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
    const list = ExStore.getWrongBook();
    if (!list.length) { location.hash = '#/exercises/wrong'; return; }
    const session = new Session();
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
    const item = s.current();
    if (!item) { finishSession(); return; }

    const idx = s.qidx;
    const total = s.queue.length;
    let inner = `<div class="ex-qcard">`;
    inner += `<div class="ex-progress"><span>第 ${idx + 1} / ${total} 题${item.point ? ' · ' + xEsc(item.point) : ''}</span>` +
      `<span class="ex-combo">🔥 连击 ${s.combo}</span></div>`;
    inner += renderItemBody(item);
    inner += `<div id="exfb"></div></div>`;

    view.innerHTML = topbar({ title: s.meta, back: '#/exercises' }) +
      '<div class="main ex-page">' + inner + '</div>' + bottomnav('exercises');

    // 填空题自动聚焦输入框（仅视觉聚焦，不自动发声，TTS 红线安全）
    if (item.type === 'fill') {
      const inp = document.getElementById('exfill');
      if (inp) {
        try { inp.focus(); } catch (e) {}
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); submitFill(); }
        });
      }
    }
  }

  /** 根据题目类型生成题干 + 作答区（不含反馈区）。 */
  function renderItemBody(item) {
    switch (item.type) {
      case 'choose': return bodyChoose(item);
      case 'listen': return bodyListen(item);
      case 'fill': return bodyFill(item);
      case 'match': return bodyMatch(item);
      case 'reading': return bodyReading(item);
      default: return `<div class="ex-q">${xEsc(item.question || '')}</div>`;
    }
  }

  function bodyChoose(item) {
    let h = `<div class="ex-q">${xEsc(item.question)}</div>`;
    if (item.audio) {
      h += `<div class="ex-play-row"><button class="ex-play" data-act="ex-play" data-text="${xEsc(item.audio)}">🔊 听一听</button></div>`;
    }
    h += `<div class="ex-opts">` +
      item.options.map((o, i) => `<button class="ex-opt" data-act="ex-opt" data-i="${i}">${xEsc(o)}</button>`).join('') +
      `</div>`;
    return h;
  }

  function bodyListen(item) {
    let h = `<div class="ex-listen-hint">${xEsc(item.question)}</div>`;
    h += `<div class="ex-play-row">` +
      `<button class="ex-play" data-act="ex-play" data-text="${xEsc(item.audio)}">🔊 听一听</button>` +
      `<button class="ex-play sm" data-act="ex-play" data-text="${xEsc(item.audio)}">🔁 再听</button></div>`;
    h += `<div class="ex-opts">` +
      item.options.map((o, i) => `<button class="ex-opt" data-act="ex-opt" data-i="${i}">${xEsc(o)}</button>`).join('') +
      `</div>`;
    return h;
  }

  function bodyFill(item) {
    let h = `<div class="ex-q">${xEsc(item.question)}</div>`;
    if (item.audio) {
      h += `<div class="ex-play-row"><button class="ex-play" data-act="ex-play" data-text="${xEsc(item.audio)}">🔊 听一听</button></div>`;
    }
    h += `<input class="ex-fill-input" id="exfill" type="text" placeholder="输入答案…" autocomplete="off" />`;
    h += `<div class="ex-actions"><button class="btn orange" data-act="ex-submit">提交</button></div>`;
    return h;
  }

  function bodyMatch(item) {
    const pairs = item.pairs || [];
    const rightOrder = shuffle(pairs.map((_, i) => i)); // 右侧打乱，但保留原始索引 data-i
    let h = `<div class="ex-q">${xEsc(item.question || '把左右两边连起来')}</div>`;
    if (item.audio) {
      h += `<div class="ex-play-row"><button class="ex-play" data-act="ex-play" data-text="${xEsc(item.audio)}">🔊 听一听</button></div>`;
    }
    h += `<div class="ex-match">`;
    // 左列（英文 / 词条）
    h += `<div class="ex-match-col">` + pairs.map((p, i) => `
      <div class="ex-match-item" data-act="ex-match" data-side="left" data-i="${i}">
        ${p.leftEmoji ? `<span class="ex-match-emoji">${p.leftEmoji}</span>` : ''}
        <span class="ex-match-num">${i + 1}</span>
        <span>${xEsc(p.left)}</span>
        ${p.audio ? `<button class="ex-play sm ex-opt-play" data-act="ex-play" data-text="${xEsc(p.audio)}">🔊</button>` : ''}
      </div>`).join('') + `</div>`;
    // 右列（中文义 / 释义）
    h += `<div class="ex-match-col">` + rightOrder.map((oi) => {
      const p = pairs[oi];
      return `<div class="ex-match-item" data-act="ex-match" data-side="right" data-i="${oi}"><span>${xEsc(p.right)}</span></div>`;
    }).join('') + `</div>`;
    h += `</div>`;
    return h;
  }

  function bodyReading(item) {
    let h = `<div class="ex-q">📖 阅读理解</div>`;
    if (item.audio) {
      h += `<div class="ex-play-row"><button class="ex-play" data-act="ex-play" data-text="${xEsc(item.audio)}">🔊 听全文</button></div>`;
    }
    h += `<div class="ex-passage">${xEsc(item.passage)}</div>`;
    (item.questions || []).forEach((q, qi) => {
      h += `<div class="ex-rq" data-qi="${qi}">` +
        `<div class="ex-q" style="font-size:19px">${qi + 1}. ${xEsc(q.question)}</div>` +
        `<div class="ex-opts">` +
        q.options.map((o, i) => `<button class="ex-opt" data-act="ex-rq" data-qi="${qi}" data-i="${i}">${xEsc(o)}</button>`).join('') +
        `</div></div>`;
    });
    return h;
  }

  /* ============================ 判分 / 反馈 ============================ */
  /** 单题（choose / listen）点击选项。 */
  function onOpt(t) {
    const s = activeSession;
    if (!s) return;
    const item = s.current();
    if (!item || item._state.answered) return;
    const i = +t.dataset.i;
    const correct = (i === item.answer);
    item._state.answered = true;
    item._state.correct = correct;
    item._state.userAnswer = i;
    s.event(correct, item);
    showSingleFeedback(item, i, correct);
  }

  function showSingleFeedback(item, i, correct) {
    const fb = document.getElementById('exfb');
    const opts = Array.from(document.querySelectorAll('#view .ex-opt[data-act="ex-opt"]'));
    opts.forEach((el) => {
      const oi = +el.dataset.i;
      el.disabled = true;
      if (oi === item.answer) el.classList.add('correct');
      else if (!correct && oi === i) el.classList.add('wrong');
    });
    let html = correct
      ? `<div class="quiz-fb ok">✅ 答对啦！</div>`
      : `<div class="quiz-fb no">💡 正确答案：${xEsc(item.options[item.answer])}</div>`;
    if (item.explain) html += `<div class="ex-explain">${xEsc(item.explain)}</div>`;
    html += nextBtnHTML();
    if (fb) fb.innerHTML = html;
  }

  /** 填空题提交。 */
  function submitFill() {
    const s = activeSession;
    if (!s) return;
    const item = s.current();
    if (!item || item._state.answered) return;
    const inp = document.getElementById('exfill');
    const val = inp ? inp.value : '';
    const ok = (item.accept || [item.answer]).some((a) => norm(val) === norm(a));
    item._state.answered = true;
    item._state.correct = ok;
    item._state.userAnswer = val;
    s.event(ok, item);
    const fb = document.getElementById('exfb');
    if (inp) inp.disabled = true;
    let html = ok
      ? `<div class="quiz-fb ok">✅ 答对啦！</div>`
      : `<div class="quiz-fb no">💡 正确答案：${xEsc(item.answer)}</div>`;
    if (item.explain) html += `<div class="ex-explain">${xEsc(item.explain)}</div>`;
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
      document.querySelectorAll('#view .ex-match-col .ex-match-item').forEach((el) => el.classList.remove('sel'));
      t.classList.add('sel');
      return;
    }
    // side === 'right'
    if (st.selLeft == null) { if (window.toast) toast('先点左边的英文'); return; }
    const li = st.selLeft;
    if (st.pairs[li].done) return;
    const leftEl = document.querySelector(`#view .ex-match-col [data-side="left"][data-i="${li}"]`);
    const rightEl = t;
    if (i === li) {
      // 配对正确
      st.pairs[li].done = true;
      if (leftEl) { leftEl.classList.add('matched'); leftEl.classList.remove('sel'); }
      rightEl.classList.add('matched');
      st.selLeft = null;
      if (st.pairs.every((p) => p.done)) completeMatch(item);
    } else {
      // 配对错误：记一次失误、断连击、短暂红色提示（纯视觉，非 TTS，不触碰红线）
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
    const fb = document.getElementById('exfb');
    let html = ok
      ? `<div class="quiz-fb ok">✅ 全部连对啦！</div>`
      : `<div class="quiz-fb no">💡 有连错的地方，再看看：${xEsc(item.explain || '')}</div>`;
    if (item.explain && ok) html += `<div class="ex-explain">${xEsc(item.explain)}</div>`;
    html += nextBtnHTML();
    if (fb) fb.innerHTML = html;
  }

  /** 阅读小题作答。 */
  function onReading(t) {
    const s = activeSession;
    if (!s) return;
    const item = s.current();
    const st = item._state;
    const qi = +t.dataset.qi;
    const i = +t.dataset.i;
    if (!st || st.subs[qi].answered) return;
    const q = item.questions[qi];
    const correct = (i === q.answer);
    st.subs[qi].answered = true;
    st.subs[qi].correct = correct;
    s.event(correct, item);

    // 标记该小题选项
    const rqEl = document.querySelector(`#view .ex-rq[data-qi="${qi}"]`);
    if (rqEl) {
      Array.from(rqEl.querySelectorAll('.ex-opt')).forEach((el) => {
        const oi = +el.dataset.i;
        el.disabled = true;
        if (oi === q.answer) el.classList.add('correct');
        else if (!correct && oi === i) el.classList.add('wrong');
      });
      const fb = document.createElement('div');
      fb.className = 'ex-explain';
      fb.innerHTML = (correct ? '✅ ' : '💡 正确答案：' + xEsc(q.options[q.answer]) + '　') + xEsc(q.explain || '');
      rqEl.appendChild(fb);
    }
    // 整篇阅读全部作答完成 -> 显示下一题按钮
    if (st.subs.every((su) => su.answered)) {
      const gfb = document.getElementById('exfb');
      if (gfb) gfb.innerHTML = nextBtnHTML();
    }
  }

  /* ============================ 进度推进 / 结算 ============================ */
  function onNext() {
    const s = activeSession;
    if (!s) return;
    s.qidx += 1;
    if (s.qidx < s.queue.length) renderQuestion();
    else finishSession();
  }

  /** 星级计算：基础按 starRule 正确率阈值，最高连对 ≥3 额外 +1 星（封顶 3）。 */
  function computeStars(acc, maxCombo, rule) {
    rule = rule || { three: 1.0, two: 0.7, one: 0.5 };
    let base = acc >= rule.three ? 3 : (acc >= rule.two ? 2 : (acc >= rule.one ? 1 : 0));
    if (base > 0 && maxCombo >= 3) base = Math.min(3, base + 1);
    return base;
  }

  function finishSession() {
    const s = activeSession;
    if (!s) { location.hash = '#/exercises/result'; return; }
    const total = s.totalScorable();
    const correct = s.correct;
    const acc = total ? correct / total : 0;
    const timeMs = Date.now() - s.startTime;
    let stars;
    if (s.mode === 'practice') {
      ExStore.recordSession(s.grade, s.topic, correct, total);
    } else if (s.mode === 'challenge') {
      stars = computeStars(acc, s.maxCombo, s.levelRule);
      ExStore.setStars(s.levelId, stars);
      ExStore.unlock(s.levelId);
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
    location.hash = '#/exercises/result';
  }

  /* ============================ 结果页 renderResult ============================ */
  async function renderResult(view) {
    activeView = view;
    const r = lastResult;
    if (!r) {
      view.innerHTML = emptyView('📊', '还没有成绩', '#/exercises');
      return;
    }
    const title = r.mode === 'challenge' ? '🏆 闯关结果' : '📊 练习结果';
    const starHTML = r.mode === 'challenge'
      ? `<div class="ex-result-stars">${'⭐'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</div>`
      : '';
    const secs = Math.round((r.timeMs || 0) / 1000);
    const html = topbar({ title, back: '#/exercises' }) +
      `<div class="main ex-page"><div class="ex-result"><div class="ex-result-card">
        <div class="ex-result-title">${title}</div>
        ${starHTML}
        <div class="ex-result-score">${r.correct}<small> / ${r.total}</small></div>
        <div class="ex-result-row">正确率 ${Math.round(r.acc * 100)}%</div>
        <div class="ex-result-row">🔥 最高连击 ${r.maxCombo}</div>
        <div class="ex-result-row">⏱️ 用时 ${secs} 秒</div>
        <div class="ex-result-row">❌ 错题 ${r.wrong ? r.wrong.length : 0} 道</div>
        <div class="ex-result-actions">
          <button class="btn orange" data-act="ex-again">再来一组</button>
          <button class="btn ghost" data-act="ex-result-wrong">看错题</button>
          <button class="btn ghost" data-act="ex-home">回首页</button>
        </div>
      </div></div></div>` + bottomnav('exercises');
    view.innerHTML = html;
  }

  /* ============================ 错题本 renderWrong ============================ */
  async function renderWrong(view) {
    activeView = view;
    const list = ExStore.getWrongBook();
    let html = topbar({ title: '📕 错题本', back: '#/exercises' }) + '<div class="main ex-page">';
    if (!list.length) {
      html += emptyInner('📕', '还没有错题', '做错的题会自动出现在这里，多做几道吧～') + '</div>' + bottomnav('exercises');
      view.innerHTML = html;
      return;
    }
    html += `<div class="ex-pick-title">📕 错题本 <span class="ex-wrong-times">${list.length}</span></div>`;
    html += `<div class="ex-actions">
      <button class="btn orange" data-act="ex-wrong-redo-all">🔄 重练全部错题</button>
      <button class="btn ghost" data-act="ex-wrong-clear">🧹 清空错题本</button>
    </div>`;
    html += `<div class="ex-wrong-list">` + list.map((w) => {
      let ans = '';
      if (w.type === 'fill') ans = w.answer;
      else if (w.type === 'choose' || w.type === 'listen') ans = (w.options && w.options[w.answer]) || '';
      else if (w.type === 'match') ans = (w.pairs || []).map((p) => p.left + '=' + p.right).join('，');
      else if (w.type === 'reading') ans = (w.questions || []).length + ' 道小题';
      return `<div class="ex-wrong-item">
        <div class="ex-wrong-q">${xEsc(w.question)}</div>
        <div class="ex-wrong-meta">${gradeLabel(w.grade)}·${topicLabel(w.topic)}·${xEsc(w.point || '')}${w.times ? `<span class="ex-wrong-times">错 ${w.times} 次</span>` : ''}</div>
        <div class="ex-wrong-ans">正确答案：${xEsc(ans)}</div>
        ${w.explain ? `<div class="ex-wrong-explain">${xEsc(w.explain)}</div>` : ''}
        <div class="ex-actions"><button class="btn ghost" data-act="ex-wrong-del" data-id="${xEsc(w.id)}">删除</button></div>
      </div>`;
    }).join('') + `</div>`;
    html += '</div>' + bottomnav('exercises');
    view.innerHTML = html;
  }

  /* ============================ 事件分发 onAct ============================ */
  function onAct(act, t, e) {
    try {
      /* —— TTS：仅在点击手势内【同步】调用，绝不包定时器/异步（红线） —— */
      if (act === 'ex-play') {
        if (t.dataset.text) TTS.speak(t.dataset.text);
      }
      /* —— 首页交互 —— */
      else if (act === 'ex-mode') {
        const mode = t.dataset.mode;
        if (mode === 'challenge') { homeMode = 'challenge'; homeSel = null; renderHome(activeView); }
        else if (mode === 'wrong') { location.hash = '#/exercises/wrong'; }
      }
      else if (act === 'ex-pick-grade') { homeSel = t.dataset.grade; renderHome(activeView); }
      else if (act === 'ex-home-grades') { homeSel = null; renderHome(activeView); }
      else if (act === 'ex-home-menu') { homeMode = 'menu'; homeSel = null; renderHome(activeView); }
      else if (act === 'ex-pick-topic') {
        location.hash = '#/exercises/practice/' + t.dataset.grade + '/' + t.dataset.topic;
      }
      else if (act === 'ex-start-challenge') {
        location.hash = '#/exercises/challenge/' + t.dataset.grade + '/' + t.dataset.level;
      }
      /* —— 作答 —— */
      else if (act === 'ex-opt') { onOpt(t); }
      else if (act === 'ex-submit') { submitFill(); }
      else if (act === 'ex-rq') { onReading(t); }
      else if (act === 'ex-match') { onMatch(t); }
      else if (act === 'ex-next') { onNext(); }
      /* —— 结果页 —— */
      else if (act === 'ex-again') {
        const r = lastResult;
        if (!r) { location.hash = '#/exercises'; return; }
        if (r.mode === 'challenge') location.hash = '#/exercises/challenge/' + r.grade + '/' + r.levelNum;
        else if (r.mode === 'practice') location.hash = '#/exercises/practice/' + r.grade + '/' + r.topic;
        else location.hash = '#/exercises/wrong';
      }
      else if (act === 'ex-result-wrong') { location.hash = '#/exercises/wrong'; }
      else if (act === 'ex-home') { location.hash = '#/exercises'; }
      /* —— 错题本 —— */
      else if (act === 'ex-wrong-del') { ExStore.removeWrong(t.dataset.id); renderWrong(activeView); }
      else if (act === 'ex-wrong-clear') { ExStore.clearWrong(); renderWrong(activeView); }
      else if (act === 'ex-wrong-redo-all') { startWrongRedo(activeView); }
    } catch (err) {
      console.warn('Exercises.onAct error:', err);
    }
  }

  /* ============================ 对外暴露 ============================ */
  window.Exercises = {
    renderHome,
    renderPractice,
    renderChallenge,
    renderResult,
    renderWrong,
    onAct,
  };
})();
