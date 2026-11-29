# Wallplus — 互動教學協作牆

> 一套專為「單一講師 × 百人以下小班課堂」設計的開源即時互動協作牆，主打 **PPT 式逐步呈現區段控制**、**一鍵截圖即時出題（6 大互動題型）**、**即時彈幕與文字雲大屏**、**15 種多媒體全班共創附件**、**零註冊掃碼加入** 與 **「下課」全融合 AI Takeaway 摘要**，並且可全程以 **零費用、免綁信用卡** 的免費雲端方案完成部署。

[![License: PolyForm Noncommercial 1.0.0](https://img.shields.io/badge/License-PolyForm%20Noncommercial%201.0.0-amber.svg)](./LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org/)
[![Firebase](https://img.shields.io/badge/Firebase-Spark%20Free-FFCA28)](https://firebase.google.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Storage%20Free-3ECF8E)](https://supabase.com/)
[![Gemini API](https://img.shields.io/badge/Gemini%20API-AI%20Takeaway-4285F4)](https://ai.google.dev/)

---

## 核心特色

### 1. PPT 式逐步呈現區段（解決學員亂貼錯區段）
- 每個區段支援 **三態控制**：`隱藏 (hidden)`、`開放投稿 (open)`、`唯讀鎖定 (locked)`。
- 講師透過頂部放映控制列點選 **「顯示下一步」**，全場學員畫面即時同步解鎖下一個區段，並可勾選 **「自動鎖定上一區段」**。
- 隱藏中的區段在前端與 `firestore.rules` 雙重把關，學員完全看不到也無法寫入。
- 支援**拖曳區段標題調整順序**、**單張貼文跨區段拖曳／移動**，以及**複製既有互動牆**（可選只複製區段標題、保留講師範例貼文，或連同學員貼文／留言一併複製）。

### 2. 截圖即時出題（6 大互動題型）＋ 即時彈幕與文字雲 ＋ 大屏投影
不需安裝第二套軟體，直接在 Wallplus 單一系統內完成即時互動教學：
- **一鍵截圖出題**：連結簡報視窗／第二螢幕（整堂課只授權一次即可零詢問秒截＋框選裁切），也支援 `Ctrl+V` 直接貼上剪貼簿截圖或上傳圖片。
- **6 大即時互動題型**：
  1. **投票題**（A–J 自訂選項、單選／多選、即時長條圖）
  2. **選擇題**（設定正解、一鍵揭曉與全班答對率統計）
  3. **問答題**（文字卡片牆 ＋ **繁體中文即時文字雲**）
  4. **評分題**（1–5 星或 1–10 分量表與分布圖）
  5. **圖上點選**（學員直接點擊截圖座標，講師端即時顯示熱點標記）
  6. **電寫題**（直接疊在講師截圖或白板上進行多色圈畫作答，全班格狀展示）
- **即時彈幕與大屏投影（`/wall/[wallId]/live`）**：學員底部常駐彈幕提問列（支援匿名與字色），講師可置頂提問、切換彈幕文字雲，並可將 `/live` 全螢幕大屏投到第二螢幕／投影幕。
- **一鍵歸檔到牆面**：任何即時互動題的截圖與統計結果都能一鍵張貼成牆面公開卡片留存討論。

### 3. 15 種豐富共創附件 ＋ 站內免 Key 即時搜尋
無需額外申請商用搜尋金鑰，開箱即用以下 15 種互動共創工具（學員作品全班公開互看互評）：

| 類型 | 工具項目 | 說明 |
| --- | --- | --- |
| **影音錄製與繪圖** | 相機、錄影機、錄音機、螢幕錄製器、畫（手繪畫布） | 支援手機直式拍照即時預覽、最長 3 分鐘錄影／螢幕錄製（手機自動引導原生錄屏上傳）；全螢幕 Padlet 風格 10 色＋自訂色盤手繪畫布（支援白板／黑板切換、復原／重做、4 段筆刷） |
| **檔案與互連** | 上傳、相簿、連結、Google Drive、Wallplus | 最高 50MB 檔案直傳、多圖相簿、自動擷取網頁預覽、Google Drive 站內展開預覽、跨互動牆卡片連結 |
| **站內視覺化搜尋** | YouTube、影像搜尋、GIF、網路搜尋、地點 | 內建免 Key 站內搜尋結果格，一鍵點選插入影片、圖片、動圖、網頁摘要或地圖位置 |

### 4. 零註冊秒加入 × 手機／桌機自適應
- 學員掃描 **QR Code** 或輸入 **6 碼短代碼（如 `WP3A8K`）**，填寫暱稱即可發文、參與即時作答、發彈幕、按讚與留言，無需註冊帳號。
- 內建 **21 款課堂背景主題**（含 6 款高畫質清新 AI 插畫桌布與 15 款明暗漸層，支援課中即時切換）。
- 針對手機直式螢幕優化：單欄橫滑吸附（Scroll-snap）、快速區段切換膠囊列與 `visualViewport` 滿版適配手繪工具。

### 5. 「下課」全融合 AI Takeaway（學員版 ＋ 講師專屬教學洞察）
- 課程結束時講師按下 **「下課」**：自動鎖定全牆 → 一次彙整 **分區共創作品 ＋ 即時截圖互動統計 ＋ 課堂彈幕焦點** → 呼叫 **Gemini API** 同時產出「學員版課後 Takeaway（含截圖與重點）」與「講師專屬教學洞察與建議」。
- 講師可先預覽、微調內文，並自選是否勾選「一併公開講師教學建議給學員」，發佈後自動產生獨立分享頁 `/wall/[wallId]/takeaway`，支援 QR Code、一鍵列印 PDF 與 `.md` 下載。

---

## 零費用技術架構（全程免綁信用卡）

| 服務 | 用途 | 免費方案額度 |
| --- | --- | --- |
| **Vercel (Hobby)** | Next.js 15 App Router 網站託管與 Serverless API | 免費（不限基本個人／教學用途） |
| **Firebase (Spark)** | Google 講師登入、匿名學員 Auth、Firestore 即時資料庫（`asia-east1` 台灣機房） | 免費免綁卡（每日 5 萬讀取 / 2 萬寫入） |
| **Supabase Storage (Free)** | 圖片、錄音、錄影、手繪與上傳檔案儲存 | 免費免綁卡（1GB 容量，單檔上限 50MB） |
| **Google AI Studio (Gemini API)** | 「下課」AI Takeaway 摘要生成 | 免費層級（含多模型自動降級與模板備援） |

---

## 快速開始（本機開發）

### 前置需求
- Node.js 20+（建議使用 LTS 版本）
- 一個 Google 帳號（供 Firebase、Gemini AI Studio 使用）
- 一個 GitHub 帳號（供 Vercel 與 Supabase 登入使用）

### 1. 下載專案並安裝套件
```bash
git clone https://github.com/glory54130/wallplus.git
cd wallplus
npm install
```

### 2. 建立本機環境變數
複製範本檔案為 `.env.local`：
```bash
cp .env.example .env.local
```
> 若僅想先在本機體驗介面（不連線雲端），可直接略過填入 Firebase 金鑰，系統會於本機開發環境自動啟用展示模式（`localStorage`）。

### 3. 啟動本機開發伺服器
```bash
npm run dev
```
打開瀏覽器前往 `http://localhost:3000` 即可開始體驗。

---

## 完整免費雲端部署教學

我們整理了一步一步的新手圖文指令指南，帶你 **全程零費用、免綁信用卡** 在 15 分鐘內架設屬於自己的 Wallplus 互動牆：

👉 **請參閱完整部署文件：[DEPLOY.md](./DEPLOY.md)**

內容涵蓋：
1. Firebase 專案建立、開啟 Google／匿名登入、建立 `asia-east1` Firestore 資料庫與部署安全規則
2. Supabase Storage 建立公開 `wallplus-uploads` Bucket
3. Google AI Studio 免費申請 Gemini API Key
4. 一鍵部署至 Vercel 並設定環境變數與 Firebase 授權網域
5. 常見排錯（權限拒絕、手機直式預覽、環境變數換行字元等）

---

## 專案目錄結構

```text
src/
├── app/
│   ├── page.tsx                     # 首頁（學員輸入 6 碼加入 / 講師入口）
│   ├── admin/page.tsx               # 講師課程管理後台（建立、編輯、複製牆、QR Code）
│   ├── wall/[wallId]/page.tsx       # 即時互動牆主畫面（PPT 放映列、拖曳排序與卡片移動）
│   ├── wall/[wallId]/live/          # 專屬大屏投影頁（飛彈幕、即時文字雲與互動題統計）
│   ├── wall/[wallId]/takeaway/      # 課後全融合 AI Takeaway 獨立分享與 PDF 列印頁
│   └── api/
│       ├── takeaway/                # Gemini API 全融合 AI 摘要端點（含講師洞察與多模型備援）
│       ├── upload/                  # Supabase Storage 簽章直傳與代理上傳
│       ├── search/                  # 4 組免 Key 站內搜尋 API（YouTube / 影像 / GIF / 網頁）
│       └── link-preview/            # 網頁 OpenGraph 預覽擷取
├── components/
│   ├── attachments/                 # 相機、錄影、錄音、螢幕錄製、全螢幕手繪（含疊圖）、搜尋格等
│   ├── live/                        # 截圖出題台、6 題型即時統計、學員作答彈窗、彈幕與文字雲
│   ├── PresenterBar.tsx             # 講師 PPT 逐步放映、截圖出題、彈幕、大屏投影與主題切換列
│   ├── SectionColumn.tsx            # 區段欄位與單張貼文拖曳放置區
│   ├── PostCard.tsx                 # 卡片渲染（15 種附件、Google Drive 內嵌預覽、留言）
│   ├── PostComposerModal.tsx        # 發文與附件編輯彈窗
│   ├── TakeawayDrawerModal.tsx      # 「下課」AI Takeaway 審稿與發佈視窗
│   └── CopyrightFooter.tsx          # 版權頁尾宣告
├── lib/
│   ├── data/                        # Firestore / LocalStorage 雙模式資料轉接層
│   ├── auth-context.tsx             # 講師 Google Auth × 學員免註冊匿名 Auth
│   └── firebase.ts                  # Firebase 初始化
└── types/wallplus.ts                # 資料模型與 21 款主題定義
```

---

## 授權與版權宣告

本專案採用 **[PolyForm Noncommercial License 1.0.0](./LICENSE)** 非商業開源授權。

> **Copyright © 2026 莊惠如**  
> - ✅ **免費使用對象**：個人、各級學校與教育機構、公立研究機構、政府機關與非營利組織，皆可免費使用、修改與自架於教學與研習中（須保留原版權宣告與授權條款）。  
> - ⚠️ **商業用途須另行授權**：補習班、營利教育機構、企業內訓、商業付費工作坊／付費線上課程，或將本專案修改重製用於營利服務，請先聯繫作者取得商業授權。
