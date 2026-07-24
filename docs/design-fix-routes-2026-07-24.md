# 系统修复与规划设计方案（儿童学习 Web · 英语 + 数学双学科）

> 文档性质：纯设计 / 结论文档，**不修改任何源码**。交付工程师按"任务分解清单"落地。
> 适用范围：`web/js/app.js`、`web/js/math.js`、`web/css/style.css`
> 作者：架构师 Bob（高见远）　日期：2026-07-24

---

## 〇、方案摘要（要点）

1. **根因确认**：`math.js:886` 把浏览器原生全局 `Math` 整体覆盖为模块对象，导致全站所有依赖原生 `Math`（random/floor/min/max/round/PI）的代码崩溃——数学几乎全废，英语"听音拼词"也崩。主因诊断**正确**。
2. **修复方案正确**：把全局名 `Math` 改为 `MathMod`（math.js:886 + app.js 共 8 处引用）。`math.js` 内部用的是**原生** `Math`（非 `Math.xxx` 自调），重命名后原生 `Math` 自动恢复，内部调用无需改动。
3. **无遗漏的模块级 `Math.` 引用**：除 app.js 8 处 + math.js:886 导出外，**全仓再无任何代码通过 `Math.` 调用数学模块**（已全文 grep 确认）。`math.js` 内部的 `Math.max/min/floor/random/round` 均为原生，无需改。
4. **路由层面零冲突**：`#/en/*` 与 `#/math/*` 由 `route()` 前缀分发，互不重叠；唯一历史"冲突"即全局名 `Math`（已修复）。语文预留 `#/ch`，大厅 `#/`。
5. **返回路径最简**：英语底栏新增"大厅"🏠(#/) 入口（6→7 项）；数学底栏保持（已含 大厅+英语）。任意页一键回大厅；数学→英语可直切，英语→数学经大厅枢纽（2 步）。
6. **字体缩放**：`zoom` 1.15 → 1.02，基础字号 20px → 18px，`.h-title`/`.home-tile h3` 24→22px，底栏字号略缩，保证儿童可读性。

---

## 一、根因确认与修复点清单

### 1.1 根因（已核实，诊断正确）

`web/js/math.js` 第 886 行（`window.Math = { ... }`）在 IIFE 末尾把浏览器**原生全局对象 `Math`** 整体覆盖为数学模块对象。

- 脚本加载后，原生 `Math` 被替换；此后任何运行期对 `Math.random / floor / min / max / round / PI` 的调用均抛 `TypeError: Math.xxx is not a function`。
- 受影响范围（已 grep 全仓确认）：
  - `app.js` `shuffle()`（英语"听音拼词"游戏）→ `Math.random` 崩；`renderMe` 进度环 → `Math.min` 崩。
  - `math.js` 自身：`clamp()`（L27 `Math.max/min`）、`shuffle()`（L32 `Math.floor/random`）、星级/计时/正确率渲染（L129/245/273/763/769）。
  - 同样波及 `game.js / exercises.js / path.js / store.js` 内的原生 `Math` 调用（它们挂载 `window.Game` 等，本身不冲突，但被全局覆盖牵连而崩）。
- 这正是"系统有问题了，无法使用"的直接原因。

### 1.2 修复点清单（按文件:行 → 改法）

| # | 文件:行 | 当前代码（节选） | 改为 | 性质 |
|---|---------|------------------|------|------|
| F1 | `math.js:886` | `window.Math = {` | `window.MathMod = {` | **核心：解除原生全局覆盖** |
| F2 | `app.js:214` | `return Math.renderHome(view);` | `return MathMod.renderHome(view);` | 路由分发→模块 |
| F3 | `app.js:217` | `return Math.renderPractice(view, p[3], p[4]);` | `return MathMod.renderPractice(view, p[3], p[4]);` | 路由分发→模块 |
| F4 | `app.js:221` | `return Math.renderChallenge(view, p[3], p[4]);` | `return MathMod.renderChallenge(view, p[3], p[4]);` | 路由分发→模块 |
| F5 | `app.js:223` | `return Math.renderResult(view);` | `return MathMod.renderResult(view);` | 路由分发→模块 |
| F6 | `app.js:224` | `return Math.renderWrong(view);` | `return MathMod.renderWrong(view);` | 路由分发→模块 |
| F7 | `app.js:225` | `return Math.renderHome(view);` | `return MathMod.renderHome(view);` | 路由分发→模块 |
| F8 | `app.js:883` | `if (window.Math && window.Math.clearAll) window.Math.clearAll();` | `if (window.MathMod && window.MathMod.clearAll) window.MathMod.clearAll();` | 清空进度转发 |
| F9 | `app.js:894` | `if (window.Math && Math.onAct) Math.onAct(act, t, e);` | `if (window.MathMod && MathMod.onAct) MathMod.onAct(act, t, e);` | mth-* 事件转发 |

**无需改动但会随之自愈的调用（原生 `Math`，重命名后自动恢复）：**
- `math.js`：L27 / L32 / L129 / L245 / L273 / L763 / L769（均为 `Math.max/min/floor/random/round`）。
- `app.js`：L608 `shuffle()` 的 `Math.floor/random`、L761 进度环 `Math.min`。
- `game.js / exercises.js / path.js / store.js / data-bundle.js` 中的原生 `Math` 调用。

### 1.3 是否还有遗漏的 `Math.` 引用？

- **模块级 `Math.` 调用（指数学模块对象）**：全仓 grep `Math.(render|onAct|clearAll|nav|NAV|renderHome|...)` 结果 = **仅 `app.js` 上述 8 处 + `math.js:886` 导出**。再无其他代码引用数学模块。✅ 无遗漏。
- **`math.js` 内部的 `Math.` 均为原生**（见 1.2），不是 `Math.xxx` 自调，故 F1 重命名后原生 `Math` 恢复即修复，无需逐行改。
- `math.js:866` `console.warn('Math.onAct error:', err)` 只是**日志字符串**，非代码调用，功能无影响；为一致性可顺手改为 `'MathMod.onAct error:'`（**非阻塞**）。
- `math.js:2 / L6` 注释"全局对象：Math"为说明文字，可同步改为 `MathMod`（**非阻塞**）。
- 陈旧文档（`docs/prd-math-subject.md`、`docs/design-math-subject.md`、`docs/sequence-diagram-math.mermaid`）仍写 `Math.renderHome` 等，属文档漂移，**不影响运行**；如需一致可在 T04 顺带更新（**可选**）。

> ✅ 结论：**修复方案正确，且无遗漏的模块级 `Math.` 引用。** 工程师只需改 F1–F9 共 9 行。

---

## 二、路由总表（学科线路完全隔离）

### 2.1 总览图

```mermaid
graph LR
  HALL["#/ 学科大厅<br/>(无底栏·根)"]
  EN["#/en 英语模块<br/>(底栏 7 项)"]
  MATH["#/math 数学模块<br/>(底栏 6 项)"]
  CH["#/ch 语文预留<br/>(无底栏)"]

  HALL -->|点卡| EN
  HALL -->|点卡| MATH
  HALL -->|点卡| CH
  EN -->|底栏·大厅| HALL
  MATH -->|底栏·大厅| HALL
  MATH -->|底栏·英语| EN
  EN -.->|经大厅枢纽| MATH
```

### 2.2 路由总表

| 学科 | 入口 hash | 子路由（示例） | 底栏 | 返回大厅方式 | 互切方式 |
|------|-----------|----------------|------|--------------|----------|
| **学科大厅** | `#/` | 无（英语/数学/语文三张学科卡） | 无（根页，不渲染底栏） | 自身即根，无需返回 | 点学科卡进入 `#/en` / `#/math` |
| **语文（预留）** | `#/ch` | 无（空态页） | 无 | 页内"← 返回学科大厅"按钮 | —（待开发） |
| **英语** | `#/en`（英语首页） | `#/en/books` `#/en/basics` `#/en/phonics` `#/en/phonetics` `#/en/me` `#/en/exercises` `#/en/game` `#/en/path`，及详情页（`#/en/unit/*` `#/en/flash/*` `#/en/book/*` `#/en/basics/*` `#/en/phonics/*` `#/en/phrases/*` `#/en/exercises/*`） | `bottomnav`（**改为 7 项：+大厅**） | 底栏"大厅"🏠(#/) 一键回 | →数学：经 大厅→数学（2 步）；详见 §三 |
| **数学** | `#/math`（数学首页） | `#/math/practice/*` `#/math/challenge/*` `#/math/result` `#/math/wrong` | `mth-nav`（6 项：数学/练习/闯关/错题/英语/大厅） | 底栏"大厅"🏠(#/) 一键回 | →英语：底栏"英语"(#/en) **直切 1 步** |

### 2.3 隔离性论证（为什么 hash 层面无冲突）

`route()`（`app.js:132`）按前缀顺序分发，互不重叠：

1. `h === '#/'` → 学科大厅
2. `legacyEnglishRedirect(h)` → 旧英语根路径兼容重定向到 `#/en` 前缀（**不含 `#/`**）
3. `h.startsWith('#/en')` → `dispatchEnglishCore`
4. `h.startsWith('#/math')` → `dispatchMath`
5. `h.startsWith('#/ch')` → 语文预留
6. 兜底 → 学科大厅

所有英语路由以 `#/en` 开头、数学以 `#/math` 开头、大厅 `#/`、语文 `#/ch`，**前缀集合互不相交**。因此 hash 路由本身从未冲突。**当前唯一真实的"冲突"就是全局名 `Math` 被覆盖**（已通过 F1 修复）。结论：英语线路与数学线路在 hash 层面**完全隔离、互不冲突**。

---

## 三、返回路径最简方案

### 3.1 设计原则
- 学科大厅 `#/` 是根，**无底栏、无返回**（本身就是入口）。
- 各子页 `topbar` 的 `back` 用于**模块内逐级返回**，已是合理设计（见 3.3），**不改**。
- 跨模块 / 回大厅的统一出口 = **底部导航的"大厅"🏠按钮**。

### 3.2 英语底栏加"大厅"（核心改动）

当前英语 `NAV`（`app.js:59-66`）为 6 项：首页/课本/基础/短句/我的/练习，**缺"大厅"**。在数组**末尾**追加一项：

```js
const NAV = [
  { id: 'home',     ic: '🏠', label: '首页', hash: '#/en' },
  { id: 'books',    ic: '📚', label: '课本', hash: '#/en/books' },
  { id: 'basics',   ic: '🔤', label: '基础', hash: '#/en/basics' },
  { id: 'phrases',  ic: '💬', label: '短句', hash: '#/en/phrases' },
  { id: 'me',       ic: '⭐', label: '我的', hash: '#/en/me' },
  { id: 'exercises',ic: '📝', label: '练习', hash: '#/en/exercises' },
  { id: 'hall',     ic: '🏠', label: '大厅', hash: '#/' },   // ← 新增：一键回学科大厅
];
```

- 该项的 `data-act` 沿用 `bottomnav()` 默认的 `"nav"`，点击即 `location.hash = '#/'`。
- 到达 `#/` 后由 `renderSubjectHall` 渲染**无底栏**大厅页（与数学底栏"大厅"行为一致）。
- 同步修改 CSS：`style.css:96` `.bottomnav { grid-template-columns: repeat(6, 1fr); }` → `repeat(7, 1fr)`（平板 7 项可接受）。

### 3.3 数学底栏（保持现状）

数学 `mth-nav`（`math.js:871-878`）已含 6 项：数学/练习/闯关/错题/英语/大厅，**无需改动**。其中"大厅"(#/)、"英语"(#/en) 已满足回大厅与英语↔数学互切。

### 3.4 topbar 返回逻辑复核（确认合理，不改）

- **英语子页 `back`**：指向模块内上一页（如 `renderUnit` back=`#/en/book/<book>`、`renderPhoneticsDetail` back=`#/en/phonetics`、`renderBooks` back=`#/en/books`；`renderHome`/`renderMe` 无 back）。→ 模块内逐级返回，合理。
- **数学子页 `back`**：指向 `#/math`（如 `renderHome` 闯关模式 back=`#/math`、`emptyView` back=`#/math`）。→ 统一回数学首页，合理。
- 跨模块/回大厅一律走底部"大厅"按钮，与 topbar 互不影响。✅

### 3.5 英语↔数学互切结论

| 方向 | 方式 | 步数 |
|------|------|------|
| 数学 → 英语 | 数学底栏"英语"(#/en) | **1 步直切** |
| 英语 → 数学 | 英语底栏"大厅"(#/) → 大厅点"数学"卡 | 2 步（经大厅枢纽） |
| 任意页 → 大厅 | 底部"大厅"🏠(#/) | **1 步** |

> 说明：上述已满足"任意页面一键回大厅"。若主理人要求**英语→数学也 1 步直切**，可在英语 `NAV` 再追加 `{ id:'math', ic:'🔢', label:'数学', hash:'#/math' }`（共 8 项，平板略挤但可接受，底栏字号已下设 11px）；列为**可选增强**，默认方案采用 7 项（仅加"大厅"）。

---

## 四、字体缩放方案

### 4.1 总体策略
当前 `html,body` 同时设 `font-size:20px` 与 `zoom:1.15`（叠加放大≈23px），偏大。采用"**降 zoom + 降基础字号 + 降关键字号**"三步，整体缩小但保留儿童可读性（不过度）。

### 4.2 建议改动值

| 目标 | 位置 | 当前 | 建议 | 说明 |
|------|------|------|------|------|
| 全站缩放 | `style.css:42` `zoom` | `1.15` | `1.02` | 近乎 1:1，仅留极微放大 |
| 基础字号 | `style.css:36` `html,body font-size` | `20px` | `18px` | 平板舒适可读 |
| 大标题 | `style.css:137` `.h-title` | `24px` | `22px` | 模块/页标题 |
| 次级说明 | `style.css:138` `.h-sub` | `15px` | `14px` | 可选微调 |
| 首页卡片标题 | `style.css:275` `.home-tile h3` | `24px` | `22px` | 首页大卡 |
| 首页卡片标题(小屏) | `style.css:425` 媒体查询 `.home-tile h3` | `21px` | `20px` | 响应式同步 |
| 首页卡片副文 | `style.css:276` `.home-tile .meta` | `15px` | `14px` | 可选 |
| 按钮字 | `style.css:126` `.btn` | `20px` | `18px` | 主/次按钮 |
| 英语底栏文字 | `style.css:106` `.bottomnav button` | `12px` | `11px` | 7 项更紧凑 |
| 英语底栏图标 | `style.css:109` `.bottomnav button .ic` | `24px` | `22px` | 与数学对齐 |
| 数学底栏文字 | `style.css:1268` `.mth-nav button` | `12px` | `11px` | 保持两学科一致 |
| 数学底栏图标 | `style.css:1270` `.mth-nav button .ic` | `24px` | `22px` | 保持两学科一致 |

> 注：`.bottomnav` 网格列数随 §三 由 `repeat(6,1fr)` 改 `repeat(7,1fr)`；`.mth-nav` 维持 `repeat(6,1fr)` 不变。图标 22px 仍清晰，触控区 `min-height:56px`（`--tap`）不变，儿童易点。

---

## 五、任务分解清单（有序 · 含依赖）

> 共 4 个任务（≤5）。工程师按序或按依赖并行实现；T02、T03 互不依赖可并行。

| 任务 | 名称 | 涉及文件 | 依赖 | 优先级 |
|------|------|----------|------|--------|
| **T01** | 修复 `Math`→`MathMod` 全局命名冲突 | `js/math.js`(L886；可选 L2/L6/L866)、`js/app.js`(L214/217/221/223/224/225/883/894) | 无 | **P0** |
| **T02** | 英语底栏加"大厅"入口 | `js/app.js`(NAV 数组)、`css/style.css`(L96 `.bottomnav` 网格 6→7) | T01（建议同批，无硬依赖） | **P1** |
| **T03** | 全站字体缩放 | `css/style.css`(L36/L42/L106/L109/L126/L137/L138/L275/L276/L425/L1268/L1270 等) | 无 | **P1** |
| **T04** | 回归验证 + 文档同步 | `docs/*`（可选更新陈旧 `Math.` 引用）、手动验收清单 | T01、T02、T03 | **P2** |

**实现顺序建议**：`T01`（解救全站）→ `T02` + `T03`（可并行）→ `T04`（验收）。

**T04 验收清单（手动）**：
1. 进入英语"自然拼读→某课→听音拼词"，能正常洗牌出题（验证原生 `Math.random` 恢复）。
2. 进入数学首页，选年级/知识点可正常出题、计时、出结果（验证 `MathMod` 路由 + 原生 `Math` 恢复）。
3. 英语任意子页点底栏"大厅"→ 回 `#/`；数学任意子页点"大厅"→ 回 `#/`。
4. 数学底栏"英语"→ 直切 `#/en`；英语底栏"大厅"→ 数学（经枢纽）。
5. 全站字号整体缩小、平板可读、无横向溢出。

---

## 六、待明确事项

- **无功能性阻塞项。**
- 可选增强：是否要求"英语→数学"也 1 步直切（英语底栏再加"数学"项，共 8 项）？默认方案采用 7 项（仅加"大厅"），经大厅枢纽 2 步到达，已满足"一键回大厅"。请主理人定夺。
- 可选清理：`math.js:866` 日志串、`math.js:2/6` 注释、及 `docs/` 下陈旧 `Math.renderHome` 等文档引用，可在 T04 顺带更新（不影响运行）。
- `zoom` 目标值取 `1.02`（非严格 1.0）以保留极微放大；若主理人坚持纯 1.0，将 L42 改为 `zoom: 1;` 即可，其余字号建议不变。
