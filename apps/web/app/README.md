# 前端业务索引

本索引按产品板块、业务能力和页面职责定位 Web/App 实现，保留现有
[pages](pages/)、[components](components/) 与 [lib](lib/) 的物理结构。
开发命令见 [Web workspace](../README.md)，目录与依赖约束见
[Web 规则](../.rules)。

[routes.ts](routes.ts) 是路由组合的权威入口，消费
[route-metadata.ts](route-metadata.ts) 的页面描述数据并选择构建目标与布局。
本索引不复制完整 URL、权限清单或接口协议；页面是否注册、如何嵌套，应回到这些实现核对。

## 公开内容

表中的“请求归属”用于定位请求实现。页面统一从 [API facade](lib/api/index.ts)
（`~/lib/api`）调用能力，不直接导入 endpoints 内部；JSON wire 来源为
[@imsweb/contracts](../../../packages/contracts/README.md)。

| 业务用途              | 页面入口与主要协作                                                                                          | 请求归属                                                                                                                                                    | 代表测试定位                                                                                   |
| --------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 首页聚合与入口编排    | [home](pages/home/)、[homepage 组件](components/homepage/)                                                  | [home](lib/api/endpoints/home.ts)、[homepage-links](lib/api/endpoints/homepage-links.ts)、[editorial](lib/api/endpoints/editorial.ts)                       | [home 单元测试](../tests/unit/pages/home/)                                                     |
| 关于页                | [about](pages/about/)                                                                                       | [about](lib/api/endpoints/about.ts)                                                                                                                         | [about 单元测试](../tests/unit/pages/about/)                                                   |
| 文章、活动与推荐      | [events](pages/events/)、[recommendations](pages/recommendations/)、[editorial 组件](components/editorial/) | [events](lib/api/endpoints/events.ts)、[recommendations](lib/api/endpoints/recommendations.ts)、[editorial](lib/api/endpoints/editorial.ts)                 | [events](../tests/unit/pages/events/)、[recommendations](../tests/unit/pages/recommendations/) |
| 资讯兼容内容          | [information](pages/information/)                                                                           | [home](lib/api/endpoints/home.ts)、[editorial](lib/api/endpoints/editorial.ts)                                                                              | [information 单元测试](../tests/unit/pages/information/)                                       |
| 演出与纪年            | [live](pages/live/)、[chronicle](pages/chronicle/)                                                          | [live](lib/api/endpoints/live.ts)、[editorial](lib/api/endpoints/editorial.ts)                                                                              | [live](../tests/unit/pages/live/)、[chronicle](../tests/unit/pages/chronicle/)                 |
| 制作人分布            | [producer-map](pages/producer-map/)、[配套组件](components/producer-map/)                                   | [producer-map](lib/api/endpoints/producer-map.ts)                                                                                                           | [producer-map 单元测试](../tests/unit/pages/producer-map/)                                     |
| 作品资料              | [works](pages/works/)                                                                                       | 静态本地内容                                                                                                                                                | [works 单元测试](../tests/unit/pages/works/)                                                   |
| Tier List 制作        | [tier-list](pages/tier-list/)                                                                               | 本地模型、存储、导入与 PNG 导出，无远端 API                                                                                                                 | [tier-list 单元测试](../tests/unit/pages/tier-list/)                                           |
| 角色应援色双向查询    | [idol-colors](pages/idol-colors/)、[色彩模型](lib/idol-color-model.ts)                                      | [角色档案生日投影](lib/api/endpoints/catalog.ts)                                                                                                            | [idol-colors 单元测试](../tests/unit/pages/idol-colors/)                                       |
| 站点包与 App 资料聚合 | [sites](pages/sites/)、[apps](pages/apps/)                                                                  | 站点包为 [site-packages](lib/api/endpoints/site-packages.ts)；App 资料组合本地核心入口与 [homepage-links](lib/api/endpoints/homepage-links.ts) 动态导航配置 | [sites](../tests/unit/pages/sites/)、[apps](../tests/unit/pages/apps/)                         |
| 官方 App 下载         | [app](pages/app/)                                                                                           | [app-releases](lib/api/endpoints/app-releases.ts) 查询 GitHub 正式发布                                                                                      | [app](../tests/unit/pages/app/)                                                                |

当前纪年页面使用 `editorial` 请求实现；不能根据同名旧请求模块推断页面依赖。
制作人分布与下方社区交换地图是不同业务。

首页生日由[生日请求状态](pages/home/hooks/use-home-birthdays.tsx) 统一加载
[角色档案生日投影](lib/api/endpoints/catalog.ts)，供日历和当天提示共用；不读取本地生日 JSON。
数据筛选、同身份档案选择和计数归 API；日历保留原有月份、年份、今日导航和样式。
生日接口同时返回可公开访问的剧情目标；今日提示和日历名单仅为有目标的角色提供站内跳转。

## 社区与平台帐号

| 业务用途               | 页面入口与主要协作                                                                                                                 | 请求归属                                                                                                                                                            | 代表测试定位                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 社区内容与公开名片     | [社区首页](pages/community/index.tsx)、[名片墙](pages/community/community-cards-page.tsx)、[community 组件](components/community/) | [community-content](lib/api/endpoints/community-content.ts)、[community](lib/api/endpoints/community.ts)、[角色目录](lib/api/endpoints/fudaba/character-catalog.ts) | [community 单元测试](../tests/unit/pages/community/)                                                                  |
| 名片认领与补充         | [名片预览](components/shared/namecard-preview.tsx)、[认领窗](components/community/namecard-claim-dialog.tsx)                       | [card-claims](lib/api/endpoints/fudaba/card-claims.ts)                                                                                                              | [认领流程](../tests/e2e/namecard-claim-workflow.spec.ts)                                                              |
| 交换发现、地图与事务所 | [exchange 局部索引](pages/community/exchange/README.md)                                                                            | [fudaba](lib/api/endpoints/fudaba/)                                                                                                                                 | [exchange 单元测试](../tests/unit/pages/community/exchange/)、[地图流程](../tests/e2e/community-exchange-map.spec.ts) |
| 登录、安全与个人工作区 | [account 局部索引](pages/account/README.md)                                                                                        | [platform](lib/api/endpoints/platform/)、[fudaba](lib/api/endpoints/fudaba/)                                                                                        | [account 单元测试](../tests/unit/pages/account/)、[个人页流程](../tests/e2e/account-personal-pages.spec.ts)           |

公开名片浏览、登录后认领、游客投稿回执与撤回凭据各有边界；个人资料修改与交换写入也分别判断能力。
相邻页面共享展示与会话，不代表共享全部操作权限。

个人与后台名片编辑、认领/补充和名片墙筛选的「担当角色」统一使用
[候选分页 Hook](lib/use-namecard-character-candidates.ts) 和
[虚拟列表](components/community/character-candidate-window.tsx)：后端先搜索和筛选，滚动时继续加载，
已选角色独立于候选页保留。三种入口的外壳、分组显示和选择语义见
[担当角色选择器架构](../../../docs/architecture/namecard-character-picker.md)。

名片墙默认使用「最新发布」；[共享筛选栏](components/community/namecard-filters/namecard-filter-bar.tsx)
顶行只放排序、方向（随机时换成「换个顺序」）和【筛选】开关，搜索与其余筛选一起收在
同一个默认折叠的面板里（桌面与移动端一致），收起不清空条件；移动端的【清空筛选】
在展开面板底部，桌面留在顶行。排序与种子随地址保留，后端先筛选和排序，再分批返回
公开名片。随机模式随页面滚动加载，其他排序保留分页。

名片墙维护进度与前三名贡献由 [wall-insights-panel](pages/community/components/wall-insights-panel.tsx)
展示；[完整贡献榜弹窗](pages/community/components/wall-contributors-dialog.tsx) 独立按页加载，
请求统一归 [community](lib/api/endpoints/community.ts)，回归见
[维护面板测试](../tests/unit/pages/community/wall-insights-panel.test.tsx)。

地图首次使用引导、右键／长按选址和附近地点预览由 [exchange](pages/community/exchange/README.md) 承担；跨页创建意图见 [office-create-intent](lib/maps/office-create-intent.ts)，最终资料编辑与位置确认归 [account](pages/account/README.md)。
创建意图和事务所幂等键共用 [安全随机标识](lib/random-id.ts)，兼容 HTTP 局域网中不提供 `randomUUID` 的浏览器环境。
地图定位失败的原因、避让布局与重试提示由 [exchange 定位反馈](pages/community/exchange/maps/location-failure-notice.tsx) 统一承载；各地图渲染器继续拥有定位请求、标记和镜头。

## Wiki 阅读与后台运营

公开 Wiki 的目录、现代剧情和经典外壳见 [Wiki 局部索引](pages/wiki/README.md)。
请求归属为 [wiki](lib/api/endpoints/wiki/)，测试见
[Wiki 单元测试](../tests/unit/pages/wiki/) 与 [移动阅读流程](../tests/e2e/wiki-mobile.spec.ts)。

后台入口与身份布局按 [routes.ts](routes.ts)、
[AdminLayout](layouts/admin-layout.tsx) 定位。Backoffice 与 Platform 会话分离；
角色边界以布局实现为准。文章预览虽然使用后台 URL，仍挂公开布局，不能把所有后台 URL
都视为由 AdminLayout 承载。公开 Web 的管理工作台快捷入口由
[PublicLayout](layouts/public-layout.tsx) 挂载在顶栏，并由
[AdminReturnShortcut](components/shared/admin-return-shortcut.tsx) 验证 Backoffice 会话。

| 业务用途                         | 页面入口                                                                                                                                                                                            | 请求归属                                                                                                            | 代表测试定位                                                                                                                                                  |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 后台首页、登录与未匹配页         | [首页](pages/admin/index.tsx)、[登录](pages/admin/login/)、[未匹配页](pages/admin/not-found/)                                                                                                       | [admin](lib/api/endpoints/admin.ts)                                                                                 | [登录单元测试](../tests/unit/pages/admin/login/)、[登录流程](../tests/e2e/admin-login.spec.ts)                                                                |
| 文章、推荐与纪年编辑             | [events](pages/admin/events/)、[recommendations](pages/admin/recommendations/)、[chronicle](pages/admin/chronicle/)                                                                                 | [editorial](lib/api/endpoints/editorial.ts)、[admin](lib/api/endpoints/admin.ts)、[live](lib/api/endpoints/live.ts) | [events](../tests/unit/pages/admin/events/)、[recommendations](../tests/unit/pages/admin/recommendations/)、[chronicle](../tests/unit/pages/admin/chronicle/) |
| 资讯兼容跳转                     | [实际路由入口](pages/admin/information/redirect-page.tsx)                                                                                                                                           | 跳转交由目标页面处理                                                                                                | [information 单元测试](../tests/unit/pages/admin/information/)                                                                                                |
| 首页与关于页配置                 | [homepage](pages/admin/homepage/)、[about](pages/admin/about/)                                                                                                                                      | [homepage-links](lib/api/endpoints/homepage-links.ts)、[about](lib/api/endpoints/about.ts)                          | [homepage](../tests/unit/pages/admin/homepage/)、[about](../tests/unit/pages/admin/about/)                                                                    |
| 社区与制作人分布配置             | [community](pages/admin/community/)、[producer-map](pages/admin/producer-map/)                                                                                                                      | [community-content](lib/api/endpoints/community-content.ts)、[producer-map](lib/api/endpoints/producer-map.ts)      | [community](../tests/unit/pages/admin/community/)、[producer-map](../tests/unit/pages/admin/producer-map/)                                                    |
| 名片与交换审核                   | [cards](pages/admin/cards/)、[交换审核](pages/admin/community/exchange/)                                                                                                                            | [admin](lib/api/endpoints/admin.ts)、[fudaba 审核模块](lib/api/endpoints/fudaba/)                                   | [cards](../tests/unit/pages/admin/cards/)、[交换审核](../tests/unit/pages/admin/community/exchange/)                                                          |
| 事务所整体审核与编辑             | [条目与详情](pages/admin/community/exchange/admin-community-exchange-page.tsx)、[共享弹窗](components/community/office-editor-dialog.tsx)、[用户侧表单](pages/account/me/offices/office-editor.tsx) | [office-review](lib/api/endpoints/fudaba/office-review.ts)；账号优先展示，用户管理定位高亮沿用既有权限              | [事务所审核](../tests/unit/pages/admin/community/exchange/)、[平台用户](../tests/unit/pages/admin/platform-users/)                                            |
| Wiki 目录与内容维护              | [企划、栏目与条目索引](pages/admin/idols/README.md)、[剧情与素材索引](pages/admin/stories/README.md)                                                                                                | [wiki](lib/api/endpoints/wiki/)                                                                                     | [idols](../tests/unit/pages/admin/idols/)、[stories](../tests/unit/pages/admin/stories/)                                                                      |
| 四格漫画译文与新增四格           | [koma](pages/admin/koma/)；目录与原图来自独立静态页面，地址由 `VITE_IMS_KOMA_ORIGIN` 指定                                                                                                           | [koma](lib/api/endpoints/koma.ts)                                                                                   | [koma](../tests/unit/pages/admin/koma/)                                                                                                                       |
| 站点包上传、修订、发布与预览凭据 | [site-packages](pages/admin/site-packages/)                                                                                                                                                         | [site-packages](lib/api/endpoints/site-packages.ts)                                                                 | [site-packages 单元测试](../tests/unit/pages/admin/site-packages/)                                                                                            |
| 后台帐号与平台运营               | [accounts](pages/admin/accounts/)、[OAuth](pages/admin/platform-oauth/)、[邮件](pages/admin/platform-email/)、[平台用户](pages/admin/platform-users/)                                               | [admin](lib/api/endpoints/admin.ts)、[platform 管理模块](lib/api/endpoints/platform/)                               | [accounts](../tests/unit/pages/admin/accounts/)、[platform-users](../tests/unit/pages/admin/platform-users/)                                                  |
| 地图源与路由配置                 | [system](pages/admin/system/)                                                                                                                                                                       | [fudaba](lib/api/endpoints/fudaba/)                                                                                 | [system 单元测试](../tests/unit/pages/admin/system/)                                                                                                          |

## App 与共享基础设施

「偶像数据库」按企划、组合、角色提供管理入口；[角色工作区](pages/admin/idols/index.tsx) 完整显示人物的企划档案，
角色列表和完整档案是一体的页面，原角色列表地址直接转入该工作区；组合档案与成员统一从 [组合入口](pages/admin/idols/units.tsx) 维护。原名片目录
只负责自己的业务记录。工作区和临时编辑使用同一个[企划档案编辑器](components/admin/catalog-profiles-dialog.tsx)。
Wiki 实体编辑器通过[资料绑定控件](components/admin/catalog-binding-control.tsx) 选择继承或独立维护。
请求归属为 [catalog endpoints](lib/api/endpoints/catalog.ts)，代表测试见
[工作区测试](../tests/unit/pages/admin/idols/catalog-workspace.test.tsx)、[兼容地址测试](../tests/unit/pages/admin/idols/catalog-characters-page.test.tsx) 与[管理组件测试](../tests/unit/components/admin/catalog-management.test.tsx)。公开页面沿用原有请求与交互。

App 是构建目标，不是统一的 `/app` 路由前缀；多数业务页面与 Web 共用。
[apps](pages/apps/) 是 App 专属资料聚合入口。目标注册逻辑见
[routes.ts](routes.ts)，App 不注册后台和经典 Wiki/剧情。

| 职责                           | 实现入口                                                                                                                                                                                                                                                                                                                                   | 测试定位                                                                                                                                                                                                                                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 根渲染与站点布局               | [root](root.tsx)、[layouts](layouts/)                                                                                                                                                                                                                                                                                                      | [布局测试](../tests/unit/layouts/)                                                                                                                                                                                                                                                                  |
| App 外壳与导航恢复             | [AppLayout](layouts/app-layout.tsx)、[app 组件](components/app/)、[Android 底栏拖动](components/app/use-android-tab-drag.ts)、[app-target](lib/app-target.ts)、[app-navigation-state](lib/app-navigation-state.ts)、[分栏页面栈](lib/app-navigation-stacks.ts)、[原生返回桥](lib/native-back.ts)、[未找到页](pages/app-not-found-page.tsx) | [目标路由](../tests/unit/routes-app-target.test.ts)、[页面栈](../tests/unit/lib/app-navigation-stacks.test.ts)、[导航元数据](../tests/unit/components/app/app-navigation-metadata.test.ts)、[AppLayout](../tests/unit/layouts/app-layout.test.tsx)、[App 导航](../tests/e2e/app-navigation.spec.ts) |
| App 名片交换扫码与离线队列     | [扫码提交](components/community/exchange/scan-exchange-dialog.tsx)、[出示二维码](components/community/exchange/scan-share-dialog.tsx)、[移动扫码桥](lib/scan/mobile-scan.ts)、[离线队列](lib/namecards/scan-exchange-queue.ts)、[交换记录](components/community/exchange/exchange-history-dialog.tsx)                                      | [扫码组件](../tests/unit/components/community/exchange/)、[移动扫码](../tests/unit/lib/scan/)、[离线队列](../tests/unit/lib/namecards/scan-exchange-queue.test.ts)                                                                                                                                  |
| 跨 Web/App 导航                | [navigation 组件](components/navigation/)、[navigation 库](lib/navigation/)                                                                                                                                                                                                                                                                | [lib 单元测试](../tests/unit/lib/)、[App 外壳流程](../tests/e2e/app-shell.spec.ts)                                                                                                                                                                                                                  |
| Platform 会话与 App OAuth 回跳 | [platform 组件](components/platform/)、[platform-client](lib/api/platform-client.ts)、[deep link](lib/platform-oauth-deep-link.ts)                                                                                                                                                                                                         | [account 单元测试](../tests/unit/pages/account/)、[App 帐号流程](../tests/e2e/app-account.spec.ts)                                                                                                                                                                                                  |
| API facade、解析与会话客户端   | [API 目录](lib/api/)、[facade](lib/api/index.ts)、[parsed](lib/api/parsed.ts)                                                                                                                                                                                                                                                              | [API 单元测试](../tests/unit/lib/api/)                                                                                                                                                                                                                                                              |
| 复用 UI 与基础样式             | [业务组件](components/)、[shared](components/shared/)、[ui](components/ui/)、[styles](styles/)、[app.css](app.css)                                                                                                                                                                                                                         | [组件测试](../tests/unit/components/)                                                                                                                                                                                                                                                               |
| 国际化                         | [i18n](i18n/)                                                                                                                                                                                                                                                                                                                              | [i18n 测试](../tests/unit/i18n/)                                                                                                                                                                                                                                                                    |

## 局部入口与同步维护

- [社区交换](pages/community/exchange/README.md)：发现、事务所、地图与个人管理协作。
- [帐号与个人页](pages/account/README.md)：认证、安全和个人工作区。
- [Wiki 阅读](pages/wiki/README.md)：现代阅读、经典外壳与展示模型。
- [Wiki 剧情后台](pages/admin/stories/README.md)：内容工作台、来源与素材。
- [偶像资料库与 Wiki 业务实例](pages/admin/idols/README.md)：共享企划档案、稳定身份及独立内容实例。

移动页面或改变能力归属时，同步更新总索引、所属局部索引与相邻协作链接。
页面私有组件、hooks 和纯模型留在所属页面，共享业务 UI 放 components，跨页非 UI 能力放 lib；
具体约束以 [Web 规则](../.rules) 为准。测试按实现归属维护在
[tests/unit](../tests/unit/)，浏览器流程位于 [tests/e2e](../tests/e2e/)。
索引只维护职责、入口与代表测试，不维护手工数量、日期快照或第二份接口/路由清单。
