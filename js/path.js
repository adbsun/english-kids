/* ============ M16 · 30 天学习路径模块 ============
 * 全局对象：Path（总览 / 当日任务 / 结业 / 事件 / 助手）
 * 范式严格对齐 phrases.js：const Path = (() => { ... })(); window.Path = Path;
 * 红线（M16 修复后）：
 *   - 🔊 按钮（.path-speak / data-act="path-speak"）是【本模块唯一发声点】，
 *     走 TTS.speak 同步调用（在点击手势内，与全站 play-word 行为一致），绝不用
 *     setTimeout / async / await / new Promise 包裹发声链。
 *   - 其余按钮（入口横幅 / 日卡 / 去学→ / ✅完成 / 返回 / 分享占位）一律不发声、
 *     不挂 data-act="play-word"。
 *   - 进度读写封装在 PathStore（localStorage['learning_path']），不改动 store.js。
 */
const Path = (() => {
  'use strict';

  const KEY = 'learning_path';
  const VERSION = 1;
  const TOTAL_DAYS = 30;

  /* ---------- 本地工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function dateStr(d) {
    const x = d || new Date();
    const y = x.getFullYear();
    const m = String(x.getMonth() + 1).padStart(2, '0');
    const day = String(x.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  function num(v, def) {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? n : def;
  }

  /* ---------- 静态计划数据（附录 A 全量内联；v1 全部 manual） ---------- */
  const PATH_PLAN = {
    "version": 1,
    "totalDays": 30,
    "plan": [
      { "day": 1, "week": 1, "theme": "字母 A–F", "milestone": null,
        "tasks": [ { "id": "d1t1", "title": "点读字母 A–F（apple/banana/cat/dog/egg/fish）", "module": "basics", "params": {"tab":"letters"}, "route": "#/basics/letters", "goal": "会认读 6 个字母及例词", "type": "manual", "done": false } ] },
      { "day": 2, "week": 1, "theme": "字母 G–L", "milestone": null,
        "tasks": [ { "id": "d2t1", "title": "点读字母 G–L（goat/hat/ice/juice/kite/lion）", "module": "basics", "params": {"tab":"letters"}, "route": "#/basics/letters", "goal": "累计会认读 12 个字母", "type": "manual", "done": false } ] },
      { "day": 3, "week": 1, "theme": "字母 M–R", "milestone": null,
        "tasks": [ { "id": "d3t1", "title": "点读字母 M–R（monkey/nose/orange/pig/queen/rabbit）", "module": "basics", "params": {"tab":"letters"}, "route": "#/basics/letters", "goal": "累计会认读 18 个字母", "type": "manual", "done": false } ] },
      { "day": 4, "week": 1, "theme": "字母 S–Z", "milestone": null,
        "tasks": [ { "id": "d4t1", "title": "点读字母 S–Z（sun/tiger/umbrella/van/water/box/yellow/zoo）", "module": "basics", "params": {"tab":"letters"}, "route": "#/basics/letters", "goal": "26 个字母全会认读", "type": "manual", "done": false } ] },
      { "day": 5, "week": 1, "theme": "数字 1–5", "milestone": null,
        "tasks": [ { "id": "d5t1", "title": "点读数字 one–five，点数对应 emoji", "module": "basics", "params": {"tab":"numbers"}, "route": "#/basics/numbers", "goal": "会说、会认 1–5 英文与数字", "type": "manual", "done": false } ] },
      { "day": 6, "week": 1, "theme": "数字 6–10", "milestone": null,
        "tasks": [ { "id": "d6t1", "title": "点读数字 six–ten + 听音选数小练习", "module": "basics", "params": {"tab":"numbers"}, "route": "#/basics/numbers", "goal": "1–10 数字与英文对应", "type": "manual", "done": false } ] },
      { "day": 7, "week": 1, "theme": "问候 + 周小结", "milestone": "week1",
        "tasks": [ { "id": "d7t1", "title": "学日常问候 + 回顾本周（Hello/Good morning/...）", "module": "basics", "params": {"tab":"greetings"}, "route": "#/basics/greetings", "goal": "会主动打招呼，完成第 1 周里程碑", "type": "manual", "done": false } ] },
      { "day": 8, "week": 2, "theme": "拼读 L1（上）", "milestone": null,
        "tasks": [
          { "id": "d8t1", "title": "学 L1 字母音 A–M", "module": "phonics", "params": {"level":"L1"}, "route": "#/phonics/level/L1", "goal": "建立字母→发音对应", "type": "manual", "done": false },
          { "id": "d8t2", "title": "试玩文具关 w1", "module": "game", "params": {"level":"w1"}, "route": "#/game/play/w1", "goal": "试玩 1 关游戏", "type": "manual", "done": false } ] },
      { "day": 9, "week": 2, "theme": "拼读 L1（下）", "milestone": null,
        "tasks": [ { "id": "d9t1", "title": "学 L1 字母音 N–Z，复习昨日", "module": "phonics", "params": {"level":"L1"}, "route": "#/phonics/level/L1", "goal": "26 字母音基本掌握", "type": "manual", "done": false } ] },
      { "day": 10, "week": 2, "theme": "拼读 L2 短元音 a/e/i", "milestone": null,
        "tasks": [ { "id": "d10t1", "title": "学 L2 短元音 a/e/i（cat/bed/pig）", "module": "phonics", "params": {"level":"L2"}, "route": "#/phonics/level/L2", "goal": "能拼读 a/e/i 短元音词", "type": "manual", "done": false } ] },
      { "day": 11, "week": 2, "theme": "拼读 L2 短元音 o/u", "milestone": null,
        "tasks": [ { "id": "d11t1", "title": "学 L2 短元音 o/u（dog/cup）", "module": "phonics", "params": {"level":"L2"}, "route": "#/phonics/level/L2", "goal": "能拼读 o/u 短元音词", "type": "manual", "done": false } ] },
      { "day": 12, "week": 2, "theme": "短句入门（问候类）", "milestone": null,
        "tasks": [ { "id": "d12t1", "title": "点读跟读问候短句（Hello!/How are you?）", "module": "phrases", "params": {"cat":"greetings"}, "route": "#/phrases/greetings", "goal": "能说出 3–4 句问候短句", "type": "manual", "done": false } ] },
      { "day": 13, "week": 2, "theme": "短句（自我介绍）", "milestone": null,
        "tasks": [ { "id": "d13t1", "title": "学自我介绍短句（What's your name?/My name is...）", "module": "phrases", "params": {"cat":"questions"}, "route": "#/phrases/questions", "goal": "能做简单自我介绍（暂映射 questions）", "type": "manual", "done": false } ] },
      { "day": 14, "week": 2, "theme": "拼读综合 + 游戏巩固 + 周小结", "milestone": "week2",
        "tasks": [
          { "id": "d14t1", "title": "复习 L2 拼读", "module": "phonics", "params": {"level":"L2"}, "route": "#/phonics/level/L2", "goal": "巩固 CVC 拼读", "type": "manual", "done": false },
          { "id": "d14t2", "title": "玩朋友关 w2", "module": "game", "params": {"level":"w2"}, "route": "#/game/play/w2", "goal": "游戏巩固词汇", "type": "manual", "done": false } ] },
      { "day": 15, "week": 3, "theme": "拼读 L3 辅音组合", "milestone": null,
        "tasks": [ { "id": "d15t1", "title": "学 L3 辅音组合（bl/cl/br/fr）", "module": "phonics", "params": {"level":"L3"}, "route": "#/phonics/level/L3", "goal": "掌握常见辅音组合", "type": "manual", "done": false } ] },
      { "day": 16, "week": 3, "theme": "拼读 L4 长元音", "milestone": null,
        "tasks": [ { "id": "d16t1", "title": "学 L4 长元音（a_e/i_e/o_e）", "module": "phonics", "params": {"level":"L4"}, "route": "#/phonics/level/L4", "goal": "能区分短/长元音", "type": "manual", "done": false } ] },
      { "day": 17, "week": 3, "theme": "单元 P3A U1（文具单词）", "milestone": null,
        "tasks": [ { "id": "d17t1", "title": "学 P3A U1 文具单词", "module": "unit", "params": {"book":"p3a","unit":"u1"}, "route": "#/unit/p3a/u1", "goal": "掌握 10+ 文具类单词", "type": "manual", "done": false } ] },
      { "day": 18, "week": 3, "theme": "单元 P3A U1（对话+语法+测验）", "milestone": null,
        "tasks": [ { "id": "d18t1", "title": "学对话/语法 + 完成单元测验", "module": "unit", "params": {"book":"p3a","unit":"u1"}, "route": "#/unit/p3a/u1", "goal": "完成首个完整单元", "type": "manual", "done": false } ] },
      { "day": 19, "week": 3, "theme": "单元 P3B U1（朋友单词+闪卡）", "milestone": null,
        "tasks": [
          { "id": "d19t1", "title": "学 P3B U1 朋友单词", "module": "unit", "params": {"book":"p3b","unit":"u1"}, "route": "#/unit/p3b/u1", "goal": "掌握 10+ 朋友/人物类词", "type": "manual", "done": false },
          { "id": "d19t2", "title": "闪卡速过 P3B U1", "module": "flash", "params": {"book":"p3b","unit":"u1"}, "route": "#/flash/p3b/u1", "goal": "快速过一遍单词", "type": "manual", "done": false } ] },
      { "day": 20, "week": 3, "theme": "短句拓展（课堂用语）", "milestone": null,
        "tasks": [ { "id": "d20t1", "title": "学课堂指令短句（Open your book./Stand up.）", "module": "phrases", "params": {"cat":"imperatives"}, "route": "#/phrases/imperatives", "goal": "能听懂并说课堂指令", "type": "manual", "done": false } ] },
      { "day": 21, "week": 3, "theme": "音标馆入门 + 游戏 + 周小结", "milestone": "week3",
        "tasks": [
          { "id": "d21t1", "title": "学音标元音前 5 个（看口型+听例词）", "module": "phonetics", "params": {"group":"vowels"}, "route": "#/phonetics/vowels", "goal": "初识音标与口型", "type": "manual", "done": false },
          { "id": "d21t2", "title": "玩教室关 w3", "module": "game", "params": {"level":"w3"}, "route": "#/game/play/w3", "goal": "接触真实语境词", "type": "manual", "done": false } ] },
      { "day": 22, "week": 4, "theme": "单元 P4A U1（教室单词）", "milestone": null,
        "tasks": [
          { "id": "d22t1", "title": "学 P4A U1 教室单词", "module": "unit", "params": {"book":"p4a","unit":"u1"}, "route": "#/unit/p4a/u1", "goal": "掌握 10+ 教室物品词", "type": "manual", "done": false },
          { "id": "d22t2", "title": "闪卡速过 P4A U1", "module": "flash", "params": {"book":"p4a","unit":"u1"}, "route": "#/flash/p4a/u1", "goal": "快速过一遍单词", "type": "manual", "done": false } ] },
      { "day": 23, "week": 4, "theme": "单元 P4B U2（时间）+ 短句", "milestone": null,
        "tasks": [
          { "id": "d23t1", "title": "学 P4B U2 时间词", "module": "unit", "params": {"book":"p4b","unit":"u2"}, "route": "#/unit/p4b/u2", "goal": "会表达时间相关词", "type": "manual", "done": false },
          { "id": "d23t2", "title": "学时间表达短句（What time is it?）", "module": "phrases", "params": {"cat":"questions"}, "route": "#/phrases/questions", "goal": "会说时间表达短句", "type": "manual", "done": false } ] },
      { "day": 24, "week": 4, "theme": "音标馆元音挑战", "milestone": null,
        "tasks": [
          { "id": "d24t1", "title": "系统学完元音(20)", "module": "phonetics", "params": {"group":"vowels"}, "route": "#/phonetics/vowels", "goal": "掌握 20 个元音音标", "type": "manual", "done": false },
          { "id": "d24t2", "title": "玩元音挑战 ph-vowels", "module": "game", "params": {"level":"ph-vowels"}, "route": "#/game/play/ph-vowels", "goal": "元音听辨挑战", "type": "manual", "done": false } ] },
      { "day": 25, "week": 4, "theme": "音标馆辅音挑战", "milestone": null,
        "tasks": [
          { "id": "d25t1", "title": "系统学完辅音(24)", "module": "phonetics", "params": {"group":"consonants"}, "route": "#/phonetics/consonants", "goal": "掌握 24 个辅音音标", "type": "manual", "done": false },
          { "id": "d25t2", "title": "玩辅音挑战 ph-consonants", "module": "game", "params": {"level":"ph-consonants"}, "route": "#/game/play/ph-consonants", "goal": "辅音听辨挑战", "type": "manual", "done": false } ] },
      { "day": 26, "week": 4, "theme": "短句综合（家庭/颜色/食物）", "milestone": null,
        "tasks": [ { "id": "d26t1", "title": "综合短句点读跟读 + 错题复习", "module": "phrases", "params": {}, "route": "#/phrases", "goal": "短句量达 20+", "type": "manual", "done": false } ] },
      { "day": 27, "week": 4, "theme": "单元 P5A U1（人物单词）", "milestone": null,
        "tasks": [
          { "id": "d27t1", "title": "学 P5A U1 人物单词", "module": "unit", "params": {"book":"p5a","unit":"u1"}, "route": "#/unit/p5a/u1", "goal": "扩充人物类词汇", "type": "manual", "done": false },
          { "id": "d27t2", "title": "闪卡速过 P5A U1", "module": "flash", "params": {"book":"p5a","unit":"u1"}, "route": "#/flash/p5a/u1", "goal": "快速过一遍单词", "type": "manual", "done": false } ] },
      { "day": 28, "week": 4, "theme": "综合自测（游戏+错题本）", "milestone": null,
        "tasks": [
          { "id": "d28t1", "title": "玩选词测验 w4", "module": "game", "params": {"level":"w4"}, "route": "#/game/play/w4", "goal": "自检词汇掌握度", "type": "manual", "done": false },
          { "id": "d28t2", "title": "玩选词测验 w5", "module": "game", "params": {"level":"w5"}, "route": "#/game/play/w5", "goal": "自检词汇掌握度", "type": "manual", "done": false },
          { "id": "d28t3", "title": "复习错题本", "module": "wrongbook", "params": {}, "route": "#/wrongbook", "goal": "复习薄弱词", "type": "manual", "done": false } ] },
      { "day": 29, "week": 4, "theme": "总复习（遗忘曲线）", "milestone": null,
        "tasks": [ { "id": "d29t1", "title": "首页「今日复习」循环复习字母+数字+问候+拼读", "module": "home", "params": {}, "route": "#/", "goal": "巩固 30 天易错点", "type": "manual", "done": false } ] },
      { "day": 30, "week": 4, "theme": "结业自测 + 报告 + 庆祝", "milestone": "finish",
        "tasks": [
          { "id": "d30t1", "title": "玩自选关自测 w6", "module": "game", "params": {"level":"w6"}, "route": "#/game/play/w6", "goal": "结业自测", "type": "manual", "done": false },
          { "id": "d30t2", "title": "查看我的成长 / 徽章", "module": "me", "params": {}, "route": "#/me", "goal": "查看成长与徽章", "type": "manual", "done": false } ] }
    ]
  };

  const MODULE_ICON = {
    basics: '🔤', phonics: '🧩', phonetics: '🔤', phrases: '💬',
    unit: '📚', flash: '🃏', game: '🎮', home: '🏠', me: '⭐', wrongbook: '📕'
  };

  /* ---------- PathStore：learning_path 读写（localStorage，不依赖 store.js） ---------- */
  const PathStore = (() => {
    function load() {
      try {
        const raw = localStorage.getItem(KEY);
        if (!raw) return null;
        const o = JSON.parse(raw);
        return (o && typeof o === 'object') ? o : null;
      } catch (e) {
        return null;
      }
    }
    function save(p) {
      try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* 忽略写入异常 */ }
    }
    return { load, save };
  })();

  function raw() { return PathStore.load(); }

  /* 懒初始化：首次进入 #/path（或任何路径交互）才写入 learning_path */
  function startPath() {
    let p = PathStore.load();
    const today = dateStr();
    if (!p || typeof p !== 'object' || !p.pathStartedAt) {
      p = { version: VERSION, pathStartedAt: today, currentDay: 1, lastVisitDate: today, finished: false, lastReminderDate: null, days: {} };
      PathStore.save(p);
    }
    return p;
  }

  /* ---------- 读操作助手 ---------- */
  function loadPathProgress() {
    const p = PathStore.load();
    if (p && typeof p === 'object') return p;
    // 未启动：返回虚拟空壳（不持久化），供只读展示使用
    return { version: VERSION, started: false, pathStartedAt: null, currentDay: 1, lastVisitDate: null, finished: false, lastReminderDate: null, days: {} };
  }
  function savePathProgress(p) { PathStore.save(p); }

  function currentDay() {
    const p = PathStore.load();
    if (!p || typeof p !== 'object' || !p.pathStartedAt) return null;
    return p.currentDay || 1;
  }
  // M16 修复：放松解锁——所有天均可打开查看任务与「去学→」。
  // 「今天」指针由 advanceDay() 重算（指向第一个未完成天），不再用于拦截访问。
  function isDayUnlocked(n) {
    return true;
  }
  function dayById(n) {
    return PATH_PLAN.plan.find((d) => d.day === n) || null;
  }
  function dayTasksDone(n) {
    const p = PathStore.load();
    if (!p || !p.days) return {};
    const d = p.days[String(n)];
    return (d && d.tasks) ? d.tasks : {};
  }
  function dayCompletion(n) {
    const day = dayById(n);
    const total = day ? day.tasks.length : 0;
    const doneMap = dayTasksDone(n);
    const done = day ? day.tasks.filter((t) => doneMap[t.id]).length : 0;
    return { done, total, allDone: total > 0 && done === total };
  }
  function parseTaskRoute(t) {
    const p = (t && t.params) || {};
    switch (t && t.module) {
      case 'basics':    return `#/basics/${p.tab || 'letters'}`;
      case 'phonics':   return `#/phonics/level/${p.level || 'L1'}`;
      case 'phonetics': return `#/phonetics/${p.group || 'vowels'}`;
      case 'phrases':   return p.cat ? `#/phrases/${p.cat}` : '#/phrases';
      case 'unit':      return `#/unit/${p.book}/${p.unit}`;
      case 'flash':     return `#/flash/${p.book}/${p.unit}`;
      case 'game':      return `#/game/play/${p.level}`;
      case 'home':      return '#/';
      case 'me':        return '#/me';
      case 'wrongbook': return '#/wrongbook';
      default:          return (t && t.route) || '#/';
    }
  }
  function progressPercent() {
    let doneCount = 0, totalCount = 0;
    PATH_PLAN.plan.forEach((d) => d.tasks.forEach((t) => {
      totalCount++;
      if (dayTasksDone(d.day)[t.id]) doneCount++;
    }));
    return totalCount ? Math.round((doneCount / totalCount) * 100) : 0;
  }
  function completedDays() {
    let c = 0;
    PATH_PLAN.plan.forEach((d) => { if (dayCompletion(d.day).allDone) c++; });
    return c;
  }

  /* ---------- 写操作 ---------- */
  function saveTaskDone(n, taskId) {
    const p = startPath();
    const key = String(n);
    if (!p.days[key]) p.days[key] = { completedAt: null, tasks: {} };
    p.days[key].tasks[taskId] = true;
    // 基于内存态判定完成度（dayCompletion 读 localStorage，须先于 save 计算）
    const day = dayById(n);
    const total = day ? day.tasks.length : 0;
    const done = day ? day.tasks.filter((t) => p.days[key].tasks[t.id]).length : 0;
    const allDone = total > 0 && done === total;
    if (allDone && !p.days[key].completedAt) p.days[key].completedAt = dateStr();
    PathStore.save(p);
    advanceDay(n);
  }
  // M16 修复：重算 currentDay = 第一个未完成的天（1..30）。
  // 全部完成则 finished=true、currentDay=30。无论以什么顺序打勾都成立。
  function advanceDay(n) {
    const p = PathStore.load();
    if (!p || !p.pathStartedAt) return;
    let cd = TOTAL_DAYS;
    for (let d = 1; d <= TOTAL_DAYS; d++) {
      if (!dayCompletion(d).allDone) { cd = d; break; }
    }
    const allDone = cd === TOTAL_DAYS && dayCompletion(TOTAL_DAYS).allDone;
    p.currentDay = cd;
    p.finished = allDone;
    PathStore.save(p);
  }
  // P1 预留挂钩点：auto 型任务由 M15 Reward 总线回传后调用，v1 不触发
  function complete(taskId) {
    const day = PATH_PLAN.plan.find((d) => d.tasks.some((t) => t.id === taskId));
    if (day) saveTaskDone(day.day, taskId);
  }

  /* ---------- 渲染：总览 #/path ---------- */
  function renderPath(view) {
    const p = startPath();
    const cd = p.currentDay || 1;
    const doneDays = completedDays();
    const dayPct = Math.round((doneDays / TOTAL_DAYS) * 100);
    const grid = PATH_PLAN.plan.map((d) => {
      const unlocked = isDayUnlocked(d.day); // M16 修复：恒 true → 未来天不再显示 🔒
      const comp = dayCompletion(d.day);
      const isCurrent = d.day === cd;
      const isDone = comp.allDone;
      let cls = 'path-day';
      if (isDone) cls += ' done';
      else if (isCurrent) cls += ' current';
      else if (!unlocked) cls += ' locked';
      let badge = '';
      if (isDone) badge = '✅';
      else if (isCurrent) badge = '<span class="path-today">今天</span>';
      else if (!unlocked) badge = '🔒';
      const ms = d.milestone ? '<span class="path-ms" title="里程碑">🏁</span>' : '';
      return `<div class="${cls}" data-act="path-day" data-day="${d.day}">
        <div class="path-day-top">${ms}<span class="path-day-badge">${badge}</span></div>
        <div class="path-day-num">Day ${d.day}</div>
        <div class="path-day-theme">${esc(d.theme)}</div>
      </div>`;
    }).join('');
    view.innerHTML = `
      ${topbar({ title: '🗺️ 我的 30 天路线', back: '#/' })}
      <div class="main path-page">
        <div class="h-title">🗺️ 我的 30 天路线</div>
        <div class="path-progress">
          <div class="path-progress-bar"><div class="path-progress-fill" style="width:${dayPct}%"></div></div>
          <div class="path-progress-text">已完成 <b>${doneDays}</b>/30 天 · ${dayPct}%　|　正在学第 <b>${cd}</b> 天</div>
        </div>
        <div class="path-grid">${grid}</div>
        ${p.finished ? '<div class="path-finished-tip">🎉 30 天全部完成啦，去结业页看看吧！</div>' : ''}
      </div>
      ${bottomnav('home')}`;
  }

  /* ---------- 渲染：当日任务 #/path/day/{n} ---------- */
  function renderPathDay(view, n) {
    n = num(n, 1);
    const day = dayById(n);
    if (!day) { location.hash = '#/path'; return; }
    startPath();
    if (!isDayUnlocked(n)) { toast('先把前面的天完成吧～'); location.hash = '#/path'; return; }
    const comp = dayCompletion(n);
    let bannerText;
    if (comp.allDone) {
      bannerText = n < TOTAL_DAYS ? '🎉 今天全部完成！明天来解锁新任务🎈' : '🎉 第 30 天也完成啦，去结业页看看吧🏆';
    } else {
      bannerText = `📌 今天还有 ${comp.total - comp.done} 项没完成哦～`;
    }
    const p = PathStore.load();
    const isReview = p ? n < (p.currentDay || 1) : false;
    const tasksHtml = day.tasks.map((t) => taskCardHTML(n, t, !!dayTasksDone(n)[t.id])).join('');
    view.innerHTML = `
      ${topbar({ title: `Day ${n} · ${day.theme}`, back: '#/path' })}
      <div class="main path-page">
        <div class="path-banner-day ${comp.allDone ? 'ok' : ''}">${esc(bannerText)}</div>
        <div class="path-day-head">
          <div class="h-title">Day ${n} · ${esc(day.theme)}</div>
          <div class="path-day-count">${comp.done}/${comp.total}${isReview ? ' · 回顾' : ''}</div>
        </div>
        <div class="path-task-list">${tasksHtml}</div>
      </div>
      ${bottomnav('home')}`;
  }

  function taskCardHTML(day, task, done) {
    const route = parseTaskRoute(task);
    const ic = MODULE_ICON[task.module] || '📌';
    // 从 title 提取英文词（跳过单字母/中文/数字），用于 🔊 发声。无英文词则不显示 🔊。
    const words = (task.title || '').match(/[a-zA-Z]{2,}/g) || [];
    const speakBtn = words.length
      ? `<button class="btn path-speak" data-act="path-speak" data-words="${esc(words.join(' '))}">🔊</button>`
      : '';
    return `<div class="path-task ${done ? 'done' : ''}">
      <div class="path-task-ic">${ic}</div>
      <div class="path-task-body">
        <div class="path-task-title">${esc(task.title)}</div>
        <div class="path-task-goal">🎯 ${esc(task.goal || '')}</div>
      </div>
      <div class="path-task-actions">
        ${speakBtn}
        <button class="btn orange path-go" data-act="nav" data-hash="${esc(route)}">去学 →</button>
        <button class="btn ${done ? 'green' : 'ghost'} path-done-btn" data-act="path-done" data-day="${day}" data-task="${esc(task.id)}">${done ? '✅ 已完成' : '✅ 完成'}</button>
      </div>
    </div>`;
  }

  /* ---------- 渲染：结业 #/path/done ---------- */
  function renderPathDone(view) {
    const p = PathStore.load() || startPath();
    let doneCount = 0;
    PATH_PLAN.plan.forEach((d) => d.tasks.forEach((t) => { if (dayTasksDone(d.day)[t.id]) doneCount++; }));
    const days = completedDays();
    view.innerHTML = `
      ${topbar({ title: '🎉 结业啦', back: '#/path' })}
      <div class="main path-page path-done-page">
        <div class="path-done-card">
          <div class="path-done-emoji">🏆</div>
          <div class="h-title">你完成了 30 天英语启蒙！</div>
          <div class="h-sub">从字母到短句，从拼读到单元，你真的了不起！</div>
          <div class="path-done-stats">
            <div><b>${days}</b><span>完成天数</span></div>
            <div><b>${doneCount}</b><span>完成任务</span></div>
            <div><b>${TOTAL_DAYS}</b><span>总天数</span></div>
          </div>
          <button class="btn green path-wide" data-act="nav" data-hash="#/path">📚 回顾已学</button>
          <button class="btn orange path-wide" data-act="path-share">📤 分享给爸爸妈妈</button>
        </div>
      </div>
      ${bottomnav('home')}`;
  }

  /* ---------- 事件：由 app.js 单点转发（act 以 path- 前缀） ---------- */
  function onAct(act, el, e) {
    if (act === 'path-day') {
      const n = num(el.dataset.day, 1);
      if (!isDayUnlocked(n)) { toast('先把前面的天完成吧～'); return; }
      startPath();
      location.hash = '#/path/day/' + n;
    } else if (act === 'path-done') {
      const n = num(el.dataset.day, 1);
      const taskId = el.dataset.task;
      if (!taskId) return;
      saveTaskDone(n, taskId);
      const p = PathStore.load();
      if (n === TOTAL_DAYS && p && p.finished) { location.hash = '#/path/done'; return; }
      renderPathDay(document.getElementById('view'), n);
    } else if (act === 'path-speak') {
      // M16 修复：🔊 唯一发声点。必须在点击手势内【同步】调用 TTS.speak，
      // 绝不用 setTimeout/async/Promise 包裹（与全站 play-word 行为一致）。
      const w = el.dataset.words;
      if (w && typeof TTS !== 'undefined' && typeof TTS.speak === 'function') TTS.speak(w);
    } else if (act === 'path-share') {
      toast('分享功能马上就来～ 先告诉爸爸妈妈你完成啦！');
    }
  }

  /* ---------- 首页入口横幅 / 我的进度卡 / 首屏提醒 ---------- */
  function homeBannerHTML() {
    const p = PathStore.load();
    if (!p || !p.pathStartedAt) {
      return `<div class="path-banner" data-act="nav" data-hash="#/path">
        <div class="path-banner-ic">🗺️</div>
        <div class="path-banner-body">
          <div class="path-banner-title">30 天学习路径</div>
          <div class="path-banner-sub">开始我的 30 天，跟着路线轻松学英语</div>
        </div>
        <button class="path-banner-btn" data-act="nav" data-hash="#/path">开始 ›</button>
      </div>`;
    }
    const cd = p.currentDay || 1;
    const comp = dayCompletion(cd);
    const pct = progressPercent();
    const bannerHash = p.finished ? '#/path/done' : '#/path/day/' + cd;
    let sub;
    if (p.finished) sub = '👍 30 天全部完成，你太棒啦！';
    else if (comp.allDone) sub = '👍 今天都完成啦，明天见～';
    else sub = `今天学到第 ${cd} 天 · 完成 ${pct}%　还有 ${comp.total - comp.done} 项没完成`;
    return `<div class="path-banner" data-act="nav" data-hash="${esc(bannerHash)}">
      <div class="path-banner-ic">🗺️</div>
      <div class="path-banner-body">
        <div class="path-banner-title">${p.finished ? '30 天学习路径 · 已结业🎉' : '第 ' + cd + ' 天 · 今天该学点啥'}</div>
        <div class="path-banner-sub">${esc(sub)}</div>
      </div>
      <button class="path-banner-btn" data-act="nav" data-hash="#/path">看路线 ›</button>
    </div>`;
  }

  function meCardHTML() {
    const p = PathStore.load();
    if (!p || !p.pathStartedAt) {
      return `<div class="path-me-card" data-act="nav" data-hash="#/path">
        <div class="path-me-ic">🗺️</div>
        <div class="path-me-body">
          <div class="path-me-title">30 天学习路径</div>
          <div class="path-me-sub">还没开始，点这里开启 30 天路线</div>
        </div>
        <span class="path-me-go">›</span>
      </div>`;
    }
    const cd = p.currentDay || 1;
    const pct = progressPercent();
    const days = completedDays();
    return `<div class="path-me-card" data-act="nav" data-hash="#/path">
      <div class="path-me-ic">🗺️</div>
      <div class="path-me-body">
        <div class="path-me-title">学习路径 · 第 ${cd} 天${p.finished ? '（已结业🎉）' : ''}</div>
        <div class="path-me-sub">已完成 ${days}/30 天 · 完成度 ${pct}%</div>
      </div>
      <span class="path-me-go">›</span>
    </div>`;
  }

  function maybeShowReminder() {
    const p = PathStore.load();
    if (!p || !p.pathStartedAt) return;
    const today = dateStr();
    if (p.lastVisitDate !== today) { p.lastVisitDate = today; PathStore.save(p); }
    if (p.finished) return;
    const cd = p.currentDay || 1;
    const comp = dayCompletion(cd);
    if (comp.allDone) return;
    if (p.lastReminderDate === today) return;
    p.lastReminderDate = today;
    PathStore.save(p);
    showReminderFloat(`今天还有 ${comp.total - comp.done} 项没完成哦～ 去学第 ${cd} 天吧！`);
  }

  // 非阻断、可关闭的一次性轻浮层（不遮罩、不拦截任何操作）
  function showReminderFloat(msg) {
    const old = document.querySelector('.path-reminder');
    if (old) old.remove();
    const el = document.createElement('div');
    el.className = 'path-reminder';
    el.innerHTML = `<div class="path-reminder-ic">⏰</div>
      <div class="path-reminder-body">${esc(msg)}</div>
      <button class="path-reminder-close" type="button" aria-label="关闭">✕</button>`;
    document.body.appendChild(el);
    el.addEventListener('click', () => el.remove());
  }

  return {
    PATH_PLAN,
    loadPathProgress, savePathProgress,
    currentDay, isDayUnlocked, dayCompletion, parseTaskRoute,
    progressPercent, completedDays,
    saveTaskDone, advanceDay, complete,
    renderPath, renderPathDay, renderPathDone,
    onAct,
    homeBannerHTML, meCardHTML, maybeShowReminder,
  };
})();
window.Path = Path;
