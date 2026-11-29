# 正式 App 发布

> 文档类型：运维
> 状态：Active
> 权威来源：`.github/workflows/release-app.yml`、`apps/web/scripts/app-release.js`、`apps/web/src-tauri/tauri.conf.json`

本文件描述如何把主线上的 Tauri 移动外壳构建成 iOS/Android 正式安装包，并把两份产物发布到
同一个 GitHub Release。分发方式是 GitHub 直接下载，不是 App Store 或 Google Play 上架；
应用商店签名、证书续期和灰度策略不在本文件范围内。预览分发见
[预览 App 发布](preview-app-release.md)，设备前置依赖与本地安装见
[App 设备安装与前置依赖](../development/app-device-delivery.md)。

## 1. 产物与版本

一次正式发布只产生一个 tag、一个 Release，包含：

| 平台 | 文件 | 签名 |
| --- | --- | --- |
| iOS | `imsweb-ios-<版本>.ipa` | 未签名，由用户用 Sideloadly 自助签名 |
| Android | `imsweb-android-<版本>.apk` | 受管上传密钥签名，可直接安装 |
| 校验 | `SHA256SUMS` | 两份安装包的 SHA-256 |

版本号以 `apps/web/src-tauri/tauri.conf.json` 的 `version` 为准，必须是 `X.Y.Z`。tag 固定为
`app-v<版本>`，Release 标题固定为 `IMSWeb App v<版本>`。iOS `CFBundleVersion` 与 Android
`versionCode` 使用同一个构建号：从 `2026-01-01T00:00:00Z` 起算的分钟数，保持在两个平台的
32 位上限内。

正式模式与预览模式共用 `apps/web/scripts/app-release.js`。正式模式要求
`--release-version`，并拒绝 `--version-suffix`；Android 还必须显式提供 `--keystore`，
且只接受未签名 APK，避免误用本地 debug 签名。

## 2. 签名密钥

正式 Android 上传密钥只保存在 GitHub 的 `app-release` environment 中：

| Secret | 内容 |
| --- | --- |
| `APP_RELEASE_ANDROID_KEYSTORE_BASE64` | 密钥库文件的 base64 |
| `APP_RELEASE_ANDROID_KEYSTORE_PASSWORD` | 密钥库口令 |
| `APP_RELEASE_ANDROID_KEY_ALIAS` | 密钥别名 |
| `APP_RELEASE_ANDROID_KEY_PASSWORD` | 密钥口令 |

密钥库必须在仓库之外离线备份。丢失密钥后，已安装用户无法覆盖升级到新包，只能卸载重装。
不要使用 `~/.android/debug.keystore` 或 `PREVIEW_ANDROID_KEYSTORE_BASE64` 作为正式签名；
预览密钥只用于预览分发。

本地可这样生成并上传（口令用密码管理器生成，不要写进仓库或 shell 历史）：

```sh
umask 077
keytool -genkeypair -v \
  -keystore "$HOME/.config/imsweb/app-release.keystore" \
  -alias imsweb-release \
  -keyalg RSA -keysize 4096 -validity 10000 \
  -dname "CN=IMSWeb, OU=Mobile, O=IMSWeb, C=CN"

base64 -w0 "$HOME/.config/imsweb/app-release.keystore" \
  | gh secret set APP_RELEASE_ANDROID_KEYSTORE_BASE64 --env app-release
```

`app-release` environment 的部署策略只允许 `app-v*.*.*` tag，因此 tag 推送后构建会自动开始；
其他分支和普通 `v*.*.*` tag 不能使用这组密钥。

## 3. 发布步骤

1. 修改 `apps/web/src-tauri/tauri.conf.json` 的 `version`，提交并合并到 `main`。
2. 等 `main` 上的 CI（job `Validate repository`）通过。发布 workflow 会校验该提交存在成功的
   CI push run，没有通过就直接失败。
3. 在 `main` 的最新提交上打 tag 并推送：

   ```sh
   version="0.1.0"
   git tag "app-v${version}"
   git push origin "app-v${version}"
   ```

4. `Release app` workflow 会并行构建两端，先创建 draft Release，上传两份产物和
   `SHA256SUMS`，最后才取消 draft 并标记 latest。任何一端构建失败都不会产生公开 Release。
5. 在 Actions 和 Releases 页面确认 Release 不是 prerelease，Assets 正好是两份安装包加
   校验文件。

也可以在 Actions 页面手动运行 `Release app`，填写已经存在的版本号和确认框；手动运行只
复用已存在的 `app-v<版本>` tag，不会创建 tag。

## 4. Web 下载页

Web 端 `/app` 页面由 `apps/web/app/pages/app/app-release.ts` 提供版本号、tag、文件名和
下载地址。发布新版本时同步修改该文件的 `appRelease.version`、`tag`、`releasedOn` 和
`appDownloads` 文件名，否则页面会指向不存在的 Assets。

`app-v*` tag 不触发生产 Web 发布。要让新页面或新版本号上线，需要再走一次 Web 发布：
在 `main` 上推送 `v*.*.*` tag（例如 `v5.0.7`），或在 Actions 手动运行
`Deploy production`。顺序上先发布 App、确认 Assets 可下载，再发布 Web，避免页面先上线
而下载链接 404。

## 5. 失败处理

- 两端构建任一失败：公开 Release 不存在，修复后重新推送同一个 tag 不会触发（tag 已存在）；
  删除远端 tag 后重推，或手动运行 workflow。
- draft Release 已存在：workflow 会复用并覆盖其 Assets，然后重新发布。
- 已发布的 Release 不会覆盖。需要撤回时先 `gh release delete <tag>` 并删除 tag，再重新发布；
  已下载的旧包不受影响。
- iOS 包始终未签名；签名失效、7 天有效期和企业证书问题由用户侧 Sideloadly 处理。
