# 名片交换系统设计

> 文档类型：架构方案与执行计划
> 状态：Decision
> 权威来源：本文件；实现以 `packages/contracts/src/namecards.ts`、`apps/api/src/domains/community/namecards` 为准

名片交换取代现有的单向收藏能力（该能力从未上线，无需迁移数据）。交换只改变「谁的名片在谁的名片册里」，
不改变名片归属，两个方向的数量可以不对等，一方可以一张名片都不提供。

## 1. 术语与基本规则

| 术语 | 定义 |
| --- | --- |
| 名片册 | 某个账号已经交换得到的名片集合。取代原先的收藏夹，是唯一的「我拥有的他人名片」来源 |
| 可用名片 | 整卡 `publication_status='published'`。版本审核状态不影响整卡的可交换性 |
| 提供方 | 本轮交换中把自己名片交给对方的人 |
| 目标方 | 本轮交换中被取走名片的人 |
| 跳过 | 因为重复或状态变化而不写入名片册，但本轮交换仍算成功 |

固定规则：

1. 交换模式 `none`（不可交换）只阻止他人**主动向这张名片发起**交换；持有者仍可以把这张名片用于交换。
2. 名片可见性（`visible`）只影响名片墙与个人主页的展示，不影响持有者主动分享。
3. `auto`（自动确认）的名片在交换流程中不产生任何通知。
4. `manual`（手动确认）的名片被他人申请交换时，持有者收到通知并决定是否同意，申请者随后收到结果通知。
5. 整卡 `locked` 与 `hidden` 的名片不会出现在持有者的「选择用于交换的名片」列表里，因此不能作为提供方。

11. 团体名片（`is_group_card=true`）的交换模式固定为 `auto`：数据库 CHECK、服务端与编辑器三处同时约束，
    勾选或取消该标记本身要经过版本复审。
6. 整卡 `locked` 的名片不出现在已交换方的名片册里；整卡 `hidden`（持有者删除）的名片仍然出现在名片册里。
7. 无主名片不参与交换；`withdrawn` 状态不使用，不在设计范围内。
8. 已经在我名片册里的名片不能被再次交换；对方已经拥有的名片不会被我再次送出。命中时后台自动跳过。
9. 名片归属（`owner_account_id`）在交换前后不变。
10. 每张名片都固定拥有一个交换链接，不存在「撤销」；链接的行为由名片状态与交换模式实时决定。

## 2. 五种入口

| 入口 | 链接形态 | 有效期 | 目标卡范围 | 提供卡范围 |
| --- | --- | --- | --- | --- |
| 主动分享 | `/exchange/card/<slug>` | 长期，随名片状态失效 | 该名片 | 访问者的可用名片 |
| 发起申请 | 无链接，针对墙/主页上的名片 | 即时 | 该名片 | 访问者的可用名片 |
| 快速交换 | `/exchange/<uid 或 page_slug>` | 长期，随列表变化 | 该账号的快速交换列表 | 访问者的可用名片 |
| 扫码交换 | 一次性二维码 | 一周或直到交换成功 | 出示方本轮已选名片 | 扫码方本轮已选或现场选择 |
| 单向送礼 | 无链接，针对他人主页 | 即时 | 无 | 访问者选中的已发布名片 |

### 2.1 主动分享

每张名片都有一个长期链接与可下载二维码，链接始终存在，响应随状态变化：

| 名片状态 | 打开链接的结果 |
| --- | --- |
| `published` 且模式为 `auto` / `manual` | 正常进入交换流程 |
| `published` 且模式为 `none` | 「此名片已不接受交换」 |
| `locked` / `hidden` | 「此名片暂不可交换」，不解释原因 |

把名片改成 `none` 之前必须提醒持有者并二次确认，因为这会立刻让已经发出去的链接失效。

**双向要分开看**：`none` 只约束「**别人**对这张名片发起交换」——分享链接失效、
墙与主页不给申请入口；**持有者自己**把这张卡作为「给出卡」参与交换**不受限制**：提交时后端只校验
给出卡的归属（`acceptedGive`），不校验交换模式。所以选卡窗口的候选里 `none` 与 `manual`、`auto`
一样可勾选。

### 2.2 发起申请

在名片墙或个人主页对某张名片发起交换，后续流程与主动分享一致，区别只是不需要链接，
服务端按名片编号定位目标。`none` 的名片不显示申请入口。

### 2.3 快速交换

账号维护一个快速交换名片列表，并生成固定链接（uid 或自定义 slug，不使用 token，因为内容会变化）。

- 只有 `auto` 名片可以进入列表；改成其它交换模式时自动移出。
- 名片变为 `locked` 或 `hidden` 时自动移出。
- 列表内名片被取走的流程与主动分享一致。
- 任何需要「选择名片参与交换」的场合，都会自动勾选该账号快速交换列表中的名片。
- 选卡界面里出现的是**候选**，不是清单：`GET` / `PUT /api/community/exchange/me/quick` 的 `cards` 是该账号
  **全部** `published` 名片（含 `manual` / `none`），只有 `selected: true` 才表示它在快速交换清单里。
  所以 `selected: false` 的候选要渲染成不可勾选；想分享某张 `manual` / `none` 卡，得先把它改成 `auto`。
- 快速交换页的「一次收下」（`POST /api/community/exchange/quick/:handle/commit`）收的是**对方快速清单**里的
  全部名片（`source: 'quick'`）。清单只含 `auto`，所以这类交换必定 `completed`，不会产生待确认、不发通知；
  对方清单为空（包括「对方只有 `manual` / `none` 名片」）时该接口返回 **409「对方当前没有可交换的名片」**，
  而页面 `GET /api/community/exchange/quick/:handle` 仍是 200 + 空清单，前端展示空态即可。

### 2.4 扫码交换

线下面对面：双方各自发起交换并选好本轮名片后，由至少选择了一张名片的一方出示二维码，另一方扫码。

- 扫码方在应用内（专用扫码界面）扫码：选择已完成，确认后直接开始交换。
- 扫码方用其它应用扫码并打开网页：进入 `/exchange/scan/<token>` 落地页，先看到出示方与本次名片，
  再按快速交换的流程现场选卡；已用 / 过期的码只显示状态，不再展示出示方与名片。
- 该模式不发送通知，且无论名片交换模式如何都自动通过。
- 每个二维码仅可使用一次，以交换是否成功为准；因重复被跳过的同样算成功。
- 二维码有效期一周，或直到该轮交换成功为止，两者先到者生效。
- 出示方用 `GET /api/community/exchange/scan/sessions/:token` 轮询：`active` 继续等，`expired` 提示重新生成，
  `committed` 带 `exchangeId` 时收掉二维码并展示本次交换；只有会话创建者本人能读，别人的 token 一律 404。
- 扫码方 / 落地页用 `GET /api/community/exchange/scan/:token`（公开、限流）读状态与预览：
  `active` / `own-card` 给出出示方与本次名片，`committed` / `expired` 两字段为 `null` / 空数组。
- 网络失败时交换记录落本地队列，恢复后重放。

```mermaid
stateDiagram-v2
  [*] --> Selecting: 发起交换
  Selecting --> QRShown: 出示方选好名片
  QRShown --> Committing: 扫码方确认
  Committing --> Completed: 交换成功（含全部跳过）
  Committing --> QueuedLocally: 网络失败
  QueuedLocally --> Committing: 恢复后重放
  QRShown --> Expired: 超过一周或已被使用
```

### 2.5 手动交换的确认、过期与通知

- **何时需要确认**：目标卡里有 `manual`，且入口不是扫码 → 交换落 `pending`（`resolved_at` 为空），
  名片册不产生任何条目；`auto`、快速清单（只含 `auto`）与扫码直接 `completed`。
- **通知**：`pending` 时给目标账号写一条 `card-exchange-requested`，正文
  「〈发起方〉 希望交换您的名片 #a、#b、#c 等 N 张，一周内不处理将自动过期。」
  （卡号最多列三个，更多以「等 N 张」收尾）。通知行带 `exchangeId`，接收方在通知里
  【查看详情】即可看到双方名片并就地同意/婉拒，**不需要**去名片册；名片册也**不展示**待确认交换。
- **详情**：`GET /api/community/exchange/exchanges/:id`，只有发起方或目标方能读（其它人 404），
  两侧卡片与分享页同一份投影（含 `pages[].thumbUrl`），并给出 `status` 与 `expiresAt`。
- **过期**：有效期 7 天。读取侧（历史、详情）把超期 `pending` 呈现为 `expired`；
  超期后再裁决会让该行落成 `expired`（同时写 `resolved_at`）并回 409，对方需要重新发起。
  落成 `expired` 的同一事务里给发起方写一条 `card-exchange-expired` 通知
  「〈目标方〉 未及时处理您的交换申请，本次名片交换自动关闭。」（带 `exchangeId`）。
- **重复发起**：同一发起方、同一目标方、仍在一周内的 `pending` 只保留一笔。
  两次发起两侧卡号**完全相同**才是同一次申请——再次提交拿回同一笔（幂等），不再发通知；
  任一侧卡号有变化就用新的内容**原地覆盖**：交换 id 不变，换掉两侧卡号与 `skipped`，
  `created_at` 刷新（有效期随之重置 7 天），`resolved_at` 保持空；目标方那条请求通知
  复用同一行（改正文与卡号、`read_at` 置空、时间刷新），不会新增第二封。

### 2.6 单向送礼

他人主页（头像下方【发送名片】）可以把**自己的**名片直接放进对方的名片册，对方无需确认。

- 端点：`POST /api/community/exchange/users/:accountId/gift`，请求体
  `{ clientExchangeId, cardNumbers }`（1–20 张）；响应与其它入口同为 `NamecardExchangeResult`。
- 源记录：`source: 'gift'`，`status: 'completed'`，`target_card_numbers` 为空；
  只有给出方名片进入对方名片册，发送方名片册**不新增**条目。
- 可送范围：本人的全部 `published` 名片，包含交换模式 `none` 的卡（给出方不受模式限制）。
- 已拥有即跳过：对方名片册里已有某张时该张进 `skipped`（`owned-by-target`），其余照常入册，整次仍成功。
- 静默：不发任何通知；对方可以在自己的交换记录里看到 `incoming` 的 `completed` 记录。
- 目标账号不存在或已停用 → 404「找不到这位制作人」；送给自己 → 400「不能给自己送名片」。

## 3. 数据模型

新增迁移（时间戳按提交日生成），全部位于 `apps/api/migrations/postgresql`。

### 3.1 `namecard_exchanges`

一次交换的事实记录，也是幂等与离线的锚点。

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `id` | uuid PK | |
| `client_exchange_id` | text UNIQUE | 客户端生成的幂等键，离线重放返回同一条记录 |
| `source` | text | `card-share` / `card-request` / `quick` / `scan` / `gift` |
| `status` | text | `pending` / `completed` / `declined` / `expired` |
| `initiator_account_id` | text | 发起方（访问者 / 扫码方） |
| `target_account_id` | text | 目标方（链接持有者 / 出示方） |
| `target_card_numbers` | bigint[] | 本轮取走的名片编号（快照） |
| `initiator_card_numbers` | bigint[] | 本轮给出的名片编号（快照） |
| `skipped` | jsonb | 被跳过的名片与原因，供前端解释 |
| `created_at` / `resolved_at` | timestamptz | |

约束：`initiator_account_id <> target_account_id`。全部被跳过时两个数组都可以为空。

### 3.2 `namecard_collection_entries`

名片册。取代 `fudaba_card_favorites`。没有删除操作，只有「默认不展示」开关。

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `id` | uuid PK | |
| `collector_account_id` | text | 名片册归属账号 |
| `card_number` | bigint | 名片编号，卡片被物理删除后仍然可读 |
| `card_id` | text NULL | `ON DELETE SET NULL`，卡片还在时用于联表读最新内容 |
| `exchange_id` | uuid | 来自哪次交换 |
| `obtained_at` | timestamptz | |
| `hidden_at` | timestamptz NULL | 持有者手动选择「默认不展示」的时间 |
| `snapshot` | jsonb | 交换时的渲染快照，卡片不存在时兜底；含排序键（`sortNameKey` / `sortNameBucket`）与担当角色 id（`favoriteCharacterIds`），删除卡也要能排序与筛选 |

唯一键 `(collector_account_id, card_number)`。索引 `(collector_account_id, obtained_at DESC)`。
`hidden_at` 只影响列表展示，不影响「已拥有」的判定。

### 3.3 `namecard_exchange_links`

每张名片一条，卡片创建时写入，历史卡片在迁移里回填。

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `card_id` | text PK | `ON DELETE CASCADE` |
| `slug` | text UNIQUE | 12 位随机串，生成后不再变化 |
| `created_at` | timestamptz | |

链接是否可用由名片状态实时计算，不写入本表。

### 3.4 `namecard_quick_exchange_cards`

快速交换列表。

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `account_id` | text | |
| `card_id` | text | |
| `added_at` | timestamptz | |

主键 `(account_id, card_id)`。写入时校验 `published` + `auto`；读取时再次过滤，避免状态迁移期间漏网。

### 3.5 `namecard_scan_sessions`

扫码二维码。

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `id` | uuid PK | |
| `token_hash` | text UNIQUE | 明文只在生成时返回，库存 sha256 |
| `account_id` | text | 出示方 |
| `card_numbers` | bigint[] | 出示方本轮选择，至少一张 |
| `created_at` / `expires_at` | timestamptz | 生成时 `+7 天` |
| `consumed_at` / `consumed_by_exchange_id` | | 一次性消费 |

### 3.6 通知

在 `NAMECARD_NOTIFICATION_KINDS` 增加：

- `card-exchange-requested`：目标名片为 `manual`，通知持有者有待确认的交换。
- `card-exchange-accepted`：持有者同意后通知申请者。
- `card-exchange-declined`：持有者拒绝后通知申请者。

`auto` 与扫码模式不产生任何通知。

### 3.7 `namecard_profile_layouts`（属主清单布局）

属主「我的名片」的分组与排序。一行 JSONB，不参与交换：

```sql
CREATE TABLE public.namecard_profile_layouts (
    owner_account_id TEXT PRIMARY KEY
        REFERENCES public.platform_accounts(id) ON DELETE CASCADE,
    layout JSONB NOT NULL,   -- {"groups":[{"id","title","cardNumbers":[]}],"defaultCardNumbers":[]}
    updated_at TIMESTAMPTZ NOT NULL
);
```

- 卡片以 `card_number` 引用（行生命周期内稳定），**不建外键**：读取侧归一时丢弃已删除/已隐藏的
  编号，并把「保存之后新建」的卡按自然顺序补进默认分组最前。
- 默认分组（无标题、永远第一）只体现在 `defaultCardNumbers` 里，不落库为组；空分组在保存时删除。
- 分组数 ≤ 20、标题 1–40 字（去首尾空白）。
- 归属是**展示**而不是交换：改它不动卡片可交换性，也不进审核。
- 公开主页（`GET /api/community/users/<handle>/cards`）按同一份布局返回顺序，并附 `groups`
  （只含仍有公开卡片的组）；没有布局时回到「按名片编号倒序」。

## 4. 交换执行

服务端在单个事务内完成，入参统一为
`{ clientExchangeId, source, actor, target, targetCardNumbers[], giveCardNumbers[] }`。

1. **幂等**：按 `client_exchange_id` 查已有记录，命中直接返回。
2. **解析目标卡集合**：单卡入口是那一张；快速交换是目标账号当前列表；扫码是会话中的 `card_numbers`。
3. **过滤目标卡**：必须属于目标账号、`published`、未 `locked`；除扫码外还要求 `exchange_mode <> 'none'`。
4. **过滤给出卡**：必须属于发起方、`published`、未 `locked`。
5. **跳过**：目标卡已在发起方名片册、给出卡已在目标方名片册，都记入 `skipped` 且不写入。
6. **判定确认**：除扫码外，目标卡中存在 `manual` → `pending`；其余 → `completed`。
7. **写入**：`completed` 时双向插入名片册条目；`pending` 时只写通知，等待目标方接受。
   已有一笔有效 `pending` 时先比较两侧卡号：完全相同则直接返回旧行；不同则原地覆盖该行
   （`SELECT ... FOR UPDATE` 与裁决互斥），并刷新它的请求通知。
8. **扫码语义**：无论模式一律 `completed` 且不发通知；全部被跳过也返回成功，并消费二维码。

确认与拒绝：`POST /exchanges/:id/accept` 把 `pending` 转 `completed` 并写入双向条目；
`decline` 转 `declined`；超时转 `expired`。三种结果都通知申请者。

## 5. 名片册读取

列表是**服务端**参数化的（PRD §7.1，契约见 `namecardCollectionQuerySchema`）：

```sql
-- 收到的条目（卡片行被后台判删 / 物理删除的条目整条不出现）
SELECT entry.*, card.*  -- 实时列别名 live_*
FROM namecard_collection_entries entry
LEFT JOIN fudaba_cards card
       ON card.id = entry.card_id AND card.deleted_at IS NULL
WHERE entry.collector_account_id = ?
  AND entry.hidden_at IS NULL           -- 除非 includeHidden
  AND card.id IS NOT NULL               -- 判删与物理删除都不再进册
  AND card.owner_account_id = ?         -- 可选：owner 筛选（只看该卡主）
  AND card.publication_status <> 'locked'
UNION ALL
-- 自己的名片（includeOwn）：`obtained_at := created_at`、`hidden_at := NULL`、`own := true`
SELECT card.*, ... FROM fudaba_cards card
WHERE card.owner_account_id = ? AND card.deleted_at IS NULL
  AND card.publication_status = 'published'
  AND NOT EXISTS (SELECT 1 FROM namecard_collection_entries held
                   WHERE held.collector_account_id = card.owner_account_id
                     AND held.card_number = card.card_number)
```

- `includeHidden` 决定是否排除 `hidden_at`；`locked` 仍被过滤，解锁后条目自动重新出现。
- **删除卡的条目不再出现**：后台判决删除（`deleted_at`）或物理删除（`card_id` 置空）后，
  列表与 `total` 同步排除，不再参与排序或筛选；条目与快照仍留在库里，恢复卡片行后会重新出现。
- `owner` 只保留卡主为该平台账号的条目；`includeOwn` 与「卡主不是自己」的 `owner` 同用时，
  「我的名片」不参与。`owner` 与 `q` / 企划 / 角色 / 团体筛选可以叠加。
- `includeOwn` 只并 `published`（整卡 `hidden` 不并）；自己的名片没有交换时间，按名片创建时间参与排序。
  同名卡已经在册时只保留条目那一份，`total` 不重复计。
- `hidden`（持有者删卡）保留展示，界面标记为已隐藏，**并照旧拿到最新投影与图**。
- 原卡**可读**（行在、未被 `deleted_at` 判删、状态为 `published` 或 `hidden`）时给实时投影；卡片行
  被删除的条目根本不会出现，`card === null` 只剩「行在但当前状态不入册」（如 `approving`）这一种情形，
  此时才用 `snapshot` 渲染。
- 排序（在合并后的集合上统一执行，`dir` 缺省：`exchange` / `date` 倒序，其余正序）：
  - `exchange`：`obtained_at`；
  - `name`：空名称固定垫底；其余按 `sort_name_bucket`（0 英文 / 1 假名罗马音 / 2 拼音 /
    3 数字/特殊符号/空值）标记层级，再按 `sort_name_key`、`obtained_at` 比较。桶 3 的键前缀
    为 `0` 数字、`1` 特殊符号、`2` 空值；只有名称以特殊符号开头才垫底，中间符号不改变分层。
    名称末尾的 P 后缀不参与比较，不限文字类型（Rin / RinP / Rin P、林 / 林P / 林 P 同键）；倒序翻转比较键但空名称仍最后；
  - `series`：单一企划整组在前、多企划整组在后（层级固定）→ 单企划组内按企划目录顺序
    （`agencies.display_order`，同序按 `code`）→ 用户填写顺序的第一个担当角色的分类业务顺序
    （idol → staff → rival → mascot → chara → other）→ 该角色目录 `display_order` → `obtained_at`。
    多企划组内不比较企划，但同样按第一个担当角色比较；`dir` 只翻转企划目录顺序与角色比较，层级与
    `obtained_at`（更早交换在前，再按名片编号）兜底保持升序；
  - `date`：`madeOn` 精度（有月日 → 只有年份 → 没有，固定顺序）→ 日期值（没有 `madeOn` 时用创建时间）→ `obtained_at`。
- 筛选：`q` 对制作人名称做不区分大小写的包含匹配（名称为空时改用团体名称）；`series` 命中任意一个即保留；
  `group` 按 `groupName` 精确匹配（忽略大小写）；`character` + `match=all` 是【同时包含】；
  `excludeOther` 要求担当角色 ⊆ 筛选项；`excludeCross` 排除企划数为复数的名片；`declaration` 只留
  `original`（`is_original`）或 `ai`（`made_with_ai`）；`owner` 只保留该卡主。
- 【反向排除】`invert=true` 把**内容筛选**（`q` / `series` / `group` / `character` + `match` +
  `excludeOther` / `excludeCross` / `declaration`）整体取反：先算出命中集合，再保留不命中的行。
  `owner` / `includeOwn` / `includeHidden` 与 `locked`、已删卡这类范围条件不参与取反；没有任何内容条件时
  等价于不筛（不会把所有行都排除）。
- 每条条目带 `owner`（`accountId` / `uid` / `displayName`）：瓦片底部的制作人名称据此跳 `/user/<uid>`。
  已收集条目取原卡卡主，`own` 行取当前用户；本轮按页批量解析（与所属用户选择器共用同一段资料 SQL），
  不给每条单独查。账号停用/删除或历史数据缺资料时 `owner = null`，前端降级为纯文本。
- 分页 `total` 是筛选后的条数（含并入的自己的名片，已去重）；`totalPage = ceil(total / size)`。
- 响应里的 `available` 只表示「原卡是否仍对外可见（`published`）」：`hidden` 时为 false 但 `card` 仍在；
  被删除的条目不会出现，`card === null` 只在「行在但当前状态不入册」时出现（渲染 `snapshot`）。
  `own` 标记该条来自【显示我的名片】，前端据此不显示隐藏按钮。
- **所属用户筛选**：`owner`（平台账号 id）只保留该卡主名下的条目；`includeOwn` 与「卡主不是自己」的
  `owner` 同用时自己的名片不参与。选择器数据来自 `GET /api/community/exchange/me/collection/owners`
  （自己 + 册内卡主，去重；`q` 按显示名子串、不区分大小写；`limit` 默认 20、上限 50），不暴露全站账号目录。
- 媒体准入：公开读取只认 `published`；原卡 `hidden` 之后，**名片册里已经有这张卡的人**仍能读它的页面对象
  （媒体路由加可选会话 + 一条 `EXISTS namecard_collection_entries` 判断；`hidden_at` 只是展示开关，不影响准入），
  匿名与没有这张卡的人一律 404。该分支的**最终**响应头由 `/api/community/exchange/*` 的前缀中间件统一设为
  `private, no-store`（比 handler 里声明的更严）。分享链接本身仍然拒绝 `hidden`（§2.1 不变）。

## 6. 链接与二维码

| 场景 | 路径 | 生成方式 |
| --- | --- | --- |
| 单卡分享 | `/exchange/card/<slug>` | 卡片创建时生成，历史卡片由迁移回填 |
| 快速交换 | `/exchange/<uid 或 page_slug>` | 复用账号公开标识，与 `/user/<handle>` 同一套解析 |
| 扫码 | `/exchange/scan/<token>` | 32 位十六进制随机串，库存 sha256 |

二维码在客户端用 canvas 绘制，可下载为 PNG，服务端只提供 URL。二维码内容始终是 https 链接；
应用内扫码由内置扫码器读取，不依赖系统跳转。

扫码交换的二维码载荷因此是 `https://<site>/exchange/scan/<token>`：任何扫码器都能识别站点与用途，
浏览器打开后即落地页；该页 `noindex`，且只在还能交换时展示出示方与名片。解析器同时继续接受裸 token
（离线队列与历史截图）。

打开链接时的判定顺序：名片/账号是否存在 → 状态是否允许（`none`、`locked`/`hidden` 分别给出对应文案，
其中 `locked`/`hidden` 不解释原因）→ 是否本人（提示这是自己的链接）。

### 6.1 分享页的 OGP

Web 是纯 SPA（`react-router.config.ts` 的 `ssr: false`）加构建期预渲染：预渲染路由的 HTML 自带
`meta()` 标签，而动态路径（`/exchange/card/<slug>`、`/exchange/<handle>`）只能拿到通用空壳
`__spa-fallback.html`，社交平台抓不到逐卡信息。因此 OGP 由 **API 的 HTML 出口现场注入**
（`app.ts` 在 `notFound` 之前注册两条站点路由，实现在
`domains/community/namecards/exchange/handlers/share-page-html.ts`）：

1. 空壳走 `StaticAssets.fetchShell()`：前端路由策略按契约拒绝「按路径直取 `.html`」
   （`tests/assets/frontend-routing.contract.test.ts` 的 FRT-04 断言它 404），并且请求**不带**
   `Accept-Encoding`（带了会拿到 `.br`/`.gz` 字节）。空壳在进程内只取一次；取不到就回 404
   `Not Found`，不缓存失败。
2. 数据用与 JSON 接口**同一份**读取函数（`loadCardShareModel` / `loadQuickExchangeModel`），
   浏览者视角固定 `null`（爬虫没有会话）。查不到目标时注入通用站名标签并**仍然回 200**，
   具体提示由 SPA 页面渲染。
3. 注入 `<title>`、`description`、`og:title`、`og:description`、`og:image`(+width/height 400)、
   `og:url`、`og:type`、`og:site_name`、`twitter:card=summary` 与 twitter 三件套；空壳自带的
   `<title>`/description 先删掉，新标签插在 `<head>` 之后，所有值 HTML 转义。
4. 图片取卡片 `pages` 里 `role = 'front'` 那页的 `thumbUrl`（已经是 `?w=400` 变体），补请求
   origin 成绝对地址（`og:url` 同理）；快速交换清单取 `cards[0]`；没有正面页就整块省略。
5. 响应 `text/html; charset=UTF-8`、`Cache-Control: public, max-age=300`。页面本身仍是同一个
   SPA 文档，注入只改 `<head>`，不影响 hydration。

## 7. 离线与重放

- 提交前客户端生成 `clientExchangeId`（uuid）并落本地队列（WebView 内使用 IndexedDB）。
- 网络失败时保留 `{ clientExchangeId, source, target, targetCardNumbers, giveCardNumbers }`。
- 恢复后按顺序重放，服务端按幂等键返回同一条记录，不重复写入名片册。
- 扫码 token 只在成功时消费；重放使用同一 token 仍然有效，超过一周则提示重新扫码。
- 重放先看幂等键：库里已有该 `clientExchangeId` 的记录就直接返回它，此时 token 是否已消费、是否过期都不再拦
  （扫码 token 的原子消费仍由 `consumed_at` 保证，只是不挡重放）。

## 8. API 契约

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/community/exchange/card/:slug` | 单卡分享页数据 |
| `POST` | `/api/community/exchange/card/:slug/commit` | 提交交换 |
| `POST` | `/api/community/exchange/cards/:cardNumber/request` | 发起申请，等价于 commit |
| `GET` | `/api/community/exchange/quick/:handle` | 快速交换列表 |
| `POST` | `/api/community/exchange/quick/:handle/commit` | 提交交换 |
| `GET` / `PUT` | `/api/community/exchange/me/quick` | 读取/保存快速交换列表 |
| `GET` / `PUT` | `/api/community/exchange/me/cards/layout` | 读取/整份保存清单布局（分组、排序、快速清单、批量可见性与交换模式；同一事务） |
| `POST` | `/api/community/exchange/scan/sessions` | 出示方创建二维码会话 |
| `GET` | `/api/community/exchange/scan/sessions/:token` | 出示方轮询二维码状态（`active` / `expired` / `committed`） |
| `POST` | `/api/community/exchange/scan/sessions/:token/commit` | 扫码方提交 |
| `GET` | `/api/community/exchange/me/collection` | 名片册 |
| `GET` | `/api/community/exchange/me/collection/owners` | 所属用户选择器（自己 + 册内卡主） |
| `PUT` | `/api/community/exchange/me/collection/:cardNumber` | 切换「默认不展示」 |
| `GET` | `/api/community/exchange/me/exchanges` | 交换历史（含待确认） |
| `POST` | `/api/community/exchange/exchanges/:id/accept` / `decline` | 手动确认 |

`card` 与 `quick` 的 GET 返回里带 `targetMissingCount`，供客户端在「我有对方没有的名片但一张都没选」时
触发二次确认。

## 9. 退役清单

**已全部退役。**

- `fudaba_card_favorites` 表、`setCardInteraction` 的 favorite 分支、卡片投影里的 `favorites` 计数、
  `/me/favorites` 端点、`account/me/favorites` 页面、墙与详情窗的收藏按钮。
- `fudaba_exchange_requests` 表，以及 `fudaba_office_cards` 删除守卫里对它的 `in_use` 判断。
- 契约中 `favorites` 字段与对应 i18n 文案。

`fudaba_card_likes` 是独立的单向点赞，与交换无关，保留。

## 10. 执行顺序

1. ✅ 迁移：新增五张表、删除旧交换表、补通知 kind。
2. ✅ 契约：路径 builder、请求/响应 schema、`targetMissingCount`。
3. ✅ 仓储：`NamecardRepository` 增加交换、名片册、快速列表、扫码会话四组方法。
4. ✅ 服务端流程：执行算法 + 确认/拒绝 + 幂等 + 跳过。
5. ⏳ 前端：四条入口、名片册页、快速列表管理、二维码绘制与下载。
6. ⏳ OGP 模板注入（依赖 `__spa-fallback.html` 模板化）。
7. ⏳ 离线队列与重放（客户端 IndexedDB）。
8. ✅ 旧交换表已退役；收藏能力已清（`fudaba_card_favorites`、`/me/favorites`、投影里的 `favorites` 计数与按钮）。

## 11. 测试计划

- 规则矩阵：`none` / `locked` / `hidden` / `auto` / `manual` 在两方向上的组合。
- 跳过：已拥有、对方已拥有、全部跳过仍算成功。
- 幂等：同一 `clientExchangeId` 重复提交只落一次。
- 扫码：单次消费、超时、离线重放。
- 快速列表：模式改动与状态变化的自动移除。
- 名片册：锁定过滤、隐藏保留**并继续出图**、手动不展示；被删除（物理或后台判删）的条目连同 `total` 一并排除，
  只有卡行在而状态暂不入册（`pending` / `approving`）时才快照渲染；`owner` 过滤只回该卡主。

## 12. 已定的取值与剩余问题

已定：

- 扫码二维码有效期一周，或直到交换成功。
- 名片册没有删除，只有 `hidden_at` 的「默认不展示」。
- 每张名片固定一个交换链接，不做撤销。
- `fudaba_card_likes` 保留。
- `page_slug` 不允许纯数字：契约、错误解析器与数据库约束三处同时收紧，历史数据由迁移校验。

已定（原「建议取值」已确认）：

- **快速交换列表上限 20 张**，**单次交换提供上限 20 张**（契约常量 `NAMECARD_EXCHANGE_CARD_LIMIT`，
  数据库 CHECK 同步）。名片册是卡片网格，20 张一屏可见；上限主要防误操作并给限流一个稳定上界。
  扫码模式出示方同样受 20 限制。
- 旧 `fudaba_exchange_requests` 连同 `fudaba_office_cards` 删除守卫里的 `in_use` 判断、
  `fudaba_moderation_cases.resource_kind='exchange'` 取值与 `FUDABA_CARD_PLACEMENT_IN_USE` 错误码一并删除。
- OGP 注入本轮不做，留到前端阶段。
- ~~名片册快照存对象键、读取时经 `resolveSnapshotMedia` 解析~~ → **更正（复核后）**：
  `namecardCollectionSnapshotSchema` 只含文本字段（`producerName` / `bio` / `tradeNote` / `accent` /
  `seriesCodes` / `credits` 等），**不含页面或媒体**，代码里也从未存在 `resolveSnapshotMedia`。
  **删除规则（最新）**：卡片行被**物理删除**或后台判删（`deleted_at`）后，条目整条不再进名片册，
  因此不需要为删除卡渲染占位图；`snapshot` 只在卡行还在、状态暂不入册（`pending` / `approving`）时投影。
  **持有者删卡（`hidden`）不受影响**——条目照旧带最新投影与图。**已定（方案 A）**：快照不带页面键；
  让 `hidden` 卡继续出图靠「媒体路由加可选会话 + 已收集者判断」（见 §5），公开分享链接仍然关闭。
  取舍对比见任务 `.trellis/tasks/11-15-namecard-exchange/design.md` §11-D3。

已定（补充）：

- 快速交换链接同样返回 `targetMissingCount`，四条入口的二次确认规则一致。
- OGP 注入对全部访客生效，不做 UA 分流。
- 交换在 `pending` 期间不占用名片：同一张卡可以同时出现在多轮交换里，持有者也可以继续分享给别人；
  名片册条目按「谁收藏了哪张卡」记录，不存在排他性。

## 13. 实现进展

后端（迁移 / 契约 / 仓储 / 服务端）已落地。前端已落地：分享页（单卡 / 快速交换）、
选卡窗口（分享页、名片墙、用户主页、详情窗四处入口）、通知里交换请求的【查看详情】与就地同意/婉拒、手动交换的一周过期与重复发起去重。**尚未落地**：名片册页、离线队列与重放、收藏能力退役、App 扫码入口。

当前代码事实：

| 层 | 位置 |
| --- | --- |
| 迁移 | `apps/api/migrations/postgresql/20261106120000_namecard_exchange_system.sql` |
| 契约 | `packages/contracts/src/namecards.ts` 的 `namecard*Exchange*` / `namecardCollection*` / `namecardScan*`，路径叶子在 `packages/contracts/src/paths.ts` 的 `exchange*Path` |
| 端口 | `apps/api/src/ports/repositories/namecards.ts` 的「名片册与交换」一节（15 个方法） |
| 仓储 | `apps/api/src/infra/db/repositories/core-repository.ts` 的 `commitExchange` / `decideExchange` / 名片册 / 快速清单 / 扫码会话 |
| 服务端 | `apps/api/src/domains/community/namecards/exchange/`（`commit.ts`、`media.ts`、`scan.ts`、`request.ts`、`handlers/`、`routes.ts`） |

路由全部挂在 **`/api/community/exchange`** 下（`app.route(communityApiPath(), namecardExchangeRoutes())`），
共 14 条：`card/:slug`（+`/commit`）、`cards/:cardNumber/request`、`quick/:handle`（+`/commit`）、
`me/quick`（GET/PUT）、`me/collection`（GET）、`me/collection/owners`（GET）与
`me/collection/:cardNumber`（PUT）、`me/exchanges`、
`scan/sessions`（+`/:token/commit`）、`exchanges/:id/accept|decline`。写操作统一走
`platformAuth + activePlatformMutation + platformCsrf + platformWriteRateLimit`。

实现时必须遵守的：

- **响应里的媒体地址要穿存储**：仓储给的是对象键，handler 必须经 `resolveExchangeCardMedia`
  （`exchange/media.ts`，内部走 `namecardPagesView`）换成签名 URL，否则浏览器加载不了；参考
  `public-cards/handlers/get-public-card.ts`。已由 `namecard-exchange.test.ts` 的
  「the shelf and the share page hand out exchange media addresses」钉住。
- ~~名片册快照存键、读时解析~~ → **更正**：快照契约是纯文本投影，没有对象键，也没有
  `resolveSnapshotMedia`。只有卡片行被物理删除时名片册才**没有图片可显示**（前端用占位图）；
  持有者删卡（`hidden`）按方案 A 照旧出图（见 §5 / §12）。

验证入口：`apps/api/tests/server/namecard-exchange.test.ts`（真库：双向入册、manual 待确认后裁决、
幂等与跳过、快速清单过滤）与 `namecard-exchange-routes.test.ts`（分享页 404/400、写接口 401、快速页 404）。
