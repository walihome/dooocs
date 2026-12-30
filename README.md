# dooocs // 程序员末日时钟 (Programmer Doomsday Clock)

基于 **阿里云杭州 OSS（纯静态托管）** + **阿里云杭州 Supabase（Postgres 真实 IP 防刷原子 RPC + Realtime 在线人数与实时日志 + Edge Function 国内城市定位）** 构建的极简黑色幽默互动站。

## 核心模块

1. **全网众筹「程序员末日倒计时」**：精确到 `0.1` 秒，由全网访客点选 🔴 **加速 (-1 天)** 或 🟢 **续命 (+1 天)** 动态拔河决定。
2. **地域双榜 Top 3**：通过杭州 Supabase Edge Function (`dooocs-geo`) 自动读取访客真实 IP 识别城市，实时统计 **😱 最焦虑城市 Top 3** 与 **🛡️ 最淡定城市 Top 3**。
3. **一线工位 · 实时动态 (`Live From the Trenches`)**：顶栏通过 **Supabase Realtime Presence** 显示实时在线人数；下方提供 8 条工位现状打卡按钮，点选即全网飘屏 + 滚入实时终端日志。
4. **隐藏彩蛋 `🔌 物理拔掉 AI 机房电源`**：触发故障闪烁与 `ERROR 403` 报错终端，并统计全球累计拔电失败人次。
5. **中 / 英地道双语切换**：中文适配国内技术圈梗，英文按英美程序员原生语感本地化。

---

## 本地开发与构建

```bash
npm run dev        # 本地开发预览
npm test           # 运行测试
npm run check      # 代码格式、类型与规范检查
npm run build:oss  # 生成用于阿里云 OSS 的纯静态包 dist/
```

---

## 部署说明（阿里云 OSS + 杭州 Supabase）

1. **数据库初始化**：在阿里云杭州 Supabase SQL Editor 中运行 `supabase/schema.sql`（所有表与函数均使用 `dooocs_` 前缀隔离，并在数据库层通过 `x-real-ip` 实现每人每天 10 票与频率防刷校验）。
2. **自动部署到阿里云 OSS**：推送到 `main` 分支会自动触发 `.github/workflows/deploy-aliyun-oss.yml`，构建 `dist/` 并上传至杭州 OSS Bucket `dooocs`（需在仓库 Secrets 配置 `ACCESS_KEY_ID` 与 `ACCESS_KEY_SECRET`）。
