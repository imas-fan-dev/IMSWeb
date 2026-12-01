# 名片担当角色选择器

> 文档类型：架构
> 状态：Active
> 权威来源：`packages/contracts/src/fudaba/characters.ts`、`apps/api/src/domains/community/fudaba/directory/`、`apps/web/app/components/community/character-*`、`apps/web/app/components/community/namecard-filters/character-filter-select.tsx`、`apps/web/app/lib/use-namecard-character-candidates.ts`

本文件固定名片担当角色选择器的数据来源、三种入口、共享显示规则和选择语义。新增入口或
调整候选 UI 前先查这里，避免编辑窗、认领/补充窗和名片墙筛选再次分叉。

## 1. 入口与外壳

| 入口 | 组件 | 外壳 | 使用场景 |
| --- | --- | --- | --- |
| 名片编辑 / 后台编辑 | `CharacterMultiSelect` | 常驻展开面板，说明、筛选、候选列表与已选 badge 同屏 | 个人名片编辑、后台名片管理 |
| 认领 / 补充 | `CharacterMultiSelect` | 与编辑窗相同的常驻面板 | 名片墙的认领与补充窗口 |
| 名片墙 / 名片册筛选 | `CharacterFilterSelect` | 输入框内排已选 badge，候选收在浮层 | 共享筛选栏 |

三种入口都使用分页候选。`CharacterMultiSelect` 的本地目录模式只作为无分页调用方的兼容
路径保留，不应在新增生产入口中使用；生产入口必须传 `paged`。

外壳差异是有意的：编辑与认领/补充需要完整管理面板；筛选需要紧凑浮层，不能把完整候选
列表常驻在筛选栏里。

## 2. 数据流

候选查询归 [`useNamecardCharacterCandidates`](../../apps/web/app/lib/use-namecard-character-candidates.ts)：

1. 名片编辑、认领/补充、筛选都请求[候选接口](../../apps/web/app/lib/api/endpoints/fudaba/character-catalog.ts)。
2. 搜索词先 debounce，再连同企划、分类和游标发给服务端；旧请求会 abort。
3. 服务端负责搜索、企划/分类筛选、排序和分页，返回组合、普通角色与兜底角色的有序流。
4. 滚动接近末尾时用 `after` 游标继续加载；首屏、失败和“加载更多”分别显示自己的状态。
5. 已选角色不依赖当前候选页：编辑与认领/补充用调用方保存的 `selectedCharacters`；
   筛选仍用角色目录解析已选 badge 与组合成员。

不得在客户端重新用完整角色目录过滤候选，也不得在候选列表里做第二套分页。角色目录仍可
用于“已选角色名称”“认领/补充时锁定所属企划”等非候选用途。

权威 wire 格式由 [@imsweb/contracts](../../packages/contracts/src/fudaba/characters.ts)
定义；本文件只描述职责，不复制请求/响应 schema。

## 3. 分组与显示规则

候选按以下顺序展示：

1. 组合
2. 普通角色
3. 兜底角色

固定规则：

- 不显示“组合”“兜底条目”等分组标题。
- 只在相邻两个分组都非空时显示一条分隔线：
  - 组合与普通角色之间；
  - 普通角色与兜底之间；
  - 组合与兜底之间（中间没有普通角色时）。
- 空分组不占标题，也不产生分隔线。
- 普通角色行：中文名 + 企划名。
- 兜底角色行：只显示中文名，不显示企划名或其他副信息。
- 查询无普通匹配但返回兜底时，显示“没有匹配的角色，可选择以下兜底条目。”。
- 加载中显示“正在载入角色目录。”；空结果显示“当前企划没有匹配的角色。”；
  分页失败提供“重试”。

编辑窗的本地目录分支与分页窗口必须复用
[`character-candidate-list.tsx`](../../apps/web/app/components/community/character-candidate-list.tsx)
的分组和行规则；分页窗口
[`character-candidate-window.tsx`](../../apps/web/app/components/community/character-candidate-window.tsx)
只负责虚拟滚动、边界和加载状态。

## 4. 选择语义

- 上限：`NAMECARD_FAVORITE_CHARACTER_LIMIT`，所有入口一致。
- 组合选中：
  - 编辑 / 认领 / 补充保留“组合 chip”；取消组合会撤销该组合贡献的成员，取消单个成员
    也会撤销组合身份并保留其余成员。
  - 筛选把组合展开为成员 badge，不保留组合身份；取消组合只撤销这些成员。
- 筛选选中角色后清空搜索词；选满上限或选中组合后收起浮层。
- 筛选浮层只在展开时请求候选，关闭后不因页面加载而预取。
- 查询长度上限来自 contracts 常量，不在组件里硬编码。

## 5. 修改检查清单

调整选择器时必须同时检查：

- 编辑、认领/补充、筛选三种入口是否都仍走分页候选。
- 普通角色副信息是否仍为企划名；兜底是否仍无副信息。
- 分组标题是否没有被重新加回；空分组是否没有多余分隔线。
- 组合/普通角色/兜底之间是否各自在非空时才有分隔线。
- 已选角色在跨页、取消组合和重新打开浮层后是否仍保留。
- 认领/补充新增角色时是否仍把所属企划加入 `seriesCodes`。
- 共享行/分组组件是否仍只有一份，而不是在某个入口复制一套。

## 6. 回归定位

- 分组、分隔线、兜底副信息：
  [`character-candidate-list.test.tsx`](../../apps/web/tests/unit/components/community/character-candidate-list.test.tsx)
- 完整面板的选择、组合和兜底：
  [`character-multi-select.test.tsx`](../../apps/web/tests/unit/components/community/character-multi-select.test.tsx)
- 紧凑筛选、浮层、组合展开：
  [`namecard-filter-bar.test.tsx`](../../apps/web/tests/unit/components/community/namecard-filters/namecard-filter-bar.test.tsx)
- 认领/补充表单：
  [`namecard-wall-fields.test.tsx`](../../apps/web/tests/unit/components/community/namecard-wall-fields.test.tsx)
- 编辑工作区与分页候选：
  [`account-me-workspace.test.tsx`](../../apps/web/tests/unit/pages/account/me/account-me-workspace.test.tsx)
