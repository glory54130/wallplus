# Wallplus 零費用雲端部署教學（免綁信用卡）

本教學將一步步帶您使用 **Firebase Spark（免費）＋ Supabase Storage（免費）＋ Google AI Studio Gemini API（免費）＋ Vercel Hobby（免費）**，在約 15 分鐘內上線屬於您自己的 Wallplus 互動教學牆，全程不需綁定任何信用卡。

> **Windows PowerShell 使用者提醒**：若 PowerShell 封鎖 `npm.ps1` / `npx.ps1`，請將下方指令中的 `npm`、`npx` 改為 `npm.cmd`、`npx.cmd` 即可。

---

## 總覽：需要準備的 4 個免費帳號

1. **Google 帳號**：用於 Firebase、Google AI Studio，以及作為您的**講師唯一管理登入帳號**。
2. **Supabase 帳號**（可用 GitHub 登入）：提供 1GB 免費圖片／影音儲存空間。
3. **GitHub 帳號**：存放您 Fork 或 Clone 下來的程式碼。
4. **Vercel 帳號**（可用 GitHub 登入）：自動編譯並託管您的 Next.js 網站。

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

### 4. 修改安全規則中的講師 Email 並部署 Firestore
開啟專案根目錄的 `firestore.rules`，搜尋 `your-email@gmail.com` 並替換成**您要作為講師登入的 Google Email**（需與稍後環境變數 `NEXT_PUBLIC_ADMIN_EMAIL` 完全一致）。

接著執行以下指令，Firebase CLI 會自動在 `asia-east1`（台灣彰化機房）建立 Firestore 資料庫，並同步部署安全規則與索引：
```bash
npx -y firebase-tools@latest deploy --only firestore --project my-wallplus-app
```
> 注意：**請勿升級 Blaze 方案**，也無需啟用 Firebase Storage；檔案上傳將由下一步完全免費的 Supabase Storage 負責。

---

## 步驟二：建立 Supabase Storage（免費免綁卡檔案空間）

1. 前往 [Supabase](https://supabase.com/) 註冊／登入免費帳號，點擊 **New project** 建立新專案（區域可選 `Northeast Asia (Tokyo)` 或 `Southeast Asia (Singapore)`）。
2. 建立完成後，點左側選單 **Storage → New bucket**：
   - **Name**：`wallplus-uploads`（必須完全一致）
   - **Public bucket**：✅ **開啟（ON）**
   - 點擊 **Save**。
3. 點左側選單 **Project Settings → API**，記下兩個值：
   - **Project URL**（格式如 `https://xxxxxxxx.supabase.co`）→ 對應 `SUPABASE_URL`
   - **Secret key / `service_role` key** → 對應 `SUPABASE_SERVICE_ROLE_KEY`（此金鑰僅存在 Vercel 伺服器端，絕不暴露給前端瀏覽器）

---

## 步驟三：免費申請 Gemini API Key（供「下課」AI Takeaway）

1. 前往 [Google AI Studio](https://aistudio.google.com/apikey)。
2. 點選 **Create API key** 產生一把免費金鑰 → 對應 `GEMINI_API_KEY`。

---

## 步驟四：設定本機測試（選用）

複製 `.env.example` 為 `.env.local`，填入前面三個步驟取得的 10 個環境變數：

```env
# 講師唯一管理者 Email（須與 firestore.rules 內設定一致）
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
1. 先把本專案 **Fork** 到您自己的 GitHub 帳號。
2. 前往 [Vercel Dashboard](https://vercel.com/new) → **Import Git Repository** → 選擇您的 `wallplus` 專案。
3. 展開 **Environment Variables**，將步驟四的 **10 個環境變數** 逐一填入（套用至 `Production`、`Preview`、`Development`）。
4. 點選 **Deploy**，等待約 1 分鐘即可獲得您的正式網址（例如 `https://my-wallplus.vercel.app`）！

### 方法 B：透過 Vercel CLI
```bash
npx -y vercel@latest login
npx -y vercel@latest link
# 依序設定 10 個環境變數後部署正式站：
npx -y vercel@latest deploy --prod --yes
```

---

## 步驟六（關鍵！）：將 Vercel 網址加入 Firebase 授權網域

部署完成後，**務必完成最後這一步**，否則點擊「講師 Google 登入」時會出現 `auth/unauthorized-domain` 錯誤：

1. 回到 [Firebase Console](https://console.firebase.google.com/) → **Authentication → Settings → Authorized domains**。
2. 點選 **Add domain**，填入您的 Vercel 正式網域（例如 `my-wallplus.vercel.app`，不含 `https://`）。
3. 儲存後，立刻打開您的正式站 `https://my-wallplus.vercel.app/admin`，登入講師帳號就能開始上課了！

---

## 選用進階設定：Phase 2 站內搜尋商業金鑰

Wallplus 的 4 種站內搜尋（YouTube、影像搜尋、GIF、網路搜尋）**預設皆使用免 Key 免費來源，開箱即用**。  
若未來課堂規模擴大，想切換為更高配額的商業 API，只需在 Vercel 補填以下任一選用變數即可自動啟用：

- `YOUTUBE_API_KEY`（YouTube Data API v3）
- `UNSPLASH_ACCESS_KEY`（Unsplash API）
- `GIPHY_API_KEY`（GIPHY API）
- `GOOGLE_SEARCH_API_KEY` ＋ `GOOGLE_SEARCH_CX`（Google Custom Search API）

---

## 常見問題排錯

| 現象 | 原因與解法 |
| --- | --- |
| 登入後台顯示「您不是授權講師」 | 確認 Vercel 的 `NEXT_PUBLIC_ADMIN_EMAIL` 與 `firestore.rules` 中的 Email 皆與您登入的 Google 帳號完全一致（無多餘空白或換行），修改後需重新 Deploy。 |
| 無法讀取／寫入 Firestore（`permission-denied`） | 確認已執行 `firebase deploy --only firestore`，且 `firestore.rules` 已將 `your-email@gmail.com` 替換為您的真實 Email。 |
| Google 登入彈窗立刻失敗 | 確認步驟六已將您的 `*.vercel.app` 網域加入 Firebase Authentication 的 Authorized domains。 |
| 圖片／錄影上傳失敗 | 確認 Supabase Storage 已建立名為 `wallplus-uploads` 的 **Public** Bucket，且 Vercel 的 `SUPABASE_URL` 與 `SUPABASE_SERVICE_ROLE_KEY` 正確無誤。 |
| AI Takeaway 偶爾回傳系統模板 | 當免費層級 Gemini 模型暫時尖峰滿載時，程式會自動依序切換備援模型，若全部暫時繁忙則平滑降級為結構化課堂摘要模板，講師仍可直接編輯並發佈給學員。 |
