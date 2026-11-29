import { describe, expect, it } from "vitest"

import {
  appReleaseVersion,
  artifactName,
  parseAppReleaseArguments,
  previewVersion,
  stableReleaseVersion,
} from "@/scripts/app-release.js"

describe("app release arguments", () => {
  it("accepts a stable release version without a suffix", () => {
    const options = parseAppReleaseArguments([
      "ios",
      "--release-version",
      "0.1.0",
      "--build-number",
      "480000",
    ])

    expect(options).toMatchObject({
      platform: "ios",
      releaseVersion: "0.1.0",
      versionSuffix: "",
      buildNumber: 480000,
    })
  })

  it("keeps preview releases working", () => {
    const options = parseAppReleaseArguments([
      "android",
      "--version-suffix",
      "202611291930",
      "--build-number",
      "480000",
    ])

    expect(options).toMatchObject({
      releaseVersion: "",
      versionSuffix: "202611291930",
    })
  })

  it("requires exactly one release mode", () => {
    expect(() =>
      parseAppReleaseArguments(["ios", "--build-number", "1"])
    ).toThrow(/正式构建需要 --release-version/)
    expect(() =>
      parseAppReleaseArguments([
        "ios",
        "--release-version",
        "0.1.0",
        "--version-suffix",
        "202611291930",
        "--build-number",
        "1",
      ])
    ).toThrow(/只能二选一/)
  })

  it("rejects versions that are not stable semver", () => {
    for (const version of ["01.0.0", "1.0", "1.0.0-preview.1", "v1.0.0"]) {
      expect(() => stableReleaseVersion(version)).toThrow(/X\.Y\.Z/)
    }
  })
})

describe("app release versioning", () => {
  it("uses the declared stable version and refuses a mismatch", () => {
    const options = { releaseVersion: "0.1.0", versionSuffix: "" }

    expect(appReleaseVersion("0.1.0", options)).toBe("0.1.0")
    expect(() => appReleaseVersion("0.2.0", options)).toThrow(
      /与 tauri\.conf\.json 的 version 0\.2\.0 不一致/
    )
  })

  it("keeps preview versioning unchanged", () => {
    expect(previewVersion("0.1.0", "202611291930")).toBe(
      "0.1.0-preview.202611291930"
    )
  })

  it("names stable and preview assets differently", () => {
    expect(
      artifactName("ios", { releaseVersion: "0.1.0", versionSuffix: "" })
    ).toBe("imsweb-ios-0.1.0.ipa")
    expect(
      artifactName("android", { releaseVersion: "0.1.0", versionSuffix: "" })
    ).toBe("imsweb-android-0.1.0.apk")
    expect(
      artifactName("ios", { releaseVersion: "", versionSuffix: "202611291930" })
    ).toBe("imsweb-preview-ios-202611291930.ipa")
  })
})
