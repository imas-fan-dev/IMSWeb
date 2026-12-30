# 星尘消消乐 · IDOL MATCH

IMSWeb 的独立互动小游戏页面，地址为 `/games/idolmatch`。页面使用 standalone 布局，
只负责外壳与无障碍入口；完整的游戏画面、路由、音效和存档都在同源 iframe 中。

## 职责

- [index.tsx](index.tsx)：页面 `<iframe>` 外壳、返回主站链接与页面 metadata。
- [game-document.html](game-document.html)：独立游戏最初加载的 HTML 文档。`?raw` 导入后，
  在 `<head>` 中注入 `<base href="/games/idolmatch/">` 和嵌入式标记，再作为 `srcdoc` 加载；
  这样游戏内部的相对资源和 `#play/12` 形式的路由都以当前站点的 `/games/idolmatch/` 为根。
- [public/games/idolmatch/](../../../../public/games/idolmatch/)：游戏的 CSS、ES modules、
  16 张角色 WebP、Geist 字体和图标。静态资源不走 React 构建的模块图，按文件原样发布；
  修改游戏后，要同步这里的文件与 `game-document.html`。

## 行为与边界

- 游戏自身提供 36 关、6 章、16 位伙伴、提示、暂停、主题切换与本地进度存档。
- **账号登录**：账号卡使用同源 IMSWeb 平台账号接口 `/api/platform/auth/*`（登录 / 会话 /
  刷新 / 退出）。会话由 IMSWeb 的 httpOnly Cookie 管理；游戏不保存密码，也不把 access /
  refresh token 写入 localStorage。`srcdoc` iframe 与父页面同源，因此 `fetch` 的
  `same-origin` 凭证会自动携带登录 Cookie。
- **排行榜**：首页按 36 关历史最高分累计展示前 10 名。通关时同时更新原有本地进度
  `idol-match-save-v1` 和独立的制作人成绩账本 `idol-match-leaderboard-v1`；已登录使用
  IMSWeb `profile.displayName`，未登录使用游客成绩并在退出关卡时填写制作人名。账本与
  榜单只保存在当前浏览器，不是服务器公共榜；IMSWeb 没有游戏积分 / 排行榜 API。
- 注册链接在 IMSWeb 同源站点（含 preview）下指向当前站点的 `/account/register`，本地
  `server.mjs` 独立预览时指向正式交流站。iframe 内不注册 Service Worker，避免与主站
  的根作用域缓存冲突（父页面壳不提供 `server.mjs` 的本地账号代理）。
- 页面仅在 Web target 注册；App target 不显示页脚入口。
- 资产来源、修改状态与文件 SHA-256 记录在
  [资产来源记录](../../../../../../docs/governance/assets.md#星尘消消乐)。
