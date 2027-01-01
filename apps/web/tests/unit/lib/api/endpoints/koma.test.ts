import { beforeEach, describe, expect, it } from "vitest"
import {
  deleteAdminKomaComic,
  deleteAdminKomaTranslation,
  getKomaCatalog,
  saveAdminKomaComic,
  saveAdminKomaTranslation,
} from "~/lib/api/endpoints/koma"
import { CSRF_HEADER_NAME } from "~/lib/api/request"
import {
  installFetchMock,
  requestDetails,
} from "@/tests/unit/support/api-client"
import { setCsrfCookie } from "@/tests/unit/support/auth-cookies"

const image = {
  image: "/uploads/koma/a.webp",
  thumb: "/uploads/koma/thumb/a.webp",
  width: 480,
  height: 1400,
}
const stamp = {
  sourceHash: "a".repeat(64),
  updatedAt: "2026-12-23T00:00:00.000Z",
}

describe("koma endpoints", () => {
  beforeEach(() => setCsrfCookie("backoffice", "koma-csrf"))

  it("reads the static catalog from the comic site", async () => {
    const catalog = {
      sheets: ["face/ml.webp"],
      groups: [["princess", "Princess"]],
      kinds: { "4koma": "四格" },
      idols: [{ k: "arisa", n: "松田亚利沙", j: "松田亜利沙" }],
      comics: [["4koma_0841", 841, "題", [0], "2026-01-01", "4koma"]],
    }
    const mock = installFetchMock().mockResolvedValueOnce(
      Response.json(catalog)
    )
    expect(await getKomaCatalog("ml").send()).toMatchObject(catalog)
    expect(requestDetails(mock.mock.calls[0]).url).toContain(
      "/koma/data/ml.json"
    )
  })

  it("sends a translation as metadata plus image with CSRF", async () => {
    const translation = { id: "4koma_0841", title: "译", ...image, ...stamp }
    const mock = installFetchMock().mockResolvedValueOnce(
      Response.json({ success: true, translation })
    )
    const file = new File(["png"], "841 译.png", { type: "image/png" })
    await saveAdminKomaTranslation(
      "ml",
      "4koma_0841",
      { kind: "4koma", title: "译" },
      file
    ).send()
    const details = requestDetails(mock.mock.calls[0])
    expect(details.method).toBe("PUT")
    expect(details.url).toContain("/api/admin/koma/ml/translations/4koma_0841")
    expect(details.headers.get(CSRF_HEADER_NAME)).toBe("koma-csrf")
    const body = details.body as FormData
    expect([...body.keys()]).toEqual(["metadata", "image"])
    expect(JSON.parse(body.get("metadata") as string)).toEqual({
      kind: "4koma",
      title: "译",
    })
  })

  it("leaves the image out when only the text of a comic changes", async () => {
    const metadata = { title: "新", date: "2026-12", cast: ["arisa"] }
    const comic = {
      id: "new_4koma_900",
      kind: "4koma",
      number: 900,
      ...metadata,
      ...image,
      ...stamp,
    }
    const mock = installFetchMock()
      .mockResolvedValueOnce(Response.json({ success: true, comic }))
      .mockResolvedValueOnce(Response.json({ success: true }))
    await saveAdminKomaComic("ml", "4koma", 900, metadata, null).send()
    const saved = requestDetails(mock.mock.calls[0])
    expect(saved.url).toContain("/api/admin/koma/ml/comics/4koma/900")
    expect([...(saved.body as FormData).keys()]).toEqual(["metadata"])
    await deleteAdminKomaTranslation("ml", comic.id).send()
    expect(requestDetails(mock.mock.calls[1]).method).toBe("DELETE")
  })

  it("sends mode on comic saves and migration header when deleting superseded comics", async () => {
    const metadata = { title: "新", date: "2026-12", cast: ["arisa"] }
    const comic = {
      id: "new_4koma_900",
      kind: "4koma",
      number: 900,
      ...metadata,
      ...image,
      ...stamp,
    }
    const mock = installFetchMock()
      .mockResolvedValueOnce(Response.json({ success: true, comic }))
      .mockResolvedValueOnce(Response.json({ success: true }))
    await saveAdminKomaComic(
      "ml",
      "4koma",
      900,
      metadata,
      null,
      "create"
    ).send()
    const saved = requestDetails(mock.mock.calls[0])
    const body = saved.body as FormData
    expect(body.get("mode")).toBe("create")
    await deleteAdminKomaComic("ml", "4koma", 900, {
      migrateTranslationTo: "4koma_0900",
    }).send()
    const deleted = requestDetails(mock.mock.calls[1])
    expect(deleted.method).toBe("DELETE")
    expect(deleted.headers.get("X-Koma-Migrate-Translation-To")).toBe(
      "4koma_0900"
    )
  })
})
