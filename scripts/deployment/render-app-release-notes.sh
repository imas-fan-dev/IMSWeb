#!/usr/bin/env bash
# Renders the GitHub Release body for an official app build. Output is plain
# user-facing installation instructions; it carries no secrets and is safe to
# print into CI logs and release notes.
set -euo pipefail

version="${1:?usage: render-app-release-notes.sh <X.Y.Z>}"

cat <<EOF
## IMSWeb App v${version}

首个正式版本。iOS 与 Android 使用同一版本号，两份安装包与校验文件一起发布在本 Release。

| 平台 | 文件 | 说明 |
| --- | --- | --- |
| iOS | \`imsweb-ios-${version}.ipa\` | 未签名，需要 Sideloadly 自助签名 |
| Android | \`imsweb-android-${version}.apk\` | 已签名，可直接安装 |
| 校验 | \`SHA256SUMS\` | 两份安装包的 SHA-256 |

### 更新内容

EOF

if [[ "$version" == "0.1.0" ]]; then
  cat <<EOF
- 首个正式版本，与 Web 端同期内容。
- 手机端底部导航，iOS 26 设备使用原生玻璃底栏。
- 支持 OAuth 深链登录回流、扫码与系统浏览器打开外链。
- 适配设备安全区、手势缩放，并统一跨域媒体加载。

EOF
else
  cat <<EOF
- 维护版本，包含自上一版本以来的修复与改进。

EOF
fi

cat <<EOF
### 安装

**iOS**：在电脑上安装 [Sideloadly](https://sideloadly.io/)，连接设备后把 \`.ipa\` 拖入窗口，
使用自己的 Apple ID 完成签名；安装后在“设置 → 通用 → VPN 与设备管理”信任开发者证书。
免费 Apple ID 的签名有效期为 7 天，到期前重新签名即可，应用数据会保留。

**Android**：下载 \`.apk\` 后允许浏览器或文件管理器安装未知来源应用，打开安装包即可。
后续正式版本可以直接覆盖安装；如果之前装过预览包，需要先卸载（签名不同），再安装正式版。

完整说明与常见问题见 <https://idol-master.top/app>。

### 已知限制

部分以站点绝对路径引用的历史图片在 App 内可能无法显示；主要浏览、账号与社区功能不受影响。
iOS 安装包未签名，尚未上架 App Store 或 Google Play。

### 校验

下载后可在同一目录运行 \`sha256sum -c SHA256SUMS\` 校验文件完整性。
EOF
