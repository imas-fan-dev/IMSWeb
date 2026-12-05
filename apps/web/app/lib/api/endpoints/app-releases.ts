import {
  githubReleaseErrorSchema,
  githubReleaseListSchema,
  type GithubRelease,
} from "@imsweb/contracts/app-releases"

import { parsed } from "../parsed"

const repo = "imas-fan-dev/IMSWeb"
export const appReleasesUrl = `https://github.com/${repo}/releases`

const appTag = /^app-v((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))$/
const releaseCacheMs = 5 * 60 * 1000

type AppDownloadAsset = { fileName: string; url: string }
export type AppRelease = {
  version: string
  releasedOn: string
  url: string
  downloads: Record<"ios" | "android", AppDownloadAsset>
}

function toAppRelease(release: GithubRelease): AppRelease | null {
  const version = appTag.exec(release.tag_name)?.[1]
  if (
    !version ||
    release.draft ||
    release.prerelease ||
    !release.published_at
  ) {
    return null
  }

  const ios = `imsweb-ios-${version}.ipa`
  const android = `imsweb-android-${version}.apk`
  const uploaded = new Set(
    release.assets
      .filter(({ state, size }) => state === "uploaded" && size > 0)
      .map(({ name }) => name)
  )
  if (![ios, android, "SHA256SUMS"].every((name) => uploaded.has(name))) {
    return null
  }

  const base = `${appReleasesUrl}/download/${release.tag_name}`
  return {
    version,
    releasedOn: release.published_at.slice(0, 10),
    url: `${appReleasesUrl}/tag/${release.tag_name}`,
    downloads: {
      ios: { fileName: ios, url: `${base}/${ios}` },
      android: { fileName: android, url: `${base}/${android}` },
    },
  }
}

function isNewerVersion(candidate: string, current: string) {
  const currentParts = current.split(".").map(BigInt)
  for (const [index, part] of candidate.split(".").map(BigInt).entries()) {
    if (part !== currentParts[index]) return part > currentParts[index]
  }
  return false
}

async function fetchLatestAppRelease(): Promise<AppRelease | null> {
  const signal = AbortSignal.timeout(8000)
  let latest: AppRelease | null = null
  let hasNextPage = true

  for (let page = 1; hasNextPage; page += 1) {
    const response = await fetch(
      `https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`,
      { credentials: "omit", redirect: "error", signal }
    )
    if (!response.ok) {
      const error = parsed(githubReleaseErrorSchema).transform(
        await response.json()
      )
      throw new Error(error.message)
    }

    const releases = parsed(githubReleaseListSchema).transform(
      await response.json()
    )
    for (const release of releases) {
      const candidate = toAppRelease(release)
      if (
        candidate &&
        (!latest || isNewerVersion(candidate.version, latest.version))
      ) {
        latest = candidate
      }
    }
    hasNextPage = /;\s*rel="next"/.test(response.headers.get("link") ?? "")
  }
  return latest
}

let inFlight: Promise<AppRelease | null> | undefined
let cached: { release: AppRelease | null; expiresAt: number } | undefined

export function getLatestAppRelease(): Promise<AppRelease | null> {
  if (cached && cached.expiresAt > Date.now())
    return Promise.resolve(cached.release)

  inFlight ??= fetchLatestAppRelease()
    .then((release) => {
      cached = { release, expiresAt: Date.now() + releaseCacheMs }
      return release
    })
    .finally(() => {
      inFlight = undefined
    })
  return inFlight
}
