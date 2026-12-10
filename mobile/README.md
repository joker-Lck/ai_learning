# 启智 AI — iOS / Android 应用（Capacitor）

基于现有 Web 前端打包的**双端安装包**：风格与功能与 Web 完全一致，小屏排版已适配。

| 平台 | 工程目录 | 产物 |
|------|----------|------|
| Android | `mobile/android/` | APK / AAB |
| iOS | `mobile/ios/` | Xcode 工程 → IPA |

- 包名 / Bundle ID：`com.qizhi.aiteaching`
- 应用名：启智AI

## 目录结构

```
mobile/
  capacitor.config.json   # Capacitor 配置
  www/                    # Web 静态产物（由 frontend 构建同步）
  android/                # Android 原生工程
  ios/                    # iOS 原生工程
  scripts/sync-web.js     # 同步 frontend 导出 → www
```

## 前置条件

- Node.js 18+
- **Android**：Android Studio + JDK 17（用于出 APK/AAB）
- **iOS**：macOS + Xcode + CocoaPods（`sudo gem install cocoapods`）

## 构建步骤

### 1. 构建 Web 并同步到应用壳

```bash
cd mobile

# 设置后端 API 地址（打进包内，必须是手机可访问的地址）
# Android 模拟器访问本机后端用 10.0.2.2；真机用局域网 IP 或公网域名
$env:NEXT_PUBLIC_API_URL = "http://192.168.1.100:8000/api"   # PowerShell
# export NEXT_PUBLIC_API_URL=http://192.168.1.100:8000/api  # bash

npm run build:web   # 构建 frontend 静态导出
npm run sync        # 同步到 www/ 并 cap sync
```

### 2. Android 出包

```bash
cd mobile
npx cap sync android

# 调试：用 Android Studio 打开
npx cap open android

# 或命令行出 debug APK
cd android && ./gradlew assembleDebug
# 产物：android/app/build/outputs/apk/debug/app-debug.apk
```

### 3. iOS 出包（需 Mac）

```bash
cd mobile
npx cap sync ios
npx cap open ios
# 在 Xcode 中选择真机 / 模拟器运行，或 Archive → 导出 IPA
```

首次 iOS 构建需：

```bash
cd ios/App && pod install
```

## 后端连接

静态壳内的 API 地址在**构建时**写入 `NEXT_PUBLIC_API_URL`。请保证：

1. 后端已启动，且手机/模拟器能访问该地址  
2. 后端 CORS 已允许原生 WebView 来源（`capacitor://localhost` / `https://localhost`）  
   — 已在 `backend/main.py` 默认 `ALLOWED_ORIGINS` 中加入  

开发调试建议：

| 场景 | API 地址示例 |
|------|----------------|
| Android 模拟器 → 本机后端 | `http://10.0.2.2:8000/api` |
| 真机 → 同一局域网电脑 | `http://192.168.x.x:8000/api` |
| 公网部署 | `https://api.example.com/api` |

## 连接已部署 Web（可选）

若希望 App 内直接打开线上 Web（不打包静态文件）：

```bash
$env:APP_SERVER_URL = "https://your-web-host"
npm run sync
```

并在 `capacitor.config.json` 中临时加入：

```json
"server": { "url": "https://your-web-host", "cleartext": true }
```

## 版本号

| 位置 | 文件 |
|------|------|
| Android versionName/versionCode | `mobile/android/app/build.gradle` |
| iOS | Xcode → General → Identity |
| Web 展示版本 | `NEXT_PUBLIC_APP_VERSION` |

## 注意事项

- 出包前务必重新 `npm run sync`，否则 App 内仍是旧页面  
- iOS 上架需 Apple 开发者账号与证书  
- Android 正式发布建议 `assembleRelease` + 正式签名（`signingConfigs`）  
- 纯局域网 HTTP 仅建议开发/内网演示；对外请用 HTTPS  
