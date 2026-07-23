// 本地进度存储（localStorage）
const Store = (() => {
  const KEY = 'ek_progress_v1';

  function load() {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || { words: {}, units: {} };
    } catch {
      return { words: {}, units: {} };
    }
  }
  function save(d) {
    localStorage.setItem(KEY, JSON.stringify(d));
  }

  let data = load();

  return {
    // 单词掌握：mark('p3a','u1','ruler', true)
    markWord(book, unit, en, known) {
      data.words[`${book}/${unit}/${en}`] = known ? 1 : 0;
      save(data);
    },
    isWordKnown(book, unit, en) {
      return data.words[`${book}/${unit}/${en}`] === 1;
    },
    // 单元完成度（按单词掌握比例）
    setUnitWords(book, unit, total) {
      const u = data.units[`${book}/${unit}`] || {};
      u.total = total;
      data.units[`${book}/${unit}`] = u;
      save(data);
    },
    unitProgress(book, unit) {
      const u = data.units[`${book}/${unit}`];
      if (!u || !u.total) return 0;
      let k = 0;
      for (const w of u.words || []) if (data.words[`${book}/${unit}/${w}`] === 1) k++;
      return u.total ? Math.round((k / u.total) * 100) : 0;
    },
    recordUnitVisit(book, unit, wordList) {
      const u = data.units[`${book}/${unit}`] || {};
      u.words = wordList;
      u.total = wordList.length;
      data.units[`${book}/${unit}`] = u;
      save(data);
    },
    all() { return data; },
    reset() { data = { words: {}, units: {} }; save(data); },
  };
})();
