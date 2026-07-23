# 英语练习题模块 · 系统架构与任务分解（设计文档）

> - **模块代号**：`exercises`（练习 / 测验 / 闯关 / 错题本）
> - **关联现状**：现有「游戏 game」模块（`game.js` + `GameStore`）、「单元内 quiz」（`app.js` 的 `renderQuiz`）
> - **技术栈**：**纯前端 vanilla JS，零框架、零构建**（延续现有技术栈 `app.js`/`game.js`/`phrases.js`/`path.js` 的 IIFE + `window.Xxx` 全局对象模式）
> - **文档性质**：架构 + 任务分解，**不含模块实现代码**（仅接口签名 / 伪代码 / 数据结构落地规格）
> - **配套图**：`class-diagram.mermaid`（数据结构与接口）、`sequence-diagram.mermaid`（调用流程）

---

## 1. 实现方案 + 框架选型

### 1.1 技术决策

| 项 | 决策 | 理由 |
|----|------|------|
| 语言/框架 | **原生 JS（ES2017+），无框架、无打包器** | 现有代码全为 vanilla JS + IIFE；引入框架会破坏 `route()`/`bindEvents()`/`bottomnav()` 既有约定，且 file:// 离线场景无法用打包产物 |
| 模块挂载 | 新增 `window.Exercises` 全局对象，复用 `route()` 分支 + `bindEvents()` 的 `data-act` 转发 | 与 `Game`/`Phrases`/`Path` 完全一致；`app.js` 只做"路由分流 + 事件转发"，业务逻辑全部在 `exercises.js` 内 |
| 数据加载 | 复用 `Data`（`fetch` 优先 + `window.__DATA__` 内联兜底） | 离线 file:// 场景下 fetch 失败后回退内联数据，与现有行为一致 |
| 发音 | 复用 `TTS.speak` / `TTS.speakParts` | **红线**：`TTS.speak` 必须在点击手势内【同步】调用，禁止 `setTimeout/async/Promise` 包裹 |
| 持久化 | 新增 `ExStore`（封装 localStorage，键独立），参考 `Store`/`GameStore` 写法 | 错题本 / 进度 / 闯关星级相互独立，不污染 `ek_progress_v1`/`engame_*` |
| 样式 | 复用 `:root` 设计 token（`--blue #3A7BF7` / `--purple #9B6BF7` / `--radius-*` / `.card`/`.btn`/`.quiz-opt`/`.tab` 等），新增 `.ex-*` 前缀类 | 保持统一视觉语言，零新依赖 |

### 1.2 模块挂载到现有 `route()` 与 `bottomnav()`

**`app.js` 需做的 3 处最小改动**（均非破坏性，沿用 `game-`/`path-` 转发范式）：

1. **`NAV` 数组新增第 6 项**（在 `app.js` 第 59–65 行 `NAV` 定义处追加）：
   ```js
   { id: 'exercises', ic: '📝', label: '练习', hash: '#/exercises' }
   ```
   各 `bottomnav('exercises')` 调用按当前 hash 高亮（与现有 `bottomnav('game')` 等用法一致）。

2. **`route()` 新增分支**（建议放在 `if (h === '#/game')` 分支之后）：
   ```js
   if (h === '#/exercises') return Exercises.renderHome(view);
   if (h.startsWith('#/exercises/practice/')) {
     const [, , , grade, topic] = h.split('/');      // #/exercises/practice/p3/vocab
     return Exercises.renderPractice(view, grade, topic);
   }
   if (h.startsWith('#/exercises/challenge/')) {
     const [, , , grade, level] = h.split('/');       // #/exercises/challenge/p3/l1
     return Exercises.renderChallenge(view, grade, level);
   }
   if (h === '#/exercises/result') return Exercises.renderResult(view);
   if (h === '#/exercises/wrong')  return Exercises.renderWrong(view);
   ```

3. **`bindEvents()` 新增转发**（与 `game-`/`path-` 并列，靠 `act.startsWith` 区分，避免与音标馆 `ph-` 冲突）：
   ```js
   else if (act.startsWith('ex-')) {
     if (window.Exercises && Exercises.onAct) Exercises.onAct(act, t, e);
   }
   ```

4. **`index.html` 加载顺序**（在 `app.js` 之前、`data.js` 之后插入一行）：
   ```html
   <script src="./js/data.js"></script>
   <script src="./js/exercises.js"></script>   <!-- 新增 -->
   <script src="./js/app.js"></script>
   ```

> 路由解析统一用 `h.split('/')`，与现有所有模块一致；`exercises.js` 内部一律通过 `location.hash` 跳转，不直接操作 DOM 路由。

---

## 2. 文件清单及相对路径（新增 / 修改）

### 2.1 新增文件

| 文件 | 作用 | 说明 |
|------|------|------|
| `web/js/exercises.js` | 模块主逻辑 | 全局 `Exercises`（render* + `onAct`）+ 内部 `ExerciseSession`/`ChallengeSession` 引擎 + `ExStore` 持久化 + `WrongBook`；**本设计不给出实现，只给接口签名与伪代码** |
| `web/data/exercises/p1.json` … `p6.json` | 小学题库（6 文件） | 每年级一个文件，含 `vocab/grammar/listening` 三类题 |
| `web/data/exercises/m7.json` `m8.json` `m9.json` | 初中题库（3 文件） | 含 `vocab/grammar/listening/reading(P2 留接口)` |
| `web/data/exercises_challenge.json` | 闯关关卡配置 | 每级 N 关的 `topics/types/count/starRule` 定义 |
| `web/tools/gen_data_bundle.py` | 数据打包脚本（开发期） | 纯 Python 标准库，glob `data/**/*.json` → 重写 `web/js/data-bundle.js`；**替代"找不到现有脚本"的缺口，使重新生成可重复** |

### 2.2 修改文件

| 文件 | 改动点 | 是否破坏性 |
|------|--------|-----------|
| `web/js/app.js` | `NAV` +1 项；`route()` +5 分支；`bindEvents()` +`ex-` 转发 | 否（追加式） |
| `web/js/data.js` | 新增 `exercises(grade)` / `challengeLevels()` / `exercisesMeta()` 接口 | 否（追加式） |
| `web/css/style.css` | `.bottomnav` 网格 `repeat(5→6,1fr)` + 微调 6 项字号；新增 `.ex-*` 练习模块样式区块 | 否 |
| `web/index.html` | `<head>` 无需改；`<body>` 脚本区在 `data.js` 后、`app.js` 前加 `exercises.js` | 否 |
| `web/js/data-bundle.js` | **由 `gen_data_bundle.py` 重新生成**（纳入 `exercises/*` 与 `exercises_challenge`）；不手改 | 否（产出物） |
| `web/sw.js` | `SHELL` 数组加入 `'./js/exercises.js'`（及 `'./data/exercises_challenge.json'` 可选）；`CACHE` 版本号 +1 | 否 |

### 2.3 题库文件组织（明确推荐）

**推荐：按年级单文件 `web/data/exercises/<grade>.json`**（如 `p3.json`、`m9.json`）。

理由（对比三种方案）：
- ✅ **推荐 `<grade>.json` 单文件**：9 个文件，每文件聚焦一个年级，规模可控、易维护、易 diff；与现有 `data/<book>/<unit>.json` 分文件风格一致；`Data.exercises(grade)` 一次 `get` 即拿全年级题；bundle 脚本 glob 自动纳入。
- ❌ 不推荐集中式单个 `exercises.json`：会变成上千行巨型文件，难维护、难评审。
- ❌ 不推荐 `<grade>/<topic>.json` 双层目录：9×4=36 文件过多，bundle 键更碎，收益不大。

**单文件内部结构（每年级）**：
```json
{
  "grade": "p3",
  "topics": {
    "vocab":     [ { /* choose / listen */ }, ... ],
    "grammar":   [ { /* fill */ }, ... ],
    "listening": [ { /* listen */ }, ... ],
    "reading":   [ { /* reading(P2 占位) */ }, ... ]
  }
}
```

年级编码（用户已确认）：`p1`–`p6`（小学 1–6 年级）、`m7`–`m9`（初中 7–9 年级）。
知识点维度：`vocab`(词汇) / `grammar`(语法) / `listening`(听力) / `reading`(阅读，P2 留接口)。

---

## 3. 数据结构和接口（Mermaid classDiagram + JSON Schema）

### 3.1 类图（完整版见 `class-diagram.mermaid`）

```mermaid
classDiagram
    class Data {
        <<existing singleton>>
        + books()
        + unit(book, unit)
        + exercises(grade) Promise~ExerciseBank~
        + challengeLevels() Promise~ChallengeCfg~
    }
    class Question {
        <<abstract>>
        + String id
        + String type
        + String grade
        + String topic
        + String point
        + String question
        + String audio
        + String explain
    }
    class ChooseQ {
        + String[] options
        + int answer
    }
    class ListenQ {
        + String[] options
        + int answer
    }
    class FillQ {
        + String answer
        + String[] accept
    }
    class MatchQ {
        + Pair[] pairs
    }
    class Pair {
        + String left
        + String right
        + String audio
        + String leftEmoji
    }
    class ExerciseBank {
        + String grade
        + map~String,Question[]~ topics
    }
    class ChallengeCfg {
        + ChallengeLevel[] levels
    }
    class ChallengeLevel {
        + String id
        + String grade
        + int level
        + String title
        + String[] topics
        + String[] types
        + int count
        + StarRule starRule
    }
    class StarRule {
        + float three
        + float two
        + float one
    }
    class ExerciseSession {
        + String mode
        + String grade
        + String topic
        + Question[] queue
        + int qidx
        + int score
        + int combo
        + int maxCombo
        + String[] wrongIds
        + long startTime
        + load(bank, topic, types)
        + current() Question
        + judge(answer) Result
        + next() bool
        + settle() Summary
    }
    class ChallengeSession {
        + String levelId
        + int stars
        + int comboBonus
        + settleWithBonus() Summary
    }
    class Result {
        + bool correct
        + Question q
    }
    class Summary {
        + int total
        + int correct
        + float acc
        + int stars
        + int maxCombo
    }
    class WrongItem {
        + String qid
        + String type
        + String grade
        + String topic
        + String point
        + String question
        + String[] options
        + Pair[] pairs
        + String answer
        + String audio
        + String explain
        + String wrongAt
        + int times
    }
    class ExStore {
        + KEY_WRONG = 'wrongbook_exercises'
        + KEY_PROGRESS = 'ex_progress'
        + KEY_CHALLENGE = 'ex_challenge'
        + addWrong(q) void
        + listWrong() WrongItem[]
        + removeWrong(qid) void
        + saveProgress(grade, topic, Summary) void
        + getProgress(grade, topic) ProgressRecord
        + setChallengeStars(id, stars, acc) void
        + unlockNext(id) void
        + getChallenge(id) ChallengeState
    }
    class ProgressRecord {
        + float lastAcc
        + float bestAcc
        + int doneCount
        + String lastAt
    }
    class ChallengeState {
        + int stars
        + float bestAcc
        + bool unlocked
        + String lastAt
    }
    class Exercises {
        <<controller singleton>>
        + renderHome(view) Promise~void~
        + renderPractice(view, grade, topic) Promise~void~
        + renderChallenge(view, grade, level) Promise~void~
        + renderResult(view, summary) void
        + renderWrong(view) void
        + onAct(act, t, e) void
    }

    Question <|-- ChooseQ
    Question <|-- ListenQ
    Question <|-- FillQ
    Question <|-- MatchQ
    MatchQ *-- Pair
    ExerciseBank o-- Question
    ChallengeCfg o-- ChallengeLevel
    ChallengeLevel *-- StarRule
    ExerciseSession --> Question : queue
    ChallengeSession --|> ExerciseSession
    ExerciseSession ..> Result
    ExerciseSession ..> Summary
    Exercises ..> ExerciseSession : creates
    Exercises ..> ChallengeSession : creates
    Exercises ..> ExStore : persists
    Data ..> ExerciseBank
    Data ..> ChallengeCfg
    ExStore o-- WrongItem
    ExStore o-- ProgressRecord
    ExStore o-- ChallengeState
```

### 3.2 题目模型 JSON Schema（可直接照落地）

**通用字段**：`id`(唯一, 建议 `<grade>_<topic>_c<nn>`)、`type`(枚举)、`grade`、`topic`、`point`(知识点名)、`question`(题干)、`audio`(TTS 朗读文本)、`explain`(解析)。

#### ① 选择题 `choose` / 听力题 `listen`（共用结构，仅 `type` 与 UI 不同）
```json
{
  "id": "p3_vocab_c01",
  "type": "choose",
  "grade": "p3", "topic": "vocab", "point": "颜色单词",
  "question": "“红色”用英语怎么说？",
  "options": ["red", "blue", "green", "yellow"],
  "answer": 0,
  "audio": "red",
  "explain": "red 是红色；blue 蓝色；green 绿色；yellow 黄色。"
}
```
> 听力题 `type:"listen"`：作答前必须点 🔊 朗读 `audio` 字段（逻辑同现有 `quiz-play`），题干可隐藏/显示英文。字段结构与 `choose` 完全一致。

#### ② 填空题 `fill`（拼写 / 语法）
```json
{
  "id": "m7_grammar_f01",
  "type": "fill",
  "grade": "m7", "topic": "grammar", "point": "一般现在时·三单",
  "question": "He ___ (go) to school by bus every day.",
  "answer": "goes",
  "accept": ["goes"],
  "audio": "He goes to school by bus every day.",
  "explain": "主语 he 是第三人称单数，动词 go 变 goes。"
}
```
> 判分：用户输入 `trim().toLowerCase()` 后与 `answer` 及 `accept[]` 逐条比对（忽略大小写/首尾空格）。

#### ③ 连线匹配题 `match`
```json
{
  "id": "p3_vocab_m01",
  "type": "match",
  "grade": "p3", "topic": "vocab", "point": "词图配对",
  "question": "把单词和意思连起来",
  "pairs": [
    { "left": "cat",    "right": "猫",   "audio": "cat",    "leftEmoji": "🐱" },
    { "left": "dog",    "right": "狗",   "audio": "dog",    "leftEmoji": "🐶" },
    { "left": "apple",  "right": "苹果", "audio": "apple",  "leftEmoji": "🍎" }
  ],
  "explain": "cat=猫，dog=狗，apple=苹果。"
}
```
> 判分：`pairs` 按正确顺序存储；UI 打乱右侧，用户点对点对；全对即正确。正确映射内隐于 `pairs[i].left ↔ pairs[i].right`。

#### ④ 阅读理解 `reading`（**P2 占位，首版留接口不实现**）
```json
{
  "id": "m8_reading_r01",
  "type": "reading",
  "grade": "m8", "topic": "reading", "point": "细节理解",
  "passage": "Tom is a student...",
  "audio": "Tom is a student...",
  "questions": [ { "question": "...", "options": [...], "answer": 0, "explain": "..." } ]
}
```

### 3.3 闯关关卡配置 `exercises_challenge.json`
```json
{
  "levels": [
    { "id": "p3-l1", "grade": "p3", "level": 1, "title": "色彩与动物",
      "topics": ["vocab"], "types": ["choose", "listen"], "count": 8,
      "starRule": { "three": 1.0, "two": 0.7, "one": 0.5 } },
    { "id": "p3-l2", "grade": "p3", "level": 2, "title": "基础语法",
      "topics": ["grammar"], "types": ["fill"], "count": 8,
      "starRule": { "three": 1.0, "two": 0.7, "one": 0.5 } }
  ]
}
```
> 星级：正确率 `acc >= starRule.three` → 3 星；`>= two` → 2 星；`>= one` → 1 星；否则 0 星（需重玩）。
> **连对奖励**：`combo >= 3` 时额外 +1 星（上限 3）或 +正确率加成，具体数值由工程师在 `ChallengeSession.settleWithBonus()` 定。

### 3.4 接口签名（伪代码，供工程师落地）

```js
// ---- exercises.js 对外（window.Exercises）----
Exercises.renderHome(view)                // 模式 + 年级 + 知识点选择页
Exercises.renderPractice(view, grade, topic)
Exercises.renderChallenge(view, grade, levelId)
Exercises.renderResult(view, summary)     // summary: {total,correct,acc,stars,maxCombo}
Exercises.renderWrong(view)
Exercises.onAct(act, t, e)                // 统一事件入口（act 均以 'ex-' 开头）

// ---- 内部引擎 ----
ExerciseSession.load(bank, topic, types)  // 过滤 + 洗牌构建 queue
ExerciseSession.current() -> Question
ExerciseSession.judge(answer) -> Result    // answer: choose→index / fill→string / match→pairs
ExerciseSession.next() -> bool
ExerciseSession.settle() -> Summary

// ---- 持久化 ExStore（localStorage 封装）----
ExStore.addWrong(q)            // 错题入册（去重 + times+1）
ExStore.listWrong() -> WrongItem[]
ExStore.removeWrong(qid)
ExStore.saveProgress(grade, topic, summary)
ExStore.getProgress(grade, topic) -> ProgressRecord
ExStore.setChallengeStars(levelId, stars, acc)
ExStore.unlockNext(levelId)
ExStore.getChallenge(levelId) -> ChallengeState

// ---- Data 新增 ----
Data.exercises(grade) -> get('./data/exercises/'+grade+'.json')
Data.challengeLevels() -> get('./data/exercises_challenge.json')
```

### 3.5 错题本 localStorage 结构（键 `wrongbook_exercises`）
```json
{
  "items": [
    {
      "qid": "p3_vocab_c01", "type": "choose", "grade": "p3", "topic": "vocab",
      "point": "颜色单词", "question": "“红色”用英语怎么说？",
      "options": ["red","blue","green","yellow"], "answer": 0,
      "audio": "red", "explain": "red 是红色…",
      "wrongAt": "2025-07-20T14:30:00.000Z", "times": 2
    }
  ]
}
```
> 各题型在 `WrongItem` 中按需带 `options`(choose/listen) / `pairs`(match) / `answer`(fill)。`重练错题` 即用 `listWrong()` 构建只读 `queue` 复用 `renderPractice` 渲染。

---

## 4. 程序调用流程（Mermaid sequenceDiagram）

> **🔴 TTS 红线标注**：图中「发音」步骤 `TTS.speak(t.dataset.text)` 必须在用户**点击手势内同步调用**，绝不用 `setTimeout / async / Promise` 包裹（违反则桌面 Chrome 静默失败）。

```mermaid
sequenceDiagram
    actor U as 用户
    participant V as #view
    participant App as app.route / bindEvents
    participant Ex as Exercises
    participant D as Data
    participant B as ExerciseBank(JSON)
    participant TTS as TTS
    participant ES as ExStore(localStorage)

    Note over U,App: ① 进入模块
    U->>V: 点底部导航「📝 练习」
    App->>App: location.hash = '#/exercises'
    App->>Ex: renderHome(view)
    Ex->>V: 渲染 模式 / 年级 / 知识点 选择卡片

    Note over U,Ex: ② 选模式 + 年级 + 知识点 → 开始
    U->>V: 选 刷题 / 年级p3 / 词汇
    U->>V: 点「开始练习」(data-act=ex-start)
    V->>App: act='ex-start' → location.hash='#/exercises/practice/p3/vocab'
    App->>Ex: renderPractice(view,'p3','vocab')
    Ex->>D: exercises('p3')
    D->>B: fetch data/exercises/p3.json（或 __DATA__ 内联兜底）
    B-->>D: ExerciseBank
    D-->>Ex: ExerciseBank
    Ex->>Ex: 按 topic=vocab + types 过滤 → 洗牌构建 queue
    Ex->>V: 渲染第 1 题卡片（choose/fill/listen/match）

    Note over U,TTS: ③ 发音（🔴 点击手势内【同步】调用，无 setTimeout/async）
    U->>V: 点 🔊 (data-act=ex-play / ex-listen)
    V->>App: act.startsWith('ex-') → Exercises.onAct
    App->>Ex: onAct('ex-play', t)
    Ex->>TTS: TTS.speak(t.dataset.text)  %% 同步·手势内·禁止包裹定时器
    TTS-->>U: 朗读 audio 字段

    Note over U,Ex: ④ 作答与判分（同步）
    U->>V: 选选项(ex-opt) / 提交(ex-submit)
    V->>Ex: onAct('ex-opt', t, i)
    Ex->>Ex: judge(i) 同步判分
    Ex->>V: 高亮正确/错误 + 解析 + 连击动画
    Ex->>V: 渲染「下一题」(ex-next)

    U->>V: 点「下一题」
    V->>Ex: onAct('ex-next')
    Ex->>Ex: next()；current()?
    alt 还有题
        Ex->>V: 渲染下一题
    else 完成
        Ex->>Ex: settle() → Summary
        Ex->>ES: saveProgress('p3','vocab', Summary)
        Ex->>V: renderResult(view, Summary)
    end

    Note over U,ES: ⑤ 结果页 → 错题本
    U->>V: 点「看错题」(ex-wrong)
    Ex->>ES: listWrong()
    ES-->>Ex: WrongItem[]
    Ex->>V: renderWrong(view) 列表
    U->>V: 点「重练错题」(ex-wrong-practice)
    Ex->>Ex: 用 WrongItem[] 构建 queue → renderPractice
```

---

## 5. 任务列表（有序、依赖、优先级）

> 约束：≤5 个任务；每任务 ≥3 文件；T01 = 项目基础设施；其余尽量仅依赖 T01。

| 任务 | 名称 | 源文件（新增/修改） | 依赖 | 优先级 |
|------|------|---------------------|------|--------|
| **T01** | 项目基础设施与集成骨架 | `web/index.html`（加 script）、`web/js/app.js`（NAV 第6项 + route 5分支 + bindEvents `ex-` 转发 + bottomnav 高亮）、`web/css/style.css`（`.bottomnav` 改 `repeat(6,1fr)` + 6项字号微调 + `.ex-*` 基础容器样式）、`web/sw.js`（SHELL 加 `./js/exercises.js`） | 无 | P0 |
| **T02** | 数据层接口与题库数据 | `web/js/data.js`（新增 `exercises(grade)`/`challengeLevels()`/`exercisesMeta()`）、`web/data/exercises/p1.json`…`p6.json` + `m7.json`/`m8.json`/`m9.json`（9 个真实题库文件）、`web/data/exercises_challenge.json`（关卡配置） | 无（结构与 T03 约定需一致） | P0 |
| **T03** | 练习核心引擎与渲染（choose/fill/listen/match + 判分 + TTS） | `web/js/exercises.js`（`Exercises` + `ExerciseSession` + 四题型渲染 + `onAct` 的 `ex-opt/ex-submit/ex-play/ex-listen` + **TTS 手势内同步调用** + `renderResult` 骨架）、`web/css/style.css`（`.ex-*` 题型卡片/选项/反馈/结果样式区块）、`web/docs/exercises-contract.md`（数据结构与接口签名落地约定，供工程师对齐） | T01, T02 | P0 |
| **T04** | 闯关模式 + 错题本 + 持久化 | `web/js/exercises.js`（`renderChallenge` + `ChallengeSession` 星级/连对奖励 + `ExStore` 错题本 CRUD/进度/闯关解锁 + `renderWrong`/重练错题）、`web/css/style.css`（`.ex-*` 闯关星/连击/错题本样式）、`web/data/exercises_challenge.json`（关卡配置，T02 产出，此处消费） | T01, T02, T03 | P1 |
| **T05** | 数据打包与离线生效（收尾） | `web/tools/gen_data_bundle.py`（glob `data/**/*.json` → 重写 `data-bundle.js`）、`web/js/data-bundle.js`（**重新生成**产物，纳入 `exercises/*` + `exercises_challenge`）、`web/sw.js`（SHELL 补 `./data/exercises_challenge.json` + `CACHE` 版本 +1） | T01, T02 | P0（离线必需） |

**实现顺序建议**：T01 →（T02 ∥ T03）→ T04 → T05。T02 与 T03 可并行（数据契约先在 `exercises-contract.md` 冻结）。

### 任务依赖图

```mermaid
graph TD
    T01[T01 基础设施/集成骨架] --> T02[T02 数据层+题库]
    T01 --> T03[T03 练习核心引擎]
    T01 --> T04[T04 闯关+错题本]
    T01 --> T05[T05 数据打包+离线]
    T02 --> T03
    T02 --> T04
    T03 --> T04
    T02 --> T05
```

---

## 6. 依赖包列表

| 类型 | 包 | 说明 |
|------|----|------|
| **运行时依赖** | **无** | 纯前端 vanilla JS，零新增运行时依赖；发音/渲染/持久化全部用浏览器原生 API + 现有 `TTS`/`Store` |
| 开发期（生成脚本） | **Python 3 标准库**（仅 `json`/`glob`/`os`） | `web/tools/gen_data_bundle.py` 用于重新生成 `data-bundle.js`；**无需 pip 安装任何第三方包**（若团队更偏好 Node，可等价提供 `gen_data_bundle.mjs`，同样零依赖） |
| 现有复用 | `TTS`（tts.js）、`Store`（store.js）、`Data`（data.js）、`GameStore` 写法参考 | 直接复用，不新增 |

> **红线提醒**：本模块不引入任何框架（React/Vue 等）与构建工具（Vite/Webpack），否则会破坏 `route()`/`bindEvents()`/`file://` 离线直开模型。

---

## 7. 共享知识（跨文件约定）

1. **题型 `type` 枚举**：`choose`(选择) / `listen`(听力，复用 choose 结构) / `fill`(填空) / `match`(连线) / `reading`(P2 占位)。新增题型须同步扩展 `ExerciseSession.judge` 与 `Exercises` 渲染分支。
2. **`data-act` 命名前缀统一 `ex-`**（避免与 `game-`/`path-`/`ph-` 冲突）：
   - `ex-start`（首页开始练习/闯关）、`ex-opt`（选择题选项）、`ex-submit`（填空提交）、`ex-play` / `ex-listen`（🔊 发音，含 `data-text`）、`ex-match`（连线配对）、`ex-next`（下一题）、`ex-retry`（重做）、`ex-replay`（再来一次）、`ex-to-challenge`（去闯关）、`ex-wrong`（看错题本）、`ex-wrong-practice`（重练错题）、`ex-challenge`（闯关首页入口）、`ex-challenge-start`（开始某关）。
3. **TTS 红线（最优先）**：所有发音走 `TTS.speak(t.dataset.text)`，**必须在 `onAct` 收到的点击事件 `e` 的同步调用栈内触发**，禁止 `setTimeout`/`async`/`Promise.then` 把发声移出手势；连听多词用 `TTS.speak` 顺序排队（参考现有 `speakSequence`），不自行包定时器。
4. **localStorage 键约定（独立命名空间，不污染既有）**：
   - `wrongbook_exercises`：错题本（`{items: WrongItem[]}`）
   - `ex_progress`：刷题进度（`{ "<grade>/<topic>": ProgressRecord }`）
   - `ex_challenge`：闯关星级/解锁（`{ "<levelId>": ChallengeState }`）
5. **底部导航高亮**：所有练习页 `bottomnav('exercises')`；`NAV` 第 6 项 `id:'exercises'`。
6. **题库组织**：文件 `web/data/exercises/<grade>.json`，结构 `{grade, topics:{vocab,grammar,listening,reading}}`；年级 `p1`–`p6`/`m7`–`m9`；主题 `vocab/grammar/listening/reading`。
7. **视图挂载契约**：`Exercises` 各 `render*(view)` 负责 `view.innerHTML = topbar(...) + <div class="main ex-...">...</div> + bottomnav('exercises')`；页面跳转一律改 `location.hash`，由 `route()` 重新分发。
8. **数据兜底**：题源经 `Data.exercises(grade)` → `fetch` 失败回退 `window.__DATA__` 内联；**新增题库后必须跑 T05 重新生成 `data-bundle.js`**，否则 `file://` 离线读不到。
9. **判分归一**：`fill` 判等忽略大小写与首尾空格；`match` 正确映射内隐于 `pairs[i]`；`choose`/`listen` 比 `answer` 索引。
10. **降级保护**：`renderPractice` 取不到题 / 题数为 0 时，渲染「这个练习暂时没有题目 📭」友好卡片（参考现有 `missingUnitCard`），杜绝白屏。

---

## 8. 待明确事项（已尽量收敛，仍建议用户拍板）

1. **题库规模**：建议首版 **每年级每主题 ≥10–12 题**（9 年级 × 3–4 主题 × ~12 ≈ 350+ 真实题）。是否认可该体量？还是先小批量（每主题 8 题）铺满即上线、后续补充？
2. **闯关关卡颗粒度**：建议每级 **3 关**（如 p3-l1 色彩动物 / p3-l2 基础语法 / p3-l3 综合），关卡数是否由工程师自主定（如每级 3 关）？还是产品指定？
3. **阅读理解 `reading`（P2）**：已确认首版不做，是否仅**留 `type` 占位 + 渲染分支空态**（点进提示"敬请期待"）即可？
4. **额外入口**：除底部导航第 6 项外，是否还需在「首页 `home-grid`」或「我的」页加练习入口 tile？默认**仅第 6 项**。
5. **连对奖励数值**：`combo≥3` 额外 +1 星（封顶 3 星）还是转为正确率加成？建议前者（更直观），待确认。
6. **题目乱序 / 防重复（P2）**：首版是否需每次练习随机抽题 + 选项乱序？建议**选项乱序必做**（成本低、体验好），整卷随机抽题留 P2。

---

## 9. 红线复核（交付前自检）

- ✅ **不写完整实现代码**：本文仅含接口签名、伪代码、数据结构与 JSON Schema，未给出 `exercises.js` 完整实现。
- ✅ **TTS 红线**：设计强制 `TTS.speak` 在点击手势内同步调用（见 §4 时序图标注、§7 第 3 条）。
- ✅ **现有 `route()`/`bottomnav` 集成**：采用与 `Game`/`Path` 完全一致的「`route()` 分支 + `bindEvents` 的 `ex-` 转发 + `NAV` 第 6 项」方案，无破坏性改动。
- ✅ **零新增运行时依赖**：纯 vanilla JS，复用既有 `TTS`/`Store`/`Data`。
- ✅ **`data-bundle.js` 重新生成**：列为显式任务 T05，并补提供 `gen_data_bundle.py` 使过程可重复。
- ✅ **`sw.js` SHELL**：T01/T05 已把 `./js/exercises.js` 纳入预缓存。
