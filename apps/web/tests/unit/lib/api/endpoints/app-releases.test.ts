import type { GithubRelease } from "@imsweb/contracts/app-releases"
import { beforeEach, describe, expect, it, vi } from "vitest"

const apiUrl = "https://api.github.com/repos/imas-fan-dev/IMSWeb/releases"

function release(tag: string, overrides: Partial<GithubRelease> = {}) {
  const version = tag.replace(/^app-v/, "")
  return {
    tag_name: tag,
    draft: false,
    prerelease: false,
    published_at: "2027-02-01T07:00:00Z",
    assets: [
      `imsweb-ios-${version}.ipa`,
      `imsweb-android-${version}.apk`,
      "SHA256SUMS",
    ].map((name) => ({ name, state: "uploaded", size: 100 })),
    ...overrides,
  } satisfies GithubRelease
}

describe("GitHub App releases", () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it("finds the highest complete stable App release across pages and shares its result", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json(
          [
            release("v9.0.0"),
            release("app-v8.0.0-rc.1"),
            release("app-v7.0.0", { prerelease: true }),
            release("app-v6.0.0", { draft: true }),
            release("app-v5.0.0", { published_at: null }),
            release("app-v4.0.0", {
              assets: release("app-v4.0.0").assets.slice(0, 2),
            }),
            release("app-v1.9.0"),
          ],
          { headers: { Link: `<${apiUrl}?per_page=100&page=2>; rel="next"` } }
        )
      )
      .mockResolvedValueOnce(Response.json([release("app-v1.10.0")]))
    vi.stubGlobal("fetch", fetchMock)

    const { getLatestAppRelease } =
      await import("~/lib/api/endpoints/app-releases")
    const first = getLatestAppRelease()
    const second = getLatestAppRelease()

    await expect(first).resolves.toMatchObject({
      version: "1.10.0",
      releasedOn: "2027-02-01",
      url: "https://github.com/imas-fan-dev/IMSWeb/releases/tag/app-v1.10.0",
    })
    await expect(second).resolves.toEqual(await first)
    await expect(getLatestAppRelease()).resolves.toEqual(await first)
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `${apiUrl}?per_page=100&page=1`,
      `${apiUrl}?per_page=100&page=2`,
    ])
  })

  it("retries after a rate limit response and reports when no complete release exists", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          Response.json({ message: "API rate limit exceeded" }, { status: 403 })
        )
        .mockResolvedValueOnce(
          Response.json([
            release("app-v2.0.0", {
              assets: release("app-v2.0.0").assets.map((asset) => ({
                ...asset,
                size: 0,
              })),
            }),
          ])
        )
    )
    const { getLatestAppRelease } =
      await import("~/lib/api/endpoints/app-releases")

    await expect(getLatestAppRelease()).rejects.toThrow(
      "API rate limit exceeded"
    )
    await expect(getLatestAppRelease()).resolves.toBeNull()
  })
})
