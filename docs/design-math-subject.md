# 数学学科模块 + 首页学科大厅 · 系统架构与任务分解（设计文档）

> - **模块代号**：`math`（数学练习 / 刷题 / 闯关 / 错题本）+ `hall`（首页学科大厅）
> - **关联现状**：英语「练习 exercises」模块（`exercises.js` 范本，已上线）、英语全部现有模块（`app.js` 的 `renderHome`/`renderBooks`/`renderBasics`/`renderPhonetics`/`renderPhonics`/`renderPhrases`/`renderMe`/`Game`/`Path`）、`data.js`/`store.js`/`tts.js`/`sw.js`
> - **技术栈**：**纯前端 vanilla JS，零框架、零构建**（延续 `app.js`/`exercises.js` 的 IIFE + `window.Xxx` 全局对象模式）
> - **文档性质**：架构 + 任务分解，**不含实现代码**（仅接口签名 / 伪代码 / 数据结构落地规格 + 迁移策略）
> - **配套图**：`class-diagram-math.mermaid`（数据结构与接口）、`sequence-diagram-math.mermaid`（调用流程）
> - **红线**：不写完整实现代码；TTS 必须在点击手势内同步调用；英语现有功能因路由迁移而**不能失效**

---

## 1. 实现方案 + 框架选型

### 1.1 技术决策

| 项 | 决策 | 理由 |
|----|------|------|
| 语言/框架 | **原生 JS（ES2017+），无框架、无打包器** | 现有代码全为 vanilla JS + IIFE；引入框架会破坏 `route()`/`bindEvents()`/`bottomnav()` 既有约定，且 `file://` 离线场景无法用打包产物 |
| 模块挂载 | 新增 `window.Math` 全局对象 + `app.js` 新增 `SubjectHall` 大厅逻辑 | 与 `Exercises`/`Game`/`Phrases`/`Path` 完全一致；`app.js` 只做「路由分流 + 事件转发」，业务逻辑全部在 `math.js` 内 |
| 数学与英语关系 | **共用壳、独立内容**：数学平行新模块 `window.Math`，**不动英语 `exercises.js` 代码** | 最低风险；题库/题型/主题色/数据命名空间各自独立（`data/math/*` ↔ `data/exercises/*`） |
| 数据加载 | 复用 `Data`（`fetch` 优先 + `window.__DATA__` 内联兜底） | 离线 `file://` 场景回退内联数据，与现有行为一致 |
| 发音 | 复用 `TTS.speak` / `TTS.speakParts` | **红线**：`TTS.speak` 必须在点击手势内【同步】调用，禁止 `setTimeout/async/Promise` 包裹 |
| 持久化 | 新增 `MathStore`（封装 localStorage，键独立 `wrongbook_math`/`math_progress`/`math_challenge`） | 与英语 `ExStore` 完全独立命名空间，不污染 `wrongbook_exercises`/`ex_*` |
| 样式 | 复用 `:root` 设计 token（`--blue`/`--purple`/`--radius-*`/`.card`/`.btn`/`.quiz-opt`/`.tab` 等），新增 `--math #FF5B7A`/`--math-soft #FFE9F0` + `.mth-*` 前缀类 | 保持统一视觉语言，零新依赖 |
| 学科大厅 | `#/` 改为三张学科入口卡（英语/数学/语文），**无底部 nav** | 用户一进来先选学科；英语/数学进入各自首页后显示各自底部 nav |

### 1.2 首页学科大厅挂载到 `route()`

`#/` 不再渲染英语 `renderHome`，改为渲染 `renderSubjectHall(view)`（新增于 `app.js`）。大厅由 `SUBJECTS` 配置驱动，三张学科卡点击后改 `location.hash` 进入对应学科。大厅**不渲染底部导航**（点卡片即跳转，无「留在本页」需求）。

### 1.3 英语路由迁移 `#/en` 的最小侵入方案（最大风险点）

**目标**：英语现有全部模块统一加 `#/en` 前缀（原 `#/books` → `#/en/books`，`#/letters` → `#/en/letters` …），数学走 `#/math`，语文预留 `#/ch`。**英语功能绝不能失效。**

#### 策略：抽取 `dispatchEnglishCore` + 兼容重定向层（双保险）

1. **抽取**：把 `route()` 中现有**全部英语分支**（unit/flash/book/phonics/phonetics/basics/me/game/path/exercises + 末尾的 `return renderHome(view)` 兜底）整体搬进新函数 `dispatchEnglishCore(view, h)`，其中 `h` 是**去掉 `#/en` 前缀后的「虚拟英语 hash」**（如 `#/books`、`#/`）。

2. **`route()` 新骨架**（最小改动，仅追加分支）：
   ```js
   function route() {
     const h = location.hash || '#/';
     const view = document.getElementById('view');
     if (h === '#/') return renderSubjectHall(view);          // ① 学科大厅（新）
     if (legacyEnglishRedirect(h)) return;                    // ② 兼容层：旧根路径→#/en 前缀（改 location.hash）
     if (h.startsWith('#/en')) return dispatchEnglishCore(view, stripEn(h)); // ③ 英语（含 exercises/game/path）
     if (h.startsWith('#/math')) return dispatchMath(view, h);  // ④ 数学
     if (h.startsWith('#/ch')) return renderChineseSoon(view); // ⑤ 语文预留（空态）
     return renderSubjectHall(view);                          // ⑥ 兜底→大厅
   }
   ```

3. **兼容重定向层 `legacyEnglishRedirect`**（301 式 `location.hash` 改写，保护旧书签 / 已安装 PWA）：
   ```js
   const LEGACY_EN = ['#/books','#/basics','#/phonics','#/phonetics','#/phrases','#/me',
                      '#/game','#/path','#/exercises','#/unit/','#/flash/','#/book/'];
   function legacyEnglishRedirect(h) {
     if (LEGACY_EN.some(p => h === p || h.startsWith(p))) {
       location.hash = '#/en' + h.slice(1);   // '#/books' → '#/en/books'
       return true;                            // 已改写，route() 重新触发
     }
     return false;
   }
   function stripEn(h) { const r = h.slice(4); return r ? '#' + r : '#/'; } // '#/en/books'→'#/books'；'#/en'→'#/'
   ```
   > 注意：列表中的 `#/phonics`/`#/phonetics`/`#/basics`/`#/game`/`#/path`/`#/exercises` 既是精确匹配也是前缀匹配，可一并覆盖 `#/phonics/level/...`、`#/exercises/practice/...` 等深层路由；`#/en/*` 不会被误命中（列表项均以 `#/` 开头且无 `#/en`）。重定向后 `hashchange` 重新进 `route()` → 命中 `#/en` 分支 → 正常渲染。

4. **`NAV` 数组 + 全量 `data-hash` 改写为 `#/en` 前缀**（让新用户/新 PWA 直接用规范 URL，旧引用由兼容层兜底）：

   | 位置 | 原 hash | 改后 |
   |------|---------|------|
   | `NAV[home]` | `#/` | `#/en` |
   | `NAV[books]` | `#/books` | `#/en/books` |
   | `NAV[basics]` | `#/basics` | `#/en/basics` |
   | `NAV[phrases]` | `#/phrases` | `#/en/phrases` |
   | `NAV[me]` | `#/me` | `#/en/me` |
   | `NAV[exercises]` | `#/exercises` | `#/en/exercises` |
   | `renderHome` 的 `ctaHash`/`home-grid`（`#/unit/...`、`#/phonics`、`#/phonetics`、`#/books`、`#/me`） | `#/...` | `#/en/...` |
   | `renderUnits`/`renderBooks` 的 `back` 与 `nav-unit`/`nav-book` | `#/books`/`#/unit`/`#/book` | `#/en/...` |
   | `renderBasics`/`renderBasicsDetail`/`renderPhonics*`/`renderPhonetics*` 的 `data-hash` 与 `back` | `#/basics`/`#/phonics`/`#/phonetics` | `#/en/...` |
   | `renderMe` 的 `game-hidden-entry` | `#/game` | `#/en/game` |
   | `bindEvents` 的 `nav-book`/`nav-unit` 分支 | `location.hash='#/book/'+id` 等 | `'#/en/book/'+id` / `'#/en/unit/'+...` |

   > **风险缓解**：即使某处 `data-hash` 漏改，`legacyEnglishRedirect` 也会在 `route()` 层把它规范化到 `#/en/*`，**英语功能零失效**。建议改造时优先改 `NAV` 与高频入口，其余交给兼容层。

5. **`game.js`/`phrases.js`/`path.js` 内部跳转**：其 `data-hash`/`location.hash`（如 `#/game/play/...`、`#/path/day/...`）同样建议加 `#/en` 前缀以保一致；未改则由兼容层兜底，不影响功能。

#### 需要改的英语路由分支（对照清单 · 改后全部落在 `dispatchEnglishCore` 内）

| 原 hash | 渲染函数 | 改后 hash |
|---------|----------|-----------|
| `#/` | `renderHome`（英语首页） | `#/en`（由 `dispatchEnglishCore('#/')` 兜底命中） |
| `#/books` | `renderBooks` | `#/en/books` |
| `#/basics` `#/basics/<kind>` | `renderBasics`/`renderBasicsDetail` | `#/en/basics` `#/en/basics/<kind>` |
| `#/phonics` `#/phonics/level/<id>` `#/phonics/lesson/<lv>/<id>` | `renderPhonics*` | `#/en/phonics/...` |
| `#/phonetics` `#/phonetics-table` `#/phonetics/<g>/<i>` | `renderPhonetics*` | `#/en/phonetics/...` |
| `#/phrases` `#/phrases/<cat>` | `Phrases.renderBrowse/Detail` | `#/en/phrases/...` |
| `#/me` | `renderMe` | `#/en/me` |
| `#/game` `#/game/play/<id>` `#/game/review` | `Game.render*` | `#/en/game/...` |
| `#/path` `#/path/today` `#/path/done` `#/path/day/<n>` | `Path.render*` | `#/en/path/...` |
| `#/exercises*`（5 分支） | `Exercises.render*` | `#/en/exercises*`（由 `dispatchEnglishCore` 内原分支命中） |
| `#/unit/<b>/<u>` `#/flash/<b>/<u>` `#/book/<b>` | `renderUnit/Flash/Units` | `#/en/unit/...` 等 |

> **取舍说明**：也曾评估「英语零改动、仅大厅顶部加 Tab」方案（低风险但学科隔离不彻底、首页偏挤）。用户已选「大厅 + 迁移」，本设计按迁移方案落地，并通过 `dispatchEnglishCore` 抽取 + `legacyEnglishRedirect` 兼容层把风险压到最低——**没有任何英语代码被复制粘贴，纯重定向/前缀改写**。

#### `dispatchMath` 分支（数学）

```js
function dispatchMath(view, h) {
  if (h === '#/math') return Math.renderHome(view);
  if (h.startsWith('#/math/practice/')) { const p = h.split('/'); return Math.renderPractice(view, p[3], p[4]); }
  if (h.startsWith('#/math/challenge/')) { const p = h.split('/'); return Math.renderChallenge(view, p[3], p[4]); }
  if (h === '#/math/result') return Math.renderResult(view);
  if (h === '#/math/wrong') return Math.renderWrong(view);
  return Math.renderHome(view);
}
```

### 1.4 数学模块 `window.Math` 挂载（镜像 `window.Exercises`）

- `window.Math` 暴露 `renderHome / renderPractice / renderChallenge / renderResult / renderWrong / onAct`，内部 `MathSession`（镜像 `Session`）+ `MathStore`（3 个独立 localStorage 命名空间）+ `WrongBook`。
- **数学专属增强**（非新判分类型，是字段/交互增强）：
  - **`figure`**：题干 `figure` 字段存**内联 SVG 字符串**，渲染时直接 `innerHTML` 注入 `.mth-figure` 容器（声明式、离线可用；首版纯展示）。
  - **`timer`**：低段口算题带 `timer`（秒），渲染 `.mth-timer` 倒计时进度条（`setInterval` 每 100ms 更新宽度；用户作答即 `clearInterval`；超时自动判错——**超时反馈纯视觉，不调用 TTS，不碰 async 红线**）。
  - **数字输入 `fill`**：`inputmode="numeric"`，支持 `−`/`.`/`/`；`accept` 变体归一（`trim`+小写比对，同英语 `fill`）。
- **数学底部 nav 独立**：`Math.nav(active)` 返回自带 `Math.NAV`（6 项：数学/练习/闯关/错题/英语/大厅），**不改动全局 `bottomnav()`**，避免与英语 NAV 耦合。
- `bindEvents` 新增转发（与 `ex-`/`game-`/`path-`/`ph-` 并列）：
  ```js
  else if (act.startsWith('mth-')) {
    if (window.Math && Math.onAct) Math.onAct(act, t, e);
  }
  ```

---

## 2. 文件清单及相对路径（新增 / 修改）

### 2.1 新增文件

| 文件 | 作用 | 说明 |
|------|------|------|
| `web/js/math.js` | 数学模块主逻辑 | 全局 `Math`（render* + `onAct`）+ 内部 `MathSession`/`MathStore` + 错题本 + figure SVG 渲染 + timer 倒计时；**本设计只给接口签名与伪代码** |
| `web/data/math/p1.json` … `p6.json` | 小学题库（6 文件） | 每年级一个文件，含 `arith/number/shape/word` 四类题 |
| `web/data/math/m7.json` `m8.json` `m9.json` | 初中题库（3 文件） | 含 `expr/equation/function/geometry/stats` |
| `web/data/math_challenge.json` | 闯关关卡配置 | 27 关（9 年级 × 3 关），`levels[{id,grade,level,title,topics,types,count,starRule}]` |

### 2.2 修改文件

| 文件 | 改动点 | 是否破坏性 |
|------|--------|-----------|
| `web/js/app.js` | ① 新增 `SUBJECTS` 配置 + `renderSubjectHall`/`renderChineseSoon`；② `route()` 重构（大厅 + `legacyEnglishRedirect` + `#/en`/`#/math`/`#/ch` 分支 + `dispatchEnglishCore`/`dispatchMath` 抽取）；③ `NAV` 6 项 hash 改 `#/en` 前缀；④ `bindEvents` 加 `mth-` 转发 + `nav-book`/`nav-unit` 改 `#/en` 前缀；⑤ 全量英语内部 `data-hash`/`back` 改 `#/en` | 否（兼容层兜底） |
| `web/index.html` | `<body>` 脚本区在 `exercises.js` 后、`game.js` 前加 `math.js`（与 `exercises.js` 并列，须在 `data.js` 之后、`app.js` 之前） | 否 |
| `web/css/style.css` | `:root` 加 `--math #FF5B7A`/`--math-soft #FFE9F0`；新增 `.subj-*` 大厅卡片、`.mth-*` 题型/选项/反馈/结果/figure 容器/timer 进度条、`.mth-nav` 底部导航、480px 响应式 | 否 |
| `web/js/data.js` | 新增 `mathExercises(grade)` / `mathChallenge()` 接口（复用 `get('./data/math/<grade>.json')` + `__DATA__` 兜底） | 否（追加式） |
| `web/js/data-bundle.js` | **由 `gen_data_bundle.py` 重新生成**（纳入 `data/math/*` 与 `math_challenge.json`）；不手改 | 否（产出物） |
| `web/sw.js` | `SHELL` 加 `./js/math.js` + 9 个 `./data/math/*.json` + `./data/math_challenge.json`；`CACHE` 版本 `v5`→`v6` | 否 |

### 2.3 题库文件组织（推荐：按年级单文件）

`web/data/math/<grade>.json`：
```json
{
  "grade": "p2",
  "topics": {
    "arith":  [ { /* choose + timer */ }, ... ],
    "number": [ { /* choose 比大小 */ }, ... ],
    "shape":  [ { /* choose + figure */ }, ... ],
    "word":   [ { /* choose / fill 应用题 */ }, ... ]
  }
}
```
- 小学 `p1`–`p6`：`arith`(口算🧮) / `number`(数与比大小🔢) / `shape`(图形🔺) / `word`(应用题📐)。
- 初中 `m7`–`m9`：`expr`(数与式🔢) / `equation`(方程📐) / `function`(函数📈) / `geometry`(几何📏) / `stats`(统计概率📊)。
- 题库规模：对齐英语 ~366 题，目标 **9 年级 × 4 主题 × ~10 题 ≈ 350+ 真实题**（每主题 10–12 题）。

---

## 3. 数据结构和接口（Mermaid classDiagram + JSON Schema）

> 完整类图见 `class-diagram-math.mermaid`，下表为可直接落地的 JSON 示例。

### 3.1 数学题目模型（复用 `choose`/`fill`/`match`，新增 `figure` / `timer`）

通用字段：`id`(唯一, 建议 `<grade>_<topic>_c<nn>`) / `type`(`choose`|`fill`|`match`) / `grade` / `subject:"math"` / `topic` / `point`(知识点) / `question` / `explain`(解析) / `timer?`(限时秒, 仅低段口算) / `figure?`(内联 SVG 字符串, 图形/几何题；无则 `null`)。

**① 口算选择题（映射 `choose`，带限时 `timer`）**
```json
{
  "id": "p2_arith_c01", "type": "choose", "grade": "p2", "subject": "math",
  "topic": "arith", "point": "两位数加法",
  "question": "23 + 15 = ?",
  "options": ["38", "48", "37", "58"], "answer": 0,
  "timer": 10,
  "figure": null,
  "explain": "23 + 15 = 38：个位 3+5=8，十位 2+1=3。"
}
```

**② 方程填空题（映射 `fill`，数字/表达式输入 + `accept` 变体）**
```json
{
  "id": "m7_equation_f01", "type": "fill", "grade": "m7", "subject": "math",
  "topic": "equation", "point": "一元一次方程",
  "question": "解方程：2x + 3 = 11，x = ?",
  "answer": "4", "accept": ["4", "x=4", "x = 4"],
  "timer": null, "figure": null,
  "explain": "2x = 11 − 3 = 8，所以 x = 4。"
}
```

**③ 图形题（映射 `choose` + `figure` 内联 SVG，首版纯展示）**
```json
{
  "id": "p4_shape_c01", "type": "choose", "grade": "p4", "subject": "math",
  "topic": "shape", "point": "图形认识",
  "question": "下面哪个图形是正方形？",
  "figure": "<svg viewBox='0 0 100 100'><rect x='20' y='20' width='60' height='60' fill='#FFE9F0' stroke='#FF5B7A' stroke-width='4' rx='4'/></svg>",
  "options": ["正方形", "三角形", "圆形", "五角星"], "answer": 0,
  "timer": null,
  "explain": "四条边相等、四个角都是直角的图形是正方形。"
}
```

**④ 比大小选择题（`choose`，选项 `>`/`<`/`=`）**
```json
{
  "id": "p1_number_c01", "type": "choose", "grade": "p1", "subject": "math",
  "topic": "number", "point": "比大小",
  "question": "45 □ 54", "options": [">", "<", "="], "answer": 1,
  "timer": null, "figure": null, "explain": "45 比 54 小，所以填 < 。"
}
```

### 3.2 闯关关卡配置 `math_challenge.json`（27 关 = 9 年级 × 3 关）

```json
{
  "levels": [
    { "id": "p1-l1", "grade": "p1", "level": 1, "title": "数与口算",
      "topics": ["arith", "number"], "types": ["choose", "fill"], "count": 8,
      "starRule": { "three": 1.0, "two": 0.7, "one": 0.5 } },
    { "id": "p1-l2", "grade": "p1", "level": 2, "title": "图形初识",
      "topics": ["shape"], "types": ["choose"], "count": 8,
      "starRule": { "three": 1.0, "two": 0.7, "one": 0.5 } },
    { "id": "p1-l3", "grade": "p1", "level": 3, "title": "综合小测",
      "topics": ["arith", "number", "shape", "word"], "types": ["choose", "fill"], "count": 10,
      "starRule": { "three": 1.0, "two": 0.7, "one": 0.5 } }
    /* ... m7-l1…m9-l3 同理，共 27 关 ... */
  ]
}
```
> 星级：正确率 `acc >= starRule.three` → 3 星；`>= two` → 2 星；`>= one` → 1 星；否则 0 星（需重玩）。**连对奖励**：`combo >= 3` 时额外 +1 星（上限 3），数值由工程师在 `MathSession.computeStars()` 定。

### 3.3 错题本 localStorage 结构（键 `wrongbook_math`）

```json
{
  "items": [
    {
      "id": "p2_arith_c01", "type": "choose", "grade": "p2", "topic": "arith",
      "point": "两位数加法", "question": "23 + 15 = ?",
      "options": ["38", "48", "37", "58"], "answer": 0,
      "figure": null, "explain": "23 + 15 = 38…",
      "wrongAt": "2026-07-20T14:30:00.000Z", "times": 2
    }
  ]
}
```
> 各题型在 `WrongItem` 中按需带 `options`(choose) / `pairs`(match) / `answer`(fill) / `figure`(图形题回顾)。`重练错题` 即用 `listWrong()` 构建只读 `queue` 复用 `renderPractice` 渲染。

### 3.4 学科大厅入口配置（可选，置于 `app.js` 的 `SUBJECTS`）

```json
[
  { "id": "en", "ic": "🔤", "title": "英语", "desc": "单词·拼读·练习", "meta": "已学 12 单元", "hash": "#/en", "cls": "en" },
  { "id": "math", "ic": "🔢", "title": "数学", "desc": "口算·几何·方程", "meta": "小学1-6/初中7-9", "hash": "#/math", "cls": "math" },
  { "id": "ch", "ic": "📚", "title": "语文", "desc": "敬请期待", "meta": "", "hash": "#/ch", "cls": "soon" }
]
```

### 3.5 接口签名（伪代码，供工程师落地）

```js
// ---- math.js 对外（window.Math）----
Math.renderHome(view)                 // 模式 + 年级 + 知识点选择页
Math.renderPractice(view, grade, topic)
Math.renderChallenge(view, grade, levelId)
Math.renderResult(view)              // 读模块级 lastResult
Math.renderWrong(view)
Math.onAct(act, t, e)                // 统一事件入口（act 均以 'mth-' 开头）
Math.nav(active) -> String          // 数学专属底部 nav HTML（用 Math.NAV）

// ---- 内部引擎（镜像 Exercises.Session）----
MathSession.buildQueue(rawItems, opts)   // 过滤 + 洗牌（opts.shuffle / maxScorable）
MathSession.current() -> Question
MathSession.judge(answer) -> Result       // choose→index / fill→string / match→pairs
MathSession.next() -> bool
MathSession.event(correct, item)         // 记分/连对/入错题本（去重+times+1）
MathSession.settle() -> Summary
MathSession.computeStars(acc, maxCombo, rule)

// ---- 持久化 MathStore（localStorage 封装，独立命名空间）----
MathStore.addWrong(item)            // 错题入册（去重 + times+1）
MathStore.listWrong() -> WrongItem[]
MathStore.removeWrong(id)
MathStore.clearWrong()
MathStore.recordSession(grade, topic, correct, total)
MathStore.setStars(levelId, stars, acc)
MathStore.unlock(levelId)
MathStore.getChallenge(levelId)

// ---- Data 新增 ----
Data.mathExercises(grade) -> get('./data/math/'+grade+'.json')
Data.mathChallenge()        -> get('./data/math_challenge.json')

// ---- app.js 新增 ----
renderSubjectHall(view)             // 三张学科卡（无底部 nav）
renderChineseSoon(view)             // 语文「敬请期待 🚧」空态
legacyEnglishRedirect(h) -> bool    // 旧英语根路径 → #/en 前缀
dispatchEnglishCore(view, h)        // 原 route() 英语分支整体搬入
dispatchMath(view, h)               // #/math* 分支
```

### 3.6 类图（Mermaid）

```mermaid
classDiagram
    class Data {
        <<existing singleton>>
        + mathExercises(grade) Promise~MathBank~
        + mathChallenge() Promise~MathChallengeCfg~
    }
    class Question {
        <<abstract>>
        + String id
        + String type
        + String grade
        + String subject
        + String topic
        + String point
        + String question
        + Number timer
        + String figure
        + String explain
    }
    class ChooseQ { + String[] options  + int answer }
    class FillQ { + String answer  + String[] accept }
    class MatchQ { + Pair[] pairs }
    class Pair { + String left  + String right  + String leftEmoji }
    class MathBank { + String grade  + map~String,Question[]~ topics }
    class MathChallengeCfg { + MathLevel[] levels }
    class MathLevel { + String id  + String grade  + int level  + String title  + String[] topics  + String[] types  + int count  + StarRule starRule }
    class StarRule { + float three  + float two  + float one }
    class MathSession {
        + String mode  + String grade  + String topic  + String levelId
        + Question[] queue  + int qidx  + int correct  + int combo  + int maxCombo
        + Question[] wrongItems  + long startTime
        + buildQueue(raw, opts)  + current() Question  + judge(answer) Result
        + next() bool  + event(correct, item)  + settle() Summary  + computeStars(acc, maxCombo, rule)
    }
    class Result { + bool correct  + Question q }
    class Summary { + int total  + int correct  + float acc  + int stars  + int maxCombo  + long timeMs }
    class WrongItem {
        + String id  + String type  + String grade  + String topic  + String point
        + String question  + String[] options  + Pair[] pairs  + String answer
        + String figure  + String explain  + String wrongAt  + int times
    }
    class MathStore {
        + KEY_WRONG = 'wrongbook_math'
        + KEY_PROGRESS = 'math_progress'
        + KEY_CHALLENGE = 'math_challenge'
        + addWrong(item) void  + listWrong() WrongItem[]  + removeWrong(id) void  + clearWrong() void
        + recordSession(grade, topic, correct, total) void
        + setStars(id, stars, acc) void  + unlock(id) void  + getChallenge(id) Object
    }
    class SubjectEntry { + String id  + String ic  + String title  + String desc  + String meta  + String hash  + String cls }
    class Math {
        <<controller singleton>>
        + renderHome(view) void  + renderPractice(view, grade, topic) void
        + renderChallenge(view, grade, level) void  + renderResult(view) void
        + renderWrong(view) void  + onAct(act, t, e) void  + nav(active) String  + NAV SubjectEntry[]
    }
    class SubjectHall {
        + renderSubjectHall(view) void  + renderChineseSoon(view) void
        + legacyEnglishRedirect(h) bool  + dispatchEnglishCore(view, h) void  + dispatchMath(view, h) void
        + SUBJECTS SubjectEntry[]
    }

    Question <|-- ChooseQ
    Question <|-- FillQ
    Question <|-- MatchQ
    MatchQ *-- Pair
    MathBank o-- Question
    MathChallengeCfg o-- MathLevel
    MathLevel *-- StarRule
    MathSession --> Question : queue
    MathSession ..> Result
    MathSession ..> Summary
    Math ..> MathSession : creates
    Math ..> MathStore : persists
    Data ..> MathBank
    Data ..> MathChallengeCfg
    MathStore o-- WrongItem
    SubjectHall ..> SubjectEntry : hall cards
    SubjectHall ..> Math : route #/math
```

---

## 4. 程序调用流程（Mermaid sequenceDiagram）

```mermaid
sequenceDiagram
    actor U as 用户
    participant V as #view
    participant App as app.route / bindEvents
    participant Hall as SubjectHall
    participant M as Math
    participant D as Data
    participant B as MathBank(JSON)
    participant TTS as TTS
    participant MS as MathStore(localStorage)

    Note over U,Hall: ① 进入学科大厅（新 #/ 落地页）
    U->>V: 打开应用 / 点底部「首页」
    App->>Hall: location.hash='#/' → renderSubjectHall(view)
    Hall->>V: 渲染 英语/数学/语文 三张学科入口卡（无底部 nav）

    Note over U,M: ② 选数学 → 数学首页
    U->>V: 点「🔢 数学」卡 (data-act=nav data-hash=#/math)
    App->>M: route '#/math' → Math.renderHome(view)
    M->>V: 渲染 模式卡(闯关/错题) + 年级chips + 知识点chips

    Note over U,M: ③ 选年级 + 知识点 → 开始刷题
    U->>V: 选 小2 / 口算 → 点「开始练习」(mth-start)
    V->>App: act='mth-start' → location.hash='#/math/practice/p2/arith'
    App->>M: renderPractice(view,'p2','arith')
    M->>D: mathExercises('p2')
    D->>B: fetch data/math/p2.json（或 __DATA__ 内联兜底）
    B-->>D: MathBank
    D-->>M: MathBank
    M->>M: 按 topic=arith 过滤 → 洗牌构建 queue
    M->>V: 渲染第 1 题卡片（含 figure SVG / timer 倒计时条）

    Note over U,TTS: ④ 读题发音（🔴 点击手势内【同步】，无 setTimeout/async）
    U->>V: 点 🔊 读题 (data-act=mth-play)
    V->>App: act.startsWith('mth-') → Math.onAct
    App->>M: onAct('mth-play', t)
    M->>TTS: TTS.speak(t.dataset.text)  %% 同步·手势内·禁止包裹定时器
    TTS-->>U: 朗读 question 文本

    Note over U,M: ⑤ 作答与判分（含 figure / timer，全部同步）
    U->>V: 选选项(mth-opt) / 提交(mth-submit) / 连线(mth-match)
    V->>M: onAct('mth-opt', t, i)
    M->>M: clearInterval(timer)；judge(i) 同步判分
    M->>V: 高亮正确/错误 + 解析 + 连击；渲染「下一题」(mth-next)

    U->>V: 点「下一题」
    V->>M: onAct('mth-next')
    M->>M: next()；current()?
    alt 还有题
        M->>V: 渲染下一题（重新启动该题目的 timer 若有）
    else 完成
        M->>M: settle() → Summary（含星级/连击/用时）
        M->>MS: recordSession('p2','arith', correct, total)
        M->>V: renderResult(view) 得分/正确率/连击/错题
    end

    Note over U,MS: ⑥ 结果页 → 错题本 → 持久化
    U->>V: 点「看错题」(mth-wrong)
    M->>MS: listWrong()
    MS-->>M: WrongItem[]
    M->>V: renderWrong(view) 列表
    U->>V: 点「重练错题」(mth-wrong-redo)
    M->>M: 用 WrongItem[] 构建 queue → renderPractice

    Note over U,M: ⑦ 限时口算超时（timer 仅用 setInterval，判分/发声不碰 async 红线）
    M->>M: setInterval 每 100ms 更新 .mth-timer 进度条宽度
    alt 用户未在 timer 内作答
        M->>M: 超时 → clearInterval → 自动判错（纯视觉反馈，不调用 TTS）
        M->>V: 显示正确答案 + 解析 + 「下一题」
    end
```

---

## 5. Anything UNCLEAR（已尽量收敛，仍建议拍板）

1. **语文主题色**：数学已定 `--math #FF5B7A`，语文预留色建议绿（`--green` 系或新 `--ch`）；待定，不影响本次实现（语文仅空态）。
2. **闯关关卡标题/知识点覆盖**：27 关的 `title` 与每关 `topics/types/count` 由内容侧定稿（结构已锁，工程师可先按「每级 3 关、每关 8–10 题」铺）。
3. **小学 `word`(应用题) 题型混合**：应用题用 `choose` 还是 `fill` 由题库作者决定，引擎两种都支持，无需架构决策。
4. **`timer` 超时策略**：默认「超时即判错并展示正确答案」，是否改为「超时仅提示、不计错」？本设计按前者落地（更明确），如需后者为纯配置项，不影响架构。
5. **比大小/图形归属**：已并入小学 `number`/`shape` 主题，无需新增顶层 topic。

---

## 6. 依赖包列表

| 类型 | 包 | 说明 |
|------|----|------|
| **运行时依赖** | **无** | 纯前端 vanilla JS，零新增运行时依赖；发音/渲染/持久化全部用浏览器原生 API + 现有 `TTS`/`Store`/`Data` |
| 开发期（生成脚本） | **Python 3 标准库**（`json`/`glob`/`os`） | `gen_data_bundle.py` 重新生成 `data-bundle.js`；**无需 pip 安装任何第三方包** |
| 现有复用 | `TTS`（`tts.js`）、`Store`（`store.js`）、`Data`（`data.js`） | 直接复用，不新增 |

> **红线提醒**：不引入任何框架（React/Vue）与构建工具（Vite/Webpack），否则破坏 `route()`/`bindEvents()`/`file://` 离线直开模型。

---

## 7. 任务列表（有序、含依赖关系、按实现顺序排列）

> 约束：≤5 个任务；每任务 ≥3 文件；T01 = 项目基础设施；其余尽量仅依赖 T01。

| 任务 | 名称 | 源文件（新增/修改） | 依赖 | 优先级 |
|------|------|---------------------|------|--------|
| **T01** | 项目基础设施与集成骨架（大厅 + 英语 #/en 迁移兼容层 + math 路由/转发 + 主题色 + sw SHELL） | `web/js/app.js`（SUBJECTS + `renderSubjectHall`/`renderChineseSoon` + `route()` 重构 + `legacyEnglishRedirect`/`dispatchEnglishCore`/`dispatchMath` + NAV `#/en` 前缀 + `bindEvents` 的 `mth-` 转发 + `nav-book`/`nav-unit` `#/en` 前缀 + 英语内部 `data-hash` 改 `#/en`）、`web/index.html`（加 `math.js` 脚本）、`web/css/style.css`（`:root` 加 `--math`/`--math-soft` + `.subj-*` 大厅卡 + `.mth-*` `.mth-nav` 基础容器 + 480px 响应式）、`web/sw.js`（SHELL 加 `./js/math.js` + 9 个 `./data/math/*.json` + `./data/math_challenge.json` + `CACHE` 版本 +1） | 无 | P0 |
| **T02** | 数据层接口与数学题库（data.js 接口 + 9 题库 + challenge 配置 + 真实题 ≈350+） | `web/js/data.js`（新增 `mathExercises(grade)`/`mathChallenge()`）、`web/data/math/p1.json`…`p6.json` + `m7.json`/`m8.json`/`m9.json`（9 个真实题库文件，含 `figure`/`timer` 字段）、`web/data/math_challenge.json`（27 关配置） | 无（结构与 T03 约定在本文冻结） | P0 |
| **T03** | 数学核心引擎（math.js 四题型渲染 + 判分 + figure SVG + timer + 结果页） | `web/js/math.js`（`Math` + `MathSession` + choose/fill/match 渲染 + `onAct` 的 `mth-opt/mth-submit/mth-match/mth-next/mth-play/mth-start` + **TTS 手势内同步调用** + `.mth-figure` SVG 注入 + `.mth-timer` 倒计时 + `renderResult` 骨架）、`web/css/style.css`（`.mth-*` 题型卡片/选项/反馈/结果/figure 容器/timer 进度条样式区块） | T01, T02 | P0 |
| **T04** | 闯关 + 错题本 + 持久化 | `web/js/math.js`（`renderChallenge` + `MathSession.computeStars` 星级/连对奖励 + `MathStore` 错题本 CRUD/进度/闯关解锁 + `renderWrong`/重练错题）、`web/css/style.css`（`.mth-*` 闯关星/连击/错题本样式） | T01, T02, T03 | P1 |
| **T05** | 数据打包 + 离线生效（收尾） | `web/tools/gen_data_bundle.py`（已存在，重跑即可：`glob data/**/*.json` → 重写 `data-bundle.js`）、`web/js/data-bundle.js`（**重新生成**产物，纳入 `math/*` + `math_challenge`）、`web/sw.js`（T01 已加 SHELL 项；此处确认 `CACHE` 版本已 +1 且预缓存生效） | T01, T02 | P0（离线必需） |

**实现顺序**：T01 →（T02 ∥ T03）→ T04 → T05。T02 与 T03 可并行（数据契约已在本文 §3 冻结）。

### 任务依赖图

```mermaid
graph TD
    T01[T01 基础设施/集成骨架/大厅] --> T02[T02 数据层+数学题库]
    T01 --> T03[T03 数学核心引擎]
    T01 --> T04[T04 闯关+错题本+持久化]
    T01 --> T05[T05 数据打包+离线]
    T02 --> T03
    T02 --> T04
    T03 --> T04
    T02 --> T05
```

---

## 8. 共享知识（跨文件约定）

1. **题型 `type` 枚举**：`choose`(选择/比大小) / `fill`(填空/数字/方程) / `match`(算式—结果/图形—名称连线)。数学无 `listen`（TTS 仅做「读题」辅助，P2）。新增题型须同步扩展 `MathSession.judge` 与 `Math` 渲染分支。
2. **`data-act` 命名前缀统一 `mth-`**（避免与 `ex-`/`game-`/`path-`/`ph-`/`nav-` 冲突）：
   - `mth-start`（首页开始练习/闯关）、`mth-opt`（选择题选项）、`mth-submit`（填空提交）、`mth-play`（🔊 读题，含 `data-text`）、`mth-match`（连线配对）、`mth-next`（下一题）、`mth-retry`（重做）、`mth-replay`（再来一次）、`mth-to-challenge`（去闯关）、`mth-wrong`（看错题本）、`mth-wrong-redo`（重练错题）、`mth-wrong-del`/`mth-wrong-clear`、`mth-challenge`（闯关首页入口）、`mth-challenge-start`（开始某关）、`mth-home`（回数学首页）、`mth-hall`（回学科大厅）。
3. **TTS 红线（最优先）**：所有发音走 `TTS.speak(t.dataset.text)`，**必须在 `onAct` 收到的点击事件 `e` 的同步调用栈内触发**，禁止 `setTimeout`/`async`/`Promise.then` 把发声移出手势；连读多题用 `TTS.speak` 顺序排队（参考 `speakSequence`），不自行包定时器。**`timer` 超时回调（setInterval 触发）绝不调用 TTS**，超时反馈纯视觉。
4. **localStorage 键约定（独立命名空间，不污染英语）**：
   - `wrongbook_math`：错题本（`{items: WrongItem[]}`）
   - `math_progress`：刷题进度（`{sessions, correct, total, byGrade}`）
   - `math_challenge`：闯关星级/解锁（`{stars:{}, unlockedLevels:[]}`）
5. **底部导航**：数学页用 `Math.nav(active)`（自带 `Math.NAV`，6 项：数学/练习/闯关/错题/英语/大厅），**不改动全局 `bottomnav()`**；大厅 `#/` 与语文 `#/ch` 不渲染底部 nav。
6. **题库组织**：文件 `web/data/math/<grade>.json`，结构 `{grade, topics:{...}}`；年级 `p1`–`p6`/`m7`–`m9`；主题 `arith/number/shape/word`（小学）与 `expr/equation/function/geometry/stats`（初中）。
7. **视图挂载契约**：`Math` 各 `render*(view)` 负责 `view.innerHTML = topbar(...) + <div class="main mth-...">...</div> + Math.nav(active)`；页面跳转一律改 `location.hash`，由 `route()` 重新分发。`renderSubjectHall` 负责 `topbar + .main.subj-hall + 三卡（无 nav）`。
8. **数据兜底**：题源经 `Data.mathExercises(grade)` → `fetch` 失败回退 `window.__DATA__` 内联；**新增题库后必须跑 T05 重新生成 `data-bundle.js`**，否则 `file://` 离线读不到。
9. **判分归一**：`fill` 判等忽略大小写与首尾空格（`norm = trim().toLowerCase()`），`accept[]` 逐条比对；`choose` 比 `answer` 索引；`match` 正确映射内隐于 `pairs[i]`。
10. **`figure` 字段**：内联 SVG 字符串（声明式、离线可用），渲染时直接注入 `.mth-figure` 容器，`innerHTML` 前用 `xEsc` 转义外层文本，但 **SVG 字符串本身按可信内容原样注入**（题库为可信本地数据）。首版纯展示，不交互作图。
11. **`timer` 字段**：秒数（`Number`），仅低段口算 `choose`/`fill` 携带；渲染 `.mth-timer` 进度条（`setInterval` 每 100ms 更新宽度），用户作答或超时即 `clearInterval`；超时自动判错（纯视觉）。高段/初中题 `timer: null` 不渲染倒计时。
12. **降级保护**：`renderPractice`/`renderChallenge` 取不到题 / 题数为 0 时，渲染「📭 暂时没有题目」友好卡片（参考英语 `emptyView`），杜绝白屏。
13. **兼容层铁律**：`legacyEnglishRedirect` 必须保留，确保任何旧 `#/...` 英语书签 / 已安装 PWA 缓存的旧 `start_url` 仍能正确跳转到 `#/en/...`，**英语功能零失效**。

---

## 9. 红线复核（交付前自检）

- ✅ **不写完整实现代码**：本文仅含接口签名、伪代码、数据结构与 JSON Schema、迁移策略，未给出 `math.js`/`app.js` 完整实现。
- ✅ **TTS 红线**：设计强制 `TTS.speak` 在点击手势内同步调用（见 §4 时序图标注、§8 第 3 条）；`timer` 超时明确禁止调用 TTS。
- ✅ **现有 `route()`/`bottomEvents` 集成**：采用与 `Exercises`/`Game`/`Path` 完全一致的「`route()` 分支 + `bindEvents` 的 `mth-` 转发」方案；英语迁移通过 `dispatchEnglishCore` 抽取 + `legacyEnglishRedirect` 兼容层，无破坏性、无复制粘贴。
- ✅ **英语零失效**：兼容重定向层 + NAV/内部 hash 改写双保险，旧书签/PWA 仍可用。
- ✅ **零新增运行时依赖**：纯 vanilla JS，复用既有 `TTS`/`Store`/`Data`。
- ✅ **`data-bundle.js` 重新生成**：列为显式任务 T05，复用既有 `gen_data_bundle.py` 使过程可重复。
- ✅ **`sw.js` SHELL**：T01/T05 已把 `./js/math.js` + `data/math/*` + `math_challenge.json` 纳入预缓存，`CACHE` 版本 +1。
- ✅ **`index.html` 加载顺序**：`math.js` 插入 `exercises.js` 之后、`app.js` 之前，满足 `window.Math` 在 `route()` 调用前就绪。
