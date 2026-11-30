# StudyLab（共研）

让一个模糊的课题，长成一支能交付的队伍和一份可交的成果。

面向课程大作业、学科竞赛与科研训练的协作工作台：一句话定题 → 五轮追问 → 证据画布 → 邀请队友 → Agent 协作 → 一键导出开题报告。AI 的产出写回团队共享画布，而不是留在聊天记录里。

当前版本：**1.0.0**

## 技术栈

- Next.js 16 App Router + React 19 + TypeScript（无 Tailwind，原生 CSS 见 `app/globals.css`）
- Supabase：Postgres / Auth / RLS / Storage（私有桶）/ Realtime
- 画布协作：append-only 操作日志 `canvas_ops` + Realtime INSERT 广播 + seq 断线补偿
- Agent：`/api/agent/stream` SSE；系统提示词只在服务端组装；无模型 Key 时降级 Mock 流
- 导出：`docx` 生成开题报告，参考文献按 GB/T 7714

## 本地运行

```bash
npm install
cp .env.example .env.local   # 填入 Supabase 与模型配置
npm run dev
```

Supabase 初始化顺序（SQL Editor 依次执行）：

1. `supabase/schema.sql`
2. `supabase/migrations/0002_files_materials.sql`
3. `supabase/migrations/0003_material_path_and_extraction_rpc.sql`

并在 Authentication → Providers → Email 关闭 Confirm email。Storage 私有桶 `materials` 由迁移创建。

环境变量见 `.env.example`。`DEMO_EMAIL` / `DEMO_PASSWORD` 同时配置时才渲染「评委演示入口」，密码只留在服务端。

校验命令：`npm run typecheck`、`npm run build`。

## 1.0 范围

已实现：定题向导（AI / 固定模板双路径）、证据画布（四类节点 + 支持连线 + 缺证据标记）、资料入库与文本抽取、GB/T 7714 引用与重新解析、邀请码协作与 owner/member 权限、双账号实时同步、研究助理 SSE 写回、开题报告 DOCX 导出、评委演示入口。

明确不做：综述长文、答辩要点、PDF 导出、删除资料 / 删除项目入口、扫描件 OCR、社区动态、私信、积分计费、多 Agent 自主调度。

## 验证状态（诚实说明）

- 已联调：越权与功能矩阵 21/21、演示登录 / 登出真实表单 12/12、上传通路 8/8、导出成员 200 / 非成员 404；性能 P1 前后实测见 `docs/technical-plan.md` §11。
- 未联调：画布 UI 的端到端点击验收（上传 → 节点出现、演示登录 → 看到演示项目）待前端 C 主题合并后补；M6-A 向导与 M8-C 演示硬化同样未做端到端点击验收。
- Supabase Region 为 ap-northeast-2（首尔），不迁区；性能改动已冻结。

## 仓库结构

```
app/            路由与 Server Actions（(auth)/、app/、api/）
components/     UI 组件（workspace/ 为画布与研究助理）
lib/            canvas / export / flow / auth 等纯逻辑
supabase/       schema.sql 与编号迁移
docs/           技术方案与落地手册、前端交接、截图
demo/           三分钟双账号演示剧本与演示 PDF
submission-assets/  作品帖配图与导出样例
site/           静态产品介绍页（Qoder Sites 发布源，dist/ 为产物，不入库）
```

## 部署说明

应用本体是 Next.js 服务端渲染应用（Server Actions、SSE 路由、`proxy.ts` 会话中间件），需要支持 Node 运行时的托管平台 + 一个 Supabase 项目；纯静态托管平台跑不起来。

`site/` 是独立的静态产品介绍页，已发布到 Qoder Sites（私有访问），与应用本体互不依赖。

## 许可

暂未附加开源许可证。参考项目 Co-Lab 仅作实现思路参考，视觉、品牌与文案均为自研。