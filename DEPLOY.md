# Wallplus 零費用雲端部署教學（Vercel + Firebase + Supabase）

本教學將一步步帶您使用 **Firebase（Auth ＋ Firestore）＋ Supabase Storage（免費免綁卡）＋ Google AI Studio Gemini API（免費）＋ Vercel Hobby（免費）**，在約 15 分鐘內上線屬於您自己的 Wallplus 互動教學牆。

> **Windows PowerShell 使用者提醒**：若 PowerShell 封鎖 `npm.ps1` / `npx.ps1`，請將下方指令中的 `npm`、`npx` 改為 `npm.cmd`、`npx.cmd` 即可。

---

## 總覽：需要準備的 4 個帳號

1. **Google 帳號**：用於 Firebase、Google AI Studio，以及作為您的**講師唯一管理登入帳號**。
2. **Supabase 帳號**（可用 GitHub 登入）：提供 1GB 免費圖片／影音儲存空間（免綁卡）。
3. **GitHub 帳號**：存放您 Fork 或 Clone 下來的程式碼。
4. **Vercel 帳號**（可用 GitHub 登入）：自動編譯並託管您的 Next.js 網站。

> **Firebase Spark vs Blaze 方案說明**：
> - **百人以內小班／研習**：維持 **Spark 免費版**即可，完全不需綁定信用卡。
> - **400～500 人大型研習**：建議選用 **Blaze 按量付費方案**（仍享有每日免費額度；建議於 Google Cloud Console 設定預算警報，避免意外超額）。
> - 本專案固定使用 **Vercel** 部署網站與 **Supabase Storage** 存放附件，**不會**使用 Firebase App Hosting 與 Firebase Storage（`storage.rules` 已鎖定為全面拒絕以防濫用）。

---

## 步驟一：建立 Firebase 專案（Auth ＋ Firestore）

### 1. 登入 Firebase CLI 並建立專案
```bash
npx -y firebase-tools@latest login
npx -y firebase-tools@latest projects:create my-wallplus-app --display-name "Wallplus"
```
> 請將 `my-wallplus-app` 換成全 Firebase 唯一的小寫專案 ID（例如 `wallplus-你的名字`）。

複製 `.firebaserc.example` 為 `.firebaserc`，並把裡面的 `your-firebase-project-id` 換成您剛建立的專案 ID：
```json
{
  "projects": {
    "default": "my-wallplus-app"
  }
}
```

### 2. 建立 Web App 並取得前端設定金鑰
```bash
npx -y firebase-tools@latest apps:create WEB wallplus-web --project my-wallplus-app
```
執行後會印出一個 `App ID`（格式如 `1:123456:web:abcdef`），接著執行：
```bash
npx -y firebase-tools@latest apps:sdkconfig WEB <剛才取得的_APP_ID> --project my-wallplus-app
```
將畫面印出的 `apiKey`、`authDomain`、`projectId`、`storageBucket`、`messagingSenderId`、`appId` 先複製保存起來。

### 3. 開啟 Google 與匿名登入（Firebase Console）
前往 [Firebase Console](https://console.firebase.google.com/) 進入您的專案：
1. 左側選單 → **Build → Authentication → Get started**。
2. 切換到 **Sign-in method** 分頁：
   - 啟用 **Google**（選擇您的支援信箱並按儲存）→ 供講師登入後台。
   - 啟用 **Anonymous（匿名）** → 供學員免註冊輸入暱稱秒加入。

### 4. 部署 Firestore 與 Storage 安全規則（不寫入個人 Email 至 Git）
先在步驟四建立好 `.env.local` 並填入您的真實 `NEXT_PUBLIC_ADMIN_EMAIL` 後，直接執行：
```bash
npm run deploy:rules
```
此腳本會自動：
1. 從 `.env.local` 讀取 `NEXT_PUBLIC_ADMIN_EMAIL`；
2. 暫時代入 `firestore.rules` 的 `your-email@gmail.com` 佔位符並部署 `firestore`（含 `asia-east1` 台灣機房規則與索引）及 deny-all `storage.rules`；
3. 部署完成（或失敗）後自動將 repo 內的 `firestore.rules` 還原為佔位模板，避免個人信箱誤入 Git。

> 提醒：請勿手動在追蹤中的 `firestore.rules` 寫死真實信箱後 commit，也不要直接在未替換佔位符前執行原始 `firebase deploy --only firestore`。

---

## 步驟二：建立 Supabase Storage（免費免綁卡檔案空間）

1. 前往 [Supabase](https://supabase.com/) 註冊／登入免費帳號，點擊 **New project** 建立新專案（區域可選 `Northeast Asia (Tokyo)` 或 `Southeast Asia (Singapore)`）。
2. 建立完成後，點左側選單 **Storage → New bucket**：
   - **Name**：`wallplus-uploads`（必須完全一致）
   - **Public bucket**：✅ **開啟（ON）**
   - 點擊 **Save**。
3. 點左側選單 **Project Settings → API**，記下兩個值：
   - **Project URL**（格式如 `https://xxxxxxxx.supabase.co`）→ 對應 `SUPABASE_URL`
   - **Secret key / `service_role` key** → 對應 `SUPABASE_SERVICE_ROLE_KEY`（此金鑰僅存在 Vercel 伺服器端，絕不暴露給前端瀏覽器；所有上傳 API 皆會驗證 Firebase ID Token、課堂狀態、MIME 白名單與檔案魔術位元組）

> **⚠️ 重要：Supabase 免費版 7 天休眠提醒**
> Supabase 免費專案若連續 **7 天無活動**會自動暫停（資料不會遺失，但會暫時無法上傳／讀取圖片）。建議：
> - 每次開課前 10 分鐘先打開 Supabase Dashboard，若顯示 **Paused** 點擊 **Restore project** 喚醒（約 1～2 分鐘）。
> - 或可設定免費的定期 ping（如 GitHub Actions / UptimeRobot 每 3～5 天請求一次）避免進入休眠。

---

## 步驟三：免費申請 Gemini API Key（供「下課」AI Takeaway）

1. 前往 [Google AI Studio](https://aistudio.google.com/apikey)。
2. 點選 **Create API key** 產生一把免費金鑰 → 對應 `GEMINI_API_KEY`。

---

## 步驟四：設定本機測試（與部署規則用 `.env.local`）

複製 `.env.example` 為 `.env.local`，填入前面三個步驟取得的 10 個環境變數：

```env
# 講師唯一管理者 Email
NEXT_PUBLIC_ADMIN_EMAIL=your-email@gmail.com

# Firebase Web App 設定
NEXT_PUBLIC_FIREBASE_API_KEY=你的_apiKey
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=my-wallplus-app.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=my-wallplus-app
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=my-wallplus-app.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=你的_messagingSenderId
NEXT_PUBLIC_FIREBASE_APP_ID=你的_appId

# Gemini API Key
GEMINI_API_KEY=你的_Gemini_API_Key

# Supabase Storage
SUPABASE_URL=https://你的專案.supabase.co
SUPABASE_SERVICE_ROLE_KEY=你的_Supabase_Service_Role_Key
```

啟動本機驗證：
```bash
npm install
npm run dev
```
前往 `http://localhost:3000/admin` 測試以您的講師 Google 帳號登入並建立第一面課程牆。

---

## 步驟五：一鍵部署至 Vercel 正式上線

### 方法 A：透過 Vercel 網頁介面（最推薦、最簡單）
1. 先把本專案 **Fork** 到您自己的 GitHub 帳號（確認所有新檔案皆已 commit）。
2. 前往 [Vercel Dashboard](https://vercel.com/new) → **Import Git Repository** → 選擇您的 `wallplus` 專案。
3. 展開 **Environment Variables**，將步驟四的 **10 個環境變數** 逐一填入（套用至 `Production`、`Preview`、`Development`）。
   - 選填：`NEXT_PUBLIC_SITE_URL` 可填入正式站網址（供 SEO / OpenGraph 使用）。
4. 點選 **Deploy**，等待約 1 分鐘即可獲得您的正式網址（例如 `https://my-wallplus.vercel.app`）！

### 方法 B：透過 Vercel CLI
> 注意：專案根目錄已透過 `.vercelignore` 排除 `.env*`、`supabase pw.txt`、`.firebaserc` 與 `desktop-overlay`，仍請勿將任何密碼文字檔放在專案資料夾中。

```bash
npx -y vercel@latest login
npx -y vercel@latest link
# 依序設定環境變數後部署正式站：
npx -y vercel@latest deploy --prod --yes
```

---

## 步驟六（關鍵！）：將 Vercel 網址加入 Firebase 授權網域

部署完成後，**務必完成最後這一步**，否則點擊「講師 Google 登入」時會出現 `auth/unauthorized-domain` 錯誤：

1. 回到 [Firebase Console](https://console.firebase.google.com/) → **Authentication → Settings → Authorized domains**。
2. 點選 **Add domain**，填入您的 Vercel 正式網域（例如 `my-wallplus.vercel.app`，不含 `https://`）。
3. 儲存後，立刻打開您的正式站 `https://my-wallplus.vercel.app/admin`，登入講師帳號就能開始上課了！

---

## 選用進階：WallPlus 主控台（Windows 原生懸浮小工具）

搭配 PowerPoint 全螢幕放映時使用，可直接在 PPT 上飄透明彈幕、一鍵派題、秒截出題、抽籤、搶答與隨開 QR Code。

### 系統需求與編譯方式
- **需求**：Windows 10 / 11（內建 .NET Framework 4.8）。
- **自行編譯**（在專案根目錄執行 PowerShell）：
  ```powershell
  powershell -ExecutionPolicy Bypass -File desktop-overlay\native\build.ps1
  ```
  產出檔案位於 `desktop-overlay\WallPlus 主控台.exe`（約 **200 KB**，單檔免安裝）。
- **SmartScreen 提示**：因工具未購買商業程式碼簽章憑證，首次執行時 Windows SmartScreen 可能跳出警示，請點 **「其他資訊 → 仍要執行」**（建議比對建置輸出的 SHA-256 校驗碼）。

### 配對與授權安全保管
1. 在網頁版課程牆以講師帳號登入 → 點 **「⚡ 題庫／出題」→「複製桌面小幫手連線碼」**（產生 `WP1:...` 字串）。
2. 開啟 `WallPlus 主控台.exe`，貼上連線碼啟動。程式會自動驗證來源僅允許 `https://`（開發限 `localhost` / `127.0.0.1`），並**立即清除剪貼簿中的連線碼**。
3. **本機儲存安全**：`refreshToken` 會透過 Windows **DPAPI**（`DataProtectionScope.CurrentUser`）加密後才寫入 `%LOCALAPPDATA%\WallplusOverlay\session.json`，其他 Windows 使用者帳號無法解密。
4. **⚠️ 公用電腦／外流撤銷**：
   - `WP1:...` 連線碼內含講師帳號長效授權，**請勿截圖、轉貼或分享給學員**。
   - 在教室公用電腦下課後，務必點擊主控台右上角 **「登出」** 清除本機加密授權檔。
   - 若懷疑連線碼曾外流，請至 [Google 帳戶安全性](https://myaccount.google.com/permissions) 移除該應用程式或變更密碼以強制撤銷所有 token。

---

## 選用進階設定：站內網頁搜尋商業金鑰

Wallplus 的站內網頁搜尋預設使用免 Key 免費來源（Bing RSS ＋ 維基百科），開箱即用。若未來想切換為更高配額的 Google Custom Search API，可在 Vercel 補填以下選用變數：

- `GOOGLE_SEARCH_API_KEY`
- `GOOGLE_SEARCH_CX`

---

## 常見問題排錯

| 現象 | 原因與解法 |
| --- | --- |
| 登入後台顯示「您不是授權講師」 | 確認 Vercel 的 `NEXT_PUBLIC_ADMIN_EMAIL` 與 `.env.local` 內設定一致，修改後需重新 Deploy 並重跑 `npm run deploy:rules`。 |
| 無法讀取／寫入 Firestore（`permission-denied`） | 確認已執行 `npm run deploy:rules` 成功部署安全規則（而非使用仍含 `your-email@gmail.com` 的範本）。 |
| Google 登入彈窗立刻失敗 | 確認步驟六已將您的 `*.vercel.app` 網域加入 Firebase Authentication 的 Authorized domains。 |
| 圖片／錄影上傳失敗 | 確認 Supabase 專案未因 7 天閒置進入 **Paused** 狀態、已建立 `wallplus-uploads` Public Bucket，且 Vercel 的 `SUPABASE_URL` 與 `SUPABASE_SERVICE_ROLE_KEY` 正確無誤。 |
| AI Takeaway 偶爾回傳系統模板 | 當免費層級 Gemini 模型暫時尖峰滿載時，程式會自動依序切換備援模型，若全部繁忙則平滑降級為結構化課堂摘要模板，講師仍可直接編輯並發佈給學員。 |
