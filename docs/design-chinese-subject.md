# 语文学科模块 · 系统架构设计文档

> 文档类型：架构设计 + 任务分解（开发实施用）
> 依赖 PRD：`web/docs/prd-chinese-subject.md`（已确认版）
> 新增模块挂点：`window.ChiMod`（范式同 `window.MathMod`）
> 新增数据接口：`chExercises(grade)` / `chChallenge()`（范式同 `mathExercises` / `mathChallenge`）
> 设计原则：**零破坏接入** —— 不改动英语 / 数学任何现有逻辑，仅镜像扩展

---

## 1. 实现方案 + 框架选型

### 1.1 技术栈（沿用，不引入新框架）

- **纯前端 vanilla JS + hash 路由**，无框架、无构建步骤，`file://` 双击即可用。
- 复用现有全局对象：`Data`（fetch + 内联回退）、`TTS`（Web Speech API 封装）、`topbar`、`toast`、`esc`。
- **不新增任何第三方运行期依赖**（详见 §6）。唯一新增是 `web/tools/gen_ch_data.py`（Python3 标准库，仅开发期用，同 `gen_math_data.py`）。

### 1.2 核心难点与对策

| 难点 | 对策 |
|---|---|
| 与英/数三套模块并存，命名/路由不能撞 | 模块挂 `window.ChiMod`（同 `MathMod` 安全范式，绝不用 `Chinese`/`Ch` 等原生/保留字）；hash 用独立命名空间 `#/ch/*` |
| 拼音 TTS 在部分浏览器/平板不朗读 | **TTS 红线**：`ch-play` 只能在 `onAct` 点击处理里【同步】调 `TTS.speak`，绝不包 `setTimeout/async/Promise`（范式同英语 `TTS.speak`、数学 `mth-play`） |
| 汉字笔顺动画需离线可用、不依赖外部资源 | 声明式内联 SVG + `stroke-dashoffset` / CSS `animation-delay` 顺序播放；纯前端，无 fetch |
| 350+ 真实题 + 27 关，需可复现生成 | `gen_ch_data.py` 程序化生成（答案由程序计算/校验），含 `dedup_items()` 去重（同 `gen_math_data.py`） |
| file:// 双击场景数据加载 | 重新生成 `data-bundle.js` 注入 `./data/ch/<grade>.json` 与 `./data/ch_challenge.json` |

### 1.3 零破坏接入策略（关键）

语文是**第三个**学科，接入点完全镜像数学，对现有代码做**最小增量**：

| 改造点 | 文件 | 改动性质 | 影响面 |
|---|---|---|---|
| 路由分发 | `app.js` | 新增 `dispatchChinese`（镜像 `dispatchMath`），`route()` 中 `#/ch` 分支改调它 | 仅 `#/ch` 命中，英/数不受影响 |
| 事件委托 | `app.js` | `bindEvents` 内 `mth-` 分支后新增 `else if (act.startsWith('ch-'))` 转发 `ChiMod.onAct` | 仅 `ch-` 前缀，与其他模块前缀正交 |
| 学科大厅 | `app.js` | `SUBJECTS` 中 `ch` 项 `cls:'soon'` → `cls:'ch'`，`renderChineseSoon` 删除或降级 | 仅语文卡片 |
| 数据接口 | `data.js` | `Data` 对象新增 `chExercises` / `chChallenge` 两个方法 | 纯新增，不改现有方法 |
| 样式 | `style.css` | 在 `--math` 区块之后追加 `--ch*` 变量 + `.subj-card.ch` + `.ch-*` 类 | 仅新增选择器，不改 `.mth-*`/`.bottomnav` |
| 内联回退 | `data-bundle.js` | 重新运行 `gen_data_bundle.py` 自动注入（**非手写**） | 自动 |
| 新模块 | `chinese.js` | 新建文件，`window.ChiMod = {...}` | 全新全局对象 |

> **三学科隔离保证**：hash `#/ch/*` 与 `#/en/*`、`#/math/*` 互不干扰；大厅 `#/` 为根；全局名 `ChiMod` 非原生对象，不与 `Math`/`Exercises`/`Data` 撞名；`data-act` 用 `ch-` 前缀，与 `mth-`/`ex-`/`game-`/`path-` 正交。

### 1.4 题型与渲染映射

复用 MathMod 的 `choose / fill / match` 三型引擎（每题 1 分），新增：

- **`read`**（阅读）：题干带 `passage` 字段，渲染「短文 + 选择题」，复用英语 `reading` 结构。
- **`figure`**：内联 SVG（声明式、离线），范式同数学 `figure`（字符串原样注入，不转义）。
- **`stroke`**：笔顺 SVG 数据（见 §3），点击 `ch-stroke-play` 触发纯 CSS 动画。
- **`audio`**：拼音/字词朗读标记，`ch-play` 按钮读取 `data-text` 做 TTS（红线）。

---

## 2. 文件列表及相对路径（新增 + 修改）

### 2.1 新增文件

| 文件 | 作用 |
|---|---|
| `web/js/chinese.js` | 语文模块主体，挂载 `window.ChiMod`；含 `ChiStore`（3 命名空间）、`ChiSession`、`renderHome/renderPractice/renderChallenge/renderResult/renderWrong/renderMe/onAct/nav/clearAll`、TTS/笔顺/计时器逻辑 |
| `web/data/ch/p1.json` … `p6.json` | 小学 1–6 年级题库（拼音/识字/词语/古诗文/阅读） |
| `web/data/ch/m7.json` `m8.json` `m9.json` | 初中 7–9 年级题库（词语/古诗文含文言文/阅读） |
| `web/data/ch_challenge.json` | 27 关闯关配置（`levels[]`，跨 p1→m9 递进） |
| `web/tools/gen_ch_data.py` | 题库生成脚本（Python3 标准库），含 `dedup_items()`，输出上述 JSON |

### 2.2 修改文件

| 文件 | 改动点 |
|---|---|
| `web/css/style.css` | 在 `:root` 的 `--math` 区块（≈L1091）**之后**追加 `--ch*` 变量 + `.subj-card.ch` + 全套 `.ch-*`（镜像 `.mth-*`） |
| `web/js/app.js` | ①`route()` 内 `#/ch` 分支改调 `dispatchChinese`；②新增 `dispatchChinese`（镜像 `dispatchMath`）；③`SUBJECTS` 的 `ch` 项去 `soon`；④删除/降级 `renderChineseSoon`；⑤`bindEvents` 加 `ch-` 转发分支；⑥`reset` 分支加 `ChiMod.clearAll()` |
| `web/js/data.js` | `Data` 对象新增 `chExercises: (grade)=>get('./data/ch/${grade}.json')` 与 `chChallenge: ()=>get('./data/ch_challenge.json')` |
| `web/js/data-bundle.js` | **重新运行 `gen_data_bundle.py` 生成**（非手写），自动注入 `data/ch/*.json` 与 `data/ch_challenge.json` |

> `web/data/ch/` 目录在 T01 创建（可能为空壳），由 T02 生成脚本填充。

---

## 3. 数据结构和接口（类图 / JSON schema）

### 3.1 模块接口契约（`window.ChiMod`）

```js
window.ChiMod = {
  renderHome(view),          // #/ch 首页
  renderPractice(view, grade, topic),   // #/ch/practice/<g>/<t>
  renderChallenge(view, grade, level),  // #/ch/challenge/<g>/<l>
  renderResult(view),        // #/ch/result
  renderWrong(view),         // #/ch/wrong
  renderMe(view),            // #/ch/me 我的（可选，满足底栏「我的」）
  renderTopic(view, topic),  // #/ch/pinyin|shizi|ciyu|gushi 专题年级选择
  onAct(act, t, e),          // ch-* 事件统一入口
  nav(active),               // 生成 .ch-nav 底栏 HTML
  NAV,                       // 底栏 8 项配置
  clearAll(),                // 清空 3 个 localStorage 命名空间
};
```

### 3.2 localStorage 命名空间（`ChiStore`）

| 键 | 内容 | 与数学隔离 |
|---|---|---|
| `wrongbook_ch` | `{items:[错题快照]}` | ≠ `wrongbook_math` |
| `ch_progress` | `{sessions,correct,total,byGrade:{}}` | ≠ `math_progress` |
| `ch_challenge` | `{stars:{},unlockedLevels:[]}` | ≠ `math_challenge` |

### 3.3 题目 JSON schema（单题）

字段完全镜像数学，新增 `figure`/`stroke`/`audio`/`passage`：

```jsonc
{
  "id": "p1_pinyin_c01",          // 唯一：<grade>_<topic>_c01
  "type": "choose",               // choose | fill | match | read
  "grade": "p1",
  "subject": "ch",
  "topic": "pinyin",              // pinyin|shizi|ciyu|gushi|yuedu
  "point": "声母",                 // 知识点细分
  "question": "下面哪个是声母 b？",
  "options": ["b","a","o"],        // choose/read 用；fill 可无
  "answer": 0,                     // choose/read：正确选项下标；fill：可无
  "accept": ["大米"],              // fill 题可接受的答案数组（首条为展示用）
  "pairs": [{"left":"b","right":"声母","leftEmoji":"🔤"}], // match 用
  "explain": "b 是声母，a/o 是韵母。",
  "figure": "<svg ...>...</svg>",  // 可选：声明式内联 SVG（原样注入，不转义）
  "stroke": {                      // 可选：笔顺演示数据（识字/拼音用）
    "char": "水",
    "viewBox": "0 0 1024 1024",
    "paths": ["M340 200 L...", "M...", "M...", "M..."]  // 按书写顺序的 path d 串
  },
  "audio": "b",                    // 可选：TTS 朗读文本（拼音/字词），ch-play 读取
  "passage": "小猫去河边钓鱼……"     // 可选：read 型短文
}
```

### 3.4 闯关 JSON schema（`ch_challenge.json`）

```jsonc
{
  "levels": [
    {
      "id": "ch-c1", "grade": "p1", "level": 1,
      "title": "拼音小状元", "count": 10,
      "topics": ["pinyin"], "types": ["choose","fill"],
      "starRule": {"three":1.0,"two":0.7,"one":0.5}
    }
    /* …共 27 关，跨 p1→m9 递进 */
  ]
}
```

### 3.5 年级 → 知识点映射（`TOPICS_BY_GRADE`）

| 年级段 | 知识点（topic id） |
|---|---|
| p1,p2 | pinyin, shizi, ciyu, gushi |
| p3,p4 | pinyin, shizi, ciyu, gushi, yuedu |
| p5,p6 | shizi, ciyu, gushi, yuedu（pinyin 少量巩固） |
| m7,m8,m9 | ciyu, gushi（含文言文）, yuedu |

### 3.6 类图（Mermaid，另见 `docs/class-diagram.mermaid`）

```mermaid
classDiagram
    class ChiMod {
        +renderHome(view)
        +renderPractice(view, grade, topic)
        +renderChallenge(view, grade, level)
        +renderResult(view)
        +renderWrong(view)
        +renderMe(view)
        +renderTopic(view, topic)
        +onAct(act, t, e)
        +nav(active) String
        +NAV Array
        +clearAll()
    }
    class ChiStore {
        -KEY_WRONG : 'wrongbook_ch'
        -KEY_PROGRESS : 'ch_progress'
        -KEY_CHALLENGE : 'ch_challenge'
        +getWrongBook() Array
        +wrongCount() int
        +addWrong(item)
        +removeWrong(id)
        +clearWrong()
        +recordSession(grade, topic, correct, total)
        +getStars(levelId) int
        +setStars(levelId, n)
        +clearAll()
    }
    class ChiSession {
        -queue : ExerciseItem[]
        -qidx : int
        -correct : int
        -combo : int
        -maxCombo : int
        -wrongItems : ExerciseItem[]
        +current() ExerciseItem
        +isLast() bool
        +event(isCorrect, item)
        +computeStars(acc, maxCombo, rule) int
    }
    class ExerciseItem {
        +id : string
        +type : choose|fill|match|read
        +grade : string
        +topic : string
        +point : string
        +question : string
        +options : string[]
        +answer : int
        +accept : string[]
        +pairs : Pair[]
        +explain : string
        +figure : string
        +stroke : StrokeData
        +audio : string
        +passage : string
    }
    class Pair {
        +left : string
        +right : string
        +leftEmoji : string
    }
    class StrokeData {
        +char : string
        +viewBox : string
        +paths : string[]
    }
    class ChallengeLevel {
        +id : string
        +grade : string
        +level : int
        +title : string
        +topics : string[]
        +types : string[]
        +count : int
        +starRule : object
    }
    class Data {
        +chExercises(grade) JSON
        +chChallenge() JSON
    }
    ChiMod ..> ChiStore : 持久化
    ChiMod ..> ChiSession : 会话
    ChiMod ..> Data : 取题
    ChiSession o-- ExerciseItem
    ExerciseItem o-- Pair
    ExerciseItem o-- StrokeData
    Data ..> ChallengeLevel : ch_challenge.json
```

---

## 4. 程序调用流程（时序图，Mermaid）

另见 `docs/sequence-diagram.mermaid`。**重点**：TTS 红线调用点已标注（`ch-play` 在点击手势内同步 `TTS.speak`）；笔顺动画为纯 CSS，不触碰 TTS。

```mermaid
sequenceDiagram
    actor U as 用户
    participant A as app.js (route/dispatchChinese)
    participant C as ChiMod
    participant D as Data
    participant S as ChiStore
    participant V as #view DOM

    U->>A: 点「语文」卡片 (location.hash=#/ch)
    A->>A: route() → dispatchChinese(view,'#/ch')
    A->>C: ChiMod.renderHome(view)
    C->>S: wrongCount()
    C->>V: 渲染首页（年级/知识点/模式卡）

    U->>V: 选「一年级」→ 选「拼音」
    V->>A: location.hash=#/ch/practice/p1/pinyin
    A->>C: ChiMod.renderPractice(view,'p1','pinyin')
    C->>D: chExercises('p1')
    D-->>C: {topics:{pinyin:[...]}}
    C->>C: new ChiSession + buildQueue(shuffle)
    C->>V: renderQuestion() 渲染单题

    Note over U,V: 题型交互（choose/fill/match/read）
    U->>V: 点选项/填字/连线
    V->>C: ChiMod.onAct('ch-opt'|'ch-submit'|'ch-match', t, e)
    C->>C: 判分 → event(correct,item)
    C->>S: addWrong(snapshot)/removeWrong
    C->>V: 反馈 + nextBtn

    Note over U,C: 🔴 TTS 红线：仅在点击手势内【同步】调用
    U->>V: 点「🔊 读拼音」(ch-play)
    V->>C: ChiMod.onAct('ch-play', t, e)
    C->>C: TTS.speak(t.dataset.text)  %% 同步，绝无 setTimeout/async/Promise

    Note over U,C: 笔顺动画（纯 CSS，不调 TTS）
    U->>V: 点笔顺演示(ch-stroke-play)
    V->>C: ChiMod.onAct('ch-stroke-play', t, e)
    C->>V: 重播 .ch-stroke（stroke-dashoffset 顺序动画）

    U->>V: 点「下一题」→ 末题「看结果」
    V->>C: ChiMod.onAct('ch-next')
    C->>C: finishSession() → computeStars
    C->>S: recordSession / setStars
    C->>A: location.hash=#/ch/result
    A->>C: ChiMod.renderResult(view)
    C->>A: location.hash=#/ch/wrong | #/ch
```

---

## 5. 任务分解清单（有序、含依赖、按实现顺序）

> 给工程师，编号 T01–T06。依赖自下而上；建议顺序即实现顺序。

### T01 数据骨架与接口（基座）
- **源文件**：`web/js/data.js`、`web/data/ch/`（建空目录 + 9 个空壳 JSON：`p1..p6`、`m7..m9`、`ch_challenge.json`）
- **依赖**：无
- **优先级**：P0
- **内容**：
  1. `data.js` 的 `Data` 对象新增 `chExercises(grade)`、`chChallenge()`（同 §3）。
  2. 建 `web/data/ch/` 目录，写入 9 个年级空壳：`{"grade":"pX","subject":"ch","topics":{}}` 与 `ch_challenge.json`：`{"levels":[]}`。

### T02 生成题库 + 注入 bundle
- **源文件**：`web/tools/gen_ch_data.py`（新）、`web/js/data-bundle.js`（重新生成）、`web/data/ch/*.json`、`web/data/ch_challenge.json`
- **依赖**：T01
- **优先级**：P0
- **内容**：
  1. 写 `gen_ch_data.py`，程序化生成 **350+ 道**：拼音 70 / 识字 70 / 词语 80 / 古诗文 100（小学 70 + 初中 30 含文言文约 10）/ 阅读 30。
  2. 含 `dedup_items()`（同数学签名去重：题型+题干+选项+答案+figure+pairs）。
  3. 生成 **27 关** `ch_challenge.json`（跨 p1→m9，每关 8–12 题）。
  4. 运行 `gen_data_bundle.py` 重新生成 `data-bundle.js`（自动注入 `data/ch/*` 与 `data/ch_challenge.json`）。

### T03 样式（主题色 + `.ch-*`）
- **源文件**：`web/css/style.css`
- **依赖**：无（可并行 T01/T02）
- **优先级**：P0
- **内容**：在 `--math` 区块后追加：
  ```css
  :root{
    --ch:#1AA179; --ch-soft:#E2F5EE; --ch-deep:#0C6E4E;
    --ch-grad:linear-gradient(135deg,#1FC49A,#0C6E4E);
  }
  ```
  新增 `.subj-card.ch`（`.subj-ic` 用 `--ch-soft`、边框 `--ch-soft`）、全套 `.ch-*`（镜像 `.mth-*` 仅改主题变量：`ch-hero/ch-mode/ch-chip/ch-qcard/ch-progress/ch-combo/ch-q/ch-play-row/ch-play/ch-opts/ch-opt/ch-fill-input/ch-match/ch-match-item/ch-explain/ch-result-score/ch-empty/ch-wrong-*`）。`ch-nav`：`grid-template-columns:repeat(8,1fr)`；active 色 `var(--ch)`。新增 `.ch-stroke`（笔顺 SVG 容器，`path{stroke-dasharray/stroke-dashoffset}` + `.play` 态顺序动画）。

### T04 路由接入（app.js）
- **源文件**：`web/js/app.js`
- **依赖**：T03（样式就绪后便于联调）
- **优先级**：P0
- **内容**：
  1. `route()` 第 141 行：`if (h.startsWith('#/ch')) return renderChineseSoon(view);` → `return dispatchChinese(view, h);`
  2. 新增 `dispatchChinese(view,h)`（镜像 `dispatchMath`）：
     - `#/ch` → `ChiMod.renderHome`
     - `#/ch/pinyin|shizi|ciyu|gushi` → `ChiMod.renderTopic(view, topic)`
     - `#/ch/practice/<g>/<t>` → `ChiMod.renderPractice`
     - `#/ch/challenge/<g>/<l>` → `ChiMod.renderChallenge`
     - `#/ch/result` → `ChiMod.renderResult`
     - `#/ch/wrong` → `ChiMod.renderWrong`
     - `#/ch/me` → `ChiMod.renderMe`
  3. `SUBJECTS` 的 `ch` 项：`cls:'soon'`→`cls:'ch'`、`desc:'拼音·识字·古诗'`、`meta:'小学1-6/初中7-9'`。
  4. 删除 `renderChineseSoon`（或保留为降级空态，不挂路由）。
  5. `bindEvents`：`mth-` 分支后加 `else if (act.startsWith('ch-')) { if (window.ChiMod && ChiMod.onAct) ChiMod.onAct(act,t,e); }`。
  6. `reset` 分支加 `if (window.ChiMod && window.ChiMod.clearAll) window.ChiMod.clearAll();`。
  7. 英语底栏**不改动**（语文经大厅进入，与数学↔英语对称）。

### T05 模块实现（chinese.js）
- **源文件**：`web/js/chinese.js`（新，挂 `window.ChiMod`）
- **依赖**：T01（接口）、T02（数据）、T03（样式）、T04（路由）
- **优先级**：P0
- **内容**：镜像 `MathMod` 实现：
  1. `ChiStore`（3 命名空间）、`ChiSession`（判分/连击/星级，复用 `computeStars` 逻辑）。
  2. `renderHome`（三段式：年级→知识点→练习 + 闯关/错题模式卡）；`renderTopic`（专题年级选择）；`renderPractice`；`renderChallenge`（27 关）；`renderResult`；`renderWrong`；`renderMe`。
  3. 题型渲染：`choose/fill/match`（同数学）+ `read`（短文+选择）+ `figure`（内联 SVG）+ `stroke`（笔顺动画）+ `ch-play`（TTS）。
  4. `onAct` 分发 `ch-*`：`ch-play`（**红线同步 TTS**）、`ch-stroke-play`（纯 CSS 重播）、`ch-opt/ch-submit/ch-match/ch-next`、`ch-pick-grade/ch-pick-topic/ch-start-challenge`、`ch-again/ch-result-wrong/ch-home/ch-hall`、`ch-wrong-del/ch-wrong-clear/ch-wrong-redo-all`。
  5. 限时计时器（镜像 `startTimer/onTimeout`，`timer` 字段；超时纯视觉反馈，**不调 TTS**）。
  6. `NAV`（8 项：首页/拼音/识字/词语/古诗/我的/大厅/数学）+ `nav(active)` 生成 `.ch-nav`。
  7. `clearAll()`。

### T06 联调与全链路验证
- **源文件**：（无新增，验证性）`web/js/app.js` + `chinese.js`
- **依赖**：T01–T05
- **优先级**：P1
- **内容**：
  1. 大厅 `#/` → 语文卡 → `#/ch` 首页 → 选年级/知识点 → 练习。
  2. 专题底栏：拼音/识字/词语/古诗 → 年级选择 → 练习。
  3. 闯关 27 关：星级解锁、结果页、再看错题。
  4. 错题本：做错入 `wrongbook_ch`、重练、删除、清空。
  5. 底栏互切：语文 ↔ 大厅 `#/` ↔ 数学 `#/math`；英语底栏数学入口不受损。
  6. 红线复检：TTS 在点击手势内同步发声；笔顺动画纯 CSS 离线可用；`file://` 双击经 `data-bundle.js` 回退正常。
  7. 三学科零冲突回归：英语/数学全部路径无变化。

---

## 6. 依赖包列表

| 包 | 用途 | 是否新增 |
|---|---|---|
| 无第三方运行期依赖 | 纯 vanilla JS + Web Speech API（浏览器原生）+ localStorage | — |
| jsdom（仅测试用，若团队对 `gen_ch_data.py` 做单测） | 可选，非必须 | 否（沿用现有测试环境） |

> `web/tools/gen_ch_data.py` 仅用 Python3 标准库（`json/os/random`），与 `gen_math_data.py` 一致，无 pip 依赖。

---

## 7. 共享知识（跨文件约定）

1. **`data-act` 前缀**：语文统一 `ch-`（如 `ch-play`/`ch-opt`/`ch-stroke-play`），与 `mth-`/`ex-`/`game-`/`path-` 正交，由 `app.js` 统一转发 `ChiMod.onAct`。
2. **模块挂点**：`window.ChiMod`（绝不用 `window.Chinese`/`window.Ch` 等可能与原生/保留冲突的名；同 `MathMod` 安全范式）。
3. **主题色变量**：`--ch` / `--ch-soft` / `--ch-deep` / `--ch-grad`（青绿系），仅在 `.ch-*` 与 `.subj-card.ch` 使用，不动 `--math*`/`--blue*`。
4. **题型 type 枚举**：`choose | fill | match | read`；字段 `id/type/grade/subject/topic/point/question/options/answer/accept/pairs/explain`，可选 `figure`(内联SVG)/`stroke`(笔顺)/`audio`(TTS文本)/`passage`(阅读短文)/`timer`(限时秒)。
5. **🔴 TTS 红线**：`ch-play` 必须在 `onAct` 点击处理里**同步**调用 `TTS.speak(t.dataset.text)`，**绝不**包 `setTimeout`/`async`/`Promise`（否则平板/部分浏览器不朗读）。范式同英语 `TTS.speak`、数学 `mth-play`。
6. **🔴 笔顺动画红线**：内联 SVG + `stroke-dashoffset` / CSS `animation-delay` 顺序播放，纯前端离线可用，不依赖外部资源、不调 TTS。
7. **🔴 计时器红线**：`timer` 超时的反馈只做纯视觉（`clearInterval` + 自动判错 UI），**绝不**在 `setInterval` 回调里调用 `TTS`（同数学）。
8. **file:// 内联回退键名**：`./data/ch/<grade>.json` 与 `./data/ch_challenge.json`（与 `data.js` 的 `get()` 键、`gen_data_bundle.py` 注入键一致）。
9. **降级约定**：取不到题 → 渲染「📭 暂时没有题目」；关卡丢失 → 「🧩 关卡不见了」；结果页无 `lastResult` → 「📊 还没有成绩」。杜绝白屏。
10. **localStorage 三命名空间**：`wrongbook_ch` / `ch_progress` / `ch_challenge`，与数学 `wrongbook_math`/`math_progress`/`math_challenge` 互不干扰；「清空进度」时由 `app.js` 的 `reset` 分支统一调 `ChiMod.clearAll()`。
11. **底栏 8 项**（`ChiMod.NAV`）：首页 `#/ch` / 拼音 `#/ch/pinyin` / 识字 `#/ch/shizi` / 词语 `#/ch/ciyu` / 古诗 `#/ch/gushi` / 我的 `#/ch/me` / 大厅 `#/` / 数学 `#/math`；均为 `act:'nav'` + `data-hash`，`grid-template-columns:repeat(8,1fr)`。
12. **数据注入**：任何 `web/data/ch/*` 改动后必须重跑 `python3 web/tools/gen_data_bundle.py` 刷新 `data-bundle.js`。

---

## 8. 待明确事项

**无。** 四项用户决策（P0+P1 完整版 / 首版做 TTS+笔顺 / 350+ 题 27 关 / 青绿主题）已纳入设计；现有系统范式（math.js、app.js、data.js、style.css、data-bundle、gen 脚本）已对齐，接入点为镜像扩展，零破坏。若有微调空间，仅「古诗文文言文具体篇目」与「笔顺 SVG 路径数据源」可在 T02 生成脚本内按课标进一步校准，不影响本架构。

---

## 附：设计要点摘要（≤400 字，详见正文）

- **模块结构**：新建 `chinese.js` 挂 `window.ChiMod`，镜像 `MathMod`：`ChiStore`（3 命名空间 `wrongbook_ch/ch_progress/ch_challenge`）+ `ChiSession`（判分/连击/星级）+ 6 个 render + `onAct`/`nav`/`clearAll`。
- **路由**：`app.js` 新增 `dispatchChinese`，处理 `#/ch`、`#/ch/pinyin|shizi|ciyu|gushi`、`#/ch/practice/<g>/<t>`、`#/ch/challenge/<g>/<l>`、`#/ch/result`、`#/ch/wrong`、`#/ch/me`；`SUBJECTS` 去 `soon`，删 `renderChineseSoon`，事件委托加 `ch-` 转发。
- **数据**：`data.js` 加 `chExercises/chChallenge`；`gen_ch_data.py` 生成 350+ 题（拼音70/识字70/词语80/古诗100含文言文/阅读30）+ 27 关，含去重；重新生成 `data-bundle.js`。
- **TTS/笔顺红线**：`ch-play` 点击手势内**同步** `TTS.speak`，禁 `setTimeout/async/Promise`；笔顺用内联 SVG + CSS `stroke-dashoffset` 纯前端离线动画。
- **任务顺序**：T01 数据骨架 → T02 生成题库+注入 → T03 样式 → T04 路由 → T05 模块 → T06 联调。
- **零冲突**：`#/ch` 独立、全局名 `ChiMod` 非原生、不与 `Math`/`Exercises` 撞名、`ch-` 前缀正交；英语/数学零改动。
