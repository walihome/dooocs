# dooocs // 程序员末日时钟 (Programmer Doomsday Clock)

基于 **Cloudflare Workers (Static Assets + Edge Geo-IP API)** + **Supabase (Postgres 原子 RPC + Realtime 在线人数与实时日志)** 构建的极简黑色幽默互动站。

## 核心模块

1. **全网众筹「程序员末日倒计时」**：精确到 `0.1` 秒，由全网访客点选 🔴 **加速 (-1 天)** 或 🟢 **续命 (+1 天)** 动态拔河决定。
2. **地域双榜 Top 3**：自动读取 Cloudflare Workers 边缘节点 `request.cf.city`（无需手动选城市），实时统计 **😱 最焦虑城市 Top 3** 与 **🗿 最嘴硬城市 Top 3**。
3. **一线工位 · 实时动态 (`Live From the Trenches`)**：顶栏通过 **Supabase Realtime Presence** 显示实时在线人数；下方提供 8 条工位现状打卡按钮，点选即全网飘屏 + 滚入实时终端日志。
4. **隐藏彩蛋 `🔌 物理拔掉 AI 机房电源`**：触发故障闪烁与 `ERROR 403` 报错终端，并统计全球累计拔电失败人次。
5. **中 / 英地道双语切换**：中文适配国内技术圈梗（屎山、外卖战袍、需求一天改三次），英文按英美程序员原生语感本地化（`We're Cooked`、`Pure Copium`、`Live From the Trenches`、`Sev-1`、木工与农场隐退梗）。

---

## 本地预览

```bash
cd /Users/logan/.gemini/antigravity/scratch/dooocs-doomsday
npm run dev
```

打开 `http://localhost:5173/` 即可体验。

---

## 接入 Supabase 并上线到 `dooocs`

1. **初始化数据库**：在 Supabase 控制台的 SQL Editor 中运行 `supabase/schema.sql`。
2. **配置环境变量**：将 `SUPABASE_URL`、`SUPABASE_ANON_KEY`、`SUPABASE_SERVICE_ROLE_KEY` 填入 `.dev.vars`；正式部署前在 `cloudflare.config.ts` 中填入公开的 `SUPABASE_URL`、`SUPABASE_ANON_KEY` 与自定义域名 `domains: ["你的dooocs域名"]`。
3. **部署**：
   ```bash
   npx cf auth login
   npx cf deploy --secrets-file .dev.vars
   ```
