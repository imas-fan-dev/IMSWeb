export const appDownloads = [
  {
    platform: "ios",
    name: "iOS",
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
    extension: ".apk",
    summary:
      "直接安装的 APK。首次安装需要允许浏览器或文件管理器安装未知来源应用。",
    requirement: "Android 7.0 或更新版本",
    installation: "直接安装",
    note: "后续正式版本可直接覆盖安装并保留本地数据；若装过预览包，因签名不同需先卸载。",
  },
] as const
