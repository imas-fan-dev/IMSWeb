import { z } from "zod"

const githubReleaseAssetSchema = z.looseObject({
  name: z.string(),
  state: z.string(),
  size: z.number().int().nonnegative(),
})

// GitHub includes fields the download page does not consume. Preserve them.
export const githubReleaseListSchema = z.array(
  z.looseObject({
    tag_name: z.string(),
    draft: z.boolean(),
    prerelease: z.boolean(),
    published_at: z.iso.datetime().nullable(),
    assets: z.array(githubReleaseAssetSchema),
  })
)
export type GithubRelease = z.infer<typeof githubReleaseListSchema>[number]

export const githubReleaseErrorSchema = z.looseObject({ message: z.string() })
