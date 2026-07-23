/* ============ M9 游戏乐园模块 · 全部逻辑 ============
 * 全局对象：Game（渲染/路由/事件）、GameStore（4 个 engame_* 键存档）
 * 内部：GameEngine（单局状态机）、QuestionBuilder（4 题型构造）、GameSpell（拼词）
 *
 * 红线：
 *  1) TTS.speak 仅在「🔊 听一听 / 再听一次」按钮（点击手势）内【同步】调用；
 *     出题 / 反馈 / 过关动画绝不自动发声，更不包 setTimeout / async / Promise。
 *  2) 复用现有 TTS / Data（books.json·phonetics.json·phonics.json）/ Store，零新增数据。
 *  3) 拼词复用 .pk-slot / .pk-tile 的 DOM 与 CSS，逻辑自包含，不改 app.js 的 pk 代码。
 */
(function () {
  'use strict';

  /* ----------------------------- 基础工具 ----------------------------- */
  function gEsc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }
  function shuffle(a) {
    a = a || [];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function sample(arr, n) { return shuffle(arr || []).slice(0, n); }
  function dateStr(d) {
    d = d || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }
  function yesterdayStr() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return dateStr(d);
  }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  /* WORD_EMOJI 词典：首期高频词；缺失时降级为「听音选中文义」 */
  const WORD_EMOJI = {
    ruler: '📏', pencil: '✏️', eraser: '🧽', crayon: '🖍️', bag: '🎒',
    pen: '🖊️', book: '📖', no: '🚫', your: '👉', red: '🔴', yellow: '🟡',
    green: '🟢', blue: '🔵', black: '⚫', white: '⚪', orange: '🟠',
    window: '🪟', door: '🚪', desk: '🪑', chair: '🪑', classroom: '🏫',
    teacher: '👩‍🏫', student: '🧑‍🎓', friend: '🤝', strong: '💪', quiet: '🤫',
    tall: '📏', short: '🔻', thin: '🍃', old: '👴', young: '🧒', funny: '😄',
    kind: '💗', strict: '📏', polite: '🙇', helpful: '🆘', clever: '🧠',
    science: '🔬', museum: '🏛️', bookstore: '📚', cinema: '🎬', hospital: '🏥',
    crossing: '🚸', turn: '↪️', left: '⬅️', right: '➡️', straight: '⬆️',
    apple: '🍎', banana: '🍌', cat: '🐱', dog: '🐶', egg: '🥚', fish: '🐟',
    goat: '🐐', hat: '🎩', ice: '🧊', juice: '🧃', kite: '🪁', lion: '🦁',
    milk: '🥛', nose: '👃', sun: '☀️', bus: '🚌', car: '🚗', star: '⭐',
    school: '🏫', home: '🏠', water: '💧', tree: '🌳', sheep: '🐑', bee: '🐝',
  };

  /* ----------------------------- 音效（Web Audio，可选，默认开） ----------------------------- */
  const SFX = {
    ctx: null,
    enabled: true,
    ensure() {
      if (this.ctx) return this.ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null; // 沙箱 / 旧浏览器无 AudioContext → 静默
      try { this.ctx = new AC(); } catch (e) { this.ctx = null; }
      return this.ctx;
    },
    beep(freq, dur, type) {
      if (!this.enabled) return;
      const ctx = this.ensure();
      if (!ctx) return;
      try {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type || 'sine';
        o.frequency.value = freq;
        o.connect(g); g.connect(ctx.destination);
        const now = ctx.currentTime;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.14, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        o.start(now);
        o.stop(now + dur + 0.02);
      } catch (e) { /* 忽略发声异常，不影响游戏 */ }
    },
    correct(combo) { this.beep(620 + clamp(combo || 0, 0, 10) * 45, 0.12, 'sine'); },
    wrong() { this.beep(170, 0.18, 'square'); },
  };

  /* ----------------------------- 存档（4 个 engame_* 键，封装在 GameStore） ----------------------------- */
  const GameStore = {
    KEY_PROGRESS: 'engame_progress',
    KEY_STREAK: 'engame_streak',
    KEY_STARS: 'engame_stars',
    KEY_STATS: 'engame_stats',
    MILESTONE: { 3: 2, 7: 3, 30: 5 },

    _read(key, def) {
      try {
        const v = localStorage.getItem(key);
        return v ? JSON.parse(v) : def;
      } catch (e) { return def; }
    },
    _write(key, val) {
      try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
    },

    loadProgress() {
      const d = this._read(this.KEY_PROGRESS, null);
      if (d && d.unlockedLevels) return d;
      return { unlockedLevels: [], stars: {}, reviewPool: [] };
    },
    saveProgress(d) { this._write(this.KEY_PROGRESS, d); },

    getStars(levelId) { return this.loadProgress().stars[levelId] || 0; },
    setStars(levelId, n) {
      const d = this.loadProgress();
      d.stars = d.stars || {};
      d.stars[levelId] = Math.max(d.stars[levelId] || 0, clamp(n, 0, 3));
      this.saveProgress(d);
      return d.stars[levelId];
    },
    unlock(levelId) {
      const d = this.loadProgress();
      d.unlockedLevels = d.unlockedLevels || [];
      if (d.unlockedLevels.indexOf(levelId) === -1) d.unlockedLevels.push(levelId);
      this.saveProgress(d);
    },

    getStreak() {
      return this._read(this.KEY_STREAK, { days: 0, lastDay: '', best: 0, lastBonusDay: '' });
    },
    updateStreak() {
      const today = dateStr();
      const s = this.getStreak();
      let bonusGiven = 0;
      if (s.lastDay !== today) {
        if (s.lastDay === yesterdayStr()) s.days += 1;
        else s.days = 1;
        s.lastDay = today;
        s.best = Math.max(s.best || 0, s.days);
        const bonus = this.MILESTONE[s.days];
        if (bonus && s.lastBonusDay !== today) {
          this.addStars(bonus);
          s.lastBonusDay = today;
          bonusGiven = bonus;
        }
      }
      this._write(this.KEY_STREAK, s);
      return { days: s.days, lastDay: s.lastDay, best: s.best, lastBonusDay: s.lastBonusDay, bonusGiven };
    },

    getReview() { return this.loadProgress().reviewPool || []; },
    addReview(card) {
      const d = this.loadProgress();
      d.reviewPool = d.reviewPool || [];
      const key = card.type === 'word' ? card.en : card.sym;
      const exists = d.reviewPool.some((c) => (c.type === 'word' ? c.en : c.sym) === key);
      if (!exists) d.reviewPool.push(card);
      this.saveProgress(d);
    },
    removeReview(card) {
      const d = this.loadProgress();
      const key = card.type === 'word' ? card.en : card.sym;
      d.reviewPool = (d.reviewPool || []).filter((c) => (c.type === 'word' ? c.en : c.sym) !== key);
      this.saveProgress(d);
    },

    totalStars() { return (this._read(this.KEY_STARS, { total: 0 })).total || 0; },
    addStars(n) {
      const s = this._read(this.KEY_STARS, { total: 0 });
      s.total = (s.total || 0) + (n || 0);
      this._write(this.KEY_STARS, s);
      return s.total;
    },

    getStats() {
      return this._read(this.KEY_STATS, { sessions: 0, lastVisit: '', wordsReviewed: 0 });
    },
    bumpStats(wordsTouched) {
      const s = this.getStats();
      s.sessions = (s.sessions || 0) + 1;
      s.lastVisit = new Date().toISOString();
      s.wordsReviewed = (s.wordsReviewed || 0) + (wordsTouched || 0);
      this._write(this.KEY_STATS, s);
      return s;
    },

    /* 清空全部游戏存档（engame_progress / streak / stars / stats 四键） */
    clearAll() {
      [this.KEY_PROGRESS, this.KEY_STREAK, this.KEY_STARS, this.KEY_STATS]
        .forEach((k) => { try { localStorage.removeItem(k); } catch (e) {} });
    },
  };

  /* ----------------------------- 题型构造器 ----------------------------- */
  function addWordDecoys(chosen) {
    const decoys = [
      { en: 'apple', zh: '苹果', ph: '/ˈæpl/' },
      { en: 'book', zh: '书', ph: '/bʊk/' },
      { en: 'cat', zh: '猫', ph: '/kæt/' },
      { en: 'dog', zh: '狗', ph: '/dɒɡ/' },
    ];
    const have = new Set(chosen.map((w) => w.en));
    for (const d of decoys) {
      if (chosen.length >= 4) break;
      if (!have.has(d.en)) { chosen.push(d); have.add(d.en); }
    }
    return chosen;
  }
  function addPhonemeDecoys(chosen) {
    const decoys = [
      { sym: '/iː/', say: 'ee', mnemonic: { zh: '衣' }, image: '🐝', examples: [{ en: 'sheep', zh: '绵羊' }] },
      { sym: '/æ/', say: 'at', mnemonic: { zh: '哎' }, image: '🐱', examples: [{ en: 'cat', zh: '猫' }] },
      { sym: '/p/', say: 'puh', mnemonic: { zh: '泼' }, image: '🖊️', examples: [{ en: 'pen', zh: '钢笔' }] },
    ];
    const have = new Set(chosen.map((p) => p.sym));
    for (const d of decoys) {
      if (chosen.length >= 4) break;
      if (!have.has(d.sym)) { chosen.push(d); have.add(d.sym); }
    }
    return chosen;
  }

  const QuestionBuilder = {
    build(item, qt, kind, pool) {
      switch (qt) {
        case 'listenPic': return this.buildListenImage(item, pool, kind);
        case 'listenWord': return this.buildListenWord(item, pool, kind);
        case 'listenPhoneme': return this.buildChoosePhoneme(item, pool, kind);
        case 'spell': return this.buildSpell(item, pool, kind);
        default: return this.buildListenImage(item, pool, kind);
      }
    },

    /* 听音选图：TTS 播 prompt；选项为 emoji 或中文义（缺失降级） */
    buildListenImage(item, pool, kind) {
      let prompt, options, answer;
      if (kind === 'words') {
        prompt = item.en;
        const others = (pool || []).filter((w) => w.en !== item.en);
        let chosen = shuffle([item, ...sample(others, 3)]);
        if (chosen.length < 2) chosen = addWordDecoys(chosen);
        options = chosen.map((w) => ({ label: WORD_EMOJI[w.en] || w.zh, emoji: WORD_EMOJI[w.en] || null, key: w.en }));
        answer = chosen.findIndex((w) => w.en === item.en);
      } else {
        prompt = item.say || item.sym;
        const others = (pool || []).filter((p) => p.sym !== item.sym);
        let chosen = shuffle([item, ...sample(others, 3)]);
        if (chosen.length < 2) chosen = addPhonemeDecoys(chosen);
        options = chosen.map((p) => ({ label: p.image || (p.mnemonic && p.mnemonic.zh) || p.sym, emoji: p.image || null, key: p.sym }));
        answer = chosen.findIndex((p) => p.sym === item.sym);
      }
      return { kind, qt: 'listenPic', prompt, options, answer, item };
    },

    /* 听音选词：TTS 播 prompt；选项为拼写 */
    buildListenWord(item, pool, kind) {
      let prompt, options, answer;
      if (kind === 'words') {
        prompt = item.en;
        const others = (pool || []).filter((w) => w.en !== item.en);
        let chosen = shuffle([item, ...sample(others, 3)]);
        if (chosen.length < 2) chosen = addWordDecoys(chosen);
        options = chosen.map((w) => ({ label: w.en, key: w.en }));
        answer = chosen.findIndex((w) => w.en === item.en);
      } else {
        prompt = item.say || item.sym;
        const others = (pool || []).filter((p) => p.sym !== item.sym);
        let chosen = shuffle([item, ...sample(others, 3)]);
        if (chosen.length < 2) chosen = addPhonemeDecoys(chosen);
        options = chosen.map((p) => ({ label: p.say || p.sym, key: p.sym }));
        answer = chosen.findIndex((p) => p.sym === item.sym);
      }
      return { kind, qt: 'listenWord', prompt, options, answer, item };
    },

    /* 看词选音标：显示单词（音标关显示例词）；选项为音标 + 谐音提示 */
    buildChoosePhoneme(item, pool, kind) {
      let prompt, options, answer;
      if (kind === 'words') {
        prompt = item.en;
        const correct = item.ph;
        const others = (pool || []).filter((w) => w.ph && w.ph !== correct);
        let chosen = shuffle([item, ...sample(others, 3)]);
        if (chosen.length < 2) chosen = addWordDecoys(chosen);
        options = chosen.map((w) => ({ label: w.ph, mnemonic: '', key: w.ph }));
        answer = chosen.findIndex((w) => w.ph === correct);
      } else {
        prompt = (item.examples && item.examples[0] && item.examples[0].en) || item.say || item.sym;
        const correct = item.sym;
        const others = (pool || []).filter((p) => p.sym !== correct);
        let chosen = shuffle([item, ...sample(others, 3)]);
        if (chosen.length < 2) chosen = addPhonemeDecoys(chosen);
        options = chosen.map((p) => ({ label: p.sym, mnemonic: (p.mnemonic && p.mnemonic.zh) || '', key: p.sym }));
        answer = chosen.findIndex((p) => p.sym === correct);
      }
      return { kind, qt: 'listenPhoneme', prompt, options, answer, item };
    },

    /* 拼词填空：TTS 播 prompt（单词）；逻辑由 GameSpell 自包含 */
    buildSpell(item, pool, kind) {
      const word = kind === 'words'
        ? item.en
        : (item.examples && item.examples[0] && item.examples[0].en) || item.say;
      return {
        kind, qt: 'spell',
        prompt: word,
        zh: kind === 'words' ? (item.zh || '') : (item.mnemonic ? item.mnemonic.zh : ''),
        options: [], answer: 0, item,
      };
    },
  };

  /* ----------------------------- 单局引擎 ----------------------------- */
  class GameEngine {
    constructor() {
      this.level = null;
      this.qidx = 0;
      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.wrong = [];
      this.queue = [];
      this.items = [];
      this.sourceKind = '';
    }

    async start(level) {
      this.level = level;
      this.qidx = 0; this.score = 0; this.combo = 0; this.maxCombo = 0; this.wrong = [];
      let items = [];
      if (level.type === 'words') {
        const u = await Data.unit(level.source.book, level.source.unit);
        items = (u && Array.isArray(u.words)) ? u.words : [];
        this.sourceKind = 'words';
      } else if (level.type === 'phonetics') {
        const ph = await Data.phonetics();
        items = (ph && ph[level.source.group]) || [];
        this.sourceKind = 'phonetics';
      } else {
        this.sourceKind = 'review';
        items = level.items || [];
      }
      this.items = items;
      const qtypes = (level.questionTypes && level.questionTypes.length)
        ? level.questionTypes : ['listenPic'];
      const count = clamp(level.count || 8, 1, Math.max(8, items.length * 2));
      this.queue = [];
      for (let i = 0; i < count; i++) {
        const item = items[i % items.length];
        const qt = qtypes[i % qtypes.length];
        const q = QuestionBuilder.build(item, qt, this.sourceKind, items);
        if (level.card) q.card = level.card; // 复习关：直接记录原始卡片
        this.queue.push(q);
      }
      return this;
    }

    /* 复习关：从 reviewPool 抽题 */
    async startReview(cards) {
      this.level = { id: 'review', title: '复习关', type: 'review', questionTypes: ['listenPic', 'listenWord', 'listenPhoneme'] };
      this.qidx = 0; this.score = 0; this.combo = 0; this.maxCombo = 0; this.wrong = [];
      this.sourceKind = 'review';
      this.items = cards;
      const wordCards = cards.filter((c) => c.type === 'word');
      const phCards = cards.filter((c) => c.type === 'phoneme');
      const makeQ = (card) => {
        if (card.type === 'word') {
          const item = { en: card.en, zh: card.zh, ph: card.ph, phonics: card.phonics };
          const qt = Math.random() < 0.5 ? 'listenPic' : 'listenWord';
          const q = QuestionBuilder.build(item, qt, 'words',
            wordCards.map((c) => ({ en: c.en, zh: c.zh, ph: c.ph, phonics: c.phonics })));
          q.card = card;
          return q;
        }
        const item = {
          sym: card.sym, say: card.say, mnemonic: { zh: card.zh }, image: card.image,
          examples: [{ en: card.exampleEn, zh: card.zh }],
        };
        const q = QuestionBuilder.build(item, 'listenPhoneme', 'phonetics',
          phCards.map((c) => ({ sym: c.sym, say: c.say, mnemonic: { zh: c.zh }, image: c.image, examples: [{ en: c.exampleEn, zh: c.zh }] })));
        q.card = card;
        return q;
      };
      this.queue = shuffle(cards.map(makeQ));
      return this;
    }

    current() { return this.queue[this.qidx]; }
    isLast() { return this.qidx >= this.queue.length - 1; }

    answer(i) {
      const q = this.current();
      const correct = (i === q.answer);
      this.applyResult(correct, q);
      return { correct, q };
    }
    submit(correct) {
      const q = this.current();
      this.applyResult(!!correct, q);
      return { correct: !!correct, q };
    }
    applyResult(correct, q) {
      if (correct) {
        this.score += 1;
        this.combo += 1;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        SFX.correct(this.combo);
      } else {
        this.combo = 0;
        this.wrong.push(q.item);
      }
    }
    next() { this.qidx += 1; return this.qidx < this.queue.length; }

    settle() {
      const total = this.queue.length || 1;
      const acc = this.score / total;
      const stars = acc >= 0.9 ? 3 : (acc >= 0.6 ? 2 : 1);
      return { total, correct: this.score, acc, stars, maxCombo: this.maxCombo };
    }
  }

  /* ----------------------------- 拼词组件（复用 .pk-slot/.pk-tile） ----------------------------- */
  const GameSpell = {
    word: '', zh: '', letters: [], tiles: [], used: null, typed: null, onResult: null,
    start(word, zh, onResult) {
      this.word = word; this.zh = zh; this.onResult = onResult;
      this.letters = String(word).toLowerCase().replace(/[^a-z]/g, '').split('');
      this.tiles = shuffle([...this.letters]);
      this.used = new Set();
      this.typed = [];
      this.draw();
    },
    onTile(i) {
      if (!this.tiles || this.used.has(i)) return;
      this.used.add(i);
      this.typed.push(this.tiles[i]);
      this.draw();
      if (this.typed.length === this.letters.length) {
        const correct = this.typed.join('') === this.letters.join('');
        if (this.onResult) this.onResult(correct);
      }
    },
    retry() { this.used = new Set(); this.typed = []; this.draw(); },
    draw() {
      const wrap = document.getElementById('gamespell');
      if (!wrap) return;
      const s = this;
      const slots = s.letters.map((c, i) =>
        `<span class="pk-slot ${s.typed[i] ? 'filled' : ''}">${s.typed[i] || ''}</span>`).join('');
      const tiles = s.tiles.map((c, i) =>
        s.used.has(i) ? '' : `<button class="pk-tile game-spell-tile" data-act="game-spell-tile" data-i="${i}">${c}</button>`).join('');
      wrap.innerHTML = `<div class="pk-slots">${slots}</div><div class="pk-tiles">${tiles}</div>`;
    },
  };

  /* ----------------------------- 渲染与交互主对象 Game ----------------------------- */
  let LEVELS = [];
  let activeEngine = null;
  let activeView = null;
  let answeredThisQ = false;
  let reviewMode = false;

  function loadLevels() {
    if (LEVELS.length) return Promise.resolve(LEVELS);
    return Data.gameLevels()
      .then((d) => { LEVELS = (d && d.levels) || []; return LEVELS; })
      .catch(() => { LEVELS = []; return LEVELS; });
  }

  function nextBtnHTML() {
    const last = activeEngine && activeEngine.isLast();
    return `<button class="btn ${last ? 'green' : 'orange'}" data-act="game-next">${last ? '看结算 🎉' : '下一题 →'}</button>`;
  }

  function comboFx() {
    const view = activeView;
    if (!view) return;
    const el = document.createElement('div');
    el.className = 'game-combo-fx';
    el.textContent = '🔥';
    view.appendChild(el);
    setTimeout(() => { try { el.remove(); } catch (e) {} }, 900); // 仅清理 DOM，非发声
  }

  function toCard(q) {
    const it = q.item;
    if (q.kind === 'words') {
      return { type: 'word', en: it.en, zh: it.zh, ph: it.ph || '', phonics: it.phonics || '' };
    }
    return {
      type: 'phoneme', sym: it.sym, zh: (it.mnemonic && it.mnemonic.zh) || '',
      say: it.say || '', image: it.image || '',
      exampleEn: (it.examples && it.examples[0] && it.examples[0].en) || '',
    };
  }

  function renderQuestion() {
    const view = activeView;
    if (!view || !activeEngine) return;
    const q = activeEngine.current();
    if (!q) { renderSettle(); return; }
    answeredThisQ = false;
    const eng = activeEngine;
    const wrapCls = reviewMode ? ' game-review' : '';
    let inner = `<div class="game-play${wrapCls}">`;
    inner += `<div class="game-progress">第 ${eng.qidx + 1} / ${eng.queue.length} 题　⭐ 连击 ${eng.combo}</div>`;

    if (q.qt === 'listenPic') {
      inner += `<div class="game-q">
        <div class="game-inst">🔊 听一听，选出正确的图</div>
        <button class="btn orange game-sound" data-act="game-sound" data-text="${gEsc(q.prompt)}">🔊 听一听</button>
        <div class="game-opts">
          ${q.options.map((o, i) => `<button class="game-opt ${o.emoji ? 'has-img' : ''}" data-act="game-answer" data-i="${i}">
            ${o.emoji ? `<span class="game-opt-img">${o.emoji}</span>` : ''}
            <span class="game-opt-label">${gEsc(o.label)}</span>
          </button>`).join('')}
        </div>
      </div>`;
    } else if (q.qt === 'listenWord') {
      inner += `<div class="game-q">
        <div class="game-inst">🔊 听一听，选出正确的单词</div>
        <button class="btn orange game-sound" data-act="game-sound" data-text="${gEsc(q.prompt)}">🔊 听一听</button>
        <div class="game-opts">
          ${q.options.map((o, i) => `<button class="game-opt" data-act="game-answer" data-i="${i}"><span class="game-opt-label">${gEsc(o.label)}</span></button>`).join('')}
        </div>
      </div>`;
    } else if (q.qt === 'listenPhoneme') {
      inner += `<div class="game-q">
        <div class="game-inst">看单词，选出它的音标</div>
        <button class="btn ghost game-sound" data-act="game-sound" data-text="${gEsc(q.prompt)}">🔊</button>
        <div class="game-word-show">${gEsc(q.prompt)}</div>
        <div class="game-opts">
          ${q.options.map((o, i) => `<button class="game-opt" data-act="game-answer" data-i="${i}">
            <span class="game-opt-label game-ph">${gEsc(o.label)}</span>
            ${o.mnemonic ? `<span class="game-mnemon">${gEsc(o.mnemonic)}</span>` : ''}
          </button>`).join('')}
        </div>
      </div>`;
    } else if (q.qt === 'spell') {
      inner += `<div class="game-q">
        <div class="game-inst">🔊 听一听，拼出这个单词</div>
        <button class="btn orange game-sound" data-act="game-sound" data-text="${gEsc(q.prompt)}">🔊 听一听</button>
        <div class="game-word-hint">${gEsc(q.zh || '')}</div>
        <div id="gamespell"></div>
      </div>`;
    }

    inner += `<div id="gamefb"></div></div>`;
    view.innerHTML = topbar({ title: (eng.level && eng.level.title) || '闯关', back: '#/game' }) + inner + bottomnav('game');

    if (q.qt === 'spell') {
      GameSpell.start(q.prompt, q.zh, onSpellResult);
    }
  }

  function onSpellResult(correct) {
    const fb = document.getElementById('gamefb');
    if (!fb) return;
    if (correct) {
      if (answeredThisQ) return;
      answeredThisQ = true;
      activeEngine.submit(true);
      let html = `<div class="quiz-fb ok">✅ 拼对啦！</div>`;
      if (activeEngine.combo >= 2) { html += `<div class="game-combo">🔥 连击 ${activeEngine.combo}!</div>`; comboFx(); }
      html += nextBtnHTML();
      fb.innerHTML = html;
    } else {
      fb.innerHTML = `<div class="quiz-fb no">💡 再试一次吧</div><button class="btn" data-act="game-spell-retry">🔄 再试一次</button>`;
    }
  }

  function showMCFeedback(correct, q, clickedIndex) {
    const fb = document.getElementById('gamefb');
    const opts = document.querySelectorAll('#view .game-opt');
    opts.forEach((el) => {
      const i = +el.dataset.i;
      el.disabled = true;
      if (i === q.answer) el.classList.add('correct');
      else if (!correct && i === clickedIndex) el.classList.add('wrong');
    });
    if (correct) {
      let html = `<div class="quiz-fb ok">✅ 答对啦！</div>`;
      if (activeEngine.combo >= 2) { html += `<div class="game-combo">🔥 连击 ${activeEngine.combo}!</div>`; comboFx(); }
      html += `<button class="btn ghost game-sound" data-act="game-sound" data-text="${gEsc(q.prompt)}">🔊 再听一次</button>`;
      html += nextBtnHTML();
      if (fb) fb.innerHTML = html;
    } else {
      GameStore.addReview(q.card || toCard(q));
      if (fb) {
        fb.innerHTML = `<div class="quiz-fb no">💡 正确答案：${gEsc(q.options[q.answer].label)}</div>` +
          `<button class="btn ghost game-sound" data-act="game-sound" data-text="${gEsc(q.prompt)}">🔊 再听一次</button>` +
          nextBtnHTML();
      }
    }
  }

  function renderSettle() {
    const view = activeView;
    if (!view || !activeEngine) return;
    const eng = activeEngine;
    const r = eng.settle();
    const levelId = eng.level.id;
    GameStore.setStars(levelId, r.stars);
    GameStore.unlock(levelId);
    // 解锁下一关
    const idx = LEVELS.findIndex((l) => l.id === levelId);
    if (idx >= 0 && idx + 1 < LEVELS.length) GameStore.unlock(LEVELS[idx + 1].id);
    const streak = GameStore.updateStreak();
    GameStore.bumpStats(r.total);
    const totalStars = GameStore.totalStars();
    const isMilestone = streak.bonusGiven > 0;

    let inner = `<div class="game-settle">
      <div class="game-settle-card">
        <div class="game-settle-title">🎉 过关啦！</div>
        <div class="game-settle-stars">${'⭐'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</div>
        <div class="game-settle-row">答对 <b>${r.correct}</b> / ${r.total} 题</div>
        <div class="game-settle-row">🔥 最高连击 <b>${r.maxCombo}</b></div>
        <div class="game-settle-row">📅 连续打卡 <b>${streak.days}</b> 天（最佳 ${streak.best}）</div>
        ${isMilestone ? `<div class="game-settle-bonus">🏆 打卡里程碑！奖励 +${streak.bonusGiven} 星</div>` : ''}
        <div class="game-settle-row">⭐ 星星总数 <b>${totalStars}</b></div>
        <div class="game-confetti">${['🎉', '⭐', '🎊', '🔥', '💛', '💚', '💙', '🧡'].map((e) => `<span>${e}</span>`).join('')}</div>
        <div class="row game-settle-actions">
          <button class="btn orange" data-act="game-replay">再玩一关 →</button>
          <button class="btn ghost" data-act="game-home">回主页</button>
        </div>
      </div>
    </div>`;
    view.innerHTML = topbar({ title: (eng.level && eng.level.title) || '闯关', back: '#/game' }) + inner + bottomnav('game');
  }

  const Game = {
    /* 首页「今日挑战」横幅（注入 renderHome 顶部，不增瓦片） */
    homeBannerHTML() {
      const streak = GameStore.getStreak();
      const days = streak.days || 0;
      return `<div class="home-banner">
        <div class="home-banner-left">
          <div class="home-banner-ic">🔥</div>
          <div class="home-banner-txt">
            <div class="home-banner-title">今日挑战</div>
            <div class="home-banner-sub">连续打卡 ${days} 天 · 再来一关拿星星！</div>
          </div>
        </div>
        <button class="btn orange home-banner-btn" data-act="game-start-streak">再玩一关 →</button>
      </div>`;
    },

    /* 游戏主页（选关 / 音标挑战 / 复习入口） */
    async renderHome(view) {
      activeView = view;
      activeEngine = null;
      reviewMode = false;
      const levels = await loadLevels();
      const progress = GameStore.loadProgress();
      const reviewCount = GameStore.getReview().length;
      if (!progress.unlockedLevels || !progress.unlockedLevels.length) {
        GameStore.unlock(levels.length ? levels[0].id : '');
      }
      const progress2 = GameStore.loadProgress();
      const wordLevels = levels.filter((l) => l.type === 'words');
      const phLevels = levels.filter((l) => l.type === 'phonetics');
      const tileHTML = (l) => {
        const stars = progress2.stars[l.id] || 0;
        const unlocked = (progress2.unlockedLevels || []).indexOf(l.id) !== -1;
        const starStr = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
        return `<div class="game-level ${unlocked ? '' : 'game-lock'}" ${unlocked ? `data-act="game-start" data-level="${l.id}"` : ''}>
          <div class="game-level-ic">${l.type === 'words' ? '📚' : '🔤'}</div>
          <div class="game-level-body">
            <div class="game-level-title">${gEsc(l.title)}</div>
            <div class="game-level-meta">${l.type === 'words' ? '单词' : '音标'} · ${l.count} 题</div>
            <div class="game-stars">${unlocked ? starStr : '🔒 先玩前面的关卡'}</div>
          </div>
        </div>`;
      };
      const html = topbar({ title: '🎮 游戏乐园' }) + `<div class="main game-home">
        <div class="game-hero">
          <div class="hello">🎮 游戏乐园</div>
          <div class="sub">玩着玩着就把单词记住啦！每天来挑战，连签拿星星～</div>
        </div>
        <div class="section-title">📚 单词闯关</div>
        <div class="game-grid">${wordLevels.map(tileHTML).join('')}</div>
        <div class="section-title">🔤 音标挑战</div>
        <div class="game-grid">${phLevels.map(tileHTML).join('')}</div>
        <div class="game-review" data-act="game-review">
          <span class="game-review-ic">🔁</span>
          <span class="game-review-txt">复习 ${reviewCount} 个易错词</span>
          <span class="game-review-go">去巩固 →</span>
        </div>
      </div>` + bottomnav('game');
      view.innerHTML = html;
    },

    /* 单局闯关 */
    async renderPlay(view, levelId) {
      activeView = view;
      reviewMode = false;
      const levels = await loadLevels();
      const level = levels.find((l) => l.id === levelId);
      if (!level) {
        view.innerHTML = topbar({ title: '🎮 游戏乐园', back: '#/game' }) + `<div class="main center"><div style="font-size:48px">🧩</div><div class="h-title">关卡不见了</div></div>` + bottomnav('game');
        return;
      }
      view.innerHTML = topbar({ title: '🎮 游戏乐园', back: '#/game' }) + `<div class="main center"><div style="font-size:48px">⏳</div><div class="h-sub">正在准备题目…</div></div>` + bottomnav('game');
      const engine = new GameEngine();
      activeEngine = engine;
      try {
        await engine.start(level);
      } catch (e) {
        view.innerHTML = topbar({ title: '🎮 游戏乐园', back: '#/game' }) + `<div class="main center"><div style="font-size:48px">🚧</div><div class="h-title">这个关卡还在录制中</div></div>` + bottomnav('game');
        return;
      }
      if (!engine.queue.length) {
        view.innerHTML = topbar({ title: '🎮 游戏乐园', back: '#/game' }) + `<div class="main center"><div style="font-size:48px">📭</div><div class="h-sub">这个关卡暂时没有题目</div></div>` + bottomnav('game');
        return;
      }
      renderQuestion();
    },

    /* 复习关（从 reviewPool 抽题） */
    async renderReview(view) {
      activeView = view;
      reviewMode = true;
      const cards = GameStore.getReview();
      if (!cards.length) {
        view.innerHTML = topbar({ title: '🎮 游戏乐园', back: '#/game' }) + `<div class="main game-review-page"><div class="game-review"><div class="game-empty">
          <div class="game-empty-ic">🎉</div>
          <div class="h-title">还没有要复习的词</div>
          <div class="muted">玩几关，把做错的词放进这里就会出现了～</div>
        </div></div></div>` + bottomnav('game');
        return;
      }
      const engine = new GameEngine();
      activeEngine = engine;
      await engine.startReview(cards);
      renderQuestion();
    },

    /* 统一事件入口（由 app.js 单点转发） */
    onAct(act, t, e) {
      try {
        if (act === 'game-start') {
          const id = t.dataset.level;
          if (id) location.hash = '#/game/play/' + id;
        } else if (act === 'game-review') {
          location.hash = '#/game/review';
        } else if (act === 'game-home') {
          location.hash = '#/';
        } else if (act === 'game-replay') {
          location.hash = '#/game';
        } else if (act === 'game-start-streak' || act === 'game-challenge') {
          location.hash = '#/game';
        } else if (act === 'game-sound') {
          // 🔴 红线：仅在点击手势内【同步】调用 TTS，绝不包 setTimeout/async
          if (t.dataset.text) TTS.speak(t.dataset.text);
        } else if (act === 'game-answer') {
          if (answeredThisQ || !activeEngine) return;
          const i = +(t.dataset.i);
          const q = activeEngine.current();
          if (!q) return;
          const res = activeEngine.answer(i);
          answeredThisQ = true;
          showMCFeedback(res.correct, q, i);
        } else if (act === 'game-next') {
          if (!activeEngine) return;
          const q = activeEngine.current();
          if (q && q.qt === 'spell' && !answeredThisQ) activeEngine.submit(false);
          const hasNext = activeEngine.next();
          answeredThisQ = false;
          if (hasNext) renderQuestion();
          else renderSettle();
        } else if (act === 'game-spell-tile') {
          GameSpell.onTile(+(t.dataset.i));
        } else if (act === 'game-spell-retry') {
          GameSpell.retry();
        }
      } catch (err) {
        console.warn('Game.onAct error:', err);
      }
    },

    /* 自检：四种题型均可构造不抛错（供冒烟使用） */
    __selfTest() {
      try {
        const wItem = { en: 'apple', zh: '苹果', ph: '/ˈæpl/', phonics: 'a-pp-le' };
        const pItem = { sym: '/iː/', say: 'ee', mnemonic: { zh: '衣' }, image: '🐝', examples: [{ en: 'sheep', zh: '绵羊' }] };
        const poolW = [wItem, { en: 'book', zh: '书', ph: '/bʊk/' }, { en: 'cat', zh: '猫', ph: '/kæt/' }];
        const poolP = [pItem, { sym: '/æ/', say: 'at', mnemonic: { zh: '哎' }, image: '🐱', examples: [{ en: 'cat', zh: '猫' }] }];
        QuestionBuilder.build(wItem, 'listenPic', 'words', poolW);
        QuestionBuilder.build(wItem, 'listenWord', 'words', poolW);
        QuestionBuilder.build(wItem, 'listenPhoneme', 'words', poolW);
        QuestionBuilder.build(wItem, 'spell', 'words', poolW);
        QuestionBuilder.build(pItem, 'listenPic', 'phonetics', poolP);
        QuestionBuilder.build(pItem, 'listenWord', 'phonetics', poolP);
        QuestionBuilder.build(pItem, 'listenPhoneme', 'phonetics', poolP);
        return true;
      } catch (e) { return false; }
    },
  };

  window.Game = Game;
  window.GameStore = GameStore;
})();
