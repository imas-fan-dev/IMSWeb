export type ReleasePlatform = "ios" | "android"

export interface AppReleaseOptions {
  help: boolean
  platform: ReleasePlatform
  releaseVersion: string
  versionSuffix: string
  buildNumber: number
  out: string
  keystore: string
  keystorePass: string
  keyAlias: string
  keyPass: string
}

export type ReleaseVersionOptions = Pick<
  AppReleaseOptions,
  "releaseVersion" | "versionSuffix"
>

export const RELEASE_PLATFORMS: readonly ReleasePlatform[]
export const ANDROID_MAX_VERSION_CODE: number
export const IOS_MAX_BUILD_NUMBER: number
export const STABLE_VERSION_PATTERN: RegExp

export function parseAppReleaseArguments(argv: string[]): AppReleaseOptions
export function basePreviewVersion(rawVersion: string): string
export function stableReleaseVersion(rawVersion: string): string
export function previewVersion(
  rawVersion: string,
  versionSuffix: string
): string
export function appReleaseVersion(
  rawVersion: string,
  options: ReleaseVersionOptions
): string
export function artifactName(
  platform: ReleasePlatform,
  options: ReleaseVersionOptions
): string
export function runAppRelease(
  argv?: string[],
  environment?: NodeJS.ProcessEnv
): number
