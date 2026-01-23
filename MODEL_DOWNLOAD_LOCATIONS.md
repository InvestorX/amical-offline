# Model Download Locations / モデルダウンロード箇所の特定

This document identifies where model downloads occur in the Amical Offline application after startup.

このドキュメントは、Amical Offlineアプリケーションの起動後にモデルのダウンロードが発生する箇所を特定します。

## Overview / 概要

The application is an **Electron-based desktop application** that downloads Whisper speech-to-text models for local transcription.

このアプリケーションは、ローカル文字起こしのためにWhisper音声認識モデルをダウンロードする**Electronベースのデスクトップアプリケーション**です。

## Key Files / 主要ファイル

### 1. Model Service - Core Download Logic / モデルサービス - ダウンロードのコアロジック

**File / ファイル:** `apps/desktop/src/services/model-service.ts`

This is the **main service** that handles all model downloads.

これはすべてのモデルダウンロードを処理する**メインサービス**です。

**Key Function / 主要関数:** `downloadModel(modelId: string)` (Line 362)

```typescript
async downloadModel(modelId: string): Promise<void> {
  // Gets model metadata from AVAILABLE_MODELS
  // AVAILABLE_MODELSからモデルメタデータを取得
  const model = AVAILABLE_MODELS.find((m) => m.id === modelId);
  
  // Downloads from model.downloadUrl using fetch API
  // fetch APIを使用してmodel.downloadUrlからダウンロード
  const response = await fetch(model.downloadUrl, {
    signal: abortController.signal,
    headers: {
      "User-Agent": getUserAgent(),
    },
  });
  
  // Saves to local filesystem in models directory
  // modelsディレクトリのローカルファイルシステムに保存
  const downloadPath = path.join(this.modelsDirectory, model.filename);
  const fileStream = fs.createWriteStream(downloadPath);
  
  // Emits progress events during download
  // ダウンロード中に進捗イベントを発行
  this.emit("download-progress", modelId, progress);
}
```

**Download Location / ダウンロード先:**
- Models are saved to: `app.getPath("userData") + "/models/"` (Line 72)
- モデルの保存先: `app.getPath("userData") + "/models/"`
- This typically resolves to user's application data directory
- これは通常、ユーザーのアプリケーションデータディレクトリに解決されます

### 2. Model Constants - Download URLs / モデル定数 - ダウンロードURL

**File / ファイル:** `apps/desktop/src/constants/models.ts`

This file defines **all available models** and their download URLs.

このファイルは**利用可能なすべてのモデル**とそのダウンロードURLを定義します。

**Key Constant / 主要定数:** `AVAILABLE_MODELS` (Line 119)

```typescript
export const AVAILABLE_MODELS: AvailableWhisperModel[] = [
  {
    id: "whisper-tiny",
    name: "Whisper Tiny",
    downloadUrl: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin",
    filename: "ggml-tiny.bin",
    size: 77.7 * 1024 * 1024, // ~78 MB
    checksum: "bd577a113a864445d4c299885e0cb97d4ba92b5f",
    // ... more metadata
  },
  {
    id: "whisper-base",
    downloadUrl: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin",
    // ...
  },
  // Additional models: small, medium, large-v3, large-v3-turbo
  // 追加モデル: small、medium、large-v3、large-v3-turbo
];
```

**Download Source / ダウンロード元:**
- All models are downloaded from **HuggingFace** repository
- すべてのモデルは**HuggingFace**リポジトリからダウンロードされます
- URL pattern: `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-{model}.bin`

### 3. Onboarding UI - User-Initiated Download / オンボーディングUI - ユーザー起動ダウンロード

**File / ファイル:** `apps/desktop/src/renderer/onboarding/components/screens/ModelSetupModal.tsx`

This component handles the **onboarding flow** where models are downloaded when the user first runs the application.

このコンポーネントは、ユーザーが初めてアプリケーションを実行したときにモデルがダウンロードされる**オンボーディングフロー**を処理します。

**Key Function / 主要関数:** `startDownload()` (Line 119)

```typescript
const startDownload = async () => {
  setIsLoading(true);
  setError(null);
  
  try {
    // Triggers download via tRPC mutation
    // tRPCミューテーション経由でダウンロードをトリガー
    await downloadModelMutation.mutateAsync({
      modelId: recommendedModelId,
    });
    // Progress is handled by subscription
    // 進捗はサブスクリプションで処理
  } catch (err) {
    console.error("Download error:", err);
  }
};
```

**Auto-Download Behavior / 自動ダウンロード動作:**
- Line 137-150: `useEffect` automatically starts download during onboarding if no model exists
- 137-150行: モデルが存在しない場合、オンボーディング中に`useEffect`が自動的にダウンロードを開始します
- The recommended model is selected based on system hardware specs
- 推奨モデルはシステムハードウェアスペックに基づいて選択されます

### 4. TRPC Router - API Endpoints / TRPCルーター - APIエンドポイント

**File / ファイル:** `apps/desktop/src/trpc/routers/models.ts`

This file exposes the **API endpoints** that the frontend uses to trigger downloads.

このファイルは、フロントエンドがダウンロードをトリガーするために使用する**APIエンドポイント**を公開します。

**Key Endpoint / 主要エンドポイント:** `downloadModel` mutation (Line 182)

```typescript
downloadModel: procedure
  .input(z.object({ modelId: z.string() }))
  .mutation(async ({ input, ctx }) => {
    const modelService = ctx.serviceManager.getService("modelService");
    if (!modelService) {
      throw new Error("Model manager service not initialized");
    }
    // Delegates to ModelService.downloadModel()
    // ModelService.downloadModel()に委任
    return await modelService.downloadModel(input.modelId);
  }),
```

**Subscriptions / サブスクリプション:**
- `onDownloadProgress` (Line 505): Streams download progress to UI
- `onDownloadProgress` (505行): UIにダウンロード進捗をストリーミング
- `onDownloadComplete` (Line 532): Notifies when download finishes
- `onDownloadComplete` (532行): ダウンロード完了時に通知
- `onDownloadError` (Line 560): Reports download errors
- `onDownloadError` (560行): ダウンロードエラーを報告

### 5. Service Manager - Initialization / サービスマネージャー - 初期化

**File / ファイル:** `apps/desktop/src/main/managers/service-manager.ts`

This manager initializes the ModelService during application startup.

このマネージャーは、アプリケーション起動時にModelServiceを初期化します。

**Key Function / 主要関数:** `initializeModelServices()` (Line 117)

```typescript
private async initializeModelServices(): Promise<void> {
  if (!this.settingsService) {
    throw new Error("Settings service not initialized");
  }
  // Creates ModelService instance
  // ModelServiceインスタンスを作成
  this.modelService = new ModelService(this.settingsService);
  // Calls initialize() which syncs models with filesystem
  // initialize()を呼び出してモデルをファイルシステムと同期
  await this.modelService.initialize();
}
```

**Initialization Flow / 初期化フロー:**
1. Settings service is initialized first
   設定サービスが最初に初期化されます
2. Model service is created and initialized (Line 122-123)
   モデルサービスが作成され初期化されます (122-123行)
3. Model service syncs local models with database (in `ModelService.initialize()`)
   モデルサービスはローカルモデルをデータベースと同期します (`ModelService.initialize()`内)

### 6. Onboarding Service - Model Recommendations / オンボーディングサービス - モデル推奨

**File / ファイル:** `apps/desktop/src/services/onboarding-service.ts`

This service determines **which model to download** based on system specifications.

このサービスは、システム仕様に基づいて**ダウンロードするモデル**を決定します。

**Key Function / 主要関数:** `getRecommendedLocalModelId()` (Line 484)

```typescript
getRecommendedLocalModelId(): string {
  const systemInfo = this.telemetryService.getSystemInfo();
  const gpuModel = systemInfo?.gpu_model || "";
  const cpuModel = systemInfo?.cpu_model || "";
  
  // High-end: RTX 50 series or M3 Pro/Max/M4+
  // ハイエンド: RTX 50シリーズまたはM3 Pro/Max/M4+
  if (this.hasHighEndHardware(gpuModel, cpuModel)) {
    return "whisper-large-v3-turbo";
  }
  
  // Mid-tier: RTX 30/40 series or M2/M3 base
  // ミッドティア: RTX 30/40シリーズまたはM2/M3ベース
  if (this.hasNvidia30SeriesOrBetter(gpuModel) || 
      this.hasAppleSiliconM2OrBetter(cpuModel)) {
    return "whisper-medium";
  }
  
  // Entry: RTX 20 series or M1
  // エントリー: RTX 20シリーズまたはM1
  if (this.hasNvidia20Series(gpuModel) || this.hasAppleSiliconM1(cpuModel)) {
    return "whisper-small";
  }
  
  // Default
  // デフォルト
  return "whisper-base";
}
```

## Download Flow Summary / ダウンロードフローの要約

### When Downloads Occur / ダウンロードが発生するタイミング

1. **During Onboarding (First Launch) / オンボーディング中（初回起動時）**
   - User completes onboarding flow
     ユーザーがオンボーディングフローを完了
   - If user selects "Local" model option
     ユーザーが「ローカル」モデルオプションを選択した場合
   - `ModelSetupModal` auto-starts download
     `ModelSetupModal`が自動的にダウンロードを開始
   - Location: `apps/desktop/src/renderer/onboarding/components/screens/ModelSetupModal.tsx` (Line 137-150)
     場所: `apps/desktop/src/renderer/onboarding/components/screens/ModelSetupModal.tsx` (137-150行)

2. **Manual Download from Settings / 設定からの手動ダウンロード**
   - User can download additional models from AI Models settings page
     ユーザーはAIモデル設定ページから追加のモデルをダウンロードできます
   - User clicks download button for a specific model
     ユーザーが特定のモデルのダウンロードボタンをクリック
   - Triggers `api.models.downloadModel.useMutation()`
     `api.models.downloadModel.useMutation()`をトリガー

### Complete Call Chain / 完全な呼び出しチェーン

```
User Action (UI) / ユーザーアクション（UI）
    ↓
ModelSetupModal.startDownload() or Settings UI
    ↓
tRPC mutation: api.models.downloadModel
    ↓
TRPC Router: models.downloadModel (apps/desktop/src/trpc/routers/models.ts:182)
    ↓
ModelService.downloadModel() (apps/desktop/src/services/model-service.ts:362)
    ↓
fetch(model.downloadUrl) → Downloads from HuggingFace
    ↓
Saves to: app.getPath("userData") + "/models/" + model.filename
    ↓
Updates database with downloaded model info
    ↓
Emits events: download-progress, download-complete
    ↓
UI updates progress via subscription
```

## Key Technical Details / 主要な技術的詳細

### Download Implementation / ダウンロード実装

- **Method / 方法:** Native `fetch()` API with streaming
  ネイティブ`fetch()` APIとストリーミング
- **Progress Tracking / 進捗追跡:** `ReadableStream` with byte counting
  バイトカウントを伴う`ReadableStream`
- **File Writing / ファイル書き込み:** Node.js `fs.createWriteStream()`
- **Validation / 検証:** SHA-1 checksum verification after download
  ダウンロード後のSHA-1チェックサム検証
- **Error Handling / エラー処理:** Automatic cleanup on failure, abort controller for cancellation
  失敗時の自動クリーンアップ、キャンセル用のアボートコントローラー

### Event-Driven Architecture / イベント駆動アーキテクチャ

The download system uses **EventEmitter** pattern:

ダウンロードシステムは**EventEmitter**パターンを使用します：

- `download-progress`: Emitted every 1% progress or 1MB downloaded
  進捗1%または1MBダウンロードごとに発行
- `download-complete`: Emitted when download finishes successfully
  ダウンロードが正常に完了したときに発行
- `download-error`: Emitted on download failure
  ダウンロード失敗時に発行
- `download-cancelled`: Emitted when user cancels download
  ユーザーがダウンロードをキャンセルしたときに発行

## Configuration Files / 設定ファイル

### Package.json

**File / ファイル:** `apps/desktop/package.json`

This shows it's an **Electron application** with Electron Forge:

これは、Electron Forgeを使用した**Electronアプリケーション**であることを示しています：

```json
{
  "name": "@amical/desktop",
  "main": ".vite/build/main.js",
  "productName": "Amical",
  "dependencies": {
    "electron": "38.1.0",
    "@electron-forge/cli": "7.8.2",
    // ...
  }
}
```

## Summary / まとめ

### Primary Download Location / 主なダウンロード場所

The **core download logic** is in:

**コアダウンロードロジック**は以下にあります：

```
apps/desktop/src/services/model-service.ts
  → downloadModel() function (Line 362)
  → Downloads from HuggingFace URLs defined in constants/models.ts
  → Saves to app.getPath("userData") + "/models/"
```

### Download URLs / ダウンロードURL

All model URLs are defined in:

すべてのモデルURLは以下で定義されています：

```
apps/desktop/src/constants/models.ts
  → AVAILABLE_MODELS constant (Line 119)
  → Points to: https://huggingface.co/ggerganov/whisper.cpp/resolve/main/
```

### UI Trigger Points / UIトリガーポイント

Downloads are triggered from:

ダウンロードは以下からトリガーされます：

1. **Onboarding Modal / オンボーディングモーダル:**
   ```
   apps/desktop/src/renderer/onboarding/components/screens/ModelSetupModal.tsx
   ```

2. **Settings Page / 設定ページ:**
   ```
   apps/desktop/src/renderer/main/pages/settings/ai-models/tabs/SpeechTab.tsx
   ```

---

**Last Updated / 最終更新:** 2026-01-22
