/* ============ M10 常用短句模块 ============
 * 全局对象：Phrases（浏览 / 分类详情 / 事件）
 * 红线：句子点读【复用】现有 data-act="play-word" + data-text 手势路径，
 *       零新增 TTS 调用代码；"听全部"复用 app.js 的 speakSequence（同步队列）。
 *       本文件不调用 TTS.speak / synth.speak 任何一处，全部交给既有合规路径。
 */
const Phrases = (() => {
  let CACHE = null; // { version, categories[] }
  let curTab = 'topic'; // 浏览双 Tab 当前轴：topic | grammar

  // 年级学段中文标签
  const BAND = { p3: '小学低段', p4: '小学中段', p5: '小学高段', g7: '初中衔接', g8: '初中衔接' };

  async function load() {
    if (CACHE) return CACHE;
    try {
      CACHE = await Data.phrases();
    } catch (e) {
      console.warn('Phrases.load error:', e);
      CACHE = { version: 1, categories: [] };
    }
    if (!CACHE || !Array.isArray(CACHE.categories)) CACHE = { version: 1, categories: [] };
    return CACHE;
  }

  /* 浏览页：双 Tab（按主题 / 按语法）+ 分类卡片网格 */
  async function renderBrowse(view) {
    const data = await load();
    const cats = data.categories || [];
    view.innerHTML = `${topbar({ title: '💬 常用短句' })}<div class="main phrases-browse">
      <div class="h-title">💬 常用短句</div>
      <div class="h-sub">点分类学地道表达，点句子听发音、看讲解</div>
      <div class="phrases-tabs">
        <button class="phrases-tab ${curTab === 'topic' ? 'active' : ''}" data-act="ph-tab" data-tab="topic">📚 按主题</button>
        <button class="phrases-tab ${curTab === 'grammar' ? 'active' : ''}" data-act="ph-tab" data-tab="grammar">📐 按语法</button>
      </div>
      <div class="phrases-grid" id="phrasesGrid">${gridHTML(cats)}</div>
    </div>${bottomnav('phrases')}`;
  }

  function gridHTML(cats) {
    const list = cats.filter((c) => c.type === curTab);
    if (!list.length) return '<div class="muted">这一分类下还没有内容～</div>';
    return list.map((c) => `
      <div class="phrases-cat" data-act="nav" data-hash="#/phrases/${esc(c.id)}">
        <div class="phrases-cat-ic">${esc(c.emoji || '💬')}</div>
        <div class="phrases-cat-body">
          <div class="phrases-cat-title">${esc(c.title)}</div>
          <div class="phrases-cat-meta">${esc(BAND[c.gradeBand] || c.gradeBand)} · ${Array.isArray(c.sentences) ? c.sentences.length : 0} 句</div>
        </div>
        <span class="phrases-cat-go">→</span>
      </div>`).join('');
  }

  /* 分类详情：短句列表，每条含整句 + 中文 + 📐语法 + ⚠️易错 + emoji + ▶播放 */
  async function renderDetail(view, catId) {
    const data = await load();
    const cats = data.categories || [];
    const cat = cats.find((c) => c.id === catId);
    if (!cat) return renderBrowse(view); // 非法 catId 降级到浏览
    const sentences = Array.isArray(cat.sentences) ? cat.sentences : [];
    view.innerHTML = `${topbar({ title: cat.title, back: '#/phrases' })}<div class="main phrases-detail">
      <div class="phrases-head">
        <div class="phrases-head-ic">${esc(cat.emoji || '💬')}</div>
        <div>
          <div class="h-title">${esc(cat.title)}</div>
          <div class="h-sub">${esc(BAND[cat.gradeBand] || cat.gradeBand)} · ${esc(cat.desc || '')}</div>
        </div>
        <button class="btn orange listen-inline" data-act="ph-listen-all" data-cat="${esc(cat.id)}">🔊 听全部短句</button>
      </div>
      ${cat.patterns && cat.patterns.length
        ? `<div class="phrases-patterns">公式：${cat.patterns.map((p) => '<code>' + esc(p) + '</code>').join('　')}</div>`
        : ''}
      <div class="phrases-list">${sentences.map((s) => cardHTML(s)).join('')}</div>
    </div>${bottomnav('phrases')}`;
  }

  function cardHTML(s) {
    const en = s.en || '';
    return `<div class="phrases-card">
      <button class="play" data-act="play-word" data-text="${esc(en)}">▶</button>
      <div class="phrases-card-body" data-act="play-word" data-text="${esc(en)}">
        <div class="phrases-en">${esc(en)} ${s.emoji ? `<span class="phrases-emoji">${esc(s.emoji)}</span>` : ''}</div>
        <div class="phrases-zh">${esc(s.zh || '')}</div>
        ${s.grammar ? `<div class="phrases-grammar">📐 语法：${esc(s.grammar)}</div>` : ''}
        ${s.tip ? `<div class="phrases-tip">⚠️ 易错：${esc(s.tip)}</div>` : ''}
      </div>
    </div>`;
  }

  /* 事件入口：由 app.js 单点转发（避让音标馆既有的 ph-play-all / ph-pair-opt） */
  function onAct(act, el, e) {
    if (act === 'ph-tab') {
      const tab = el.dataset.tab;
      if (tab && tab !== curTab) curTab = tab;
      const view = document.getElementById('view');
      if (view) renderBrowse(view);
    } else if (act === 'ph-listen-all') {
      const catId = el.dataset.cat;
      const cat = CACHE && CACHE.categories
        ? CACHE.categories.find((c) => c.id === catId)
        : null;
      if (cat && Array.isArray(cat.sentences)) {
        // 复用 app.js 同步队列：在点击手势内对每条整句逐一同步调用 TTS.speak
        speakSequence(cat.sentences.map((s) => s.en));
      }
    }
  }

  return { renderBrowse, renderDetail, onAct };
})();
window.Phrases = Phrases;
