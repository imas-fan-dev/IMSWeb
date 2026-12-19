import { describe, expect, it } from "vitest"

import {
  classifyIdolColorFamily,
  colorDeltaE,
  colorSimilarityPercent,
  formatRgbText,
  hexToRgb,
  idolColorFamilyLabel,
  matchesExactHexColor,
  parseExactHexColor,
  parseRgbInput,
  rankByColorSimilarity,
  rgbToHex,
  rgbToHsl,
} from "~/lib/idol-color-model"

describe("idol-color-model", () => {
  it("normalizes and matches exact 6-digit hex colors with or without #", () => {
    expect(parseExactHexColor("#E22B30")).toBe("#e22b30")
    expect(parseExactHexColor("  2743d2 ")).toBe("#2743d2")
    expect(parseExactHexColor("#e22b")).toBeNull()
    expect(parseExactHexColor("")).toBeNull()
    expect(parseExactHexColor(null)).toBeNull()

    expect(matchesExactHexColor("#e22b30", "E22B30")).toBe(true)
    expect(matchesExactHexColor("#e22b30", "#2743d2")).toBe(false)
    expect(matchesExactHexColor(null, "#e22b30")).toBe(false)
  })

  it("converts between HEX, RGB, and HSL and validates RGB input", () => {
    const rgb = hexToRgb("#e22b30")
    expect(rgb).toEqual({ r: 226, g: 43, b: 48 })
    expect(rgbToHex(rgb!)).toBe("#e22b30")
    expect(formatRgbText(rgb!)).toBe("rgb(226, 43, 48)")
    expect(rgbToHsl(rgb!)).toEqual({ h: 358, s: 76, l: 53 })

    expect(parseRgbInput("226", "43", "48")).toEqual({ r: 226, g: 43, b: 48 })
    expect(parseRgbInput("256", "0", "0")).toBeNull()
    expect(parseRgbInput("-1", "0", "0")).toBeNull()
    expect(parseRgbInput("abc", "0", "0")).toBeNull()
  })

  it("classifies representative colors into preset color families", () => {
    expect(classifyIdolColorFamily("#e22b30")).toBe("red")
    expect(classifyIdolColorFamily("#f67599")).toBe("pink")
    expect(classifyIdolColorFamily("#f39800")).toBe("orange")
    expect(classifyIdolColorFamily("#ffd100")).toBe("yellow")
    expect(classifyIdolColorFamily("#01a860")).toBe("green")
    expect(classifyIdolColorFamily("#01adb9")).toBe("cyan")
    expect(classifyIdolColorFamily("#2743d2")).toBe("blue")
    expect(classifyIdolColorFamily("#9238be")).toBe("purple")
    expect(classifyIdolColorFamily("#fafafa")).toBe("white")
    expect(classifyIdolColorFamily("#3f3538")).toBe("black")
    expect(classifyIdolColorFamily("invalid")).toBeNull()

    expect(idolColorFamilyLabel("red")).toBe("红色系")
    expect(idolColorFamilyLabel(null)).toBe("未分类")
  })

  it("ranks candidate idols by CIELAB Delta E similarity", () => {
    const target = { r: 226, g: 43, b: 48 } // #e22b30
    expect(colorDeltaE(target, target)).toBe(0)
    expect(colorSimilarityPercent(0)).toBe(100)

    const ranked = rankByColorSimilarity(
      [
        { name: "如月千早", color: "#2743d2" },
        { name: "春日未来", color: "#ea5b76" },
        { name: "天海春香", color: "#e22b30" },
      ],
      target,
      40
    )

    expect(ranked.map((item) => item.item.name)).toEqual([
      "天海春香",
      "春日未来",
    ])
    expect(ranked[0]?.deltaE).toBe(0)
    expect(ranked[0]?.similarity).toBe(100)
  })
})
