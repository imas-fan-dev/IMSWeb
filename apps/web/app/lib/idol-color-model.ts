export interface RgbColor {
  readonly r: number
  readonly g: number
  readonly b: number
}

export interface HslColor {
  readonly h: number
  readonly s: number
  readonly l: number
}

export type IdolColorFamily =
  | "red"
  | "pink"
  | "orange"
  | "yellow"
  | "green"
  | "cyan"
  | "blue"
  | "purple"
  | "white"
  | "black"

export interface IdolColorFamilyOption {
  readonly id: IdolColorFamily
  readonly label: string
  readonly swatch: string
}

export const IDOL_COLOR_FAMILIES: readonly IdolColorFamilyOption[] =
  Object.freeze([
    { id: "red", label: "红色系", swatch: "#e22b30" },
    { id: "pink", label: "粉色系", swatch: "#f67599" },
    { id: "orange", label: "橙色系", swatch: "#f39800" },
    { id: "yellow", label: "黄色系", swatch: "#ffd100" },
    { id: "green", label: "绿色系", swatch: "#01a860" },
    { id: "cyan", label: "青色系", swatch: "#01adb9" },
    { id: "blue", label: "蓝色系", swatch: "#2743d2" },
    { id: "purple", label: "紫色系", swatch: "#9238be" },
    { id: "white", label: "白/浅色系", swatch: "#f0f4f8" },
    { id: "black", label: "黑/深灰系", swatch: "#3f3538" },
  ])

const EXACT_HEX_PATTERN = /^#?([0-9a-fA-F]{6})$/

/**
 * Parses a 6-digit hex color string (with or without leading `#`) into
 * canonical lowercase `#rrggbb`. Returns `null` for any other input.
 */
export function parseExactHexColor(
  value: string | null | undefined
): string | null {
  if (!value) return null
  const match = EXACT_HEX_PATTERN.exec(value.trim())
  if (!match) return null
  return `#${match[1]!.toLowerCase()}`
}

/**
 * Checks whether a candidate color exactly matches the target 6-digit hex query
 * (case-insensitive, `#` optional).
 */
export function matchesExactHexColor(
  candidateColor: string | null | undefined,
  targetHexInput: string | null | undefined
): boolean {
  const candidate = parseExactHexColor(candidateColor)
  const target = parseExactHexColor(targetHexInput)
  return Boolean(candidate && target && candidate === target)
}

export function hexToRgb(hexInput: string | null | undefined): RgbColor | null {
  const normalized = parseExactHexColor(hexInput)
  if (!normalized) return null
  const raw = normalized.slice(1)
  return {
    r: Number.parseInt(raw.slice(0, 2), 16),
    g: Number.parseInt(raw.slice(2, 4), 16),
    b: Number.parseInt(raw.slice(4, 6), 16),
  }
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)))
}

export function rgbToHex(rgb: RgbColor): string {
  const toHex = (channel: number) =>
    clampByte(channel).toString(16).padStart(2, "0")
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`
}

export function parseRgbChannel(value: string | number): number | null {
  const text = typeof value === "number" ? String(value) : value.trim()
  if (!/^\d{1,3}$/.test(text)) return null
  const parsed = Number(text)
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 255) return null
  return parsed
}

export function parseRgbInput(
  rInput: string | number,
  gInput: string | number,
  bInput: string | number
): RgbColor | null {
  const r = parseRgbChannel(rInput)
  const g = parseRgbChannel(gInput)
  const b = parseRgbChannel(bInput)
  if (r === null || g === null || b === null) return null
  return { r, g, b }
}

export function formatRgbText(rgb: RgbColor): string {
  return `rgb(${clampByte(rgb.r)}, ${clampByte(rgb.g)}, ${clampByte(rgb.b)})`
}

export function rgbToHsl({ r, g, b }: RgbColor): HslColor {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const delta = max - min
  const l = (max + min) / 2

  if (delta === 0) {
    return { h: 0, s: 0, l: Math.round(l * 100) }
  }

  const s = delta / (1 - Math.abs(2 * l - 1))
  let h: number
  if (max === rn) {
    h = ((gn - bn) / delta) % 6
  } else if (max === gn) {
    h = (bn - rn) / delta + 2
  } else {
    h = (rn - gn) / delta + 4
  }
  h = Math.round(h * 60)
  if (h < 0) h += 360

  return {
    h,
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  }
}

export function classifyIdolColorFamily(
  hexInput: string | null | undefined
): IdolColorFamily | null {
  const rgb = hexToRgb(hexInput)
  if (!rgb) return null
  const { h, s, l } = rgbToHsl(rgb)

  if (l >= 88 || (s <= 14 && l >= 62)) return "white"
  if (l <= 20 || (s <= 14 && l < 62)) return "black"

  if ((h >= 315 || h < 18) && l >= 62) return "pink"
  if (h >= 295 && h < 345 && l >= 54) return "pink"

  if (h >= 345 || h < 14) return "red"
  if (h >= 14 && h < 42) return "orange"
  if (h >= 42 && h < 70) return "yellow"
  if (h >= 70 && h < 165) return "green"
  if (h >= 165 && h < 200) return "cyan"
  if (h >= 200 && h < 255) return "blue"
  if (h >= 255 && h < 315) return "purple"
  return "pink"
}

export function idolColorFamilyLabel(family: IdolColorFamily | null): string {
  if (!family) return "未分类"
  return (
    IDOL_COLOR_FAMILIES.find((item) => item.id === family)?.label ?? "未分类"
  )
}

interface LabColor {
  readonly l: number
  readonly a: number
  readonly b: number
}

function rgbToLab({ r, g, b }: RgbColor): LabColor {
  const toLinear = (channel: number) => {
    const normalized = channel / 255
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4
  }

  const rl = toLinear(r)
  const gl = toLinear(g)
  const bl = toLinear(b)

  const x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047
  const y = rl * 0.2126729 + gl * 0.7151522 + bl * 0.072175
  const z = (rl * 0.0193339 + gl * 0.119192 + bl * 0.9503041) / 1.08883

  const f = (value: number) =>
    value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116

  const fx = f(x)
  const fy = f(y)
  const fz = f(z)

  return {
    l: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  }
}

/**
 * Perceptual color distance (CIELAB Delta E 1976), rounded to 1 decimal place.
 * `0` means identical color; values `< 15` are visually close.
 */
export function colorDeltaE(first: RgbColor, second: RgbColor): number {
  const lab1 = rgbToLab(first)
  const lab2 = rgbToLab(second)
  const dl = lab1.l - lab2.l
  const da = lab1.a - lab2.a
  const db = lab1.b - lab2.b
  const distance = Math.sqrt(dl * dl + da * da + db * db)
  return Math.round(distance * 10) / 10
}

export function colorSimilarityPercent(deltaE: number): number {
  return Math.max(0, Math.min(100, Math.round((1 - deltaE / 100) * 100)))
}

export interface ColorSimilarityMatch<T> {
  readonly item: T
  readonly hex: string
  readonly rgb: RgbColor
  readonly deltaE: number
  readonly similarity: number
}

export function rankByColorSimilarity<
  T extends { readonly color: string | null | undefined },
>(
  items: readonly T[],
  target: RgbColor,
  maxDeltaE = 35
): ColorSimilarityMatch<T>[] {
  const matches: ColorSimilarityMatch<T>[] = []
  for (const item of items) {
    const hex = parseExactHexColor(item.color)
    const rgb = hex ? hexToRgb(hex) : null
    if (!hex || !rgb) continue
    const deltaE = colorDeltaE(target, rgb)
    if (deltaE > maxDeltaE) continue
    matches.push({
      item,
      hex,
      rgb,
      deltaE,
      similarity: colorSimilarityPercent(deltaE),
    })
  }
  return matches.sort((left, right) => left.deltaE - right.deltaE)
}
