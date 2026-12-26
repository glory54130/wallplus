# Wallplus — 互動教學協作牆

> 一套專為「單一講師 × 最高 500 人大型線上／實體研習」打造的開源即時互動協作牆，主打 **PPT 式逐步呈現區段控制**、**備課題庫與 8 大即時互動題型（含圖上拖曳配對／區塊分類、拖曳排序、電寫批改加分）**、**Windows 原生馬卡龍風「WallPlus 主控台」極簡懸浮球（直接在 PPT 上飄彈幕、一鍵派題、秒截出題、抽籤、搶答）**、**15 種多媒體全班共創附件**、**零註冊掃碼加入** 與 **「下課」全融合 AI Takeaway 摘要＋Excel 報表**。

[![License: PolyForm Noncommercial 1.0.0](https://img.shields.io/badge/License-PolyForm%20Noncommercial%201.0.0-amber.svg)](./LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org/)
[![Firebase](https://img.shields.io/badge/Firebase-Firestore%20%2B%20Auth-FFCA28)](https://firebase.google.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Storage-3ECF8E)](https://supabase.com/)
[![Gemini API](https://img.shields.io/badge/Gemini%20API-AI%20Takeaway-4285F4)](https://ai.google.dev/)

---

## 核心特色

### 1. PPT 式逐步呈現區段（解決學員亂貼錯區段）
- 每個區段支援 **三態控制**：`隱藏 (hidden)`、`開放投稿 (open)`、`唯讀鎖定 (locked)`。
- 講師透過頂部放映控制列點選 **「顯示下一步」**，全場學員畫面即時同步解鎖下一個區段，並可勾選 **「自動鎖定上一區段」**。
- 隱藏中的區段在前端與 `firestore.rules` 雙重把關，學員完全看不到也無法寫入。
- 支援**拖曳區段標題調整順序**、**單張貼文跨區段拖曳／移動**，以及**複製既有互動牆**（可一併複製**即時互動題庫**、區段結構與講師預備貼文）。

### 2. 備課題庫（投影防雷）＋ 8 大即時互動題型
課前先在網頁版 **「⚡ 題庫／出題」** 做好截圖、題型與正解並存入題庫，上課一鍵派題完全不手忙腳亂：
- **專屬備課題庫（投影防雷模式）**：
  - 題庫預設開啟 **「🙈 投影防雷」**，隱藏所有正解與「講師私密備註」，上課直接在投影幕操作也不洩題。
  - 支援**拖曳調整題庫順序**，且僅限講師可讀寫（`firestore.rules` 嚴格隔離）。
- **8 大即時互動題型**：
  1. **投票題**（支援 `A B C` 與 `1 2 3` 選項切換、單選／多選、即時長條圖）
  2. **選擇題**（嚴格單選／多選正解設定、答對自動加分至 40 分、全班答對率統計）
  3. **問答題**（文字卡片牆 ＋ **繁體中文即時文字雲**）
  4. **評分題**（1–5 星或 1–10 分量表與分布圖）
  5. **圖上點選**（學員點擊截圖座標，講師端即時顯示最多 500 點熱點圖）
  6. **電寫題（支援批改加分）**：疊在截圖或白板上圈畫作答；講師可在作品牆或放大燈箱中一鍵點 **「✓ 正確」** 自動幫學員加分至 40 分！
  7. **拖曳排序題**：學員拖曳或點 `↑／↓` 排出順序，支援標準順序自動批改加分與全班共識平均排名。
  8. **圖上拖曳配對／區塊分類**：支援文字卡片與圖片貼紙（最多 20 個物件、可拖曳排序），提供 **「📦 區塊分類模式（不限順序，如 A 區 5 個、B 區 7 個）」** 與 **「🎯 單格對應模式（如 13 選 3 照順序拼字、可重複拖曳 `_i_e`/`_o_e`）」**，手機端滿版固定底圖＋6 欄小圖秒選！

### 3. 「WallPlus 主控台」Windows 原生懸浮小工具（約 200 KB 單一 `.exe`）
專為搭配 PowerPoint 全螢幕放映打造的馬卡龍風原生 Windows 小工具（因 `.exe` 不進 Git，可從 GitHub Releases 下載，或依下方指令自行編譯）：
- **平時極簡不擋簡報**：螢幕上只留一顆 54×54px 圓形 **W+ 懸浮球**（可任意拖曳，出題／搶答時顯示即時人數小徽章）。
- **快點兩下展開全功能主控台**：
  - **📚 題庫派題**：直接列出本牆預備題庫（投影防雷），點「▶ 派題」秒推全班，並可即時按「👁 揭曉／⏹ 結束」。
  - **📸 秒截出題**：免切瀏覽器、免分頁授權，直接原生「擷取全螢幕 PPT」或「✂️ 框選區域截圖」並推送題目。
  - **🎲 幸運抽籤 ＋ ⚡ 即時搶答**：直接在 PPT 上方彈出透明置頂慶祝橫幅並一鍵加分（+10 / +50 分）。
  - **💬 透明穿透彈幕 ＋ 隨開 QR Code**：彈幕直接飄在 PPT 上不搶焦點；按 `QR` 才彈出附中央 WallPlus Icon 的掃碼視窗。
- **本機安全設計**：授權 `refreshToken` 透過 Windows **DPAPI** 加密儲存、配對後自動清除剪貼簿，並提供「登出」按鈕方便公用教室電腦清除授權。
- **自行編譯**（Windows 10/11 內建 .NET Framework 4.8）：
  ```powershell
  powershell -ExecutionPolicy Bypass -File desktop-overlay\native\build.ps1
  ```
  最新建置大小：`200 KB`（`204800` bytes），SHA-256：`FFD3C2A377EE7D8C53310DDD8523A10D6AC31F0BE58D6AAECA6B7AFDAD0B5FE8`。

### 4. 500 人大場架構優化 × 15 種多媒體共創附件
- **500 人同時在線優化**：學員端延遲載入名單與卡片留言（減少 99% 冗餘監聽）、主控台採用 Firestore `COUNT(*)` 聚合查詢、電寫作品與題目底圖自動壓縮為高清輕量 JPEG（體積縮小 10～15 倍），內建 6 張 WebP 桌布背景（總體積約 404 KB）。
- **15 種全班共創附件**：相機、3 分鐘錄影／螢幕錄製、錄音、全螢幕多色手繪畫布、檔案上傳（50MB，含 Firebase Auth 驗證與 MIME 白名單）、多圖相簿（最多 10 張）、網頁預覽連結、Google Drive 內嵌、Wallplus 跨牆連結、地點搜尋與免 Key 站內網頁搜尋。

### 5. 「下課」全融合 AI Takeaway ＋ 完整 Excel 報表
- 按下 **「下課」** 自動鎖定全牆，呼叫 **Gemini API** 一次融合「分區共創作品 ＋ 8 題型互動統計 ＋ 彈幕焦點」，同步產出「學員版 Takeaway」與「講師專屬教學洞察」，支援獨立分享頁、PDF 列印、Markdown 下載與 **6 工作表完整 Excel 課堂報表**（含積分排行榜、逐筆作答明細與批改紀錄，並內建公式注入防護）。

---

## 雲端架構與人數建議

| 服務 | 用途 | 方案建議 |
| --- | --- | --- |
| **Vercel (Hobby)** | Next.js 15 App Router 網站託管與 Serverless API（唯一部署目標） | 免費（個人／教學用途） |
| **Firebase (Spark / Blaze)** | Google 講師登入、匿名學員 Auth、Firestore 即時資料庫（`asia-east1` 台灣機房；Firebase Storage 已停用） | 百人小班可用 **Spark 免費版**（免綁卡）；**400～500 人大型研習建議升級 Blaze 按量付費**（保有每日 5 萬免費讀取／2 萬免費寫入，建議設預算警報） |
| **Supabase Storage (Free)** | 圖片、電寫作品、錄音、錄影與上傳檔案儲存 | 免費免綁卡（1GB 容量 / 每月 5GB 流量；**注意：連續 7 天無活動會自動暫停，課前請喚醒**） |
| **Google AI Studio (Gemini API)** | 「下課」AI Takeaway 摘要生成 | 免費層級（含多模型自動降級與模板備援） |

---

## 快速開始（本機開發）

### 前置需求
- Node.js 20+（建議使用 LTS 版本）
- Google 帳號（Firebase、Gemini AI Studio）與 GitHub 帳號（Vercel、Supabase）

### 1. 下載專案並安裝套件
```bash
git clone https://github.com/glory54130/wallplus.git
cd wallplus
npm install
```

### 2. 建立本機環境變數
```bash
cp .env.example .env.local
```
> 若僅想先在本機體驗介面（不連線雲端），可略過填入 Firebase 金鑰，系統會自動啟用本機展示模式（`localStorage`）。

### 3. 啟動本機開發伺服器
```bash
npm run dev
```
打開瀏覽器前往 `http://localhost:3000` 即可開始體驗。完整雲端部署與規則部署步驟（`npm run deploy:rules`）請參閱 **[DEPLOY.md](./DEPLOY.md)**。

---

## 專案目錄結構

```text
desktop-overlay/
├── icon.ico / icon.png              # 主控台圖示
└── native/
    ├── WallplusOverlay.cs           # WPF 原生主控台原始碼（W+ 懸浮球、透明彈幕、截圖、題庫、抽籤、搶答、DPAPI 加密）
    └── build.ps1                    # 一鍵編譯腳本（.NET Framework 4.8 csc.exe，輸出約 200 KB 單檔 .exe）
scripts/
└── deploy-rules.mjs                 # 安全規則部署腳本（自動從 .env.local 代入講師 Email，避免個人信箱入 Git）
src/
├── app/
│   ├── page.tsx                     # 馬卡龍風首頁（學員輸入代碼或 /w/ 短連結加入 / 功能介紹 / 講師入口）
│   ├── admin/page.tsx               # 馬卡龍風講師管理後台（建立、編輯、複製牆與題庫、QR Code）
│   ├── not-found.tsx                # 繁體中文 404 頁面
│   ├── error.tsx / global-error.tsx # 繁體中文錯誤邊界頁面
│   ├── robots.ts / manifest.ts      # SEO robots（排除私人課堂）與 PWA manifest
│   ├── w/[wallId]/                  # 6 碼短連結轉址入口
│   ├── wall/[wallId]/page.tsx       # 即時互動牆主畫面（PPT 放映列、拖曳排序與卡片移動）
│   ├── wall/[wallId]/live/          # 專屬大屏投影頁（飛彈幕、文字雲、互動統計與排行榜）
│   ├── wall/[wallId]/takeaway/      # 課後全融合 AI Takeaway 獨立分享與 PDF 列印頁
│   └── api/
│       ├── overlay/studio/          # WallPlus 主控台安全 API（Firebase ID Token 驗證 ＋ COUNT 聚合）
│       ├── overlay/qr/              # 高容錯 QR Code PNG 產生端點（限本站網域）
│       ├── takeaway/                # Gemini API 全融合 AI 摘要端點（講師驗證 ＋ Rate Limit）
│       ├── upload/                  # Supabase Storage 簽章直傳 / 代理上傳 / 本機開發上傳（驗證＋白名單）
│       ├── shorten/                 # 講師限定短網址產生端點（is.gd / TinyURL）
│       ├── places/                  # 地點搜尋 API（OpenStreetMap Nominatim）
│       ├── search/web/              # 免 Key 站內網頁搜尋 API（Bing RSS ＋ 維基百科）
│       ├── link-preview/            # 網頁 OpenGraph 預覽擷取（完整 SSRF 防護）
│       └── network-info/            # 本機開發區網 IP 偵測（Production 自動停用）
├── components/
│   ├── attachments/                 # 相機、錄影、錄音、螢幕錄製、全螢幕手繪、地點選擇、網頁搜尋
│   ├── live/                        # 題庫／出題台、圖上拖曳配對編輯器、8 題型統計與電寫批改、彈幕、抽籤搶答、排行榜
│   ├── PresenterBar.tsx             # 講師 PPT 逐步放映、題庫／出題、彈幕、抽籤搶答、大屏投影與主題切換
│   ├── SectionColumn.tsx            # 區段欄位與單張貼文拖曳放置區
│   ├── PostCard.tsx                 # 卡片渲染（延遲載入留言、本機按讚同步、Portal 跨區段移動選單）
│   ├── PostComposerModal.tsx        # 發文與附件編輯彈窗
│   ├── CommentComposer.tsx          # 留言與附件輸入元件
│   └── TakeawayDrawerModal.tsx      # 「下課」AI Takeaway 審稿與發佈視窗
├── lib/
│   ├── data/                        # Firestore / LocalStorage 雙模式資料轉接層（含分批搬移與交易保護）
│   ├── server-auth.ts               # 伺服器端 Firebase ID Token RS256 驗簽、課堂驗證與 Rate Limit
│   ├── client-auth-header.ts        # 前端自動夾帶 Firebase Bearer Token 工具
│   ├── upload-security.ts           # 上傳副檔名／MIME／魔術位元組驗證與安全檔名產生
│   ├── live-analytics.ts            # 8 題型統計、文字雲、拖曳排序與區塊分類自動批改邏輯
│   ├── excel-export.ts              # 6 工作表完整 Excel 課堂報表匯出（含公式注入防護）
│   └── auth-context.tsx             # 講師 Google Auth × 學員免註冊匿名 Auth
└── types/wallplus.ts                # 資料模型與 21 款主題定義
```

---

## 授權與版權宣告

本專案採用 **[PolyForm Noncommercial License 1.0.0](./LICENSE)** 非商業開源授權。

> **Copyright © 2026 莊惠如**  
> - ✅ **免費使用對象**：個人、各級學校與教育機構、公立研究機構、政府機關與非營利組織，皆可免費使用、修改與自架於教學與研習中（須保留原版權宣告與授權條款）。  
> - ⚠️ **商業用途須另行授權**：補習班、營利教育機構、企業內訓、商業付費工作坊／付費線上課程，或將本專案修改重製用於營利服務，請先聯繫作者取得商業授權。
