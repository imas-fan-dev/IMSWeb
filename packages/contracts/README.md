# @imsweb/contracts

> 文档类型：架构
> 状态：Active
> 权威来源：`packages/contracts/src/`、`package.json` exports 和 contracts build

本 workspace 的 scope 规则见同目录 `.rules`；`AGENTS.md` 与 `CLAUDE.md` 均为其软链接。
跨端线格式契约的唯一事实源：zod schema 定义 API↔Web 传输面，静态类型由
`z.infer` 派生，两端通过 `workspace:*` 消费同一个运行时对象。

## 布局约定（flat-first）

与 `apps/api/src/domains` 的原则一致：**单文件业务保持平铺，多文件的大业务
升级为文件夹**。

```text
src/
  z.ts                   # zod 封装子路径：消费端唯一的 z 来源
  paths.ts               # API 与公开 delivery URL 前缀及路径拼接器
  index.ts               # 根导出：按业务命名空间聚合（非扁平 re-export）
  wiki.ts                # 单文件域：平铺（含偶像媒体目录管理）
  idol-profiles.ts       # 偶像个人介绍（/idols）页面、字段、素材枚举与详情/列表契约
  idol-profiles-runtime.ts # 偶像个人介绍纯常量与类型（zod-free）
  catalog.ts             # 统一人物／组合企划档案与 Wiki 绑定管理
  namecards.ts           # 名片公开/投稿/管理员队列
  admin.ts               # 后台会话与管理员账号
  about.ts / producer-map.ts / homepage-links.ts / site-packages.ts / media.ts
  policy.ts              # 网站政策条款（公开读取／后台编辑／注册页指定）
  information.ts / news.ts / chronicle.ts / events.ts / live.ts / system.ts
  platform/              # 多文件大业务：文件夹分级
    index.ts             # 会话/资料/OAuth 发现/注册验证
    admin.ts             # 超管 OAuth 提供方配置
    admin-email.ts       # 超管 SMTP 邮件服务配置
    admin-users.ts       # 超管平台用户帐号检索与处置
  runtime-primitives.ts  # 不依赖 zod 的内部字符串原子
  fudaba/
    index.ts             # 交换站核心（原子 + 公开/业主线契约）
    runtime.ts           # 不依赖 zod 的地图样式 URL 断言
    wall.ts              # 世界坐标墙面、区域/列表分页和布局写入契约
    map-delivery.ts      # 地图源读写与响应契约
    card-claims.ts       # 认领信封/认领/审核
    location-review.ts   # 位置审核
    office-review.ts     # 事务所整体审核、后台编辑和账号投影
```

多源汇聚域（如 `information`、`news`、`chronicle` 同时承接公开与管理员
线契约）按 “公开在前、管理在后” 排列；管理员 schema 以 `admin` 前缀
区分（`adminRecommendationSchema` vs `recommendationSchema`）。

- 子路径与目录一一对应：`@imsweb/contracts/fudaba`、
  `@imsweb/contracts/fudaba/card-claims`、`@imsweb/contracts/fudaba/location-review`。
- `@imsweb/contracts/catalog` 定义角色档案管理与公开生日投影契约；公开名片和 Wiki 继续使用原有契约。
- 当平铺域获得第二个文件时，提升为文件夹（`platform.ts` →
  `platform/index.ts` + `platform/admin.ts`），并在 `package.json` 的
  `exports` 中补充对应子路径。
- 跨模块共享的原子 schema 只从其所属核心模块导出（如 `fudaba/index.ts`），
  兄弟模块内部原子不导出，避免 Web 端 barrel 星导出撞名。

墙面布局契约从 `@imsweb/contracts/fudaba/wall` 导入。

## 验证

从仓库根目录运行 `pnpm --filter @imsweb/contracts run build`。跨 workspace 的
`pnpm run check:rules` 还会检查 forbidden directories、zod import、API domain
依赖方向、Web 测试位置和共享 URL 前缀；新增 schema、子路径或 namespace 时必须同时更新
`package.json`、`src/index.ts` 和对应 endpoint/API response tests。

## URL 前缀与路径（`@imsweb/contracts/paths`）

API 与公开 delivery 的前缀只有一个事实源：`@imsweb/contracts/paths`。它导出
`API_PATH_PREFIX`、`ADMIN_API_PATH_PREFIX`、`PLATFORM_API_PATH_PREFIX`、
`EXCHANGE_PATH_PREFIX`、`WIKI_PATH_PREFIX` 等前缀常量，以及 `apiPath()`、
`adminApiPath()`、`platformAuthPath()`、`exchangePath()`、`wikiPath()`、
`siteContentPath()` 等拼接器。API 路由注册、middleware 路径分类、cookie scope、
公开资源路由与 Web endpoints 都必须使用这些 builder，只在调用处保留业务
suffix 和动态参数；修改前缀时只改本文件即可同步两端。

```ts
import { exchangePath } from "@imsweb/contracts/paths"

exchangePath(`/me/cards/${cardId}`)
// /api/community/exchange/me/cards/<id>
```

## zod 封装（`@imsweb/contracts/z`）

zod 依赖由本包单点声明与封装；apps 不得直接依赖 zod，统一
`import { z } from "@imsweb/contracts/z"`，版本升级只在本包进行。

## 根导出（`@imsweb/contracts`）

根 `index.ts` 不做扁平 re-export（跨域原子名必撞），而是按业务聚合
命名空间，供工具链与符合性测试一站式引用：

```ts
import { fudaba, fudabaCardClaims } from "@imsweb/contracts"
fudaba.fudabaOwnerCardListSchema.parse(body)
```

- 命名规则：命名空间 = 子路径的 camelCase（`fudaba/card-claims` ↔
  `fudabaCardClaims`）；新增模块时两处同步。
- 业务代码（Web endpoints、API response）仍用子路径导入，保持按需
  加载与明确依赖面；根导出不是业务消费路径。

## Public entrypoints

`entrypoints.json` is the machine-readable inventory for every public package
subpath. The root namespace column is for tools and conformance tests; business
code imports the narrow public module. The `exports` map in `package.json` is
generated from this inventory: a new module updates `src/`, this file, the root
namespace, and this README, then runs the generator (or `build`, which checks
the committed map).

| Public module | Root namespace | Runtime class |
| --- | --- | --- |
| `@imsweb/contracts` | - | schema |
| `@imsweb/contracts/wiki` | `wiki` | schema |
| `@imsweb/contracts/idol-profiles` | `idolProfiles` | schema |
| `@imsweb/contracts/idol-profiles/runtime` | `idolProfilesRuntime` | zod-free |
| `@imsweb/contracts/platform` | `platform` | schema |
| `@imsweb/contracts/namecards` | `namecards` | schema |
| `@imsweb/contracts/namecards/runtime` | `namecardsRuntime` | zod-free |
| `@imsweb/contracts/fudaba` | `fudaba` | schema |
| `@imsweb/contracts/fudaba/guest-submissions` | `fudabaGuestSubmissions` | schema |
| `@imsweb/contracts/fudaba/map-delivery` | `fudabaMapDelivery` | schema |
| `@imsweb/contracts/fudaba/runtime` | `fudabaRuntime` | zod-free |
| `@imsweb/contracts/fudaba/card-claims` | `fudabaCardClaims` | schema |
| `@imsweb/contracts/fudaba/admin-characters` | `fudabaAdminCharacters` | schema |
| `@imsweb/contracts/fudaba/admin-units` | `fudabaAdminUnits` | schema |
| `@imsweb/contracts/fudaba/characters` | `fudabaCharacters` | schema |
| `@imsweb/contracts/fudaba/location-review` | `fudabaLocationReview` | schema |
| `@imsweb/contracts/fudaba/office-review` | `fudabaOfficeReview` | schema |
| `@imsweb/contracts/platform/admin` | `platformAdmin` | schema |
| `@imsweb/contracts/platform/admin-email` | `platformAdminEmail` | schema |
| `@imsweb/contracts/platform/admin-users` | `platformAdminUsers` | schema |
| `@imsweb/contracts/platform/admin-station-messages` | `platformAdminStationMessages` | schema |
| `@imsweb/contracts/platform/admin-station-messages/runtime` | `platformAdminStationMessagesRuntime` | zod-free |
| `@imsweb/contracts/platform/account-security` | `platformAccountSecurity` | schema |
| `@imsweb/contracts/live` | `live` | schema |
| `@imsweb/contracts/events` | `events` | schema |
| `@imsweb/contracts/editorial` | `editorial` | schema |
| `@imsweb/contracts/news` | `news` | schema |
| `@imsweb/contracts/information` | `information` | schema |
| `@imsweb/contracts/chronicle` | `chronicle` | schema |
| `@imsweb/contracts/about` | `about` | schema |
| `@imsweb/contracts/policy` | `policy` | schema |
| `@imsweb/contracts/producer-map` | `producerMap` | schema |
| `@imsweb/contracts/homepage-links` | `homepageLinks` | schema |
| `@imsweb/contracts/app-releases` | `appReleases` | schema |
| `@imsweb/contracts/site-packages` | `sitePackages` | schema |
| `@imsweb/contracts/media` | `media` | schema |
| `@imsweb/contracts/system` | `system` | schema |
| `@imsweb/contracts/admin` | `admin` | schema |
| `@imsweb/contracts/z` | - | z-adapter |
| `@imsweb/contracts/common` | `common` | schema |
| `@imsweb/contracts/paths` | `paths` | zod-free |

## 公共响应结构（`@imsweb/contracts/common`)

跨域公共部分统一抽离到 `common.ts`：`successFlagSchema` / `successEnvelope`
组合成功信封，`cursorPageInfoSchema` / `snapshotPageInfoSchema` /
`numberedPageInfoSchema` 组合三类分页页信息。业务模块通过组合（extend /
引用 / 链式 `superRefine`）复用，不在各域内联重复定义。

## 类型放置

线类型（`z.infer` 别名及其索引派生，如 `AdminSession`、`IdolMediaAgency`）与
schema 同文件放置，包是类型与运行时校验的同一事实源；Web 端仅保留
UI 语义别名（如 `HomeInformationCard = InformationCard`）、请求/输入类型与
`File`/`FormData` 形状。

## 消费规则

- **Web**：endpoint 模块通过窄子路径导入 request type 以及 success、HTTP-error、
  business-error schema，并交给 `parsed(...)` 校验。runtime schema（CJS/ESM 双发布）只做
  named re-export；禁止 runtime `export *`。UI 输入校验、`File`/`FormData` 和 UI 语义类型留在 Web。
- **API**：route request-validation 边界可以通过窄子路径运行 request schema；handler、
  response、domain logic、port、repository、infra 和 runtime composition 只使用
  `import type`。HTTP 测试在读取原始 JSON 后执行 shared response schema，并断言 parse 结果
  与原始 body 深度一致。
- Runtime-neutral API 消费者只导入 `entrypoints.json` 标记为 `zod-free` 的子路径。
- 新增/修改契约必须同时通过双端 typecheck 与上述符合性测试；
  `scripts/check-workspace-boundaries.mjs` 限制本包依赖仅为 Zod。

## 构建

双发布：`dist/cjs`（CommonJS）与 `dist/esm`（ESM）各带自己的 `.d.ts`，两个目录内的
`package.json` 标记实际模块格式；每个子路径在 `exports` 中用 `import`/`require` 条件分别
指向两棵树，并各自携带 `types`。`entrypoints.json` 的 `build` 字段拥有构建布局，
`scripts/derive-exports.mjs` 从 inventory 生成 exports（`build` 第一步执行 `--check`，
手改 exports 或漏跑生成器会直接失败）。

`build-if-sources.mjs` 守卫 `prepare`（Docker manifest 层安装时源码缺失则跳过）。
`pnpm --filter @imsweb/contracts run build` 在双树构建后检查 entrypoint inventory、两类
导出目标、root namespace、README、两套构建产物、`dist/*/package.json` 格式标记，以及
CJS `require` / ESM `import` 两种 fresh-process loader probe。

`@imsweb/contracts/community-content` exports community landing content, revisioned admin snapshots and updates, image upload responses, and HTTP errors. The root namespace is `communityContent`.

`@imsweb/contracts/koma` 定义四格漫画的公开叠加目录、后台译文与新增四格的读写、上传资料和错误响应，以及静态页面目录 `data/<企划>.json` 的结构。根命名空间为 `koma`。

- `@imsweb/contracts/fudaba/messages`: V2 mixed wall, torn-paper messages, author and moderation request/response contracts.
