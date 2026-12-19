import {
  AlertCircleIcon,
  ArrowUpRightIcon,
  CheckIcon,
  CopyIcon,
  PaletteIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SearchIcon,
} from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { useSearchParams } from "react-router"
import { toast } from "sonner"

import { NavigationLink } from "~/components/navigation/navigation-link"
import { WikiTransformedImage } from "~/components/shared/wiki-transformed-image"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { Skeleton } from "~/components/ui/skeleton"
import {
  defaultWikiImageTransform,
  getCatalogBirthdays,
  isApiError,
  type CatalogBirthdays,
} from "~/lib/api"
import {
  classifyIdolColorFamily,
  formatRgbText,
  hexToRgb,
  IDOL_COLOR_FAMILIES,
  matchesExactHexColor,
  parseExactHexColor,
  parseRgbInput,
  rankByColorSimilarity,
  rgbToHex,
  type IdolColorFamily,
  type RgbColor,
} from "~/lib/idol-color-model"
import { cn } from "~/lib/utils"
import { birthdayStoryHref } from "~/pages/home/birthday-data"

type ColorSearchMode = "hex" | "family" | "similarity"
type SimilarityInputKind = "hex" | "rgb"

type IdolColorItem = CatalogBirthdays["items"][number]

interface EnrichedIdolColorItem {
  readonly idol: IdolColorItem
  readonly hex: string
  readonly rgb: RgbColor | null
  readonly family: IdolColorFamily | null
  readonly deltaE?: number
  readonly similarity?: number
}

const SIMILARITY_THRESHOLDS = [
  { value: 20, label: "严格相近 (ΔE ≤ 20)" },
  { value: 35, label: "标准相近 (ΔE ≤ 35)" },
  { value: 55, label: "宽泛相近 (ΔE ≤ 55)" },
] as const

export function meta() {
  return [
    { title: "应援色查询 | IMSWeb" },
    {
      name: "description",
      content:
        "偶像大师角色与应援色（代表色）双向查询工具：支持按角色查色号、HEX 精确匹配、色系模糊筛选与 HEX/RGB 相似度检索。",
    },
  ]
}

function parseColorMode(value: string | null): ColorSearchMode {
  if (value === "family" || value === "similarity") return value
  return "hex"
}

function parseColorFamily(value: string | null): IdolColorFamily | null {
  if (!value) return null
  return IDOL_COLOR_FAMILIES.some((item) => item.id === value)
    ? (value as IdolColorFamily)
    : null
}

export function IdolColorsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [request, setRequest] = useState<{
    loading: boolean
    items: IdolColorItem[]
    error: unknown
  }>({
    loading: true,
    items: [],
    error: null,
  })
  const [refreshCount, setRefreshCount] = useState(0)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const initialMode = parseColorMode(searchParams.get("mode"))
  const initialHex = searchParams.get("hex") ?? ""
  const initialAgency = searchParams.get("agency") ?? "all"
  const initialNameQuery = searchParams.get("q") ?? ""
  const initialFamily = parseColorFamily(searchParams.get("family"))

  const [selectedAgency, setSelectedAgency] = useState(initialAgency)
  const [nameQuery, setNameQuery] = useState(initialNameQuery)
  const [colorMode, setColorMode] = useState<ColorSearchMode>(initialMode)
  const [exactHexInput, setExactHexInput] = useState(
    initialMode === "hex" ? initialHex : ""
  )
  const [selectedFamily, setSelectedFamily] = useState<IdolColorFamily | null>(
    initialFamily
  )
  const [similarityInputKind, setSimilarityInputKind] =
    useState<SimilarityInputKind>("hex")
  const [similarityHexInput, setSimilarityHexInput] = useState(
    initialMode === "similarity" && initialHex ? initialHex : "#e22b30"
  )
  const [rgbR, setRgbR] = useState("226")
  const [rgbG, setRgbG] = useState("43")
  const [rgbB, setRgbB] = useState("48")
  const [maxDeltaE, setMaxDeltaE] = useState<number>(35)

  useEffect(() => {
    let active = true
    void getCatalogBirthdays()
      .send()
      .then((response) => {
        if (!active) return
        setRequest({
          loading: false,
          items: response.items,
          error: null,
        })
      })
      .catch((error: unknown) => {
        if (!active) return
        setRequest((current) => ({
          loading: false,
          items: current.items,
          error,
        }))
      })
    return () => {
      active = false
    }
  }, [refreshCount])

  const agencies = useMemo(() => {
    const seen = new Set<string>()
    const list: string[] = []
    for (const item of request.items) {
      if (!seen.has(item.agency)) {
        seen.add(item.agency)
        list.push(item.agency)
      }
    }
    return list
  }, [request.items])

  const enrichedItems = useMemo<EnrichedIdolColorItem[]>(() => {
    return request.items.map((idol) => {
      const hex = parseExactHexColor(idol.color) ?? idol.color.toLowerCase()
      const rgb = hexToRgb(hex)
      const family = classifyIdolColorFamily(hex)
      return { idol, hex, rgb, family }
    })
  }, [request.items])

  const baseFilteredItems = useMemo(() => {
    const normalizedQuery = nameQuery
      .normalize("NFKC")
      .trim()
      .toLocaleLowerCase("zh-CN")
    return enrichedItems.filter(({ idol }) => {
      if (selectedAgency !== "all" && idol.agency !== selectedAgency) {
        return false
      }
      if (
        normalizedQuery &&
        !idol.name.toLocaleLowerCase("zh-CN").includes(normalizedQuery) &&
        !idol.agency.toLocaleLowerCase("zh-CN").includes(normalizedQuery)
      ) {
        return false
      }
      return true
    })
  }, [enrichedItems, nameQuery, selectedAgency])

  const familyCounts = useMemo(() => {
    const counts = new Map<IdolColorFamily, number>()
    for (const entry of baseFilteredItems) {
      if (entry.family) {
        counts.set(entry.family, (counts.get(entry.family) ?? 0) + 1)
      }
    }
    return counts
  }, [baseFilteredItems])

  const parsedExactHex = useMemo(
    () => parseExactHexColor(exactHexInput),
    [exactHexInput]
  )
  const hasInvalidExactHex =
    exactHexInput.trim().length > 0 && parsedExactHex === null

  const similarityTargetRgb = useMemo<RgbColor | null>(() => {
    if (similarityInputKind === "hex") {
      return hexToRgb(similarityHexInput)
    }
    return parseRgbInput(rgbR, rgbG, rgbB)
  }, [rgbB, rgbG, rgbR, similarityHexInput, similarityInputKind])

  const similarityTargetHex = useMemo(
    () => (similarityTargetRgb ? rgbToHex(similarityTargetRgb) : null),
    [similarityTargetRgb]
  )

  const displayedItems = useMemo<EnrichedIdolColorItem[]>(() => {
    if (colorMode === "hex") {
      const trimmed = exactHexInput.trim()
      if (!trimmed) return baseFilteredItems
      if (!parsedExactHex) return []
      return baseFilteredItems.filter((entry) =>
        matchesExactHexColor(entry.hex, parsedExactHex)
      )
    }

    if (colorMode === "family") {
      if (!selectedFamily) return baseFilteredItems
      return baseFilteredItems.filter(
        (entry) => entry.family === selectedFamily
      )
    }

    if (!similarityTargetRgb) return []
    const ranked = rankByColorSimilarity(
      baseFilteredItems.map((entry) => ({
        ...entry,
        color: entry.hex,
      })),
      similarityTargetRgb,
      maxDeltaE
    )
    return ranked.map((match) => ({
      idol: match.item.idol,
      hex: match.hex,
      rgb: match.rgb,
      family: match.item.family,
      deltaE: match.deltaE,
      similarity: match.similarity,
    }))
  }, [
    baseFilteredItems,
    colorMode,
    exactHexInput,
    maxDeltaE,
    parsedExactHex,
    selectedFamily,
    similarityTargetRgb,
  ])

  function syncUrlParams(next: {
    agency?: string
    q?: string
    mode?: ColorSearchMode
    hex?: string
    family?: IdolColorFamily | null
  }) {
    const params = new URLSearchParams()
    const agency = next.agency ?? selectedAgency
    const q = (next.q ?? nameQuery).trim()
    const mode = next.mode ?? colorMode
    const hex = (
      next.hex ?? (mode === "similarity" ? similarityHexInput : exactHexInput)
    ).trim()
    const family = next.family !== undefined ? next.family : selectedFamily

    if (agency && agency !== "all") params.set("agency", agency)
    if (q) params.set("q", q)
    if (mode !== "hex") params.set("mode", mode)
    if (mode === "hex" && hex) params.set("hex", hex)
    if (mode === "family" && family) params.set("family", family)
    if (mode === "similarity" && hex) params.set("hex", hex)
    setSearchParams(params, { replace: true, preventScrollReset: true })
  }

  function handleSimilarityHexChange(value: string) {
    setSimilarityHexInput(value)
    const rgb = hexToRgb(value)
    if (rgb) {
      setRgbR(String(rgb.r))
      setRgbG(String(rgb.g))
      setRgbB(String(rgb.b))
    }
    syncUrlParams({ mode: "similarity", hex: value })
  }

  function handleRgbChange(channel: "r" | "g" | "b", value: string) {
    const nextR = channel === "r" ? value : rgbR
    const nextG = channel === "g" ? value : rgbG
    const nextB = channel === "b" ? value : rgbB
    if (channel === "r") setRgbR(value)
    if (channel === "g") setRgbG(value)
    if (channel === "b") setRgbB(value)
    const rgb = parseRgbInput(nextR, nextG, nextB)
    if (rgb) {
      const hex = rgbToHex(rgb)
      setSimilarityHexInput(hex)
      syncUrlParams({ mode: "similarity", hex })
    }
  }

  function resetAllFilters() {
    setSelectedAgency("all")
    setNameQuery("")
    setColorMode("hex")
    setExactHexInput("")
    setSelectedFamily(null)
    setSearchParams(new URLSearchParams(), {
      replace: true,
      preventScrollReset: true,
    })
  }

  async function copyColorText(key: string, text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      toast.success(`已复制 ${label}：${text}`)
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current))
      }, 1500)
    } catch {
      toast.error("复制失败，请手动选择复制")
    }
  }

  return (
    <main id="main-content" className="pb-16">
      <section className="border-b bg-muted/25">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold text-primary">
                IDOL COLOR DIRECTORY
              </p>
              <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">
                角色应援色双向查询
              </h1>
              <p className="mt-2 max-w-2xl text-sm/6 text-muted-foreground">
                正向按企划与角色名查询官方代表色（HEX / RGB），反向支持 HEX
                精确匹配、色系模糊筛选与 HEX/RGB 色彩相似度检索。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <NavigationLink
                to="/wiki"
                className="inline-flex h-9 items-center gap-1.5 rounded-md border bg-background px-3 text-sm font-medium transition-colors hover:bg-muted"
              >
                前往剧情站
                <ArrowUpRightIcon className="size-4" aria-hidden="true" />
              </NavigationLink>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6 lg:px-8">
        {/* 双向查询控制面板 */}
        <section
          aria-label="双向查询条件"
          className="space-y-5 rounded-lg border bg-card p-4 shadow-xs sm:p-6"
        >
          {/* 1. 正向：按企划与角色筛选 */}
          <div className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold">
                  1. 按角色查询应援色（企划 / 姓名）
                </h2>
                <p className="text-xs text-muted-foreground">
                  可单独查找角色色号，也可与下方应援色条件组合筛选
                </p>
              </div>
              <div className="relative w-full sm:max-w-xs">
                <label className="relative block">
                  <span className="sr-only">搜索角色名称</span>
                  <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={nameQuery}
                    onChange={(event) => {
                      const next = event.target.value
                      setNameQuery(next)
                      syncUrlParams({ q: next })
                    }}
                    placeholder="输入角色名（如：天海春香、卯月）"
                    className="pl-9"
                  />
                </label>
              </div>
            </div>

            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="企划筛选"
            >
              <Button
                type="button"
                size="sm"
                variant={selectedAgency === "all" ? "default" : "outline"}
                onClick={() => {
                  setSelectedAgency("all")
                  syncUrlParams({ agency: "all" })
                }}
              >
                全部企划 ({request.items.length})
              </Button>
              {agencies.map((agency) => (
                <Button
                  key={agency}
                  type="button"
                  size="sm"
                  variant={selectedAgency === agency ? "default" : "outline"}
                  onClick={() => {
                    setSelectedAgency(agency)
                    syncUrlParams({ agency })
                  }}
                >
                  {agency}
                </Button>
              ))}
            </div>
          </div>

          <hr className="border-border" />

          {/* 2. 反向：按应援色查询角色 */}
          <div className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold">2. 按应援色反查角色</h2>
                <p className="text-xs text-muted-foreground">
                  首选 HEX 精确匹配，也可切换色系模糊筛选或 HEX/RGB 相似度查询
                </p>
              </div>
              <div
                className="inline-flex rounded-md border bg-muted/40 p-1"
                role="tablist"
                aria-label="应援色查询模式"
              >
                {(
                  [
                    { id: "hex", label: "HEX 精确匹配" },
                    { id: "family", label: "色系模糊查询" },
                    { id: "similarity", label: "HEX/RGB 相似度" },
                  ] as const
                ).map((tab) => {
                  const active = colorMode === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setColorMode(tab.id)
                        syncUrlParams({ mode: tab.id })
                      }}
                      className={cn(
                        "rounded-sm px-3 py-1.5 text-xs font-medium transition-colors",
                        active
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {tab.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 子模式 A: HEX 精确匹配 */}
            {colorMode === "hex" ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative w-full sm:max-w-xs">
                    <label className="block">
                      <span className="sr-only">输入 HEX 色值精确匹配</span>
                      <Input
                        value={exactHexInput}
                        onChange={(event) => {
                          const next = event.target.value
                          setExactHexInput(next)
                          syncUrlParams({ mode: "hex", hex: next })
                        }}
                        placeholder="输入 6 位 HEX（如 #e22b30 或 e22b30）"
                        aria-invalid={hasInvalidExactHex}
                        className="font-mono"
                      />
                    </label>
                  </div>
                  {parsedExactHex ? (
                    <div className="inline-flex items-center gap-2 rounded-md border bg-muted/30 px-3 py-1.5 text-xs">
                      <span
                        className="size-4 rounded-sm border"
                        style={{ backgroundColor: parsedExactHex }}
                        aria-hidden="true"
                      />
                      <span className="font-mono font-medium">
                        {parsedExactHex.toUpperCase()}
                      </span>
                    </div>
                  ) : null}
                  {exactHexInput ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setExactHexInput("")
                        syncUrlParams({ mode: "hex", hex: "" })
                      }}
                    >
                      清除 HEX
                    </Button>
                  ) : null}
                </div>
                {hasInvalidExactHex ? (
                  <p className="text-xs text-destructive" role="alert">
                    请输入完整的 6 位十六进制色号（例如 #e22b30 或
                    2743d2）。如需查找相近颜色，请切换到「HEX/RGB 相似度」。
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    示例点击试查：
                    {[
                      { label: "天海春香 #E22B30", hex: "#e22b30" },
                      { label: "如月千早 #2743D2", hex: "#2743d2" },
                      { label: "岛村卯月 #F67599", hex: "#f67599" },
                      { label: "春日未来 #EA5B76", hex: "#ea5b76" },
                    ].map((sample) => (
                      <button
                        key={sample.hex}
                        type="button"
                        onClick={() => {
                          setExactHexInput(sample.hex)
                          syncUrlParams({ mode: "hex", hex: sample.hex })
                        }}
                        className="ml-2 font-mono text-primary underline-offset-4 hover:underline"
                      >
                        {sample.label}
                      </button>
                    ))}
                  </p>
                )}
              </div>
            ) : null}

            {/* 子模式 B: 色系模糊查询 */}
            {colorMode === "family" ? (
              <div className="space-y-2">
                <div
                  className="flex flex-wrap gap-2"
                  role="group"
                  aria-label="预设色系筛选"
                >
                  <Button
                    type="button"
                    size="sm"
                    variant={selectedFamily === null ? "default" : "outline"}
                    onClick={() => {
                      setSelectedFamily(null)
                      syncUrlParams({ mode: "family", family: null })
                    }}
                  >
                    全部色系 ({baseFilteredItems.length})
                  </Button>
                  {IDOL_COLOR_FAMILIES.map((family) => {
                    const active = selectedFamily === family.id
                    const count = familyCounts.get(family.id) ?? 0
                    return (
                      <Button
                        key={family.id}
                        type="button"
                        size="sm"
                        variant={active ? "default" : "outline"}
                        onClick={() => {
                          const next = active ? null : family.id
                          setSelectedFamily(next)
                          syncUrlParams({ mode: "family", family: next })
                        }}
                        className="gap-2"
                      >
                        <span
                          className="size-3.5 rounded-full border border-black/15"
                          style={{ backgroundColor: family.swatch }}
                          aria-hidden="true"
                        />
                        {family.label} ({count})
                      </Button>
                    )
                  })}
                </div>
              </div>
            ) : null}

            {/* 子模式 C: HEX / RGB 相似度查询 */}
            {colorMode === "similarity" ? (
              <div className="space-y-3 rounded-md border bg-muted/20 p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    输入方式：
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      similarityInputKind === "hex" ? "default" : "outline"
                    }
                    onClick={() => setSimilarityInputKind("hex")}
                  >
                    按 HEX 输入
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      similarityInputKind === "rgb" ? "default" : "outline"
                    }
                    onClick={() => setSimilarityInputKind("rgb")}
                  >
                    按 RGB 输入
                  </Button>
                </div>

                <div className="flex flex-wrap items-end gap-3">
                  {similarityInputKind === "hex" ? (
                    <div className="w-full sm:w-64">
                      <label className="block text-xs font-medium text-muted-foreground">
                        目标 HEX 色值
                        <Input
                          value={similarityHexInput}
                          onChange={(event) =>
                            handleSimilarityHexChange(event.target.value)
                          }
                          placeholder="#e22b30"
                          className="mt-1 font-mono"
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="flex items-end gap-2">
                      <label className="block w-20 text-xs font-medium text-muted-foreground">
                        R (0-255)
                        <Input
                          value={rgbR}
                          onChange={(event) =>
                            handleRgbChange("r", event.target.value)
                          }
                          inputMode="numeric"
                          placeholder="226"
                          className="mt-1 font-mono"
                        />
                      </label>
                      <label className="block w-20 text-xs font-medium text-muted-foreground">
                        G (0-255)
                        <Input
                          value={rgbG}
                          onChange={(event) =>
                            handleRgbChange("g", event.target.value)
                          }
                          inputMode="numeric"
                          placeholder="43"
                          className="mt-1 font-mono"
                        />
                      </label>
                      <label className="block w-20 text-xs font-medium text-muted-foreground">
                        B (0-255)
                        <Input
                          value={rgbB}
                          onChange={(event) =>
                            handleRgbChange("b", event.target.value)
                          }
                          inputMode="numeric"
                          placeholder="48"
                          className="mt-1 font-mono"
                        />
                      </label>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    {SIMILARITY_THRESHOLDS.map((option) => (
                      <Button
                        key={option.value}
                        type="button"
                        size="sm"
                        variant={
                          maxDeltaE === option.value ? "default" : "outline"
                        }
                        onClick={() => setMaxDeltaE(option.value)}
                      >
                        {option.label}
                      </Button>
                    ))}
                  </div>

                  {similarityTargetHex && similarityTargetRgb ? (
                    <div className="inline-flex items-center gap-2 rounded-md border bg-background px-3 py-1.5 text-xs">
                      <span
                        className="size-4 rounded-sm border"
                        style={{ backgroundColor: similarityTargetHex }}
                        aria-hidden="true"
                      />
                      <span className="font-mono font-medium">
                        目标色 {similarityTargetHex.toUpperCase()} ·{" "}
                        {formatRgbText(similarityTargetRgb)}
                      </span>
                    </div>
                  ) : (
                    <p className="text-xs text-destructive" role="alert">
                      请输入有效的 6 位 HEX 色号或 0–255 的 RGB 数值。
                    </p>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {/* 结果统计与状态栏 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {request.loading
              ? "正在加载角色应援色资料…"
              : `共找到 ${displayedItems.length} 位角色`}
          </p>
          {(selectedAgency !== "all" ||
            nameQuery.trim() !== "" ||
            exactHexInput.trim() !== "" ||
            selectedFamily !== null ||
            colorMode !== "hex") && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={resetAllFilters}
            >
              <RotateCcwIcon className="size-3.5" aria-hidden="true" />
              重置全部条件
            </Button>
          )}
        </div>

        {/* 结果区域 */}
        {request.error ? (
          <Alert variant="destructive">
            <AlertCircleIcon className="size-4" />
            <AlertTitle>角色应援色数据暂时无法加载</AlertTitle>
            <AlertDescription className="space-y-3">
              <p>
                {isApiError(request.error)
                  ? request.error.message
                  : "请检查网络连接后重试。"}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setRequest((current) => ({
                    ...current,
                    loading: true,
                    error: null,
                  }))
                  setRefreshCount((count) => count + 1)
                }}
              >
                <RefreshCwIcon className="size-4" aria-hidden="true" />
                重新加载
              </Button>
            </AlertDescription>
          </Alert>
        ) : request.loading ? (
          <div
            className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
            aria-label="正在加载应援色列表"
          >
            {Array.from({ length: 12 }, (_, index) => (
              <div
                key={index}
                className="overflow-hidden rounded-lg border bg-card p-4"
              >
                <Skeleton className="h-14 w-full rounded-md" />
                <Skeleton className="mt-3 h-5 w-1/2" />
                <Skeleton className="mt-2 h-4 w-2/3" />
              </div>
            ))}
          </div>
        ) : displayedItems.length === 0 ? (
          <div className="rounded-lg border border-dashed px-6 py-14 text-center">
            <PaletteIcon
              className="mx-auto size-8 text-muted-foreground"
              aria-hidden="true"
            />
            <p className="mt-3 font-medium">没有匹配的角色应援色</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {colorMode === "hex" && exactHexInput.trim()
                ? "未找到完全匹配该 HEX 的角色，可切换到「HEX/RGB 相似度」查找最接近的应援色。"
                : "请尝试放宽筛选条件或重置查询。"}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              {colorMode === "hex" && parsedExactHex ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setColorMode("similarity")
                    setSimilarityInputKind("hex")
                    handleSimilarityHexChange(parsedExactHex)
                  }}
                >
                  用 {parsedExactHex.toUpperCase()} 查找相近应援色
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={resetAllFilters}
              >
                重置条件
              </Button>
            </div>
          </div>
        ) : (
          <div
            className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
            data-testid="idol-color-grid"
          >
            {displayedItems.map(({ idol, hex, rgb, deltaE, similarity }) => {
              const upperHex = hex.toUpperCase()
              const rgbLabel = rgb ? formatRgbText(rgb) : null
              const storyHref = birthdayStoryHref(idol)
              const hexCopyKey = `${idol.profileId}-hex`
              const rgbCopyKey = `${idol.profileId}-rgb`

              return (
                <article
                  key={idol.profileId}
                  className="flex flex-col justify-between overflow-hidden rounded-lg border bg-card shadow-xs transition-shadow hover:shadow-md"
                  style={{ borderTopColor: hex }}
                >
                  <div>
                    {/* 与剧情档案页相同的角色头像 */}
                    <div
                      data-testid="idol-color-avatar"
                      className="aspect-square overflow-hidden bg-muted"
                    >
                      {idol.imageUrl ? (
                        <WikiTransformedImage
                          src={idol.imageUrl}
                          alt={idol.name}
                          transform={
                            idol.imageTransform ?? defaultWikiImageTransform
                          }
                          loading="lazy"
                          decoding="async"
                          className="transition-transform duration-300"
                        />
                      ) : null}
                    </div>

                    {/* 应援色预览条（相似度模式下展示目标色对比，不显示色系 tag） */}
                    {colorMode === "similarity" && similarityTargetHex ? (
                      <div className="grid h-10 grid-cols-2 border-y text-[11px] font-medium">
                        <div
                          className="flex items-center justify-between px-2.5"
                          style={{ backgroundColor: similarityTargetHex }}
                        >
                          <span className="rounded bg-black/55 px-1.5 py-0.5 font-mono text-white">
                            目标 {similarityTargetHex.toUpperCase()}
                          </span>
                        </div>
                        <div
                          className="flex items-center justify-between px-2.5"
                          style={{ backgroundColor: hex }}
                        >
                          <span className="rounded bg-black/55 px-1.5 py-0.5 font-mono text-white">
                            角色 {upperHex}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div
                        className="flex h-10 items-center justify-between border-y px-3"
                        style={{ backgroundColor: hex }}
                      >
                        <span className="rounded bg-black/55 px-2 py-0.5 font-mono text-xs font-medium text-white">
                          {upperHex}
                        </span>
                      </div>
                    )}

                    <div className="space-y-2.5 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-semibold text-foreground">
                            {idol.name}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {idol.agency} · 生日 {idol.month}月{idol.day}日
                          </p>
                        </div>
                        {similarity !== undefined && deltaE !== undefined ? (
                          <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                            相似度 {similarity}% (ΔE {deltaE})
                          </span>
                        ) : null}
                      </div>

                      {/* HEX / RGB 复制区 */}
                      <div className="space-y-1.5 rounded-md bg-muted/40 p-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-medium">
                            HEX: {upperHex}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void copyColorText(
                                hexCopyKey,
                                upperHex,
                                `${idol.name} HEX`
                              )
                            }
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
                            aria-label={`复制 ${idol.name} 的 HEX 色值 ${upperHex}`}
                          >
                            {copiedKey === hexCopyKey ? (
                              <CheckIcon
                                className="size-3.5"
                                aria-hidden="true"
                              />
                            ) : (
                              <CopyIcon
                                className="size-3.5"
                                aria-hidden="true"
                              />
                            )}
                            复制
                          </button>
                        </div>
                        {rgbLabel ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-muted-foreground">
                              {rgbLabel}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void copyColorText(
                                  rgbCopyKey,
                                  rgbLabel,
                                  `${idol.name} RGB`
                                )
                              }
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
                              aria-label={`复制 ${idol.name} 的 RGB 色值`}
                            >
                              {copiedKey === rgbCopyKey ? (
                                <CheckIcon
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                              ) : (
                                <CopyIcon
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                              )}
                              复制
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {storyHref ? (
                    <div className="border-t px-4 py-2.5">
                      <NavigationLink
                        to={storyHref}
                        className="inline-flex w-full items-center justify-between text-xs font-medium text-primary hover:underline"
                      >
                        <span>查看角色剧情档案</span>
                        <ArrowUpRightIcon
                          className="size-3.5"
                          aria-hidden="true"
                        />
                      </NavigationLink>
                    </div>
                  ) : null}
                </article>
              )
            })}
          </div>
        )}
      </div>
    </main>
  )
}

export default IdolColorsPage
