import { describe, expect, it } from "vitest"

import {
  makeNamecardCharacterCatalog,
  makeNamecardCharacterCatalogAgency,
  makeNamecardCharacterCatalogEntry,
  makeNamecardCharacterCatalogUnit,
} from "@/mocks/data/characters"
import { makeWikiPublicStoryCard } from "@/mocks/data/wiki"
import {
  contrastingWikiText,
  externalPlayerSite,
  hasStorySource,
  idolProfileUrl,
  isPortraitStoryCategory,
  partitionStoryLinks,
  readableWikiAccent,
  sideMStoryUnitMembers,
  storyCardAccessibleLabel,
  storyCardAspectRatio,
  storyCardColumns,
  storyCardSourceSummary,
  storyCategoryAnchorId,
  storyPageGuestProfiles,
} from "~/pages/wiki/wiki-model"

function storyLink(contentType: string, url = "https://example.com/story") {
  return {
    id: 1,
    up: "投稿者",
    title: "来源",
    url,
    contentType,
    contentTypeIcon: "book-open-text",
    sourcePlatform: "测试平台",
  }
}

describe("Wiki color contrast", () => {
  it("darkens pale accents used as text on white surfaces", () => {
    expect(readableWikiAccent("#dffaff")).not.toBe("#dffaff")
    expect(readableWikiAccent("#202126")).toBe("#202126")
  })

  it("selects a contrasting foreground for colored surfaces", () => {
    expect(contrastingWikiText("#dffaff", "#ffffff")).toBe("#202126")
    expect(contrastingWikiText("#202126", "#ffffff")).toBe("#ffffff")
    expect(contrastingWikiText("#ffd700", "#111111")).toBe("#111111")
  })
})

describe("Wiki story source state", () => {
  it("only treats the normalized 剧情 content type as a story source", () => {
    expect(hasStorySource([storyLink("剧情")])).toBe(true)
    expect(hasStorySource([storyLink(" 剧情 ")])).toBe(true)
    expect(hasStorySource([storyLink("语音")])).toBe(false)
    expect(hasStorySource([storyLink("其他")])).toBe(false)
    expect(hasStorySource([])).toBe(false)
  })

  it("does not treat derestory.icedn.com links as story sources for card highlight", () => {
    expect(
      hasStorySource([
        storyLink(
          "剧情",
          "https://derestory.icedn.com/?script=story_2100101&pname=%E3%83%97%E3%83%AD%E3%83%87%E3%83%A5%E3%83%BC%E3%82%B5%E3%83%BC"
        ),
      ])
    ).toBe(false)
    expect(
      hasStorySource([
        storyLink(
          "播放站",
          "https://derestory.icedn.com/?script=story_1000000"
        ),
      ])
    ).toBe(false)
    expect(
      hasStorySource([
        storyLink("剧情", "https://derestory.icedn.com/?script=story_2100101"),
        storyLink("剧情", "https://www.bilibili.com/video/BV1xx411c7mD"),
      ])
    ).toBe(true)
  })

  it("partitions external player links and formats clear card source summaries", () => {
    const bili = storyLink(
      "剧情",
      "https://www.bilibili.com/video/BV1xx411c7mD"
    )
    const dere1 = storyLink(
      "播放站",
      "https://derestory.icedn.com/?script=story_1"
    )
    const dere2 = storyLink(
      "播放站",
      "https://derestory.icedn.com/?script=story_2"
    )

    expect(partitionStoryLinks([bili, dere1, dere2])).toEqual({
      primary: [bili],
      externalReference: [],
      externalPlayer: [dere1, dere2],
    })
    expect(storyCardSourceSummary([])).toBe("暂无来源")
    expect(storyCardSourceSummary([bili])).toBe("1 个来源")
    expect(storyCardSourceSummary([bili, dere1, dere2])).toBe(
      "1 个来源 · 含播放站"
    )
    expect(storyCardSourceSummary([dere1])).toBe("外链播放站")
    expect(storyCardSourceSummary([dere1, dere2])).toBe("外链播放站（共 2 话）")
  })

  it("treats CG Wiki pages as outside links, not story sources", () => {
    const bili = storyLink(
      "剧情",
      "https://www.bilibili.com/video/BV1xx411c7mD"
    )
    const wiki = storyLink(
      "Wiki",
      "https://wiki.biligame.com/idolmaster/%E5%8D%A1%E7%89%87"
    )
    const dere = storyLink("播放站", "https://derestory.icedn.com/?script=1")

    expect(partitionStoryLinks([bili, wiki, dere])).toEqual({
      primary: [bili],
      externalReference: [wiki],
      externalPlayer: [dere],
    })
    expect(hasStorySource([wiki])).toBe(false)
    expect(storyCardSourceSummary([wiki])).toBe("外链 Wiki")
    expect(storyCardSourceSummary([wiki, dere])).toBe("外链 Wiki · 外链播放站")
    expect(storyCardSourceSummary([bili, wiki])).toBe("1 个来源 · 含Wiki")
    expect(storyCardSourceSummary([bili, wiki, dere])).toBe(
      "1 个来源 · 含Wiki、播放站"
    )
  })

  it("names the external player site from its links", () => {
    const dere = storyLink("播放站", "https://derestory.icedn.com/?script=1")
    const other = storyLink("播放站", "https://example.com/player")

    expect(externalPlayerSite([dere, dere])).toEqual({
      badge: "CGSS-Story-List",
      title: "CGSS 在线播放站",
    })
    expect(externalPlayerSite([dere, other]).title).toBe("外链播放站")
  })

  it("describes cards without an included story video for screen readers", () => {
    const card = (links: ReturnType<typeof storyLink>[]) =>
      makeWikiPublicStoryCard({ name: "【测试卡】", links })

    expect(
      storyCardAccessibleLabel(
        card([storyLink("剧情", "https://www.bilibili.com/video/BV1")])
      )
    ).toBeUndefined()
    expect(
      storyCardAccessibleLabel(
        card([storyLink("播放站", "https://derestory.icedn.com/?script=1")])
      )
    ).toBe("【测试卡】，暂无剧情视频，可在外链播放站阅读")
    expect(
      storyCardAccessibleLabel(
        card([storyLink("Wiki", "https://wiki.biligame.com/idolmaster/1")])
      )
    ).toBe("【测试卡】，暂无剧情视频，仅有外链 Wiki")
    expect(storyCardAccessibleLabel(card([]))).toBe("【测试卡】，暂无剧情来源")
  })
})

describe("Idol profile links", () => {
  it("builds lookup links for covered projects and people", () => {
    expect(
      idolProfileUrl("https://profile.example.test/", "765", "idol", "天海春香")
    ).toBe(
      "https://profile.example.test/profile?agency=765&idol=%E5%A4%A9%E6%B5%B7%E6%98%A5%E9%A6%99"
    )
    // The 765 cast pages are stored with the "other" kind.
    expect(idolProfileUrl("/idols/", "765", "other", "玲音")).toBe(
      "/idols/profile?agency=765&idol=%E7%8E%B2%E9%9F%B3"
    )
  })

  it("hides the link when unconfigured, unsafe or out of scope", () => {
    expect(idolProfileUrl(undefined, "ml", "idol", "春日未来")).toBeNull()
    expect(idolProfileUrl("  ", "ml", "idol", "春日未来")).toBeNull()
    expect(idolProfileUrl("javascript:alert(1)", "ml", "idol", "x")).toBeNull()
    expect(idolProfileUrl("//evil.example", "ml", "idol", "x")).toBeNull()
    expect(idolProfileUrl("/", "765", "other", "音无小鸟")).toBeNull()
    expect(idolProfileUrl("/", "other", "idol", "春日未来")).toBeNull()
    expect(idolProfileUrl("/", "ml", "story", "主线剧情")).toBeNull()
    expect(idolProfileUrl("/", "sidem", "unit", "W")).toBeNull()
  })
})

describe("SideM story unit members", () => {
  it("matches the SideM roster by localized unit name and keeps member order", () => {
    const catalog = makeNamecardCharacterCatalog({
      agencies: [makeNamecardCharacterCatalogAgency({ id: 5, code: "sidem" })],
      units: [
        makeNamecardCharacterCatalogUnit({
          nameCn: "Café Parade",
          agencyIds: [2],
        }),
        makeNamecardCharacterCatalogUnit({
          id: 2,
          nameCn: "CafeParade",
          agencyIds: [5],
          memberIds: [5, 3],
        }),
      ],
      characters: [
        makeNamecardCharacterCatalogEntry({ id: 3, nameCn: "水嶋咲" }),
        makeNamecardCharacterCatalogEntry({ id: 5, nameCn: "神谷幸广" }),
      ],
    })

    expect(
      sideMStoryUnitMembers(catalog, "Café Parade").map(({ nameCn }) => nameCn)
    ).toEqual(["神谷幸广", "水嶋咲"])
    expect(sideMStoryUnitMembers(catalog, "朗读剧")).toEqual([])
  })

  it("lists the guest characters of a collaboration page", () => {
    expect(
      storyPageGuestProfiles("ml", "346").map(
        ({ agencyCode, name }) => `${agencyCode}:${name}`
      )
    ).toEqual(["cg:一之濑志希", "cg:宫本芙蕾德莉卡"])
    expect(storyPageGuestProfiles("ml", "春日未来")).toEqual([])
    // The page itself still has no profile link of its own.
    expect(idolProfileUrl("/", "ml", "other", "346")).toBeNull()
  })
})

describe("Story card layout rules", () => {
  it("keeps named layouts and defaults other categories", () => {
    expect(storyCardAspectRatio("P卡")).toBe("9 / 16")
    expect(isPortraitStoryCategory("竖卡")).toBe(true)
    expect(storyCardAspectRatio("enza主线")).toBe("2.8 / 1")
    expect(storyCardAspectRatio("enza组合剧情")).toBe("2.8 / 1")
    expect(storyCardAspectRatio("enza节日剧情")).toBe("2.8 / 1")
    expect(storyCardAspectRatio("scsp活动")).toBe("2.8 / 1")
    expect(storyCardColumns("scsp活动")).toBe(
      "repeat(auto-fill, minmax(280px, 1fr))"
    )
    expect(storyCardAspectRatio("enzaP卡")).toBe("16 / 9")
    expect(isPortraitStoryCategory("enzaP卡")).toBe(false)
    expect(storyCardColumns("活动剧情")).toBe(
      "repeat(auto-fill, minmax(240px, 1fr))"
    )
  })

  it("matches category names regardless of width, spacing and case", () => {
    expect(storyCardAspectRatio(" Ｐ卡 ")).toBe("9 / 16")
    expect(storyCardAspectRatio("ENZA主线")).toBe("2.8 / 1")
  })

  it("uses wide banner layout for GK event and special categories without affecting other agencies", () => {
    expect(storyCardAspectRatio("活动", "gk")).toBe("2.8 / 1")
    expect(storyCardAspectRatio("特别剧情", "GK")).toBe("2.8 / 1")
    expect(storyCardAspectRatio("生日剧情", "gk")).toBe("2.8 / 1")
    expect(storyCardColumns("活动", "gk")).toBe(
      "repeat(auto-fill, minmax(280px, 1fr))"
    )
    expect(storyCardAspectRatio("活动", "cg")).toBe("16 / 9")
    expect(storyCardAspectRatio("生日剧情", "cg")).toBe("16 / 9")
    expect(storyCardAspectRatio("活动")).toBe("16 / 9")
  })
})

describe("Story category anchors", () => {
  const categories = [
    { name: "主线", cards: [] },
    { name: "活动", cards: [] },
    { name: "卡面", cards: [] },
  ]

  it("uses the position in the full list so filtering keeps links stable", () => {
    expect(storyCategoryAnchorId(categories, "卡面")).toBe("story-category-2")
    expect(storyCategoryAnchorId(categories, "主线")).toBe("story-category-0")
  })
})
