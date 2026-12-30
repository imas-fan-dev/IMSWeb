# 星屑消消乐 · IDOL MATCH

IMSWeb 的独立互动小游戏页面，地址为 `/games/idol-match`。页面使用 standalone 布局，
只负责外壳与无障碍入口；完整的游戏画面、路由、音效和存档都在同源 iframe 中。

## 职责

- [index.tsx](index.tsx)：页面 `<iframe>` 外壳、返回主站链接与页面 metadata。
- [game-document.html](game-document.html)：独立游戏最初加载的 HTML 文档。`?raw` 导入后，
  在 `<head>` 中注入 `<base href="/games/idol-match/">` 和嵌入式标记，再作为 `srcdoc` 加载；
  这样游戏内部的相对资源和 `#play/12` 形式的路由都以当前站点的 `/games/idol-match/` 为根。
- [public/games/idol-match/](../../../../public/games/idol-match/)：游戏的 CSS、ES modules、
  16 张角色 WebP、Geist 字体和图标。静态资源不走 React 构建的模块图，按文件原样发布；
  修改游戏后，要同步这里的文件与 `game-document.html`。

## 行为与边界

- 游戏自身提供 36 关、6 章、16 位伙伴、提示、暂停、主题切换与本地进度存档；只使用同源
  相对 URL，不访问 IMSWeb 的 API，也不读写 IMSWeb 的登录 Cookie 或其它站点存储。
- 存档键为 `idol-match-save-v1`，仅存于当前浏览器；iframe 内不注册 Service Worker，
  避免与主站的根作用域缓存冲突。
- 页面仅在 Web target 注册；App target 不显示页脚入口。
- 资产来源、修改状态与文件 SHA-256 记录在
  [资产来源记录](../../../../../../docs/governance/assets.md#星光消消乐)。
