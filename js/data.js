// 内容数据加载
// fetch 优先（http/托管环境取最新），失败则回退到内联数据（file:// 双击打开场景）。
const Data = (() => {
  const BUNDLE = window.__DATA__ || {};
  async function get(url) {
    const key = url.replace(/^\.\//, ''); // 去掉前导 ./
    try {
      const r = await fetch(url);
      if (r.ok) return r.json();
    } catch (e) {
      /* file:// 下 fetch 会抛错，下面回退内联 */
    }
    if (BUNDLE[key]) return BUNDLE[key];
    if (BUNDLE[url]) return BUNDLE[url];
    throw new Error('load ' + url);
  }
  return {
    books: () => get('./data/books.json'),
    basics: () => get('./data/basics.json'),
    unit: (book, unit) => get(`./data/${book}/${unit}.json`),
    phonetics: () => get('./data/phonetics.json'),
    ipaTable: () => get('./data/ipa-table.json'),
    phonics: () => get('./data/phonics.json'),
    phrases: () => get('./data/phrases.json'),
    gameLevels: () => get('./data/game_levels.json'),
    // —— 英语练习模块：按年级取题库 / 取闯关关卡配置 ——
    exercises: (grade) => get(`./data/exercises/${grade}.json`),
    challenge: () => get('./data/exercises_challenge.json'),
    // —— 数学学科模块：按年级取题库 / 取闯关关卡配置 ——
    mathExercises: (grade) => get(`./data/math/${grade}.json`),
    mathChallenge: () => get('./data/math_challenge.json'),
    // —— 语文学科模块：按年级取题库 / 取闯关关卡配置（镜像数学，仅前缀 ch） ——
    chExercises: (grade) => get(`./data/ch/${grade}.json`),
    chChallenge: () => get('./data/ch_challenge.json'),
  };
})();
