export const appRelease = {
  version: "0.1.1",
  tag: "app-v0.1.1",
  releasedOn: "2026-12-05",
  repositoryUrl: "https://github.com/imas-fan-dev/IMSWeb",
} as const

export const appReleaseUrl = `${appRelease.repositoryUrl}/releases/tag/${appRelease.tag}`

const downloadBase = `${appRelease.repositoryUrl}/releases/download/${appRelease.tag}`

export const appDownloads = [
  {
    platform: "ios",
    name: "iOS",
    fileName: `imsweb-ios-${appRelease.version}.ipa`,
    extension: ".ipa",
    summary:
      "适用于 iPhone 与 iPad。未签名安装包，通过 iLoader 使用你的 Apple ID 完成签名。",
    requirement: "iOS 15 或更新版本",
    installation: "iLoader 自助签名",
    note: "免费 Apple ID 的签名有效期为 7 天，到期前重新签名即可，应用数据会保留。",
  },
  {
    platform: "android",
    name: "Android",
    fileName: `imsweb-android-${appRelease.version}.apk`,
    extension: ".apk",
    summary:
      "直接安装的 APK。首次安装需要允许浏览器或文件管理器安装未知来源应用。",
    requirement: "Android 7.0 或更新版本",
    installation: "直接安装",
    note: "后续正式版本可直接覆盖安装并保留本地数据；若装过预览包，因签名不同需先卸载。",
  },
] as const

export function downloadUrl(fileName: string) {
  return `${downloadBase}/${fileName}`
}

export const appReleaseNotes = [
  "修复 App 中活动及资讯的正文图片无法加载的问题。",
] as const
