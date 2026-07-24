/* ============ 小学英语零基础乐园 · M1 应用逻辑 ============ */
'use strict';

/* 全局提示 */
let toastTimer = null;
function toast(msg) {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1600);
}
window.toast = toast;

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* 当前单元状态（模块级，避免重复加载） */
let cur = null;       // { book, unit, data }
let flash = null;     // { idx, flipped }
let pkLesson = null;  // 当前自然拼读课程
let pkState = null;   // 听音拼词状态机
let phoneticsEx = []; // 当前音标详情页的例词英文列表（供“听全部例词”使用）

/* 跨 primary / middle 查找某册元数据 */
async function findBook(bookId) {
  const books = await Data.books();
  return (books.primary || []).concat(books.middle || []).find((b) => b.id === bookId) || null;
}

/* 依次朗读一组文本：在点击手势内【同步】对每项调用 TTS.speak，
   浏览器 Web Speech API 会自动顺序排队播放。绝不用 setTimeout 把后续发声移出手势（TTS 红线）。 */
function speakSequence(list) {
  if (!list || !list.length) return;
  list.forEach((t) => { if (t) TTS.speak(t); }); // 全部在手势内同步，浏览器自动顺序排队
}

/* 单元内容缺失时的友好卡片（数据未就绪 / 仍在录制） */
function missingUnitCard(book) {
  return `${topbar({ title: '单元待补充', back: '#/en/book/' + book })}<div class="main center">
    <div style="font-size:60px">🚧</div>
    <div class="h-title">这个单元还在录制中</div>
    <div class="h-sub">小老师正在努力补充内容，先去学其他单元吧～</div>
  </div>${bottomnav('books')}`;
}

/* ---------- 顶部栏 / 底部导航 ---------- */
function topbar({ title = '', back = null, cls = '' } = {}) {
  const backBtn = back
    ? `<button class="topbar-back" data-act="nav" data-hash="${esc(back)}" aria-label="返回">‹</button>`
    : '';
  return `<header class="topbar ${cls}">
    ${backBtn}
    <div class="topbar-title">${esc(title)}</div>
  </header>`;
}
const NAV = [
  { id: 'home', ic: '🏠', label: '首页', hash: '#/en' },
  { id: 'books', ic: '📚', label: '课本', hash: '#/en/books' },
  { id: 'basics', ic: '🔤', label: '基础', hash: '#/en/basics' },
  { id: 'phrases', ic: '💬', label: '短句', hash: '#/en/phrases' },
  { id: 'me', ic: '⭐', label: '我的', hash: '#/en/me' },
  { id: 'exercises', ic: '📝', label: '练习', hash: '#/en/exercises' },
  { id: 'hall', ic: '🏠', label: '大厅', hash: '#/' },
  { id: 'math', ic: '🔢', label: '数学', hash: '#/math' },
];
function bottomnav(active) {
  return `<nav class="bottomnav">${NAV.map((n) =>
    `<button data-act="nav" data-hash="${n.hash}" class="${n.id === active ? 'active' : ''}">
       <span class="ic">${n.ic}</span><span>${n.label}</span></button>`).join('')}</nav>`;
}

/* ============ 学科大厅 + 路由迁移兼容层 ============ */
/* 学科入口配置：英语（#/en）/ 数学（#/math）/ 语文（#/ch 预留空态）。 */
const SUBJECTS = [
  { id: 'en', ic: '🔤', title: '英语', desc: '单词·拼读·练习', meta: '已学多单元', hash: '#/en', cls: 'en' },
  { id: 'math', ic: '🔢', title: '数学', desc: '口算·几何·方程', meta: '小学1-6/初中7-9', hash: '#/math', cls: 'math' },
  { id: 'ch', ic: '📚', title: '语文', desc: '拼音·识字·古诗', meta: '小学1-6/初中7-9', hash: '#/ch', cls: 'ch' },
];

/* 兼容重定向层：旧英语根路径（无 #/en 前缀）一律改写为 #/en 前缀，
   保证旧的收藏夹 / 已安装 PWA 缓存的 start_url 仍然可正常进入英语模块。
   注意：#/（学科大厅）不在列表内，不会被命中。 */
const LEGACY_EN = ['#/books', '#/basics', '#/phonics', '#/phonetics', '#/phrases',
  '#/me', '#/game', '#/path', '#/exercises', '#/unit/', '#/flash/', '#/book/'];
function legacyEnglishRedirect(h) {
  if (LEGACY_EN.some((p) => h === p || h.startsWith(p))) {
    location.hash = '#/en' + h.slice(1); // '#/books' -> '#/en/books'
    return true;                          // 已改写，hashchange 会再次触发 route()
  }
  return false;
}
/* 去掉 #/en 前缀，恢复成“虚拟英语 hash”（#/en/books -> #/books；#/en -> #/）。 */
function stripEn(h) {
  const r = h.slice(4);
  return r ? '#' + r : '#/';
}

/* ---------- 学科大厅（#/ 落地页，无底部导航） ---------- */
function renderSubjectHall(view) {
  const cards = SUBJECTS.map((s) => `
    <div class="subj-card ${s.cls}" data-act="nav" data-hash="${esc(s.hash)}">
      <div class="subj-ic">${s.ic}</div>
      <div class="subj-body">
        <div class="subj-title">${esc(s.title)}</div>
        <div class="subj-desc">${esc(s.desc)}</div>
      </div>
      <div class="subj-meta">${esc(s.meta || '')}</div>
      <div class="subj-go">›</div>
    </div>`).join('');
  view.innerHTML = `
    <header class="topbar subj-topbar"><div class="topbar-title">🎓 学科乐园</div></header>
    <div class="main subj-hall">
      <div class="subj-hero">
        <div class="hello">你好呀，小勇士！👋</div>
        <div class="subj-sub">先选一个喜欢的学科开始吧～</div>
      </div>
      <div class="subj-grid">${cards}</div>
    </div>`;
}

/* ---------- 语文预留空态（#/ch，无底部导航） ---------- */
function renderChineseSoon(view) {
  view.innerHTML = topbar({ title: '📚 语文' }) +
    `<div class="main center"><div style="font-size:60px">🚧</div>
      <div class="h-title">语文还在准备中</div>
      <div class="h-sub">小老师正在努力备课，先去玩英语和数学吧～</div>
      <button class="btn" data-act="nav" data-hash="#/">← 返回学科大厅</button></div>`;
}

/* ============ 路由 ============ */
function route() {
  const h = location.hash || '#/';
  const view = document.getElementById('view');
  if (h === '#/') return renderSubjectHall(view);                 // ① 学科大厅（新）
  if (legacyEnglishRedirect(h)) return;                           // ② 兼容层：旧英语根路径 -> #/en 前缀
  if (h.startsWith('#/en')) return dispatchEnglishCore(view, stripEn(h)); // ③ 英语（含 exercises/game/path）
  if (h.startsWith('#/math')) return dispatchMath(view, h);        // ④ 数学
  if (h.startsWith('#/ch')) return dispatchChinese(view, h);        // ⑤ 语文模块
  return renderSubjectHall(view);                                 // ⑥ 兜底 -> 大厅
}

/* 原 route() 内全部英语分支整体搬入；h 为去掉 #/en 前缀的“虚拟英语 hash”（#/ 表示英语首页）。 */
function dispatchEnglishCore(view, h) {
  if (h.startsWith('#/unit/')) {
    const [, , book, unit] = h.split('/');
    return renderUnit(view, book, unit);
  }
  if (h.startsWith('#/flash/')) {
    const [, , book, unit] = h.split('/');
    return renderFlash(view, book, unit);
  }
  if (h.startsWith('#/book/')) {
    const [, , book] = h.split('/');
    return renderUnits(view, book);
  }
  if (h === '#/phonics') return renderPhonicsHome(view);
  if (h.startsWith('#/phonics/level/')) {
    const id = h.split('/')[3];
    return renderPhonicsLevel(view, id);
  }
  if (h.startsWith('#/phonics/lesson/')) {
    const [, , , lv, id] = h.split('/');
    return renderPhonicsLesson(view, lv, id);
  }
  if (h === '#/phonetics') return renderPhoneticsHome(view);
  if (h === '#/phonetics-table') return renderPhoneticsTable(view);
  if (h.startsWith('#/phonetics/')) {
    const [, , group, idx] = h.split('/');
    return renderPhoneticsDetail(view, group, idx);
  }
  if (h === '#/books') return renderBooks(view);
  if (h === '#/basics') return renderBasics(view);
  if (h.startsWith('#/basics/')) {
    const kind = h.split('/')[2];
    return renderBasicsDetail(view, kind);
  }
  if (h === '#/me') return renderMe(view);
  if (h === '#/game') return Game.renderHome(view);
  if (h.startsWith('#/game/play/')) {
    const id = h.split('/')[3];
    return Game.renderPlay(view, id);
  }
  if (h === '#/game/review') return Game.renderReview(view);
  if (h === '#/phrases') return Phrases.renderBrowse(view);
  if (h.startsWith('#/phrases/')) {
    const catId = h.split('/')[2];
    return Phrases.renderDetail(view, catId);
  }
  // M16 30 天学习路径
  if (h === '#/path' || h === '#/path/today') return Path.renderPath(view);
  if (h === '#/path/done') return Path.renderPathDone(view);
  if (h.startsWith('#/path/day/')) {
    const n = parseInt(h.split('/')[3], 10) || 1;
    return Path.renderPathDay(view, n);
  }
  /* —— 英语练习模块 exercises —— */
  if (h === '#/exercises') return Exercises.renderHome(view);
  if (h.startsWith('#/exercises/practice/')) {
    const parts = h.split('/');
    return Exercises.renderPractice(view, parts[3], parts[4]);
  }
  if (h.startsWith('#/exercises/challenge/')) {
    const parts = h.split('/');
    return Exercises.renderChallenge(view, parts[3], parts[4]);
  }
  if (h === '#/exercises/result') return Exercises.renderResult(view);
  if (h === '#/exercises/wrong') return Exercises.renderWrong(view);
  return renderHome(view); // 兜底（虚拟 #/）即英语首页
}

/* 数学模块分支（#/math*）。 */
function dispatchMath(view, h) {
  if (h === '#/math') return MathMod.renderHome(view);
  if (h.startsWith('#/math/practice/')) {
    const p = h.split('/');
    return MathMod.renderPractice(view, p[3], p[4]);
  }
  if (h.startsWith('#/math/challenge/')) {
    const p = h.split('/');
    return MathMod.renderChallenge(view, p[3], p[4]);
  }
  if (h === '#/math/result') return MathMod.renderResult(view);
  if (h === '#/math/wrong') return MathMod.renderWrong(view);
  return MathMod.renderHome(view);
}

/* 语文学科分支（#/ch*）。镜像 dispatchMath，仅前缀 ch / 调用 ChiMod。 */
function dispatchChinese(view, h) {
  if (h === '#/ch') return ChiMod.renderHome(view);
  if (h === '#/ch/pinyin' || h === '#/ch/shizi' || h === '#/ch/ciyu' || h === '#/ch/gushi') {
    const t = h.split('/')[2];
    return ChiMod.renderTopic(view, t);
  }
  if (h.startsWith('#/ch/practice/')) {
    const p = h.split('/');
    return ChiMod.renderPractice(view, p[3], p[4]);
  }
  if (h.startsWith('#/ch/challenge/')) {
    const p = h.split('/');
    return ChiMod.renderChallenge(view, p[3], p[4]);
  }
  if (h === '#/ch/result') return ChiMod.renderResult(view);
  if (h === '#/ch/wrong') return ChiMod.renderWrong(view);
  if (h === '#/ch/me') return ChiMod.renderMe(view);
  return ChiMod.renderHome(view); // 兜底（含原 renderChineseSoon 降级语义）
}

/* ============ 首页（英语） ============ */
async function renderHome(view) {
  const d = Store.all();
  const visited = Object.keys(d.units).length;
  const known = Object.values(d.words).filter((v) => v === 1).length;
  // 动态“继续学习”：指向 Store 记录的最后一个访问单元；否则默认 p3a/u1
  let ctaHash = '#/en/unit/p3a/u1';
  let ctaLabel = '三年级上册 U1';
  const unitKeys = Object.keys(d.units);
  if (unitKeys.length) {
    const lastKey = unitKeys[unitKeys.length - 1];
    const parts = lastKey.split('/');
    const bk = await findBook(parts[0] || '');
    ctaHash = `#/en/unit/${parts[0]}/${parts[1]}`;
    ctaLabel = `${(bk && bk.name) || parts[0]} ${String(parts[1] || '').toUpperCase()}`;
  }
  const pathBanner = (window.Path && Path.homeBannerHTML) ? Path.homeBannerHTML() : '';
  view.innerHTML = `
    ${topbar({ title: '🐱 英语乐园' })}
    <div class="main home">
      ${pathBanner}
      <div class="home-hero">
        <div class="hello">你好呀，小勇士！👋</div>
        <div class="sub">今天也来和英语做朋友吧～ 点一下就能听到发音哦。</div>
        <button class="btn home-cta" data-act="nav" data-hash="${ctaHash}">▶ 继续学习 · ${ctaLabel}</button>
      </div>

      <div class="home-grid">
        <div class="home-tile" data-act="nav" data-hash="#/en/phonics">
          <div class="badge" style="background:#E6FBF7;color:var(--green)">🧩</div>
          <div><h3>自然拼读</h3><div class="meta">见词能读 · 听音拼词</div></div>
        </div>
        <div class="home-tile" data-act="nav" data-hash="#/en/phonetics">
          <div class="badge" style="background:#FFF3E6;color:var(--orange)">🔤</div>
          <div><h3>音标馆</h3><div class="meta">口型 · 例词 · 听辨</div></div>
        </div>
        <div class="home-tile" data-act="nav" data-hash="#/en/books">
          <div class="badge" style="background:var(--blue-soft);color:var(--blue)">📚</div>
          <div><h3>课本学习</h3><div class="meta">8 册 · 跟着教材学</div></div>
        </div>
        <div class="home-tile" data-act="nav" data-hash="#/en/me">
          <div class="badge" style="background:#F0E9FF;color:var(--purple)">⭐</div>
          <div><h3>我的进步</h3><div class="meta">已掌握 ${known} 词 · 学过 ${visited} 单元</div></div>
        </div>
      </div>
    </div>
    ${bottomnav('home')}`;
  if (window.Path && Path.maybeShowReminder) Path.maybeShowReminder();
}

/* ============ 课本选择 ============ */
async function renderBooks(view) {
  view.innerHTML = `${topbar({ title: '选择课本', back: '#/en/books' })}<div class="main"><div class="h-title">选择课本</div><div class="h-sub">小学 8 册 + 初中 5 册 · 跟着教材学</div><div id="booklist" class="grid cols-2">加载中…</div></div>${bottomnav('books')}`;
  const books = await Data.books();
  const card = (b) => `
    <div class="card book-card" data-act="nav-book" data-id="${b.id}">
      <div class="grade">${b.grade || ''}</div>
      <h3>${esc(b.name)}</h3>
      <div class="meta">${b.units.length} 个单元</div>
      <span class="tag">查看单元 →</span>
    </div>`;
  const primHtml = (books.primary || []).map(card).join('');
  const midTitle = `<div class="section-title" style="grid-column:1/-1">🏫 初中 · Go for it!</div>`;
  const midHtml = (books.middle || []).map(card).join('');
  document.getElementById('booklist').innerHTML = primHtml + midTitle + midHtml;
}

/* ============ 某册的单元列表 ============ */
async function renderUnits(view, bookId) {
  const book = await findBook(bookId);
  if (!book) {
    view.innerHTML = `${topbar({ title: '找不到课本', back: '#/en/books' })}<div class="main center">📚 找不到这本课本</div>${bottomnav('books')}`;
    return;
  }
  view.innerHTML = `${topbar({ title: book.name, back: '#/en/books' })}<div class="main">
    <div class="h-title">${esc(book.name)}</div>
    <div class="h-sub">点击单元开始学习</div>
    <div class="grid cols-2" id="ulist"></div>
  </div>${bottomnav('books')}`;
  document.getElementById('ulist').innerHTML = book.units.map((u) => {
    const p = Store.unitProgress(bookId, u.id);
    const done = p >= 100;
    return `<div class="card book-card" data-act="nav-unit" data-book="${bookId}" data-unit="${u.id}">
      <div class="grade" style="background:#E6FBF7;color:var(--green)">${u.id.replace(/^u(\d+)/, '$1')}</div>
      <h3>${esc(u.title)}</h3>
      <div class="meta">${done ? '✅ 已完成' : '学习进度 ' + p + '%'}</div>
    </div>`;
  }).join('');
}

/* ============ 单元学习（核心） ============ */
async function renderUnit(view, book, unit) {
  if (!cur || cur.book !== book || cur.unit !== unit) {
    view.innerHTML = `${topbar({ title: '正在打开课文…', back: '#/en/book/' + book })}<div class="main center">📖 正在打开课文…</div>${bottomnav('books')}`;
    try {
      const data = await Data.unit(book, unit);
      if (!data || !Array.isArray(data.words)) throw new Error('bad unit data');
      cur = { book, unit, data };
      Store.recordUnitVisit(book, unit, data.words.map((w) => w.en));
    } catch (err) {
      // 内容未录制 / 数据缺失：渲染友好卡片，避免卡在“正在打开课文…”
      view.innerHTML = missingUnitCard(book);
      return;
    }
  }
  const d = cur.data;
  const bk = await findBook(book);
  const bookName = (bk && bk.name) || book;
  view.innerHTML = `
    ${topbar({ title: d.title, back: '#/en/book/' + book })}
    <div class="main">
      <div class="h-title">${esc(d.title)}</div>
      <div class="h-sub">${esc(d.subtitle || '')}</div>

      <div class="tabs">
        <button data-act="tab" data-tab="words" class="active">📝 单词</button>
        <button data-act="tab" data-tab="text">💬 课文</button>
        <button data-act="tab" data-tab="grammar">📐 语法</button>
        <button data-act="tab" data-tab="quiz">✏️ 练习</button>
        <button class="btn orange" style="padding:0 18px;min-height:48px" data-act="nav" data-hash="#/en/flash/${book}/${unit}">🃏 闪卡</button>
      </div>
      <div id="tabbody"></div>
    </div>
    ${bottomnav('books')}`;
  renderTab('words');
}

function renderTab(tab) {
  const body = document.getElementById('tabbody');
  if (!body || !cur) return;
  // 高亮
  document.querySelectorAll('.tabs button[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  const d = cur.data;
  if (tab === 'words') {
    body.innerHTML = d.words.map((w) => {
      const known = Store.isWordKnown(cur.book, cur.unit, w.en);
      return `<div class="word-card">
        <button class="play" data-act="play-word" data-text="${esc(w.en)}">▶</button>
        <div style="flex:1" data-act="play-word" data-text="${esc(w.en)}">
          <div class="en">${esc(w.en)} <span class="ph">${esc(w.ph || '')}</span>${w.phonics ? ` <span class="pk">${esc(w.phonics)}</span>` : ''}</div>
          <div class="zh">${esc(w.zh)}</div>
          <div class="ex">${esc(w.ex || '')} ${esc(w.exzh || '')}</div>
        </div>
        <span class="star ${known ? 'on' : ''}" data-act="star-word" data-en="${esc(w.en)}">${known ? '★' : '☆'}</span>
      </div>`;
    }).join('');
  } else if (tab === 'text') {
    if (!Array.isArray(d.dialogue) || d.dialogue.length === 0) {
      body.innerHTML = '<div class="muted">这个单元还没有对话内容～</div>';
      return;
    }
    body.innerHTML = `<div class="section-title">💬 跟读句子（点 ▶ 听，跟着念）</div>` +
      d.dialogue.map((l) => `<div class="line">
        <button class="play" data-act="play-word" data-text="${esc(l.en)}">▶</button>
        <div style="flex:1" data-act="play-word" data-text="${esc(l.en)}">
          <div class="en">${esc(l.en)}</div><div class="zh">${esc(l.zh)}</div>
        </div></div>`).join('');
  } else if (tab === 'grammar') {
    if (!Array.isArray(d.grammar) || d.grammar.length === 0) {
      body.innerHTML = '<div class="muted">这个单元还没有语法讲解～</div>';
      return;
    }
    body.innerHTML = `<div class="section-title">📐 语法小要点</div>` +
      d.grammar.map((g) => `<div class="grammar"><div class="pt">${esc(g.point)}</div><div>${esc(g.desc)}</div><div class="ex">例句：${esc(g.ex)}</div></div>`).join('');
  } else if (tab === 'quiz') {
    window.__qidx = 0;
    renderQuiz(body, 0);
  }
}

/* ---------- 单元练习 ---------- */
function renderQuiz(body, idx) {
  window.__qidx = idx;
  const quiz = Array.isArray(cur.data.quiz) ? cur.data.quiz : [];
  const q = quiz[idx];
  if (!q) {
    body.innerHTML = `<div class="card center"><div style="font-size:48px">🎉</div><div class="h-title">做完啦！</div><div class="muted">你真棒，继续加油～</div>
      <button class="btn green" data-act="nav" data-hash="#/en/unit/${cur.book}/${cur.unit}">返回单元</button></div>`;
    return;
  }
  let html = `<div class="quiz-q">第 ${idx + 1} 题 / 共 ${quiz.length} 题　${esc(q.question)}</div>`;
  if (q.type === 'listen_choose') {
    html += `<button class="btn orange" data-act="quiz-play" data-text="${esc(q.audio)}">🔊 听一听</button>`;
  }
  html += `<div id="opts" style="margin-top:14px">` +
    q.options.map((o, i) => `<button class="quiz-opt" data-act="quiz-opt" data-i="${i}">${esc(o)}</button>`).join('') +
    `</div><div id="fb"></div>`;
  body.innerHTML = html;
}

/* ============ 闪卡模式 ============ */
async function renderFlash(view, book, unit) {
  if (!cur || cur.book !== book || cur.unit !== unit) {
    try {
      const data = await Data.unit(book, unit);
      if (!data || !Array.isArray(data.words)) throw new Error('bad unit data');
      cur = { book, unit, data };
      Store.recordUnitVisit(book, unit, data.words.map((w) => w.en));
    } catch (err) {
      view.innerHTML = missingUnitCard(book);
      return;
    }
  }
  flash = { idx: 0, flipped: false };
  const bk = await findBook(book);
  const bookName = (bk && bk.name) || book;
  view.innerHTML = `
    ${topbar({ title: '🃏 闪卡记忆', back: '#/en/unit/' + book + '/' + unit })}
    <div class="main">
      <div class="h-title">🃏 闪卡记忆</div>
      <div class="h-sub">点卡片翻面看意思 · 点 ⭐ 标记已会</div>
      <div class="flash-wrap" id="flashwrap"></div>
    </div>
    ${bottomnav('books')}`;
  drawFlash();
}

function drawFlash() {
  const wrap = document.getElementById('flashwrap');
  if (!wrap || !flash || !cur) return;
  const w = cur.data.words[flash.idx];
  const known = Store.isWordKnown(cur.book, cur.unit, w.en);
  wrap.innerHTML = `
    <div class="flash ${flash.flipped ? 'flipped' : ''}" data-act="flip">
      <div class="flash-inner">
        <div class="flash-face flash-front">
          <button class="play2" data-act="play-word" data-text="${esc(w.en)}">▶</button>
          <div class="big">${esc(w.en)}</div>
          <div class="small">${esc(w.ph || '')}${w.phonics ? ' · ' + esc(w.phonics) : ''} · 点我翻面</div>
        </div>
        <div class="flash-face flash-back">
          <div class="big">${esc(w.zh)}</div>
          <div class="small">${esc(w.ex || '')}</div>
          <div class="small">${esc(w.exzh || '')}</div>
        </div>
      </div>
    </div>
    <div class="flash-actions">
      <button class="btn secondary" data-act="flash-prev">← 上一个</button>
      <button class="btn ${known ? 'green' : 'ghost'}" data-act="star-word" data-en="${esc(w.en)}">${known ? '★ 已会' : '☆ 标记会了'}</button>
      <button class="btn" data-act="flash-next">下一个 →</button>
    </div>
    <div class="muted">${flash.idx + 1} / ${cur.data.words.length}</div>`;
}

/* ============ 基础入门 ============ */
async function renderBasics(view) {
  view.innerHTML = `${topbar({ title: '🔤 基础入门', back: '#/en/basics' })}<div class="main">
    <div class="h-title">🔤 基础入门</div>
    <div class="h-sub">零基础先来玩这些，打好底子！</div>
    <div class="grid cols-2">
      <div class="card book-card" data-act="nav" data-hash="#/en/basics/letters"><div class="grade" style="background:#FFF3E6;color:var(--orange)">A</div><h3>字母 ABC</h3><div class="meta">26 个字母发音</div></div>
      <div class="card book-card" data-act="nav" data-hash="#/en/basics/greetings"><div class="grade" style="background:#E6FBF7;color:var(--green)">嗨</div><h3>日常问候</h3><div class="meta">你好 / 谢谢 / 再见</div></div>
      <div class="card book-card" data-act="nav" data-hash="#/en/basics/numbers"><div class="grade" style="background:#F0E9FF;color:var(--purple)">1</div><h3>数字 1-10</h3><div class="meta">数数我会啦</div></div>
      <div class="card book-card" data-act="nav" data-hash="#/en/phonics"><div class="grade" style="background:#E6FBF7;color:var(--green)">拼</div><h3>自然拼读</h3><div class="meta">见词能读 · 听音拼词</div></div>
      <div class="card book-card" data-act="nav" data-hash="#/en/phonetics"><div class="grade" style="background:#FFF3E6;color:var(--orange)">标</div><h3>音标馆</h3><div class="meta">口型 · 例词 · 听辨</div></div>
    </div>
  </div>${bottomnav('basics')}`;
}

async function renderBasicsDetail(view, kind) {
  const map = { letters: '字母 ABC', greetings: '日常问候', numbers: '数字 1-10' };
  view.innerHTML = `${topbar({ title: map[kind] || '基础', back: '#/en/basics' })}<div class="main">
    <div class="h-title">${map[kind] || '基础'}</div>
    <div class="h-sub">点任意一条听发音</div>
    <div id="blist"></div></div>${bottomnav('basics')}`;
  const b = await Data.basics();
  let items = [];
  if (kind === 'letters') items = b.letters.map((x) => ({ text: x.en, sub: x.word, zh: x.zh }));
  if (kind === 'greetings') items = b.greetings.map((x) => ({ text: x.en, zh: x.zh }));
  if (kind === 'numbers') items = b.numbers.map((x) => ({ text: x.en, sub: x.num, zh: x.zh }));
  const cols = kind === 'letters' ? 6 : kind === 'numbers' ? 5 : 2;
  document.getElementById('blist').innerHTML = `
    <div class="bgrid cols-${cols}">
      ${items.map((it) => `
        <div class="bcell" data-act="play-word" data-text="${esc(it.text)}">
          <div class="b-main">${esc(it.text)}</div>
          ${it.sub ? `<div class="b-sub">${esc(it.sub)}</div>` : ''}
          <div class="b-zh">${esc(it.zh)}</div>
        </div>`).join('')}
    </div>`;
}

/* ============ 音标口型示意图 ============ */
/**
 * 根据口型类型绘制风格化嘴型（纯内联 SVG，离线可用）。
 * @param {string} type 口型：round/open/wide/spread/closed/neutral
 * @param {boolean} [showTongue] 是否显示舌位圆点（元音显示，辅音大部分不显示）
 */
function mouthSVG(type, showTongue) {
  let mouth = '';
  switch (type) {
    case 'round': mouth = `<ellipse cx="60" cy="80" rx="14" ry="14" fill="#FF8A4C"/>`; break;
    case 'open': mouth = `<ellipse cx="60" cy="76" rx="20" ry="27" fill="#FF8A4C"/>`; break;
    case 'wide': mouth = `<path d="M28 78 Q60 60 92 78 Q60 88 28 78 Z" fill="#FF8A4C"/>`; break;
    case 'spread': mouth = `<path d="M32 78 Q60 70 88 78 Q60 84 32 78 Z" fill="#FF8A4C"/>`; break;
    case 'closed': mouth = `<rect x="40" y="76" width="40" height="6" rx="3" fill="#FF8A4C"/>`; break;
    case 'neutral': mouth = `<ellipse cx="60" cy="78" rx="17" ry="15" fill="#FF8A4C"/>`; break;
    default: mouth = `<ellipse cx="60" cy="78" rx="22" ry="14" fill="#FF8A4C"/>`;
  }
  // 元音显示舌位圆点：圆/大口音舌尖靠下，扁口音舌居中偏上，这里以统一圆点示意
  const tongue = showTongue ? `<circle cx="60" cy="84" r="6" fill="#FF5B7A" opacity="0.92"/>` : '';
  return `<svg viewBox="0 0 120 120" class="ph-mouth" aria-hidden="true">
    <circle cx="60" cy="60" r="52" fill="#E8F0FF" stroke="#cdddff" stroke-width="2"/>
    <circle cx="46" cy="46" r="4" fill="#2B3445"/>
    <circle cx="74" cy="46" r="4" fill="#2B3445"/>
    ${mouth}
    ${tongue}
  </svg>`;
}

/* ============ 自然拼读 ============ */
async function renderPhonicsHome(view) {
  const d = await Data.phonics();
  view.innerHTML = `${topbar({ title: '🧩 自然拼读', back: '#/en/basics' })}<div class="main">
    <div class="h-title">🧩 自然拼读</div>
    <div class="h-sub">先练字母音，再学拼读规则，见词能读！</div>
    <div class="grid cols-2" id="lvlist"></div>
  </div>${bottomnav('basics')}`;
  document.getElementById('lvlist').innerHTML = d.levels.map((l) => `
    <div class="card book-card" data-act="nav" data-hash="#/en/phonics/level/${l.id}">
      <div class="grade" style="background:#E6FBF7;color:var(--green)">${esc(l.id)}</div>
      <h3>${esc(l.name)}</h3>
      <div class="meta">${esc(l.desc)}</div>
    </div>`).join('');
}

async function renderPhonicsLevel(view, id) {
  const d = await Data.phonics();
  const level = d.levels.find((l) => l.id === id);
  if (!level) return renderPhonicsHome(view); // 非法 level id 降级，杜绝白屏
  view.innerHTML = `${topbar({ title: level.name, back: '#/en/phonics' })}<div class="main">
    <div class="h-title">${esc(level.name)}</div>
    <div class="h-sub">${esc(level.desc)}</div>
    <div class="grid cols-2" id="leslist"></div>
  </div>${bottomnav('basics')}`;
  document.getElementById('leslist').innerHTML = level.lessons.map((les) => `
    <div class="card book-card" data-act="nav" data-hash="#/en/phonics/lesson/${level.id}/${les.id}">
      <div class="grade" style="background:#FFF3E6;color:var(--orange)">${esc(les.id)}</div>
      <h3>${esc(les.title)}</h3>
      <div class="meta">${les.words.length} 个词</div>
    </div>`).join('');
}

async function renderPhonicsLesson(view, lv, id) {
  const d = await Data.phonics();
  const level = d.levels.find((l) => l.id === lv);
  if (!level) return renderPhonicsHome(view); // 非法 level id 降级
  const lesson = level.lessons.find((l) => l.id === id);
  if (!lesson) return renderPhonicsLevel(view, lv); // 非法 lesson id 降级
  pkLesson = lesson;
  pkState = null;
  view.innerHTML = `${topbar({ title: lesson.title, back: '#/en/phonics/level/' + lv })}<div class="main phonics-lesson">
    <div class="title-row">
      <div class="h-title">${esc(lesson.title)}</div>
      <button class="btn orange listen-inline" data-act="pk-play-all">🔊 听全部单词</button>
    </div>
    <div class="h-sub">点词听发音，跟着读；再玩「听音拼词」</div>
    <div class="pk-cue">${esc(lesson.cue || '')}</div>
    <div id="wlist"></div>
    <div class="card" style="margin-top:18px">
      <div class="section-title" style="margin-top:0">🎮 听音拼词</div>
      <div id="pkwrap"><button class="btn orange" data-act="pk-start">▶ 开始游戏</button></div>
    </div>
  </div>${bottomnav('basics')}`;
  document.getElementById('wlist').innerHTML = lesson.words.map((w) => `
    <div class="word-card">
      <span class="pk-img" aria-hidden="true">${esc(w.image || '🔤')}</span>
      <button class="play" data-act="play-word" data-text="${esc(w.en)}">▶</button>
      <div style="flex:1" data-act="play-word" data-text="${esc(w.en)}">
        <div class="en">${esc(w.en)} <span class="pk">${esc(w.phonics)}</span></div>
        <div class="zh">${esc(w.zh)}</div>
      </div>
      <button class="btn ghost" style="min-height:48px;padding:0 14px" data-act="play-parts" data-parts="${esc(w.phonics)}">🔤 拆读</button>
    </div>`).join('');
}

/* ---------- 听音拼词状态机 ---------- */
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function startSpell(lesson, idx) {
  const w = lesson.words[idx];
  const letters = w.en.toLowerCase().replace(/[^a-z]/g, '').split('');
  const tiles = shuffle([...letters]);
  pkState = { lesson, idx, word: w.en, zh: w.zh, letters, tiles, used: new Set(), typed: [], done: false };
  drawSpell();
}
function drawSpell() {
  const wrap = document.getElementById('pkwrap');
  if (!wrap || !pkState) return;
  const s = pkState;
  const slots = s.letters.map((c, i) => `<span class="pk-slot ${s.typed[i] ? 'filled' : ''}">${s.typed[i] || ''}</span>`).join('');
  const tiles = s.tiles.map((c, i) => s.used.has(i) ? '' : `<button class="pk-tile" data-act="pk-tile" data-i="${i}">${c}</button>`).join('');
  wrap.innerHTML = `
    <div class="pk-wordrow">
      <button class="btn orange" data-act="play-word" data-text="${esc(s.word)}">🔊 听一听</button>
      <button class="btn ghost" data-act="play-parts" data-parts="${esc(s.letters.join('-'))}">🔤 拆着读</button>
      <span class="muted">${esc(s.zh)}（${s.idx + 1}/${s.lesson.words.length}）</span>
    </div>
    <div class="pk-slots">${slots}</div>
    <div class="pk-tiles">${tiles}</div>
    <div id="pkfb"></div>`;
}
function checkSpell() {
  const s = pkState;
  const fb = document.getElementById('pkfb');
  const correct = s.typed.join('') === s.letters.join('');
  if (correct) {
    s.done = true;
    const last = s.idx + 1 >= s.lesson.words.length;
    fb.innerHTML = `<div class="quiz-fb ok">✅ 拼对啦！</div>` +
      (last ? `<button class="btn green" data-act="pk-finish">🎉 全部完成</button>` : `<button class="btn green" data-act="pk-next">下一个 →</button>`);
  } else {
    fb.innerHTML = `<div class="quiz-fb no">💡 再试一次吧</div><button class="btn" data-act="pk-retry">🔄 再试一次</button>`;
  }
}

/* ============ 音标馆 ============ */
async function renderPhoneticsHome(view) {
  const d = await Data.phonetics();
  view.innerHTML = `${topbar({ title: '🔤 音标馆', back: '#/en/basics' })}<div class="main">
    <div class="h-title">🔤 音标馆</div>
    <div class="h-sub">点音标看口型、听例词、玩听辨（共 ${d.vowels.length + d.consonants.length} 个）</div>
    <div class="section-title">🅰️ 元音（${d.vowels.length}）</div>
    <div class="ph-grid" id="vgrid"></div>
    <div class="section-title">🅱️ 辅音（${d.consonants.length}）</div>
    <div class="ph-grid" id="cgrid"></div>
    <div class="section-title">📋 音标速查</div>
    <button class="btn orange" data-act="nav" data-hash="#/en/phonetics-table" style="width:100%">📋 查看音标总表（48 个）</button>
  </div>${bottomnav('basics')}`;
  const tile = (g, i, p) => `<button class="ph-tile" data-act="nav" data-hash="#/en/phonetics/${g}/${i}">
    <span class="ph-img">${esc(p.image || '')}</span>
    <span class="ph-sym">${esc(p.sym)}</span>
    <span class="ph-mnemon">${esc(p.mnemonic ? p.mnemonic.zh : '')}</span>
  </button>`;
  document.getElementById('vgrid').innerHTML = d.vowels.map((p, i) => tile('vowels', i, p)).join('');
  document.getElementById('cgrid').innerHTML = d.consonants.map((p, i) => tile('consonants', i, p)).join('');
}

async function renderPhoneticsTable(view) {
  const d = await Data.ipaTable();
  const card = (p, kind) => `
    <div class="ipa-card ${kind}">
      <div class="ipa-card-sym">${esc(p.sym)}</div>
      <div class="ipa-card-zh">${esc(p.zh)}</div>
      <div class="ipa-card-letters">${esc(p.letters)}</div>
      <div class="ipa-card-words">${(p.words||[]).map((w)=>`<button class="ipa-word" data-act="play-word" data-text="${esc(w)}">${esc(w)}</button>`).join('')}</div>
    </div>`;
  window.__ipaWords = {
    vowels: (d.vowels||[]).map((p)=>(p.words&&p.words[0])||'').filter(Boolean),
    consonants: (d.consonants||[]).map((p)=>(p.words&&p.words[0])||'').filter(Boolean),
  };
  view.innerHTML = `${topbar({ title: '📋 音标总表', back: '#/en/phonetics' })}<div class="main">
    <div class="h-title">📋 音标总表</div>
    <div class="h-sub">48 个国际音标速查：点单词听发音（元音 ${d.vowels.length} · 辅音 ${d.consonants.length}）</div>
    <div class="section-title">🅰️ 元音（${d.vowels.length}）<button class="btn orange listen-inline ipa-listen" data-act="ipa-play-all" data-group="vowels">🔊 读一遍</button></div>
    <div class="ipa-grid">${d.vowels.map((p)=>card(p,'vowel')).join('')}</div>
    <div class="section-title">🅱️ 辅音（${d.consonants.length}）<button class="btn orange listen-inline ipa-listen" data-act="ipa-play-all" data-group="consonants">🔊 读一遍</button></div>
    <div class="ipa-grid">${d.consonants.map((p)=>card(p,'consonant')).join('')}</div>
  </div>${bottomnav('basics')}`;
}

async function renderPhoneticsDetail(view, group, idx) {
  const d = await Data.phonetics();
  const arr = d[group] || [];
  const p = arr[+idx];
  if (!p) return renderPhoneticsHome(view);
  phoneticsEx = (p.examples || []).map((x) => x.en);
  const firstEx = (p.examples && p.examples[0]) || { en: '', zh: '' };
  // M7：移除真人嘴型视频与 SVG 口型图，第一格改为「听发音」声音卡（见下方 .ph-sound）。
  const exHtml = p.examples.map((x) => `
    <div class="line">
      <button class="play" data-act="play-word" data-text="${esc(x.en)}">▶</button>
      <div style="flex:1" data-act="play-word" data-text="${esc(x.en)}">
        <div class="en">${esc(x.en)}</div><div class="zh">${esc(x.zh)}</div>
      </div>
    </div>`).join('');
  let pairHtml = '';
  if (p.pair) {
    pairHtml = `<div class="card" style="margin-top:16px">
      <div class="section-title" style="margin-top:0">🔊 最小对立听辨</div>
      <div class="h-sub" style="margin-bottom:10px">${esc(p.pair.q)}</div>
      <div class="row">
        <button class="btn orange" data-act="play-word" data-text="${esc(p.pair.words[0])}">🔊 听 A</button>
        <button class="btn orange" data-act="play-word" data-text="${esc(p.pair.words[1])}">🔊 听 B</button>
      </div>
      <div style="margin-top:12px">
        <button class="quiz-opt" data-act="ph-pair-opt" data-i="0" data-answer="${p.pair.answer}" data-word="${esc(p.pair.words[0])}">${esc(p.pair.words[0])}</button>
        <button class="quiz-opt" data-act="ph-pair-opt" data-i="1" data-answer="${p.pair.answer}" data-word="${esc(p.pair.words[1])}">${esc(p.pair.words[1])}</button>
      </div>
      <div id="phfb"></div>
    </div>`;
  }
  view.innerHTML = `${topbar({ title: p.sym || p.name, back: '#/en/phonetics' })}<div class="main">
    <div class="card ph-detail">
      <div class="ph-visual">
        <div class="ph-visual-cell ph-sound" data-act="play-phoneme" data-text="${esc(p.say || firstEx.en || p.sym)}">
          <button class="ph-sound-btn" type="button" aria-label="听发音">🔊<span class="ph-sound-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span></button>
          <div class="ph-sound-sym">${esc(p.sym)}</div>
          <div class="ph-cap">点我听发音</div>
        </div>
        <div class="ph-visual-cell ph-mnemon">
          <div class="ph-mnemon-zh">${esc(p.mnemonic ? p.mnemonic.zh : '')}</div>
          <div class="ph-mnemon-chant">${esc(p.mnemonic ? p.mnemonic.chant : '')}</div>
          <div class="ph-sym big">${esc(p.sym)}</div>
          <div class="h-sub" style="margin:2px 0 0">${esc(p.name)} · ${esc(p.type)}</div>
        </div>
        <div class="ph-visual-cell ph-anchor">
          <div class="ph-anchor-img">${esc(p.image || '🔤')}</div>
          <div class="ph-anchor-word">${esc(firstEx.en)} <span class="ph-anchor-zh">${esc(firstEx.zh)}</span></div>
        </div>
      </div>
      <div class="muted ph-tip">${esc(p.tip)}</div>
    </div>
    <div class="section-title">🔊 例词（点 ▶ 听）<button class="btn orange listen-inline" data-act="ph-play-all">🔊 听全部例词</button></div>
    ${exHtml}
    ${pairHtml}
  </div>${bottomnav('basics')}`;
}

/* ============ 我的 ============ */
async function renderMe(view) {
  const d = Store.all();
  const known = Object.values(d.words).filter((v) => v === 1).length;
  const units = Object.keys(d.units);
  view.innerHTML = `${topbar({ title: '⭐ 我的小天地' })}<div class="main">
    <div class="h-title">⭐ 我的小天地</div>
    <div class="card center" style="margin-bottom:16px">
      <div class="ring" style="--p:${Math.min(100, known * 4)}"><span>${known}</span></div>
      <div class="muted" style="margin-top:8px">已掌握单词</div>
    </div>
    ${(window.Path && Path.meCardHTML) ? Path.meCardHTML() : ''}
    <div class="section-title">📚 学习记录</div>
    <div class="card">学过的单元：<b>${units.length}</b> 个</div>
    <div class="section-title">⚙️ 设置</div>
    <button class="btn ghost" data-act="reset">🧹 清空我的进度</button>
    <button class="game-hidden-entry" data-act="nav" data-hash="#/en/game">🎮 游戏乐园 · 你已获得 ★${window.GameStore ? window.GameStore.totalStars() : 0}</button>
  </div>${bottomnav('me')}`;
}

/* ============ 全局事件委托 ============ */
function bindEvents() {
  const view = document.getElementById('view');
  view.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-act]');
    if (!t) return;
    const act = t.dataset.act;
    if (act === 'nav') { location.hash = t.dataset.hash; }
    else if (act === 'nav-book') { location.hash = '#/en/book/' + t.dataset.id; }
    else if (act === 'nav-unit') { location.hash = '#/en/unit/' + t.dataset.book + '/' + t.dataset.unit; }
    else if (act === 'play-word') { TTS.speak(t.dataset.text); }
    else if (act === 'play-phoneme') {
      TTS.speak(t.dataset.text);                       // 必须同步在手势内触发
      const wave = t.querySelector('.ph-sound-wave');
      if (wave) { wave.classList.remove('playing'); void wave.offsetWidth; wave.classList.add('playing'); } // 纯 CSS 声波动画，不依赖定时器
    }
    else if (act === 'quiz-play') { TTS.speak(t.dataset.text); }
    else if (act === 'tab') { renderTab(t.dataset.tab); }
    else if (act === 'star-word') {
      const en = t.dataset.en;
      const known = Store.isWordKnown(cur.book, cur.unit, en);
      Store.markWord(cur.book, cur.unit, en, !known);
      toast(!known ? '⭐ 标记为已会！' : '已取消');
      // 刷新当前视图星星
      if (document.querySelector('.tabs')) renderTab('words');
      else if (document.getElementById('flashwrap')) { drawFlash(); }
    }
    else if (act === 'flip') { flash.flipped = !flash.flipped; drawFlash(); }
    else if (act === 'flash-prev') { flash.idx = (flash.idx - 1 + cur.data.words.length) % cur.data.words.length; flash.flipped = false; drawFlash(); }
    else if (act === 'flash-next') { flash.idx = (flash.idx + 1) % cur.data.words.length; flash.flipped = false; drawFlash(); }
    else if (act === 'quiz-opt') {
      const i = +t.dataset.i;
      const q = cur.data.quiz[window.__qidx || 0];
      const fb = document.getElementById('fb');
      const opts = document.getElementById('opts').children;
      if (i === q.answer) {
        opts[i].classList.add('correct');
        fb.innerHTML = `<div class="quiz-fb ok">✅ 答对啦！</div><button class="btn green" data-act="quiz-next">下一题 →</button>`;
        if (q.type === 'choose_word') Store.markWord(cur.book, cur.unit, q.options[i], true);
      } else {
        opts[i].classList.add('wrong');
        opts[q.answer].classList.add('correct');
        fb.innerHTML = `<div class="quiz-fb no">💡 正确答案是：${esc(q.options[q.answer])}</div><button class="btn" data-act="quiz-next">下一题 →</button>`;
      }
      Array.from(opts).forEach((o) => (o.disabled = true));
    }
    else if (act === 'quiz-next') {
      window.__qidx = (window.__qidx || 0) + 1;
      renderQuiz(document.getElementById('tabbody'), window.__qidx);
    }
    else if (act === 'play-parts') {
      TTS.speakParts(t.dataset.parts);
    }
    else if (act === 'ph-play-all') {
      speakSequence(phoneticsEx, 250);
    }
    else if (act === 'ipa-play-all') {
      speakSequence(window.__ipaWords && window.__ipaWords[t.dataset.group]);
    }
    else if (act === 'pk-play-all') {
      if (pkLesson) speakSequence(pkLesson.words.map((w) => w.en), 250);
    }
    else if (act === 'pk-start') {
      if (pkLesson) startSpell(pkLesson, 0);
    }
    else if (act === 'pk-tile') {
      const i = +t.dataset.i;
      if (!pkState || pkState.done || pkState.used.has(i)) return;
      pkState.used.add(i);
      pkState.typed.push(pkState.tiles[i]);
      drawSpell();
      if (pkState.typed.length === pkState.letters.length) checkSpell();
    }
    else if (act === 'pk-next') {
      if (pkState) startSpell(pkState.lesson, pkState.idx + 1);
    }
    else if (act === 'pk-retry') {
      if (pkState) { pkState.used = new Set(); pkState.typed = []; drawSpell(); }
    }
    else if (act === 'pk-finish') {
      const wrap = document.getElementById('pkwrap');
      if (wrap) wrap.innerHTML = `<div class="card center"><div style="font-size:48px">🎉</div><div class="h-title">太棒啦！</div><div class="muted">你拼完了这一课，继续加油～</div></div>`;
    }
    else if (act === 'ph-pair-opt') {
      const i = +t.dataset.i;
      const ans = +t.dataset.answer;
      const fb = document.getElementById('phfb');
      const btns = document.querySelectorAll('[data-act="ph-pair-opt"]');
      if (i === ans) {
        btns[i].classList.add('correct');
        if (fb) fb.innerHTML = `<div class="quiz-fb ok">✅ 答对啦！</div>`;
      } else {
        btns[i].classList.add('wrong');
        btns[ans].classList.add('correct');
        if (fb) fb.innerHTML = `<div class="quiz-fb no">💡 正确答案：${esc(t.dataset.word)}</div>`;
      }
      btns.forEach((b) => (b.disabled = true));
    }
    else if (act.startsWith('ph-') && act !== 'ph-play-all' && act !== 'ph-pair-opt') {
      // 短句模块转发（避让音标馆既有的 ph-play-all 听全部例词 / ph-pair-opt 最小对立）
      if (window.Phrases && Phrases.onAct) Phrases.onAct(act, t, e);
    }
    else if (act.startsWith('path-')) {
      // M16 30 天学习路径：path-day / path-done / path-share 等统一转发
      if (window.Path && Path.onAct) Path.onAct(act, t, e);
    }
    else if (act === 'reset') {
      if (confirm('确定清空所有学习进度吗？')) {
        Store.reset(); // 清空学习进度（ek_progress_v1 等）
        if (window.GameStore && window.GameStore.clearAll) window.GameStore.clearAll(); // 一并清空游戏进度 engame_*
        if (window.MathMod && window.MathMod.clearAll) window.MathMod.clearAll(); // 一并清空数学进度
        if (window.ChiMod && window.ChiMod.clearAll) window.ChiMod.clearAll(); // 一并清空语文进度
        toast('已清空'); location.hash = '#/en/me'; renderMe(view);
      }
    }
    else if (act.startsWith('game-')) { Game.onAct(act, t, e); }
    else if (act.startsWith('ex-')) {
      // 英语练习模块：ex-* 统一转发（与 game-/path- 范式一致）
      if (window.Exercises && Exercises.onAct) Exercises.onAct(act, t, e);
    }
    else if (act.startsWith('mth-')) {
      // 数学学科模块：mth-* 统一转发（与 ex-/game-/path- 范式一致）
      if (window.MathMod && MathMod.onAct) MathMod.onAct(act, t, e);
    }
    else if (act.startsWith('ch-')) {
      // 语文学科模块：ch-* 统一转发（与 mth-/ex-/game-/path- 范式一致）
      if (window.ChiMod && ChiMod.onAct) ChiMod.onAct(act, t, e);
    }
  });
  // quiz 序号跟踪
  const origRenderQuiz = renderQuiz;
  window.addEventListener('hashchange', () => { window.__qidx = 0; route(); });
}

/* ============ 启动 ============ */
function boot() {
  bindEvents();
  if (!location.hash) location.hash = '#/';
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  route();
}
document.addEventListener('DOMContentLoaded', boot);
