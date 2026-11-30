# WorkBuddy 前端交接 · StudyLab 美化

> 读者：接手前端美化的项目助理。
> 目标：在不改数据层、接口、Canvas 交互协议的前提下，把现有「纸张 / 朱砂 / 蓝图」视觉打磨到可参赛的完成度。
> 原则：先理解，再提方案，最后小批量改；不要一上来重写页面。

---

## 1. 项目与技术栈

- Next.js 16 App Router + React 19 + TypeScript。
- 没有 Tailwind、没有 React Flow、没有 shadcn/UI 库、没有外部字体或图片依赖。
- 全部样式在 `app/globals.css`（约 1800 行），CSS 变量 + BEM 风格类名。
- 数据层：Supabase（Auth / Postgres / RLS / Storage / Realtime），服务端组件 + Server Actions。
- 演示环境：本地 `npm run dev`，`http://localhost:3000`；桌面端 Chrome / Edge 为主。

**你的权限边界：只改展示层。**
不要改 `app/api/**`、`app/**/actions.ts`、`lib/**`、`components/workspace/use-*.ts`、`proxy.ts`、`supabase/**`、`.env.local`。

---

## 2. 必读文件（按顺序）

| 顺序 | 文件 | 看什么 |
| --- | --- | --- |
| 1 | `docs/technical-plan.md` 第 0、3、6、7 节 | 产品定位、架构、模块边界、数据模型 |
| 2 | `app/globals.css` | 设计 token、全部类名、响应式断点 |
| 3 | `app/page.tsx` | 落地页结构 |
| 4 | `app/login/page.tsx`、`app/register/page.tsx`、`components/auth-form.tsx`、`components/auth-shell.tsx` | 认证页 |
| 5 | `app/app/page.tsx`、`components/app-shell.tsx` | 工作台 / 侧边栏 |
| 6 | `components/create-project-form.tsx` | 一句话定题向导 |
| 7 | `components/workspace/workspace.tsx` | 工作区头部与布局 |
| 8 | `components/workspace/canvas-board.tsx` | 画布 DOM、工具栏、节点、双击删边 |
| 9 | `components/workspace/node-inspector.tsx` | 节点编辑面板 |
| 10 | `components/workspace/agent-panel.tsx` | Agent 对话面板 |
| 11 | `app/join/page.tsx`、`components/setup-notice.tsx` | 加入页与配置引导 |
| 12 | `demo/demo-script.md` | 演示路径；不要破坏其中的按钮文案和交互 |

---

## 3. 绝对不要动的东西

### 3.1 逻辑与数据

- `lib/canvas/types.ts`、`reducer.ts`、`replay.ts`
- `components/workspace/use-canvas.ts`、`use-material-upload.ts`
- `app/api/**`、`app/**/actions.ts`
- `lib/supabase/**`、`lib/auth.ts`、`lib/env.ts`、`proxy.ts`
- `supabase/**`、`.env.local`
- `lib/export/report.ts`（DOCX 排版与网页美化无关）

### 3.2 不能改的 DOM / 类名

这些是交互、测试或验收依赖的钩子，可以加子元素、加装饰，但**不要重命名、不要删、不要换层级**：

```text
.canvas-wrap
.canvas-world
.canvas-edges
.canvas-toolbar
.canvas-hint
.canvas-empty
.node
.node--note / --material / --finding / --question / --artifact / --agent
.node__head
.node__type
.node__author
.inspector
.inspector__head
.inspector__acts
.agent
.agent__head
.agent__msgs
.agent__composer
.badge
.badge--accent
.badge--teal
.ws-head
.ws-head__crumb
.ws-head__meta
.ws-body
```

### 3.3 不能改的布局 / 几何

- `.canvas-wrap` 必须保留 `overflow: hidden` 与 `touch-action: none`，这是无限画布和触控拖动的基础。
- `.canvas-world` 的 `transform` 由 JS 控制；**不要给 `.canvas-world` 或 `.node` 加 CSS `transform`、`transition: transform`、`animation`**，否则拖动和缩放会滞后/错位。
- `.node` 使用内联 `left / top / width / height` 定位；不要改成 `transform: translate()`，不要改 `position: absolute`。
- `.node` 有 `overflow: hidden` 和固定高度，标题 2 行、正文 4 行截断；改内边距/字号后必须用长中文标题验证不撑破。
- `.canvas-edges` 是 `1x1 + overflow: visible`，边的点击不是 SVG 命中，而是 `.canvas-wrap` 上的「双击 + 点到折线距离」判定。不要改它的宽高、`pointer-events`，也不要在画布上盖一层全屏遮罩。
- `.inspector` 的 `onPointerDown` 会阻止冒泡，避免拖动画布；不要删这个行为。
- `.agent` 在 `max-width: 860px` 下是 `display: none`；如果要改成抽屉/浮层，需要加前端状态与按钮，属于交互改动，先确认再做。
- z-index 现状：工具栏 10、Inspector 12、工作区头部 20、节点 z 来自数据。不要给装饰层设更高的 z-index 盖住交互。

### 3.4 不能改的文案（验收依赖）

```text
上传资料
导出开题报告
未连接证据
双击连线附近删除
PDF · N 页
项目已创建，但初始画布生成失败
AI 定制 / AI + 模板补全 / 固定模板
```

改文案可以，但必须先说明改哪句、为什么，并同步更新验收脚本/截图。

### 3.5 依赖

不要新增 Tailwind、React Flow、shadcn、图标库、动画库、外部字体 CDN。
需要新依赖、需要联网字体、需要换图标体系，先提问，不要直接装。

---

## 4. 现有视觉语言

> 2026-11-29 更新：用户要求向参考站 `home.html` 的产品化完成度靠拢，见 **4.3 Style v2**。4.2 的纸张/衬线方向仅保留为历史，不再作为主方向。

### 4.1 Token（`app/globals.css` 顶部）

```css
--paper: #f4efe4;
--paper-2: #ebe3d2;
--surface: #fffdf7;
--surface-2: #faf6ec;
--ink: #1d1b17;
--ink-2: #45403a;
--muted: #7c7364;
--line: #d9d0bf;
--line-strong: #bfb29a;
--accent: #b23a2f;      /* 朱砂 */
--accent-dark: #8c2b22;
--teal: #1f5f5b;        /* 结论 */
--blue: #2b4a8b;        /* 资料 */
--gold: #a8791f;        /* 依赖 */
--radius: 6px;
```

字体栈：标题 `Iowan Old Style / Songti SC / Noto Serif SC`，正文 `Segoe UI / PingFang SC / Microsoft YaHei`，标签 `SFMono / Cascadia Code`。

### 4.2 方向

- 关键词：**纸张、批注、朱砂、蓝图、研究笔记**。
- 不要做成通用 SaaS：避免大面积紫蓝渐变、玻璃拟态、超大圆角卡片、发光按钮、Emoji 图标。
- 节点类型颜色已经固定：资料蓝、结论青、问题朱砂、笔记棕、成果紫、Agent 青蓝。美化时保持语义一致。
- 阴影要轻，边框要细，留白要够；靠字号、字重、线宽建立层级，而不是靠更多颜色。

### 4.3 Style v2（2026-11-29，优先于 4.2）

用户确认：向参考站 `home.html` 的**产品化完成度**靠拢，不是复制它的品牌。
参考站可取的是「白底 + 大标题 + composer 入口 + 圆角卡片 + 胶囊标签 + 轻阴影 + 清晰分区」，不是它的蓝绿配色和 Co-Lab 命名。

**借：**

- 64px 顶栏、1280 容器、24–32px gutter；
- 大标题 `clamp(44px, 5vw, 72px)`，紧字距，短副文案；
- Hero composer：输入框 + 模式 chip + 主按钮 + 快捷键提示；
- quick chips、pill badge、segmented control；
- 12–18px 圆角、1px 低对比边框、卡片只保留 1px 微阴影；
- section head（标题 + 副文案 + 查看全部）、4 列项目卡、横向 rail；
- 140 / 200 / 260ms 动效。

**不借：**

- Co-Lab 的蓝/绿品牌色、logo、Create With / My Flow / My Campus 命名、粒子背景、hero 插画；
- 不做 1:1 的「居中大标题 + composer + 蓝色入口卡」三段式；
- 不编造用户数、项目数、活动记录。

**保留的 StudyLab 识别：**

- 夜靛 `#23314f` 作为主色（C 夜靛主题，2026-11-29 全局切换，见 9.4 记录）；
- 资料蓝、结论青、依赖金、成果紫的语义色保留；
- 衬线只用于引用/文档摘录，不再用于主标题。

#### Token v2

| Token | 值 | 用途 |
| --- | --- | --- |
| `--bg` | `#f4f2ec` | 页面底色（夜靛配套纸底） |
| `--surface` | `#fffefa` | 卡片 / 顶栏 |
| `--surface-2` | `#f5f1e8` | 次级块 |
| `--ink` | `#1b1a17` | 主文字 |
| `--ink-2` | `#514d47` | 次级文字 |
| `--muted` | `#8b857b` | 非关键 meta |
| `--line` | `rgba(27,26,23,.10)` | 1px 边框 |
| `--brand` | `#23314f` | 主色 / CTA |
| `--brand-hover` | `#1a253d` | hover |
| `--brand-soft` | `#e7eaf2` | 选中 / 浅底 |
| `--teal` | `#1f7a6b` | 支持 / 在线 |
| `--blue` | `#2f5f9e` | 资料 |
| `--gold` | `#b07a1f` | 依赖 |
| `--violet` | `#6b4fa3` | 成果 |
| `--radius-sm` | `10px` | 按钮 / 输入 |
| `--radius-md` | `14px` | 卡片 |
| `--radius-lg` | `18px` | hero / composer |
| `--radius-pill` | `999px` | chips |
| `--shadow-card` | `0 1px 2px rgba(0,0,0,.04)` | 卡片 |
| `--shadow-pop` | `0 16px 40px -20px rgba(27,26,23,.25)` | 浮层 |

#### 排版 v2

- 主标题：无衬线，650/700，`clamp(44px,5vw,72px)`，`line-height:1.05`，`letter-spacing:-.03em`。
- Section 标题：24–30px，650；副文案 14–15px，`--ink-2`。
- 卡片标题：17–18px，600；正文 14.5–15.5px，1.6。
- 标签：10–11px，等宽或大写字距；`--muted` 只用于非关键 meta。
- 不再用衬线做大标题；衬线只留给 blockquote、文档摘录、品牌引言。

#### 页面落点

- **落地页**：顶栏 + 左文案/右 composer 的两栏 hero（>=1080），下面是 wide 画布预览；quick chips 放 composer 下方；section 用「标题 + 副文案 + 查看全部」。
- **工作台**：保留侧边栏，但改成白底细边；页面头部大标题；项目卡 4 列（>=1200）/2 列（768）/1 列（390）；没有真实活动数据就不放活动流。
- **工作区**：画布底 `#f7f6f2`，节点白底 14px 圆角、1px 边框、1px 阴影；工具栏 / Inspector / Agent 全部白底细边；顶部 60–64px。
- **认证**：白底、右侧白卡、左侧品牌区用 `--brand-soft` 或淡纹，不用深色大块。

### 4.4 排版建议

- 标题：衬线，字重 600，字距略收；H1 48–64px，H2 30–40px，H3 18–22px。
- 正文：15–16px，行高 1.6–1.75；中文单行控制在 30–38 字。
- 标签：等宽字体，10–11px，字距 0.08–0.16em，全大写。
- 不要引入 4 种以上字体；系统字体优先，离线演示不能依赖 Google Fonts。

---

## 5. 页面清单与美化方向

| 页面 | 路由 / 文件 | 优先级 | 关键类 |
| --- | --- | --- | --- |
| 落地页 | `/` · `app/page.tsx` | P0 | `.landing` `.hero` `.stage-card` `.flow__list` `.cap-card` |
| 登录 | `/login` · `app/login/page.tsx` | P0 | `.auth` `.auth__aside` `.auth__card` `.field` |
| 注册 | `/register` · `app/register/page.tsx` | P0 | 同上 |
| 工作台 | `/app` · `app/app/page.tsx` | P0 | `.shell` `.sidebar` `.dash-grid` `.project-card` `.panel` |
| 定题向导 | `/app` 内嵌 · `components/create-project-form.tsx` | P0 | `.field` `.tool` `.template-chip` `.badge` |
| 工作区 | `/app/projects/[id]` | P1（第二批） | `.workspace` `.ws-head` `.canvas-*` `.node` `.inspector` `.agent` |
| 加入课题 | `/join` · `app/join/page.tsx` | P1 | `.auth` 复用 |
| 配置引导 | `components/setup-notice.tsx` | P2 | `.setup` |

### 5.1 落地页

- Hero 现在是左文案 + 右四张漂浮卡。方向：把它做成「一张真实画布的裁切」，而不是四张独立卡片。
  - 卡片之间用现有 `.stage-lines` 的虚线关系连接，加小标签「支持 / 反驳 / 来源」。
  - 右上或右下放「2 人在线」presence，保留轻微脉冲，但尊重 `prefers-reduced-motion`。
  - 纸张纹理用 CSS 渐变叠加，不要用图片。
- H1 现在的两行断句可以保留；重点调字号、行高、与 lead 的间距。
- CTA 只保留两个：主按钮「创建第一个课题」，次按钮「用邀请码加入队友」。不要加第三个。
- 四个步骤 `.flow__list` 现在是卡片网格；改成纵向/横向编号时间线，用细线连接，减少盒子感。
- 三个能力 `.cap-card` 不要只换颜色；每个配一个 24–32px 的线性小图（CSS/SVG 手绘），分别表达「证据链」「可交接 Agent」「过程到交付」。
- 不要编造用户数、合作高校、引用量；可以用产品事实（一张画布、两种角色、导出 DOCX）。

### 5.2 登录 / 注册

- 保持左文案 + 右表单的分栏；`max-width: 860px` 时左侧隐藏，当前逻辑不要破坏。
- 表单：标签、输入框、错误提示、提交按钮的垂直节奏统一；错误用 `aria-live="polite"`。
- 增加 `autocomplete`：姓名 `name`、邮箱 `email`、登录密码 `current-password`、注册密码 `new-password`。
- 焦点态必须明显：2px accent 外环或 1px ink 边框 + 阴影；不要只靠颜色变化。
- 注册页的「已有账号？直接登录」保持；可以加一句「注册后自动生成默认空间与画布」，但不要写虚假承诺。

### 5.3 工作台

- 页面头部：标题、说明、统计（参与课题数 / 模型模式）。统计卡不要抢主视觉。
- 项目卡 `.project-card`：
  - 顶部：分类 badge + 角色；
  - 中部：项目名（2 行截断）+ 描述（3 行截断）；
  - 底部：更新日期 + 「进入工作区 →」；
  - hover 时轻微上浮/边框加深，不要放大。
- 空状态 `.empty`：给一个明确的下一步「用右侧表单创建」，可以加一条虚线画布示意。
- 右侧「新建课题」表单是主入口，向导步骤要清晰：
  - 模式切换「一句话定题 / 直接创建」用 segmented control 的视觉，不要两个孤立按钮；
  - 5 问阶段显示 `1 / 5` 进度、问题卡、跳过按钮；
  - 提案预览分成「标题 / 说明 / 研究问题 / 资料建议 / 方法与风险」；
  - loading 用骨架或按钮内 spinner，不要整页闪烁。
- `评委现场怎么看 / DEMO SCRIPT` 这块是演示辅助，放在产品工作台里会显得像原型。建议改成「推荐下一步」或移到演示文档；是否保留由用户拍板。
- 侧边栏「公开发现 / 资料库」是二期禁用项，保持弱化，不要做成可点击的假入口。

### 5.4 工作区（第二批再做）

**头部**
- 左侧：Logo、项目名、分类 badge；项目名过长用省略号（已有 `text-overflow`）。
- 右侧：在线人数、导出、邀请码、头像；保持一行，1280px 不换行。
- 「导出开题报告」是文字链接/按钮，不要做成巨大主按钮，它在演示里是收尾动作。

**画布节点**
- 节点解剖：类型标签（左上）→ 来源/证据徽标（右上）→ 标题 2 行 → 正文 4 行。
- 「未连接证据」要显眼：朱砂色文字 + 淡朱砂底 + 小圆点；不要只靠颜色，保留文字。
- 资料节点的 `PDF · N 页` 是来源信息，放在右上，弱于标题、强于作者。
- 选中态：2px 外环 + 轻阴影；拖动时提升阴影；连线起点用虚线外框（已有 `.is-target`）。
- 不要给节点加旋转、倾斜、玻璃拟态；保持纸片感。

**连线**
- 关系颜色已经定义：支持青、反驳朱砂、来源蓝、依赖金、相关灰。
- 可以加箭头 marker 和更清晰的 edge label，但不要改路径计算与 `.canvas-edges` 的尺寸。
- 双击删边的命中是距离判定，不要在上面盖透明层。

**工具栏**
- 节点创建、上传、连线、关系选择、适应、重置，按功能分组，用 1px 分隔线。
- 当前 `.tool` 按钮偏小；可以增大点击区到 32–36px，但不要挤成两行（1280px 下）。
- 关系下拉框和按钮同高；active 状态要明显。

**Inspector**
- 现在固定在右下 270px；可以改成更清晰的分区：标题 / 正文 / 来源元数据 / 操作。
- 「复制引用 / 重新解析 / 打开原文件」是三个不同风险级别：复制用普通按钮，重新解析用普通按钮 + confirm，打开原文件用链接样式；删除用 danger。
- 不要改 `onPointerDown` 阻止冒泡。
- 长 URL/DOI 要截断或换行，不能撑破面板。

**Agent 面板**
- 头部：头像、名称、模式 badge；模式 badge 不要抢眼。
- 引用区：ref-chip 横向换行；没有引用时给一句操作提示。
- 消息：用户右侧纸色气泡，Agent 左侧竖线引用样式；流式输出加光标，不要跳动布局。
- 输入区：多行 textarea + 发送按钮；Enter 发送、Shift+Enter 换行（如果现有逻辑已支持，保持）。
- 空状态：给 2–3 个可点击建议，但不要伪造历史消息。
- 860px 以下当前直接隐藏；如果要加抽屉，先确认，不要擅自改。

**空画布 / 提示**
- `.canvas-empty` 现在是居中文字；可以加一个简单的三步示意（放资料 → 连证据 → 问 Agent），但不要挡住工具栏。
- `.canvas-hint` 底部居中，文案不要改关键句；可以加轻背景保证在节点上可读。

### 5.5 加入页 / 配置引导

- `/join` 复用认证页的视觉，但更轻：一个邀请码输入 + 说明 + 返回工作台。
- `SetupNotice` 是未配置 Supabase 时的引导页；按「文档页」风格做，不要做成报错页。

---

## 6. 响应式与可访问性

- 断点现状：`1080px`（hero/网格收起）、`860px`（侧边栏横排、Agent 隐藏）。
- 必须检查：1440、1280、768、390 四个宽度。
- 1280px 下工作区头部不能换行；画布工具栏不能遮住项目名。
- 390px 下：落地页无横向滚动；认证表单可点；工作台项目卡单列；工作区至少能看到画布，Agent 若隐藏要有入口（后续）。
- 所有交互元素有 `:focus-visible`；对比度至少 AA；错误提示不只靠红色，给文字。
- 动画 150–250ms，`prefers-reduced-motion: reduce` 时关闭脉冲/位移。

---

## 7. 文案规则

- 用研究场景的词：课题、问题、资料、证据、来源、开题、综述、分工。
- 不用「赋能、一站式、颠覆、重新定义、无限可能」这类空话。
- 不编造：用户数、合作院校、引用量、真实文献、真实作者、DOI。
- 模式文案必须准确：
  - 5 问全部由模型生成 →「AI 定制」
  - 部分模型 + 部分模板 →「AI + 模板补全」
  - 全部模板 →「固定模板」，只有这一种才说「未调用模型」
- 改任何验收依赖文案（见 3.4）先说明。

---

## 8. 工作流（重要）

### 第 1 步：只读，不改代码

产出：

1. 四个宽度的现状截图（1440 / 1280 / 768 / 390）；
2. 页面/组件清单，标出你打算改的类；
3. 一份 token diff（颜色、字号、间距、圆角、阴影），不要直接改；
4. Batch 1 的具体改动清单。

### 第 2 步：等确认

不要一次性重写 `globals.css`。按批次做：

- **Batch 1**：落地页 + 登录/注册（P0，风险最低）
- **Batch 2**：工作台 + 定题向导
- **Batch 3**：工作区头部 + 节点 + 连线 + 工具栏
- **Batch 4**：Inspector + Agent + 响应式/可访问性

每批只改展示层；每批结束跑：

```bash
npx tsc --noEmit
npm run build
```

并给出 before/after 截图。

### 第 3 步：手工回归

每批至少检查：

- 画布：拖动、滚轮缩放、空白平移、连线、双击连线附近删除、选中/多选；
- 上传：PDF 上传后出现 `PDF · N 页`；
- 证据：结论「未连接证据」→ 连支持边消失 → 双击删边重现；
- Agent：发送消息、流式输出、引用节点；
- 导出：`导出开题报告` 能下载 DOCX；
- 认证：登录、注册、错误提示；
- 向导：一句话定题 → 5 问 → 提案 → 创建 → 种子节点。

### 第 4 步：交付说明

每次交付写清楚：

- 改了哪些文件；
- 有没有动 DOM 结构/类名/文案；
- 截图路径；
- 已知问题；
- 下一批建议。

---

## 9. 第一批任务（直接照做）

**Batch 1：落地页 + 登录/注册。**

> 视觉基线已改为 **4.3 Style v2**。旧的纸张/衬线 token diff 作废，Batch 1 必须按 4.3 重新出 token diff 和页面方案，再写代码。

交付：

1. `app/globals.css` 的 token diff（只提案，先不改）；
2. 落地页 1440 / 390 的 before/after 截图；
3. 登录、注册 1440 / 390 的 before/after 截图；
4. 改动文件清单；
5. `npx tsc --noEmit` 与 `npm run build` 结果。

**不要动工作区、画布、Inspector、Agent。** 等 Batch 1 确认后再进 Batch 2。

### 9.1 Batch 1 范围裁定（2026-11-29）

- **AuthShell**：`footer` prop 是登录/注册互跳，保留。可删的是重复的「← 返回首页」；删除前确认移动端 `auth__aside` 隐藏后仍有返回首页入口（Logo 或顶部返回）。
- **全局 `--muted`**：Batch 1 不改。新增 `--muted-strong` 只用于本批页面；`--muted` 继续承担 meta / disabled。等 Batch 2 能截全站再统一。
- **`.field`**：Batch 1 只加 `.auth .field` 作用域；基础 `.field` 的边框、圆角、焦点改动放到 Batch 2，届时同时截认证、向导、加入页三处。
- **舞台卡**：允许去掉旋转。用垂直错位、阴影深浅和层叠关系保留「纸片落在桌上」的感觉，不要变成完全对齐的网格。
- **工作区 1280 验证**：Batch 1 不做，延到 Batch 2。Batch 1 只验收落地页/认证的 1440、1280、390。测试账号由用户在会话中提供，不写进仓库或文档。

### 9.2 Batch 1 实施记录（2026-11-29）

- 备份：`f:\Study\TRAE\temp_20261129_01_backups\batch1-20261129-2106\`（app/ + components/ 全量 + MANIFEST SHA256）。
- 改动文件：`app/globals.css`（v2 token 增量 + landing/auth 段 v2 重写）、`app/page.tsx`（hero 右栏 composer、舞台下移为 `.canvas-preview` 全宽预览、CTA 层级：composer 主 / 创建课题次 / 邀请码文字链）、`components/hero-composer.tsx`（新增，提交写 `sessionStorage['studylab:interest-draft']` 后跳 `/register?next=/app`）、`components/auth-shell.tsx`（卡顶加 compact Logo，删重复返回首页）。
- `auth-form.tsx` 未改：`autocomplete` 与 `aria-live` 原已存在。
- 验证：`tsc --noEmit` 0、`next build` 0；9 张 after 截图在 `docs/screenshots/batch1-after/`（1440/1280/390 × 落地/登录/注册），390 无横向溢出。
- 快捷 chips 填入输入框、不直接跳转；composer 提交不携带参数（Batch 2 向导读 sessionStorage 预填并清除）。
- Batch 2 范围：工作台 + 定题向导 + 基础 `.field` / `.btn` 全局迁移 v2。

### 9.3 修复轮实施记录（2026-11-29，F1–F8，未动主题色）

- F1（390 溢出）：`.hero__copy` / `.hero__side` / `.auth__main` 加 `min-width:0`；`.auth__card` `width:100%; max-width:420px`；基础 `.field input/textarea/select` `width:100%; min-width:0`；≤560 断点收窄 nav、h1 30px、删旧 420px h1:36px 覆盖。未用 `overflow-x:hidden`。实测 before sw=386>374（超宽元素 `.landing__actions`），after 390/360 × `/` `/login` `/register` 六项 `scrollWidth===clientWidth`。
- F2（工作台 2059 左挤）：`.main` `max-width:1440px; width:100%; margin:0 auto`（`.shell` 主列已是 `minmax(0,1fr)`）。实测 before `.main` 1180 宽左贴 232（右空 508），after 1920 视口下 1440 宽、left=356/right=1796 对称居中。
- F3：`app/app/page.tsx` 删「评委现场怎么看 / DEMO SCRIPT」面板、「Agent 模型模式」统计卡（连同 `hasModelKey` 导入）、「最近动作」侧栏模式条目。Agent 面板 `mode` badge 已由 SSE `meta` 事件驱动（`agent-panel.tsx`），未新增接口。
- F4/F5（canvas-board.tsx + globals.css）：`fittedRef` 守卫的 `useEffect` 在 `ready && nodes.length>0` 时执行一次 `fitView`（空画布保持默认视图）；`{!ready && <div className="canvas-skel">}` 加载骨架（含 `prefers-reduced-motion`）；`.node__type` / `.node__author` / `.node p` 字号下限 12px（before 实测 9/9.5/11.5px，after 均 12px）。未改 canvas 几何、类名、canvas_ops；`.canvas-world` transform 仍由 JS 独占。
- F6/F7：工具栏分组已天然满足（3 个 `.toolbar-sep`）；`.ws-head__crumb b` / `.canvas-empty b` / `.agent__avatar` / `.node h3` 统一 `var(--sans)`（before 实测为衬线栈）。
- 验证：停 dev 后 `tsc --noEmit` 0、`next build` 0（恢复文件后复跑 tsc 0）。before/after 截图 6 张在 `docs/screenshots/fixround/`。`public/__vp.html` 视口包装页已删除。
- 主题色（墨绛）按约定本轮未动，待本轮验收后另开。

### 9.4 主题切换 C 夜靛实施记录（2026-11-29，仅 C1 品牌 / 界面层）

- 备份：`f:\Study\TRAE\temp_20261129_01_backups\theme-c-20261129-2158\`（globals.css / app/page.tsx / canvas-board.tsx + MANIFEST SHA256）。
- token（`app/globals.css` `:root`）：`--brand/--accent` `#23314f`、`--brand-hover` `#1a253d`、`--brand-soft` `#e7eaf2`、新增 `--brand-rgb: 35,49,79`、`--focus-ring` indigo 0.18；纸底族 `--paper #f1ede4` / `--paper-2 #e8e2d5` / `--surface #fffefa` / `--surface-2 #f6f1e8` / `--bg #f4f2ec` / `--panel #fffefa` / `--panel-2 #f5f1e8`；墨色族 `--ink #191b20` / `--ink-2 #3f434c` / `--muted #737782` / `--muted-strong #4b505a`；线色 `--line/--line-strong/--hairline/--hairline-strong` → `rgba(25,27,32,…)`。
- 新增语义红 token：`--danger #a33a2f` / `--danger-dark #7f2b23` / `--danger-soft rgba(163,58,47,.08)` / `--question #b23a2f`。`.form-error` / `.auth .form-error` / `.agent__error` / `.mini-btn--danger` / `canvas-board.tsx` 的「未连接证据」badge 改走 danger 系；`.node--question` border-left 改 `var(--question)`。
- 硬编码替换：landing 顶部与 auth 左栏 radial、`.auth__switch a` 下划线、`.badge--accent`、`.sidebar__link.is-active`、`.tool.is-on`、`::selection` 的旧朱砂 rgba → `rgba(35,49,79,…)`；`app/page.tsx` 预览「反驳」边 `#c8452f` → `#b23a2f`（对齐 EDGE_META 语义色）。`.next` 删除后干净重建，旧色 0 残留。
- 未动：`--teal/--blue/--gold`、NODE_META、EDGE_META、lib/canvas/types.ts、canvas 几何、后端 / RLS。预览的 C2 节点配色（问题靛 / 资料绿 / 结论红）未采用，节点色保持 C1。
- 验收：源码 + docs 搜索 `#c8452f` / `rgba(200,69,47` 0 处；节点色实测 question `#b23a2f` / material `#2b4a8b` / finding `#1f5f5b` / note brown，AI 头像 teal→cyan 渐变未动；对比度主色/纸底 11.07:1、白/主色 12.93:1；390 下 `/` 与 `/login` `scrollWidth===clientWidth`；`tsc` 0、`next build` 0。截图 6 张（1440 ×4 页 + 390 ×2 页）在 `docs/screenshots/theme-c/`。`public/__vp.html` 测完已删。
- C2（节点配色整套换装，需同改 NODE_META / EDGE_META / 图例 / 验收）未开始，另开一轮。

---

## 10. 开工前需要用户拍板的 4 件事

1. 工作台的「评委现场怎么看 / DEMO SCRIPT」面板：保留、改成「推荐下一步」，还是移除？
2. 「Agent 模型模式（真实/Mock）」统计：保留在工作台，还是移到设置/演示文档？
3. 860px 以下的 Agent：本期只保证桌面，还是加抽屉入口？
4. 中文标题字体：继续系统字体栈，还是自托管一份 Noto Serif SC（会增加体积，需离线打包）？

在用户回答前，按「保留现状 + 只做视觉打磨」处理，不要擅自删功能。
