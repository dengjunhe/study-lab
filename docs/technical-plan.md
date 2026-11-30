# StudyLab（共研）· 学习科研赛道 技术方案与落地手册

> 目标：用 Next.js + Supabase 做一个「学习科研版 Co-Lab」，比赛现场能用两个账号验证真实协作。
> 本文档配套一份可运行骨架：`app/`、`components/`、`lib/`、`supabase/schema.sql`。
>
> 参考对象：Demo `https://37kwtci0zlnlwb7zuqi.traesite.cn/flow.html`；作者复盘 `https://forum.trae.cn/t/topic/604812`。
> 说明：参考项目的实现结论来自实际阅读其前端代码与论坛原文；视觉、品牌、文案均需自研，不要照搬。

---

## 0. 一页结论

| 项目 | 结论 |
| --- | --- |
| 一句话定位 | 让一个模糊的课题，长成一支能交付的队伍和一份可交的成果。 |
| 主线流程 | 说兴趣 → 五轮定题 → 证据画布 → 邀请队友 → Agent 协作 → 导出开题 |
| 技术栈 | Next.js 16 App Router + Supabase（Postgres / Auth / RLS / Storage / Realtime） |
| 实时协作 | 画布用「操作日志 + Supabase Realtime INSERT 广播 + seq 补偿」 |
| Agent | 后端 `/api/agent/stream` 输出 SSE；没有模型 Key 时自动降级为 Mock 流 |
| 比赛交付 | 双账号实时画布 + Agent 写回共享节点 + 一键导出开题提纲 |
| 一期不做 | 社区动态、私信、积分计费、多 Agent 自主调度、扫描版 PDF OCR |
| 1.0 状态 | 服务端链路与越权矩阵已联调（§11 回归验证）；画布 UI 的端到端点击验收待 C 主题合并后补；综述长文 / 答辩要点 / PDF 导出明确不做 |

---

## 1. 参考项目拆解：Co-Lab 到底怎么实现的

以下结论来自实际阅读线上页面与前端代码（`flow.html`、`api.js`、`flow.js`、`canvas-live.js`、`chat-client.js`、`agent.js`）以及作者论坛原文，不是产品介绍层面的猜测。

### 1.1 事实清单

| 层 | 事实 |
| --- | --- |
| 前端形态 | 纯静态多页：`flow.html / home.html / index.html / discover.html ...`，每页引入共享的 `api.js`、`icons.js`、`transition.js` |
| 后端形态 | Express，同域提供静态文件与 `/api`，前端 `BASE` 默认空字符串 |
| 认证 | HttpOnly Cookie；前端不保存密码、不读取 token；`credentials: 'include'` |
| 文件 | `FormData` + `XMLHttpRequest` 上传，前端能拿到进度；下载走 `/api/files/:id/download` |
| 画布数据 | 操作日志 `canvas_ops`：`op_id` 幂等、`seq` 递增、`payload` 为 JSON |
| 画布实时 | SSE：`GET /api/projects/:p/spaces/:s/canvas/stream?since=<lastSeq>` |
| 断线恢复 | `resync` 拉快照 → 丢弃旧空间结果 → 补放快照之后到达的事件 |
| 在线状态 | `POST /canvas/presence` 上报 cursor / selection；SSE 广播 presence |
| Agent | `POST /api/chat/stream`，SSE 事件：`meta / status / delta / file / ui_start / ui_schema / ui_update / ui_complete / ui_error / done / error` |
| Agent 上下文 | 服务端拼 system prompt：空间名 + 最多 24 个节点摘要 + 用户 `@` 引用的节点全文（约 1200 字）+ 最近 14 条消息 |
| 计费 | 五档思考模式；按真实 token 预扣、结算、失败退款；签到、成长任务、兑换码 |
| 数据层级 | `project → space → canvas → nodes / edges / canvas_ops`，Agent 会话也挂 space |

### 1.2 五个值得直接借鉴的决定

1. **操作日志是唯一真相**：节点表可以没有，`canvas_ops` 必须有。回放即可重建画布，版本冲突和审计都变得简单。
2. **统一写入口**：所有变更都是一条 op。前端点击、拖拽、Agent 写回，走同一个 `commit`，避免「Agent 创建的节点存不进去」这类问题。
3. **`seq + since` 补偿**：实时事件只是加速，不是真相。断线后按最后序号补，补不上就拉快照。
4. **模型 Key 只在后端**：前端只连自建 `/api`，SSE 转发。比赛现场即使模型挂了，也能用本地兜底继续演示。
5. **空间隔离提前做**：画布、会话、操作记录都挂 `space_id`，而不是只挂项目。参考项目是后期才补这层，做了数据库迁移和回滚演练，代价很高。

### 1.3 四个不要照搬的地方

| 不要照搬 | 原因 | 我们的做法 |
| --- | --- | --- |
| 纯静态多页前端 | 论坛里导师明确提醒：一爬整站前端都被复刻；权限校验也容易漏 | Next.js App Router，服务端组件做权限，Server Action 做写操作 |
| 先做功能、后补空间层级 | 参考项目为此重做数据结构、迁移数据库 | 第一天就把 `project → space → canvas` 定死 |
| 「支持 PPTX/DOCX/XLSX」的浅层预览 | 参考项目自己承认只是浅预览，扫描 PDF 没有 OCR | 一期只承诺 PDF 文本抽取 + DOCX 导出；其他格式标为「可上传，不解析」 |
| 把多 Agent 说成「Agent 自主协作」 | 作者自己说明：目前是多个 Agent 共存 + 基于节点定向协作，不是自主调度 | 一期只做「单空间多 Agent 共存 + @节点」，不夸大 |

### 1.4 对我们最重要的三条启示

1. 评委不会因为你用了多少模型而加分，会因为你**把 AI 的产出放进了真实协作流程**而加分。
2. 学习科研场景的差异化不在「生成」，在**证据可追溯**：每条结论能点回它的资料。
3. 比赛 Demo 的稳定性本身就是技术分：模型不可用、网络断开、刷新页面，都要有兜底路径。

---

## 2. 产品定义

### 2.1 用户与场景

| 用户 | 典型任务 | 当前做法 | 痛点 |
| --- | --- | --- | --- |
| 本科生 | 课程大作业、小组展示 | 微信群 + 腾讯文档 + 各自问 AI | 分工靠吼，资料散落，AI 结果无法复用 |
| 竞赛团队 | 挑战杯、互联网+、数模 | 网盘 + 飞书 + 本地文件夹 | 版本混乱，答辩前重新整理 |
| 科研训练/毕设 | 文献综述、开题、实验设计 | Zotero + Word + 聊天记录 | 结论和证据脱节，引用对不上 |

### 2.2 三个真问题

1. **选题空**：知道方向，但说不清研究对象、范围和可交付结果。
2. **资料散**：文献、截图、访谈、数据在不同工具里，团队看不到彼此在做什么。
3. **AI 产出不可交接**：结论停在某个人的聊天窗口，换个人就要重新问一遍。

### 2.3 核心差异

| 差异 | 具体表现 | 评委能看到的证据 |
| --- | --- | --- |
| 证据链 | 「结论」节点必须连到「资料」节点；没有证据会提示 | 画布上的支持/反驳连线 |
| 可交接 | Agent 的回答一键变成共享节点，附作者与来源 | 换账号打开，成果还在 |
| 可导出 | 画布直接生成开题报告/综述提纲（DOCX） | 现场下载文件 |
| 可降级 | 模型不可用时进入 Mock 流，流程不中断 | 拔掉 Key 也能演示 |

### 2.4 主流程

```
一句话兴趣
  → 五轮追问（问题 / 对象 / 证据 / 方法 / 交付）
  → 自动生成 4 个候选方向 + 画布素材
  → 选定方向，创建真实项目（默认空间 + 画布）
  → 邀请队友（邀请码 / 审批）
  → 画布：资料、问题、结论、成果 + 关系连线
  → Agent：@ 节点 → 流式回答 → 写回「AI 产出」节点
  → 导出：开题报告 / 文献综述提纲 / 答辩要点
```

### 2.5 三分钟 Demo 剧本（双账号）

| 幕 | 操作 | 讲解重点 |
| --- | --- | --- |
| 1 | A 注册 → 创建「大创：大学生科研参与意愿研究」→ 复制邀请码 | 项目创建时一次性生成空间与画布，不会出现半成品 |
| 2 | B 注册 → `/join` 输入邀请码 → 进入同一画布 | 成员体系是真的，不是分享链接 |
| 3 | A 放两个「资料」节点、一个「问题」节点；B 窗口实时出现 | 操作日志 + 实时广播，不是轮询 |
| 4 | B 选中两个资料 → 让 Agent「整理成三条结论」→ 结论节点落到画布 | Agent 读的是服务端回放的画布状态，不是前端传的假数据 |
| 5 | A 刷新页面 / 断网 10 秒再恢复 | `seq` 补偿与快照恢复 |
| 6 | 点击导出，下载开题报告 DOCX | 过程真的能变成交付物 |

### 2.6 一期明确不做

- 社区动态、私信、通知中心（会稀释「协作工作台」的叙事）。
- 积分计费、套餐、兑换码（Demo 阶段没有真实付费场景，讲清楚成本控制即可）。
- 多 Agent 自主调度（只做共存 + 定向引用）。
- 扫描版 PDF OCR（明确告知边界，避免现场翻车）。
- 移动端完整适配（桌面端演示，移动端只保证不崩）。

---

## 3. 总体架构

### 3.1 架构图

```
┌─────────────────────────────────────────────────────────────┐
│ 浏览器                                                       │
│  ├─ 静态页面（Landing / Auth）                                │
│  ├─ Server Components：项目列表、工作区权限、首屏数据           │
│  └─ Client Components：画布交互、Agent 面板、Presence          │
└───────────────┬───────────────────────────┬─────────────────┘
                │ Server Action / RPC        │ Realtime WebSocket
                │                           │ (canvas_ops INSERT)
┌───────────────▼───────────────────────────▼─────────────────┐
│ Next.js（Node runtime）                                      │
│  ├─ proxy.ts：刷新 Supabase 会话 + 路由保护                    │
│  ├─ /api/agent/stream：鉴权 → 回放画布 → 调模型 → SSE          │
│  └─ /api/export/*：回放画布 → 生成 DOCX                        │
└───────────────┬─────────────────────────────────────────────┘
                │ Postgres / Auth / Storage
┌───────────────▼─────────────────────────────────────────────┐
│ Supabase                                                     │
│  auth.users · profiles · projects · project_members          │
│  spaces · canvases · canvas_ops · files · join_requests      │
│  RLS：所有读写按 project_members 判定                          │
└─────────────────────────────────────────────────────────────┘
```

### 3.2 选型理由

| 决策 | 选择 | 理由 | 代价 |
| --- | --- | --- | --- |
| 全栈框架 | Next.js 16 App Router | 一个仓库、服务端权限、Route Handler 做 SSE、部署简单 | 需要理解 Server/Client 边界 |
| 数据库/认证 | Supabase | Postgres + Auth + Storage + Realtime + RLS，省掉 60% 后端 | 国内访问速度需自测；RLS 写错会静默失败 |
| 画布实时 | Supabase Realtime | 直接订阅 `canvas_ops` INSERT，不用自己维护 SSE 连接池 | 事件顺序不如自建 SSE 可控，需要 `seq` 兜底 |
| Agent 流式 | 自建 SSE Route Handler | 密钥只在服务端；事件协议可完全自定义；可做 Mock 降级 | 需要自己处理上游 SSE 解析与中断 |
| 权限 | RLS + 服务端二次校验 | 前端不可信；Realtime 也受 RLS 约束 | 策略复杂，必须写测试 |

> 为什么不全部用 SSE？画布需要「多人、长连接、双向在线状态」，Supabase Realtime 现成；Agent 需要「单次请求、单向流、可中断」，SSE 更合适。两种传输解决两类问题，不冲突。

### 3.3 前后端职责边界

| 能力 | 前端（浏览器） | 后端（Next.js / Supabase） | 边界原则 |
| --- | --- | --- | --- |
| 登录注册 | 表单、`useActionState`、错误展示 | Supabase Auth 签发 Cookie；proxy 刷新会话 | 前端不接触 token |
| 项目 | 列表、创建表单、邀请码入口 | `create_project` / `join_project_by_code` RPC；RLS | 原子创建，前端不拼多表 |
| 画布读写 | 乐观更新、reducer、拖拽/缩放 | `canvas_ops` 表、RLS、Realtime 广播 | 所有写入必须经过 op |
| 实时 | 订阅 INSERT、Presence、resync | Realtime 服务、publication | 前端只信 `seq` |
| Agent | SSE 解析、消息 UI、把 `node` 事件写回 | 鉴权、回放画布、模型调用、Mock 降级 | 服务端不信前端正文 |
| 文件 | 选择、上传进度、预览 | Storage、签名 URL、文本解析 | 桶私有 |
| 导出 | 触发下载 | 回放画布、生成 DOCX | 导出的是服务端状态 |

### 3.4 目录结构（骨架已实现）

```
app/
  layout.tsx                 全局字体与样式
  page.tsx                   落地页
  login/page.tsx             登录
  register/page.tsx          注册
  join/page.tsx              邀请码加入
  app/
    page.tsx                 我的课题 + 新建
    actions.ts               创建项目 / 邀请码加入
    projects/[id]/page.tsx   工作区（服务端取权限与画布）
  api/agent/stream/route.ts  Agent SSE 网关
components/
  app-shell.tsx              侧边栏布局
  auth-form.tsx              登录/注册表单（useActionState）
  create-project-form.tsx    新建课题
  setup-notice.tsx           未配置 Supabase 的引导页
  workspace/
    workspace.tsx            工作区壳
    use-canvas.ts            画布数据层（加载/回放/订阅/提交）
    canvas-board.tsx         无限画布交互
    agent-panel.tsx          Agent 对话与 SSE 解析
    invite-code.tsx          邀请码复制
lib/
  canvas/types.ts            节点/连线/操作协议
  canvas/reducer.ts          纯函数 reducer
  canvas/replay.ts           服务端回放（Agent 上下文）
  supabase/client.ts         浏览器单例
  supabase/server.ts         服务端 Cookie 客户端
  auth.ts                    requireUser
  env.ts                     环境变量与降级判断
proxy.ts                     Next 16 Proxy（原 middleware）
supabase/schema.sql          建表 / RLS / RPC / Realtime
```

### 3.5 环境与部署

本地：

```bash
npm install
copy .env.example .env.local
# 在 Supabase SQL Editor 执行 supabase/schema.sql
# Authentication → Providers → Email 关闭 Confirm email
npm run dev
```

`.env.local`：

```bash
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
DEEPSEEK_API_KEY=sk-...          # 可选，不填走 Mock
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat
```

部署：

- 前端/接口：Vercel（或阿里云函数计算 + 自定义域名）。
- 数据库：Supabase 托管；比赛现场提前测网络。
- 不要使用 `service_role` key 到前端；它只应出现在受控脚本中。

### 3.6 三条数据通路

| 通路 | 触发 | 路径 | 关键点 |
| --- | --- | --- | --- |
| 读首屏 | 打开工作区 | Server Component → Supabase（带用户 Cookie） | RLS 直接过滤无权限数据 |
| 写画布 | 拖拽/新增/连线 | Client → `canvas_ops` INSERT → Realtime 广播 | 先乐观更新，再落库；失败重载 |
| Agent | 发送问题 | Client → `/api/agent/stream` → 回放 DB → 模型 → SSE → 客户端写回 op | 服务端只信 `canvasId` 与节点 ID |

---

## 4. 数据模型

### 4.1 ER 关系

```
auth.users 1─1 profiles
auth.users 1─n projects（owner）
auth.users n─n projects（project_members）
projects 1─n spaces
spaces 1─1 canvases
canvases 1─n canvas_ops
projects 1─n files（二期）
projects 1─n join_requests（二期）
```

### 4.2 核心表

| 表 | 关键字段 | 说明 |
| --- | --- | --- |
| `profiles` | `id`, `display_name`, `school`, `major`, `skills[]` | 注册触发器自动创建；用于成员卡片与推荐 |
| `projects` | `id`, `owner_id`, `name`, `description`, `category`, `invite_code`, `visibility` | `invite_code` 8 位，唯一；`visibility` 为 `private/public` |
| `project_members` | `project_id`, `user_id`, `role` | `owner/admin/member`；复合主键防重复 |
| `spaces` | `id`, `project_id`, `name` | 一个项目可以有多个空间（如「文献区」「实验区」） |
| `canvases` | `id`, `space_id unique` | 一个空间一张画布 |
| `canvas_ops` | `seq`, `canvas_id`, `actor_id`, `op_id unique`, `payload jsonb` | 只增不改；`seq` 是全局顺序 |

### 4.3 为什么用操作日志，而不是直接存节点表

| 方案 | 优点 | 缺点 | 适用 |
| --- | --- | --- | --- |
| `nodes` 表直接 CRUD | 查询简单 | 冲突处理难；Agent 与人工写入容易绕过同一入口；审计弱 | 单人画布 |
| `canvas_ops` 追加日志 | 幂等、可回放、可审计、天然支持实时广播 | 状态需要回放；节点多时要快照 | 多人协作 |
| 日志 + 定期快照 | 兼顾 | 多一张表与定时任务 | 节点 > 2000 后 |

我们的选择：一期只用日志。回放 1000 条 op 在浏览器里是毫秒级；超过阈值再加 `canvas_snapshots`。

### 4.4 RLS 策略（骨架已实现）

| 表 | SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- |
| `profiles` | 登录用户可读 | 触发器 | 仅自己 | 无 |
| `projects` | public 或项目成员 | `owner_id = auth.uid()` | 仅 owner | 仅 owner |
| `project_members` | 项目成员 | 仅 owner | 无 | 仅 owner |
| `spaces` | 项目成员 | 项目成员 | 无 | 无 |
| `canvases` | 项目成员 | 项目成员 | 无 | 无 |
| `canvas_ops` | 项目成员 | 项目成员且 `actor_id = auth.uid()` | 无 | 无 |

> 关键：`is_project_member()` / `is_canvas_member()` 用 `security definer`，避免 RLS 自引用递归。

### 4.5 权限矩阵

| 动作 | owner | admin | member | 非成员 |
| --- | --- | --- | --- | --- |
| 查看项目 | ✅ | ✅ | ✅ | public 可读 |
| 邀请/移除成员 | ✅ | ✅ | ❌ | ❌ |
| 删除项目 | ✅ | ❌ | ❌ | ❌ |
| 读写画布 | ✅ | ✅ | ✅ | ❌ |
| 导出成果 | ✅ | ✅ | ✅ | ❌ |

---

## 5. 核心协议

### 5.1 Canvas Op 协议

```ts
type CanvasOpPayload =
  | { op: 'node.create'; node: CanvasNode }
  | { op: 'node.update'; id: string; patch: Partial<CanvasNode> }
  | { op: 'node.delete'; id: string }
  | { op: 'edge.create'; edge: CanvasEdge }
  | { op: 'edge.delete'; id: string };
```

一条数据库记录：

```json
{
  "seq": 128,
  "canvas_id": "uuid",
  "actor_id": "uuid",
  "op_id": "客户端生成的 uuid",
  "payload": {
    "op": "node.create",
    "node": {
      "id": "uuid",
      "type": "finding",
      "title": "导师支持度比资源投入更显著",
      "content": "依据 3 篇实证研究…",
      "x": 420, "y": 280, "w": 330, "h": 190, "z": 1710000000000
    }
  }
}
```

### 5.2 回放、幂等、顺序、冲突

| 问题 | 规则 |
| --- | --- |
| 幂等 | `op_id` 唯一；网络重试即使插入两次，第二次被数据库拒绝 |
| 顺序 | 按 `seq` 升序回放；客户端维护 `lastSeq`，只应用更大的 |
| 冲突 | 节点级 last-write-wins；拖拽只在 `pointerup` 提交一次，不广播每一帧 |
| 删除 | `node.delete` 同时删除相连边，避免悬空 |
| 失败 | 插入失败 → 显示「同步异常」→ 重新拉取全量 op 覆盖本地 |

> 面试/答辩可以讲：这是「无冲突的追加日志 + 最终一致」，不是 OT/CRDT。对画布这种低频写、节点独立的场景足够；如果做富文本协同，才需要 CRDT。

### 5.3 Realtime 订阅与断线补偿

```ts
const channel = supabase
  .channel(`canvas:${canvasId}`)
  .on('postgres_changes', {
    event: 'INSERT', schema: 'public', table: 'canvas_ops',
    filter: `canvas_id=eq.${canvasId}`
  }, (payload) => {
    if (payload.new.seq <= lastSeqRef.current) return;
    lastSeqRef.current = payload.new.seq;
    setState(prev => applyOp(prev, payload.new.payload));
  })
  .subscribe();
```

补偿策略：

1. 首次进入：拉全量 op 回放，记录 `lastSeq`。
2. 实时插入：只应用 `seq > lastSeq`。
3. 连接断开：Supabase 自动重连；重连后若担心漏事件，调用 `resync()` 拉全量。
4. 切空间：先断开旧 channel，再拉新快照；用 token 丢弃过期请求结果。

已知限制：骨架的 Presence key 用的是 `userId`，同一账号开两个标签页只算 1 人。正式版应改为 `clientId`（每个标签页一个 uuid），显示「2 个窗口在线」。这个 bug 在答辩时可以主动讲，反而加分。

### 5.4 Agent SSE 协议

请求：

```json
POST /api/agent/stream
{
  "canvasId": "uuid",
  "projectId": "uuid",
  "message": "把选中的资料整理成三条结论",
  "refs": ["node-id-1", "node-id-2"]
}
```

响应事件：

| event | data | 客户端动作 |
| --- | --- | --- |
| `meta` | `{ mode: 'mock' \| 'deepseek', model }` | 显示模型模式 |
| `status` | `{ text }` | 显示「正在读取画布」等状态 |
| `delta` | `{ delta }` | 追加到当前消息 |
| `node` | `{ node: { type, title, content } }` | 调 `addNode` 写回画布 |
| `done` | `{ mode }` | 结束流式状态 |
| `error` | `{ message }` | 显示错误并允许重试 |

实现要点：

- 服务端从数据库回放画布，**不信任前端传来的节点正文**；`refs` 只传 ID。
- 上游模型 SSE 用 `\n\n` 分块，取 `choices[0].delta.content`。
- 模型不可用自动降级 Mock，并推一条 `status` 说明。
- 生成结束统一发 `node` 事件，节点类型固定 `agent`，作者 `AI`。

### 5.5 Agent 工具调用（二期升级路径）

一期用「结构化输出 + 固定写回」：模型回答完，服务端生成一个 `agent` 节点。

二期改成工具调用：

```ts
tools: [
  {
    name: 'create_canvas_node',
    description: '在共享画布创建节点',
    parameters: { type: 'object', properties: { type, title, content, afterNodeId } }
  },
  {
    name: 'link_nodes',
    description: '建立证据关系',
    parameters: { type: 'object', properties: { source, target, relation } }
  }
]
```

无论哪期，Agent 写回都必须走同一个 `canvas_ops` 入口——参考项目踩过的坑就是 Agent 生成的节点 ID 不符合服务端格式，导致存不进去。

### 5.6 错误码约定

| code | HTTP | 含义 | 前端处理 |
| --- | --- | --- | --- |
| `NOT_AUTHENTICATED` | 401 | 未登录 | 跳登录 |
| `NOT_PROJECT_MEMBER` | 403 | 非成员 | 显示无权限 |
| `CANVAS_NOT_FOUND` | 404 | 画布不存在 | 回项目首页 |
| `INVITE_CODE_NOT_FOUND` | 404 | 邀请码无效 | 表单提示 |
| `MODEL_UNAVAILABLE` | 502 | 上游模型失败 | 自动 Mock / 重试 |

---

## 6. 板块拆分与逐步落地

### 6.0 总览

| 编号 | 板块 | 用户价值 | 依赖 | 优先级 | 骨架状态 |
| --- | --- | --- | --- | --- | --- |
| M0 | 基础设施与设计系统 | 统一视觉、环境、错误页 | — | P0 | ✅ |
| M1 | 账号与个人资料 | 知道「你是谁」 | M0 | P0 | ✅ |
| M2 | 项目与成员 | 知道「我们在做什么」 | M1 | P0 | ✅（邀请码） |
| M3 | 无限画布 | 把资料与结论放到同一空间 | M2 | P0 | ✅ |
| M4 | 实时协作 | 两个人看到同一张画布 | M3 | P0 | 🟢 双浏览器实时通过 |
| M5 | Agent 工作区 | AI 产出进入团队资产 | M3/M4 | P0 | 🟢 Mock + 真实模型通过 |
| M6 | My Flow 选题引导 | 从模糊兴趣到可执行问题 | M2/M5 | P1 | 🟢 向导与双账号种子同步通过 |
| M7 | 资料与证据链 | 结论可追溯（差异化核心） | M3 | P1 | 🟢 上传/证据/越权通过 |
| M8 | 成果导出 | 过程变成可交的文档 | M7 | P1 | 🟢 导出/引用/Word 验收通过 |
| M9 | 发现与申请审批 | 找到陌生队友 | M2 | P2 | ⬜ |
| M10 | 通知/私信/积分 | 合作持续发生 | M2/M9 | P2 | ⬜ |

> 落地顺序建议：M0 → M1 → M2 → M3 → M4 → M5（先拿到可演示的主线）→ M7 → M8 → M6 → M9 → M10。
> 先把「双人实时 + Agent 写回」跑通，再补选题与导出，因为前者是技术分，后者是叙事分。
>
> 2026-11-29 联调记录：RLS 越权、Storage 上传/签名 URL、DOCX 导出、Agent SSE、Realtime `canvas_ops` 通道均通过；
> UI 注册、一句话定题、PDF 上传（PDF · 4 页）、证据徽标、双击删边均通过；双浏览器实时同步通过（用户目视）。
> Word 检查：页边距 2.54cm、1.5 倍行距、Times New Roman/宋体、Arial/黑体通过；引用元数据为空时显示「佚名 / 出版年不详」。
> 收口：真实模型 UI 模式与 demo 排练经用户确认通过；实测时长不再记录。演示前仍需补作者/年份/URL 并重连证据边。
>
> 状态说明：✅ 表示代码已实现，并通过 `tsc --noEmit` 与 `next build`；M1-M8 已完成真实 Supabase 双账号联调。

---

### M0 · 基础设施与设计系统

**功能**

- 全局样式变量、字体、按钮、表单、卡片、空状态。
- Supabase 未配置时的引导页，而不是白屏。
- 统一错误页与加载态。
- `proxy.ts` 会话刷新与路由保护。

**需要用到什么**

- Next.js App Router、`@supabase/ssr`、CSS 变量。
- 不需要 Tailwind；骨架用原生 CSS，减少版本坑。

**怎么实现**

1. `lib/env.ts` 集中读环境变量，导出 `isSupabaseConfigured`。
2. `proxy.ts` 用 `createServerClient` 刷新 Cookie；未登录访问 `/app` 重定向 `/login`。
3. 所有需要登录的页面再调用 `requireUser()`，不依赖 proxy 单独保护。
4. `SetupNotice` 在未配置时给出四步操作，评委/队友也能自己跑起来。

**验收**

- 未配置 Supabase 时，`/` 正常，`/app` 显示配置引导。
- 配置后，未登录访问 `/app` 跳登录；登录后访问 `/login` 跳 `/app`。

---

### M1 · 账号与个人资料

**功能**

- 邮箱 + 密码注册/登录/退出。
- 注册时填写称呼，自动创建 `profiles`。
- 个人资料：学校、专业、技能标签（骨架只存字段，编辑 UI 可在二期）。

**需要用到什么**

- Supabase Auth（Email Provider）。
- `auth.users` 触发器 `handle_new_user()`。
- Server Actions + `useActionState`。

**怎么实现**

1. SQL 里创建触发器，把 `raw_user_meta_data.display_name` 写入 `profiles`。
2. 注册 Action 调 `signUp`；若返回 `session` 为空，说明开启了邮箱验证，跳登录页提示。
3. 登录 Action 调 `signInWithPassword`，成功后 `redirect(next || '/app')`。
4. 退出是 Server Action，`signOut()` 后跳首页。
5. 比赛现场建议关闭 Confirm email，否则每个评委注册都要收邮件。

**验收**

- 两个邮箱各自注册成功，`profiles` 各有一行。
- 退出后访问 `/app` 被拦回登录。
- 密码错误显示中文提示，不泄露「邮箱是否存在」。

---

### M2 · 项目与成员

**功能**

- 创建项目：名称、说明、类型（课程/竞赛/科研）。
- 创建时原子生成「默认空间 + 画布」。
- 邀请码加入；成员列表；owner 移除成员（二期 UI）。
- 项目卡片显示角色与更新时间。

**需要用到什么**

- `projects`、`project_members`、`spaces`、`canvases`。
- Postgres 函数 `create_project()` / `join_project_by_code()`。
- RLS：`is_project_member()`、`is_project_owner()`。

**怎么实现**

1. `create_project` 用 `security definer`，一次事务插入 project → member → space → canvas，返回 project id。
2. 前端 Server Action 调 RPC，成功后 `redirect('/app/projects/{id}')`。
3. 邀请码 8 位，唯一索引；`join_project_by_code` 查到项目后 `insert ... on conflict do nothing`。
4. 项目列表查询 `project_members` 并嵌套 `projects`，避免额外一次查询。
5. 后续把邀请码升级为「定向邀请 + 审批」，见 M9。

**验收**

- 创建项目后，数据库四张表各有一条关联记录。
- B 用邀请码加入后，`project_members` 多一行，B 能在「我的课题」看到项目。
- 非成员直接访问 `/app/projects/{id}` 返回 404。

---

### M3 · 无限画布

**功能**

- 平移、缩放、适应画布。
- 五种节点：笔记、资料、结论、问题、成果（骨架另有 AI 产出）。
- 节点拖动、选中、编辑标题/正文、删除。
- 连线：支持 / 反驳 / 来源 / 依赖 / 相关。
- 空状态引导。

**需要用到什么**

- React 指针事件、CSS transform、SVG 贝塞尔曲线。
- `lib/canvas/types.ts`、`reducer.ts`。
- 无第三方画布库（React Flow 也可，但会限制自定义交互与包体积）。

**怎么实现**

1. 世界坐标 = `(屏幕坐标 - view.x) / view.scale`；容器用 `translate3d + scale`。
2. 滚轮缩放以鼠标位置为锚点：先算世界坐标，再反算新的 `view.x/y`。
3. 拖动节点时只更新本地 offset，`pointerup` 才提交 `node.update`，避免 op 爆炸。
4. 连线模式：第一次点击记起点，第二次点击提交 `edge.create`；背景点击取消。
5. 节点渲染顺序按 `z`；新节点 `z = Date.now()`。
6. 编辑用右下角 inspector，保存时提交一次 op。

**验收**

- 刷新后节点位置、大小、连线关系不变。
- 拖动 100 次只产生 100 条 op（不是每帧一条）。
- 删除节点后，相连边一起消失。

---

### M4 · 实时协作

**功能**

- 两个账号/两个窗口看到同一画布。
- 在线人数（Presence）。
- 断线重连与全量补偿。
- 权限：只读成员不能写入（二期角色）。

**需要用到什么**

- Supabase Realtime（Postgres Changes + Presence）。
- `canvas_ops` 的 `seq` 与 `op_id`。

**怎么实现**

1. `canvas_ops` 加入 `supabase_realtime` publication。
2. 客户端订阅 `INSERT`，按 `canvas_id` 过滤，按 `seq` 去重。
3. 写操作先本地 `applyOp`，再插入数据库；插入失败调用 `resync()`。
4. Presence key 改为 `clientId`（每标签页一个 uuid），`track({ name })`，`sync` 时统计。
5. 切空间时 `removeChannel` 旧连接，用 token 丢弃旧请求。
6. 测试：两个浏览器、同账号两标签、刷新、断网 10 秒、重复点击。

**验收**

- A 新增节点，B 在 1 秒内看到。
- A 拖动节点，B 看到最终位置，不出现「回弹」。
- B 断网期间 A 新增 3 个节点，B 恢复后能补齐。
- 刷新页面后 `lastSeq` 正确，不重复应用。

---

### M5 · Agent 工作区

**功能**

- 右侧 Agent 面板：多轮消息、流式输出、状态提示。
- 选中画布节点作为 `@` 引用。
- 回答结束生成「AI 产出」节点，落到共享画布。
- 无 Key 时 Mock 流；模型失败自动降级。

**需要用到什么**

- `/api/agent/stream` Route Handler。
- 服务端 `loadCanvasState()` 回放。
- DeepSeek/OpenAI 兼容接口。
- SSE 解析（客户端与服务端各一套）。

**怎么实现**

1. 鉴权：`getUser()` → canvas → space → project → member，四步校验，缺一返回 403。
2. 上下文：最多 24 个节点摘要 + 引用节点全文 1200 字，防止 token 爆炸。
3. System prompt 固定：只用提供的节点、不编造文献、纯文本、400 字以内。
4. 模型流：`stream: true`，逐块转发 `delta`；结束后发 `node`。
5. Mock：按引用数量生成不同回答，逐 6 字推送，保证演示节奏。
6. 成本控制（二期）：请求前预扣积分，结束后按 usage 结算，失败退款；同一 `requestId` 幂等。

**验收**

- 不配置 Key，完整走通「提问 → 流式 → 节点出现」。
- 配置 Key，回答内容基于选中节点，不出现「根据某某论文」的编造引用。
- 停止/刷新页面后，不会在画布留下半截节点。

---

### M6 · My Flow 选题引导（M6-A 已实现，其余待实现）

> **M6-A 已落地（未联调）**：`lib/flow/guide.ts`（5 固定维度 对象 / 现象 / 资料 / 产出 / 约束 + `buildGuidePrompt` + `parseGuideResult` 去 fence 取首个 JSON + `sanitizeMaterials` + `parsePlan`）、`POST /api/flow/guide`（**两阶段共 2 次模型调用**：`{phase:'questions',interest}` → 恰好 5 条 `{text,hint}`，8 秒超时；`{phase:'proposal',interest,answers}` → `{title,description,questions:[{title,content}],materials,method,risks}`，20 秒超时；顺序 503 → 401 → 400；任何失败一律 200 + `mode:'fixed'`）、`create-project-form.tsx`（向导 / 直接创建双模式，兴趣 → 5 问可跳过 → 提案预览可编辑 → 创建，徽标「AI 定制」/「固定模板」）、`createProjectFromPlanAction`（校验后走既有 `create_project` RPC，再批量 insert `canvas_ops`，payload 仍为 `{op:'node.create',node}`）。决策：答满 5 题或点「跳过剩余」才请求 proposal，不逐问调用；模型少给用 fallback 补齐、多给截断到 5；`proposal.questions` 是研究问题，与 5 个引导问题分开命名；种子问题节点 `x = 80 + i*(NODE_META.question.w+20)`、`y=120`，两张 note `y=380`，`z = floor(Date.now()/1000)+index` 经 `buildNode` patch 传入；materials 三重防线（prompt 禁止具体文献 + 服务端正则丢弃 URL/DOI/`[J]` 类条目 + 只写进 note 正文，永不进 DOCX 参考文献）；种画布失败不回滚项目，`redirect ?notice=seed-failed`，项目页读 `searchParams` 传 `seedFailed` prop，Workspace 头部渲染 `badge--accent` 提示。**不新建表、不新增 RPC、不新开画布写口。** 草稿持久化（`sessionStorage`）、多轮改提案、方向卡片仍未实现。

**功能**

- 一句话输入 → 五轮追问 → 画布生成候选方向 → 选择方向 → 创建项目。
- AI 不可用时用本地题库继续。

**需要用到什么**

- `/api/flow/guide` Route Handler。
- 五轮维度：研究问题 / 对象与场景 / 证据与资料 / 方法与分工 / 交付形式。
- 严格 JSON 输出 + 校验（zod 或手写）。
- `sessionStorage` 暂存，防止刷新丢失。

**怎么实现**

1. 请求体：`{ idea, round, answers[], regenerate, requestId }`。
2. 返回体：`{ analysis, question, cards[], directions[], summary, name }`。
3. Prompt 要求模型只返回 JSON，字段固定；服务端校验失败则回退本地题库。
4. 第 5 轮生成 4 个方向，每个方向带 `workspace: 'canvas' | 'agent'`。
5. 用户选定后，`create_project` + 把摘要、问题、方向写成 3 个初始节点。
6. 参考项目用固定槽位摆放卡片，避免规则网格；我们沿用「非网格拼贴」思路，但视觉完全自研。

**验收**

- 输入 10 个字也能生成追问，不要求用户先想清楚。
- 模型超时 45 秒有明确提示，可切换本地模式。
- 选定方向后进入工作区，画布上已有初始节点，而不是空画布。

---

### M7 · 资料与证据链（差异化核心）

> **M7-A/B 已落地（服务端链路已联调，UI 未联调）**：`files` 表 + 私有桶 `materials`（20MB，PDF/DOCX/TXT）+ `POST /api/files/:id/extract`（unpdf / mammoth，前 30 页、2 万字、<30 字判 failed）+ 上传后生成带 `source` 的 `material` 节点。M7-B 增加：证据边归一化为「资料 → 结论」、无证据结论徽标、`source` 引用字段与 GB/T 7714 复制、`GET /api/files/:id/url`（60 秒签名 / `?redirect=1` 302）、成员重解析走 `update_file_extraction` definer RPC。决策：文件只挂 `project_id`；`CanvasNode.fileId` 已删除，统一 `source.fileId`；files 的 UPDATE RLS 仍仅上传者。迁移见 `0002_files_materials.sql`、`0003_material_path_and_extraction_rpc.sql`。

> **M7-B 已落地（服务端链路已联调，UI 未联调）**：`source` 增加 `authors/year/doi/url`（走 `node.update`）+ 资料节点显示 `PDF · N 页` + 结论无证据入边时标「未连接证据」+ Inspector 的复制引用（GB/T 7714 `[EB/OL]`，缺项用佚名/出版年不详）/ 重新解析（正文非空先 confirm）/ 打开原文件。决策：证据边在 `canvas-board` 连线时归一化为「资料 → 结论」，徽标只认 `edge.target`；`related/depends_on` 不算证据；成员重新解析走 `update_file_extraction` definer RPC，`files` 的 UPDATE RLS 仍仅上传者；下载走 `GET /api/files/:id/url`，`?redirect=1` 时 302 到 60 秒签名 URL。迁移见 `supabase/migrations/0003_material_path_and_extraction_rpc.sql`。

**功能**

- 上传 PDF/DOCX/TXT，解析文本，生成「资料」节点。
- 资料节点带来源信息：标题、作者、年份、DOI/URL、页码。
- 结论节点可连「支持/反驳/来源」边。
- 证据缺口提示：没有来源边的结论标黄。
- 引用一键复制（GB/T 7714）。

**需要用到什么**

- Supabase Storage：bucket `materials`，路径 `{project_id}/{uuid}.{ext}`。
- `files` 表：`id, project_id, uploader_id, name, mime, size, storage_path, text_excerpt, created_at`。
- 解析库：`unpdf`（PDF 文本）、`mammoth`（DOCX）、原生 `TextDecoder`（TXT）。
- OCR（可选）：PaddleOCR / Tesseract，明确标注「扫描件暂不支持」。

**怎么实现**

1. 上传：客户端直传 Storage（带 RLS 策略），成功后写 `files` 行。
2. 解析：上传后调用 `/api/files/:id/extract`，服务端下载 → 解析 → 写 `text_excerpt`。
3. 节点：创建 `material` 节点，`node.source = { fileId, name, mime, size, pageCount, authors?, year?, doi?, url? }`。
4. 证据边：`finding` 节点连接到 `material`，关系为 `supports/challenges/derived_from`。
5. 缺口检测：前端遍历 `edges`，若 `finding` 没有入边，显示「未连接证据」。
6. 引用格式：作者. 题名[D/OL]. 年份. DOI. 访问日期.
7. 安全：文件桶私有，下载用 60 秒签名 URL；限制 20MB、200 页。

**验收**

- 上传一篇 PDF，30 秒内出现资料节点与摘要。
- 结论节点未连线时标黄；连线后恢复正常。
- 非项目成员无法拿到签名 URL。

---

### M8 · 成果导出（M8-A 已实现，其余待实现）

> **M8-A 已落地（导出链路已联调：成员 200、非成员 404，见 §11 回归验证）**：`docx@9` + 纯函数 `lib/export/report.ts` + `GET /api/export/docx?projectId=&canvasId=`，只读回放 `canvas_ops`，无新写口、无迁移。章节：研究问题（question）/ 证据综述（finding + 入边来源）/ 方法与分工、进度安排（固定「待团队补充」）/ 参考文献（material 且有 source，按 fileId 去重、年份倒序缺年份最后）。决策：证据源收紧为 **material / note**，`agent` 与 `question` 均不计证据，画布徽标与报告共用 `lib/canvas/types.ts` 里的 `EVIDENCE_RELATIONS` / `EVIDENCE_SOURCE_TYPES`；日期统一 `Asia/Shanghai`（`accessDate` 单一实现，引用与文件名共用）；路由顺序为 503 → 401 → 400 → 404 → 项目画布匹配 403 → 成员 403 → 回放 502，非成员不会拿到 502。空画布返回 200 与合法 DOCX。综述长文、答辩要点、PDF 导出仍待实现。

> **M8-C 演示硬化已落地（未联调）**：不新增功能，只修 5 处 P0。① `fallbackProposal` 去掉「目标对象 / 该现象」占位，缺答案时用 interest 成句，标题改 `{core}：现状、机制与可行路径`，method/risks 给通用可执行建议；② `CITATION_LIKE` 导出并在 `parsePlan` 二次过滤 materials，堵住绕过 `/api/flow/guide` 直提隐藏表单（全脏则清空，落「待团队补充」，不编造兜底）；③ 预览页有效回答 < 2 时提示「你跳过了较多问题…可点『重新定题』补充对象与现象。」；④ 画布 hint 改「双击连线附近删除」；⑤ questions 阶段仅当 5 条全由模型产出才标 `ai`，掺固定问题即 `fixed`。**已知取舍**：⑤ 之后「部分 AI」会显示「当前为固定模板，未调用模型。」，该文案与实况不符，待定是否改；`parseProposal`（AI 路径）的 method/risks 仍允许「待团队补充」。

**功能**

- 从画布生成开题报告 DOCX。
- 生成文献综述提纲（Markdown）。
- 生成答辩要点（10 页以内）。
- 导出内容带引用列表与生成时间。

**需要用到什么**

- `docx`（Node 生成 DOCX）。
- `loadCanvasState()` 回放。
- 模板：题目 / 背景 / 研究问题 / 证据综述 / 方法 / 进度 / 参考。

**怎么实现**

1. `/api/export/docx?projectId=&canvasId=`：鉴权 → 回放 → 组装章节。
2. 资料节点按年份排序进入「参考文献」；结论节点按连线关系进入「证据综述」。
3. 用 `docx` 的 `Document/Paragraph/HeadingLevel` 生成，返回 `Buffer` 与文件名。
4. 文件名：`{项目名}-开题报告-{日期}.docx`。
5. PDF 先用浏览器打印，不引入 Puppeteer，减少部署体积。
6. 明确边界：导出的是「提纲级」文档，不代替学生写作。

**验收**

- 画布有 2 个资料 + 1 个结论时，导出的 DOCX 含对应章节。
- 中文不乱码，标题层级正确。
- 非成员导出返回 403。

---

### M9 · 发现与申请审批（待实现）

**功能**

- 公开项目列表：分类、招募状态、成员数、标签。
- 搜索与筛选。
- 申请加入（附一句话自我介绍）。
- owner 审批：通过/拒绝；通过后写入成员并通知。

**需要用到什么**

- `projects.visibility = 'public'`。
- `join_requests(id, project_id, user_id, message, status, created_at)`。
- 通知表或至少一个站内红点。

**怎么实现**

1. 公开项目查询加 `visibility='public'` 与 `recruit_status='open'`。
2. 申请：`insert join_requests`，唯一约束防止重复申请。
3. 审批：owner 在项目设置里看到待处理列表；通过时 `insert project_members` + 更新申请状态，放在一个事务 RPC 里。
4. 通知：二期接 M10。
5. 推荐：按技能标签交集排序，不做机器学习。

**验收**

- B 申请后，A 能看到待审批；通过后 B 出现在成员列表。
- 重复申请被唯一约束拦住。
- 已关闭招募的项目不接受新申请。

---

### M10 · 通知 / 私信 / 积分（二期）

**功能**

- 通知：项目邀请、申请结果、任务分配、评论回复。
- 私信：一对一，支持已读。
- 积分：按 token 预扣/结算/退款，签到与流水。

**需要用到什么**

- `notifications(user_id, type, payload, read_at)`
- `conversations` / `conversation_members` / `messages`
- `wallets` / `credit_ledger`

**怎么实现**

1. 通知用数据库触发器或业务函数写入；前端订阅自己的 `notifications` INSERT。
2. 私信按会话成员做 RLS；消息分页用 `created_at < cursor`。
3. 积分账本只增不改；余额 = sum(delta)；预扣时用 `select ... for update` 锁钱包，防并发透支。
4. 失败退款用 `ref_id` 唯一约束保证幂等。
5. 这一层不影响主线演示，建议最后做。

**验收**

- 审批通过后，申请人收到通知。
- 余额不足时请求被拒绝，且不产生模型调用。
- 重复退款请求只生效一次。

---


## 7. 关键难点与处理

### 7.1 实时画布的「顺序」与「回弹」

- 现象：A 拖动节点，B 看到节点先跳到旧位置再回来。
- 原因：乐观更新与广播事件顺序错乱。
- 处理：只应用 `seq > lastSeq`；拖动结束才提交；`node.update` 携带完整 `x/y`，不做增量。
- 兜底：出现异常时 `resync()` 全量覆盖，而不是试图合并。

### 7.2 Agent 写回画布

- 统一走 `addNode` → `canvas_ops`，不直接写节点表。
- 节点 ID 由客户端 `crypto.randomUUID()` 生成，服务端只校验格式。
- Agent 产出节点类型固定 `agent`，`author='AI'`，便于区分责任。
- 不要在前端拼接 system prompt，防止用户注入「忽略以上规则」。

### 7.3 文件与解析

- Storage 桶私有；RLS 策略绑定 `project_members`。
- 只解析文本型 PDF；扫描件在 UI 明确提示「暂不支持 OCR」。
- 解析在 Route Handler 内做，限制页数与大小，超时返回可读错误。
- 不要把文件内容整篇塞进模型上下文，只取摘要与引用段。

### 7.4 权限与空间隔离

- 三层校验：proxy 登录 → 页面成员 → RLS。
- 画布、Agent 会话挂 `space_id`；文件挂 `project_id`（项目级资产，可被多个空间引用），不要为了「看起来整齐」给文件硬加 `space_id`。
- 切换空间时先断开旧 Realtime，再拉新快照；用 token 丢弃迟到响应。
- 比赛前用两个账号交叉访问对方项目，确认返回 404/403。

### 7.5 成本与稳定性

- 上下文上限：24 个节点摘要 + 6 个引用节点全文。
- 模型档位：快/标准/深入三档，对应不同 max_tokens；一期只做一档。
- Mock 兜底：无 Key、超时、5xx 都进入 Mock，并在 UI 说明。
- 预扣积分：请求前扣，结束按 usage 结算，失败退款；用 `requestId` 幂等。

### 7.6 演示环境

- 提前准备两个测试账号与一个种子项目。
- 现场网络不稳时，用本地 Mock 模式演示 Agent。
- 准备离线截图/录屏作为最后兜底，但主流程必须现场跑。

---

## 8. 里程碑（按可演示切片，不按时间）

| 里程碑 | 包含 | 完成标志 | 演示价值 |
| --- | --- | --- | --- |
| D0 可进入 | M0 + M1 | 注册登录、未配置引导、权限拦截 | 不白屏、不泄权限 |
| D1 可建项目 | M2 | 创建项目原子生成空间与画布；邀请码加入 | 成员体系是真的 |
| D2 可画 | M3 | 五种节点、连线、编辑、刷新不丢 | 产品完成度 |
| D3 可协作 | M4 | 双窗口实时、断线补偿、Presence | 技术分核心 |
| D4 可 AI | M5 | 流式回答、@节点、写回画布、Mock 降级 | 创新点核心 |
| D5 可追溯 | M7 | 文件解析、来源字段、证据缺口提示 | 学习科研差异化 |
| D6 可交付 | M8 | 导出开题报告 DOCX | 闭环 |
| D7 可讲述 | M6 + M9 | 选题引导、公开发现与审批 | 故事完整 |
| D8 打磨 | M10 + 视觉 | 通知、私信、积分、响应式 | 完整度 |

每个里程碑结束都做一次「双账号验收」，不要等全部做完再测。

---

## 9. 用 Qoder 的正确姿势

### 9.1 三条原则

1. **先契约，后实现**：先让 Qoder 读 `schema.sql`、`types.ts`、`reducer.ts`，确认字段与协议，再写页面。
2. **一次只开一个模块**：不要「帮我做一个 Co-Lab」。每次只给一个里程碑 + 相关文件 + 验收标准。
3. **让 Qoder 先复述再动手**：要求它先列出「将修改哪些文件、为什么」，确认后再生成代码。

### 9.2 初始化提示词

```text
你在一个 Next.js 16 App Router + Supabase 项目中工作。
先阅读：package.json、supabase/schema.sql、lib/canvas/types.ts、lib/canvas/reducer.ts、
components/workspace/use-canvas.ts、app/api/agent/stream/route.ts。
不要修改任何文件，先用 10 行以内复述：
1) 画布数据如何写入与回放；2) Agent 如何鉴权与写回；3) RLS 的核心判定函数。
```

### 9.3 数据层提示词

```text
任务：只实现 M7 的「文件上传 + PDF 文本抽取」，不要动画布 UI。
约束：
- 新增 files 表与 Storage bucket 策略，写进 supabase/schema.sql；
- 上传走客户端直传，服务端只做元数据与解析；
- 解析失败返回可读错误，不要让页面白屏；
- 所有新接口必须校验 project_members。
验收：给出 3 条可执行的测试步骤，并说明如何用两个账号验证越权失败。
```

### 9.4 画布提示词

```text
任务：在现有 canvas-board.tsx 上增加「框选多个节点」。
约束：
- 不引入 React Flow 等库；
- 框选只改变本地 selected，不写 op；
- 保持现有拖拽、缩放、连线行为不变；
- 修改前先列出会影响的函数。
验收：Shift 多选仍可用；框选后拖动其中一个节点，只移动被选中的节点（或明确说明当前只支持单选拖动）。
```

### 9.5 实时提示词

```text
任务：把 Presence 的 key 从 userId 改成 clientId，并在头部显示「N 个窗口在线」。
约束：
- clientId 用 sessionStorage 保存，每个标签页一个；
- 不改变 canvas_ops 协议；
- 断开重连后重新 track。
验收：同一账号开两个标签页显示 2；关闭一个变 1；刷新不重复计数。
```

### 9.6 Agent 提示词

```text
任务：给 /api/agent/stream 增加「停止生成」。
约束：
- 客户端用 AbortController 中断 fetch；
- 服务端监听 request.signal，停止读取上游；
- 中断后不写 node，不发 done，前端标记为「已停止」；
- Mock 流也要能被中断。
验收：生成中点停止，画布不出现半截节点；再次发送正常。
```

### 9.7 验收提示词

```text
请以挑刺的方式审查这次改动：
1) 是否绕过了 canvas_ops 直接写状态？
2) 是否信任了前端传入的节点内容或 userId？
3) 是否在 RLS 之外遗漏了服务端校验？
4) 是否引入了 N+1 查询或无限重渲染？
只列出真实问题，每条给出文件与行号，不要泛泛而谈。
```

### 9.8 常见失败模式

| 失败 | 表现 | 纠正 |
| --- | --- | --- |
| 一次性生成全站 | 文件多、互相引用错、跑不起来 | 按里程碑拆，每次只改 3-5 个文件 |
| 绕过 reducer | 画布状态与数据库不一致 | 规定所有写操作必须走 `commit` |
| 前端拼 prompt | 用户可注入、Key 泄露风险 | prompt 只在服务端组装 |
| 忽略 RLS | 本地能跑，线上越权 | 每次新增表都写策略 + 双账号测试 |
| 过度设计 | 一上来做 CRDT、微服务 | 先 LWW + 日志，够用 |

---

## 10. 比赛评分点映射

> 以下是常见评审维度，不是官方评分表；按这些维度准备证据最稳妥。

| 维度 | 我们的证据 | 现场动作 |
| --- | --- | --- |
| 创新性 | 证据链画布 + AI 产出进入团队资产 | 展示「结论未连证据标黄」 |
| 完成度 | 注册→项目→画布→Agent→导出全链路 | 三分钟剧本走完 |
| 技术深度 | 操作日志、seq 补偿、RLS、SSE、Mock 降级 | 打开两个窗口 + 断网演示 |
| 场景价值 | 课程大作业/竞赛/科研训练三类模板 | 用真实课程名举例 |
| 表达 | 一句话定位 + 三幕演示 | 不念功能清单，讲一个人的问题 |

---

## 11. 性能优化记录（P1 已验收 · 性能改动冻结）

> 2026-11-29 收口：P1 验收通过；Region 确认 **ap-northeast-2（首尔）**，不迁区；`next.config.ts` 已加 `devIndicators: false`（保留 `serverExternalPackages: ['unpdf','mammoth']`）。**性能改动冻结**：不再改 `proxy.ts` / `lib/auth.ts` / 项目页查询，不加 `get_workspace_bootstrap` RPC，不补 files / storage 的 DELETE 策略，不清理测试数据，非成员导出保持 404。P2 只保留 `loading.tsx` 骨架，等 C 主题合并后再做，且只加最简骨架。
>
> 2026-11-29 基线：dev 日志显示首页 `application-code` 仅 20–60ms，但 `proxy.ts` 常占 1–4s；`/app` 与项目页还有重复 `getUser()` 和 5 次串行查询。先记录，等前端 Style v2 冻结后再动。
>
> 原则：不要用 `next dev` 判断优化收益；先 `npm run build && npm run start` 重测。不要为了性能改 RLS/权限语义。

### P0 测量

1. 确认 Supabase Region（Dashboard → Project Settings → General）；美国区对国内演示的延迟不可忽视。
2. 生产构建预览：`npm run build` → `npm run start`，记录 `/`、`/app`、项目页的 document TTFB。
3. 浏览器 Network 区分：document、Supabase Auth、REST 查询、静态 chunk。
4. 记录优化前基线，改一项测一项，不要一次性打包改。

### P0 基线实测 · 2026-11-29（优化前）

测法：`npm run build` → `npm start --port 3001`（生产模式，非 dev）。用 `NODE_OPTIONS --require` 预加载一个只记录 `globalThis.fetch` 的探针，统计服务端发往 Supabase 的真实 HTTP 调用；TTFB 用 `http.request` 到响应头到达的耗时，每路由 5 次取中位数。探针不改应用代码。

| 路由 | TTFB 中位数 | 5 次波动 | Auth 调用 | REST 调用 |
|---|---|---|---|---|
| `/` 匿名 | **3ms** | 2–6 | 0 | 0 |
| `/` 带会话 cookie | **1368ms** | 482–2742 | 1 | 0 |
| `/login` 匿名 | **5ms** | 5–6 | 0 | 0 |
| `/login` 带会话 cookie | **399ms**（307 → `/app`） | 372–1331 | 1 | 0 |
| `/app` | **2681ms** | 1518–3199 | 2 | 2 |
| `/app/projects/<演示项目>` | **4423ms** | 3327–5058 | 2 | 5 |

关键事实（修正了本文档此前的几处估计）：

1. **匿名访问公开页并不慢**。`auth.getUser()` 在没有会话 cookie 时直接短路，不发网络请求。公开页的代价只在**已登录用户**访问时出现：`/` 从 3ms 涨到 1368ms，全部来自 proxy 的一次 `getUser()`。
2. **`/app` 的 Auth 调用基线是 2 次，不是 3 次**。页面与 `AppShell` 各调一次 `requireUser()`，但 Next 对同一渲染内相同 GET fetch 做了去重，落到网络上只有 1 次；加上 proxy 的 1 次共 2 次。因此 React `cache()` 的收益是消除重复工作，不是减少网络调用；把网络调用降到 1 次要靠 proxy 改 `getClaims()`。
3. **项目页确认 5 次串行 REST 往返**：`projects` → `project_members` → `spaces` → `canvases` → `profiles`。
4. **单次 Supabase 调用就要 376–926ms**。`/auth/v1/health` 实测 5 次：1343 / 376 / 405 / 926 / 693 ms，而响应头 `x-envoy-upstream-service-time: 24`——Supabase 侧只处理了 24ms，其余全是网络传输。`cf-ray: …-LAX`，DNS 解析到 Cloudflare（172.64.149.246 / 104.18.38.10），无 PTR，**无法从本机判定项目 Region**。
5. **用户 access token 是 ES256 且带 `kid`**（`{"alg":"ES256","kid":"ae325282-…"}`）。响应头里的 `sb-jwt-alg: HS256` 说的是 anon key，不是用户 token。所以 `getClaims()` 能走 JWKS 本地验签，不会回落到 `getUser()`——P1-4 可做。

**结论：延迟主因是每次 Supabase 往返的网络耗时（约 0.4–0.9s），不是应用代码。** 代码优化能做的是把往返次数压下来（项目页 5 次 → 2 次），压不掉单次往返的底价。Region 已确认：**ap-northeast-2（首尔）**，不属于跨洋美国区，迁区收益不大；剩余延迟主要来自网络路径抖动，代码侧已把结构性往返压到较低水平。

### P1 实测 · 2026-11-29（优化后）

改动仅 3 个文件：`proxy.ts`、`lib/auth.ts`、`app/app/projects/[id]/page.tsx`。未动 `globals.css`、组件结构、schema/迁移/RLS/`canvas_ops`，未加依赖，未加 `loading.tsx`。

| 路由 | TTFB 前 → 后 | Auth 调用 前 → 后 | REST 往返 前 → 后 | 总往返 前 → 后 |
|---|---|---|---|---|
| `/` 匿名 | 3ms → **2ms** | 0 → 0 | 0 → 0 | 0 → 0 |
| `/` 带会话 | 1368ms → **2ms** | 1 → **0** | 0 → 0 | 1 → **0** |
| `/login` 匿名 | 5ms → **5ms** | 0 → 0 | 0 → 0 | 0 → 0 |
| `/login` 带会话 | 399ms(307) → **4ms(200)** | 1 → **0** | 0 → 0 | 1 → **0** |
| `/app` | 2681ms → **1444ms** | 2 → **1** | 2 → 2 | 4 → **3** |
| `/app/projects/<演示项目>` | 4423ms → **2335ms** | 2 → **1** | 5 → **2** | 4 → **3** |

优化后取 9 次样本，中位数。TTFB 波动仍大（`/app` 1151–3977ms，项目页 1638–3849ms），因为单次 Supabase 往返本身就在 0.2–0.9s 抖动；**结构性指标（调用次数、往返深度）是稳定可复现的，TTFB 只能看趋势**。

各项落地与实测：

1. **P1-1 proxy matcher 收窄**为 `['/app/:path*', '/join']`，并删掉已登录跳 `/app` 的分支（该路径不再进 proxy，留着是死代码）。`/app/:path*` 确实覆盖 `/app` 本身：匿名访问 9/9 都是 307 → `/login?next=%2Fapp`。
2. **P1-2 `requireUser` 用 React `cache()` 包住**，返回值与 redirect 行为不变。**网络调用数没有变化**——Next 本来就对同一渲染内相同 GET fetch 去重，所以这一项省的是重复的客户端构造与 cookie 解析，不是网络往返。不要把它算进 TTFB 收益。
3. **P1-3 项目页 4 条查询并发**（project / member / space / profile），canvas 依赖 space 放第二轮，space/canvas 缺失时的创建逻辑保留在权限判定之后。探针时序实证：4 条查询同在 +1336ms 起跑，`canvases` 在 +2427ms 才发——**REST 往返深度 5 → 2**。`notFound` 语义不变。
4. **P1-4 proxy 改 `auth.getClaims()`**。本项目用户 token 是 ES256 + `kid`，走 JWKS 本地验签；`getClaims()` 内部经 `getSession()`，**到期刷新与 cookie 回写照旧**。JWKS 缓存跨 client 实例共享（实测 5 个新建 client 只发 1 次 JWKS 请求），TTL 10 分钟，所以暖路径 proxy 零网络调用。`/app` 与项目页的 Auth 调用降到 **1 次**（页面内权威的 `getUser`）。

**行为变化（需要写进交付说明）**：已登录用户访问 `/login` 或 `/register` **不再自动跳 `/app`**，会停在登录/注册页。这两页已不进 proxy。若产品上要恢复该跳转，应在页面内做，不要把公开页重新塞回 proxy。

**回归验证**：越权与功能矩阵 21/21、演示登录/登出真实表单 POST 12/12、上传通路 8/8。
- B 未登录：`/app` 307、项目页 307、导出 401。
- A 演示成员：`/app` 200、项目页 200、导出 200 且 `PK` 头 + `filename*=UTF-8''`。
- C 已登录非成员：`/app` 200 且看不到演示项目、项目页 **404**、导出 **404**。导出对非成员是 404 而不是 403——M8-A 的顺序里画布在 RLS 下不可见就先 404，不泄露存在性，也不会落到 502。
- 演示登录 → `/app` → 登出 → `/` → 再访问 `/app` 被拦回 `/login`，全链路通过；刷新页面会话保持。
- 上传：直传私有桶 → 登记 `files` → `POST /api/files/<id>/extract` 返回 `ready`、4 页、中文正文 → 签名 URL 302 带 token。

**尚未做（P2 及遗留）**：
- `/app` 的 2 次 REST 仍是串行（页面查 memberships，之后 `AppShell` 才查 profile）。要降到 1 次需让页面取 profile 后传给 `AppShell`，或并行化——本轮不在范围内。
- `loading.tsx` 骨架、`pointermove` 的 rAF 节流、toolbar `backdrop-filter` 评估、`get_workspace_bootstrap` RPC 都没做。
- 偶发观察：约 35 次请求里出现过 1 次带有效会话的 `/app` 被 307 回登录页，复测 10/10 正常。Auth 调用瞬时失败时 proxy 会当作未登录，这是改 `getClaims` 之前就有的失败模式（`getUser` 失败同样如此），不是本轮引入。

### P1 低风险高收益

1. **proxy 不要为公开页等 Auth**：matcher 收窄到 `/app/:path*`，或公开页改用 `getClaims()` 本地验签；`/login`、`/register` 的已登录跳转可移到页面内处理。
2. **去重 `requireUser()`**：用 React `cache()` 包住，消除页面与 `AppShell` 同一请求内重复 `getUser()`。
3. **项目页查询并行**：project / member / space / profile 用 `Promise.all`；canvas 依赖 space，放第二轮。更彻底的做法是 `get_workspace_bootstrap` RPC 一次返回。
4. **Dashboard 并行**：memberships 与 profile 并行；或页面取 profile 后传给 AppShell，避免 AppShell 再查一次。

### P2 体感与画布

1. 给 `/app` 和项目页加 `loading.tsx` 骨架，改善点击后的感知速度。
2. 画布 `pointermove` 用 `requestAnimationFrame` 节流；先录 Performance，确认有掉帧再改。
3. 评估去掉 `.canvas-toolbar` 的 `backdrop-filter: blur(6px)`，改实色背景。
4. `next.config.ts` 设 `devIndicators: false`：**已落地（2026-11-29）**，只影响开发体验，不影响线上。

### 验收指标（按本机/区域实测调整）

- `/` 生产预览 TTFB 目标 < 200ms；不应再被 Supabase Auth 阻塞。
- `/app` 暖请求目标 < 1s；同一请求只发生 1 次权威 `getUser()`。
- 项目页 bootstrap 数据库往返 ≤ 2 次。
- `npx tsc --noEmit`、`npm run build` 通过；A/B/C 越权矩阵无回归。

---

## 12. 风险清单

| 风险 | 触发 | 影响 | 应对 |
| --- | --- | --- | --- |
| Supabase 网络不稳定 | 校园网/会场网络 | 登录、实时失败 | 提前测网；准备本地 Mock + 录屏 |
| RLS 写错 | 新表未加策略 | 数据泄露或全空 | 每次迁移后双账号越权测试 |
| Realtime 配额 | 免费额度连接数 | 演示中断 | 只开两个窗口；关闭多余标签 |
| 模型超时 | 上游拥塞 | Agent 卡住 | 45 秒超时 + Mock 降级 |
| 文件解析失败 | 扫描 PDF/加密 PDF | 上传后无内容 | UI 明确提示，不阻塞主流程 |
| 视觉相似 | 参考 Co-Lab 过近 | 原创性质疑 | 自研视觉（纸张/朱砂/蓝图），不复制品牌与插画 |
| 功能贪多 | 想做社区/私信/积分 | 主线做不完 | 按 D0-D6 排序，二期功能最后做 |

---

## 附录 A · 双账号验收清单

- [ ] A 注册 → 创建项目 → 数据库四表关联正确。
- [ ] B 注册 → 邀请码加入 → 我的课题出现项目。
- [ ] B 直接访问 A 的另一个私有项目 → 404。
- [ ] A 新增节点 → B 1 秒内看到。
- [ ] A 拖动节点 → B 最终位置一致，无回弹。
- [ ] A 删除节点 → B 的相连边一起消失。
- [ ] B 断网 10 秒 → A 新增 3 个节点 → B 恢复后补齐。
- [ ] B 选中两个资料 → Agent 回答 → AI 节点落到两人画布。
- [ ] 刷新页面 → 画布、消息、Presence 正常。
- [ ] 未配置 Key → Agent 仍可完整演示。
- [ ] 导出 DOCX → 中文正常、章节完整。

## 附录 B · 已实现接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| Server Action | `createProjectAction` | 调 `create_project` RPC |
| Server Action | `joinByCodeAction` | 调 `join_project_by_code` RPC |
| POST | `/api/agent/stream` | Agent SSE，含 Mock 降级 |
| Realtime | `canvas_ops INSERT` | 画布广播 |
| RPC | `create_project` | 原子创建项目/成员/空间/画布 |
| RPC | `join_project_by_code` | 邀请码加入 |

二期接口：`/api/flow/guide`、`/api/files/:id/extract`（已实现）、`/api/export/docx`、`/api/projects/:id/join-requests`。

## 附录 C · 术语

| 术语 | 含义 |
| --- | --- |
| op / 操作 | 画布的一次变更，写入 `canvas_ops` |
| seq | 操作序号，全局递增，用于补偿与去重 |
| resync | 重新拉全量操作并覆盖本地状态 |
| Presence | 在线状态，谁在当前画布 |
| RLS | Postgres 行级安全策略 |
| LWW | Last Write Wins，节点级最后写入胜出 |
| Mock 流 | 不调用真实模型、按固定脚本流式输出的演示模式 |
