# 日常喵喵 PWA 原型

目前包含：一般收支快速記帳、分類預算與優先級設定、存款目標及超額存款 20% 下月一次性獎勵、快樂記帳法（自選成本批次與已實現損益）、手動店家清單轉盤。

## 試用
直接開啟 index.html 可試用。若要安裝 PWA／測試離線功能，請部署到 HTTPS 靜態網站或 localhost。

## 重要限制
- 資料目前存於瀏覽器 localStorage；清除瀏覽器資料可能遺失，正式版應改 IndexedDB 並提供備份匯出。
- 尚未接 Supabase、帳號、跨裝置同步、付款驗證。
- 餐廳轉盤目前使用手動店家清單，尚未接 Google Maps／定位／完整貓咪動畫。
- 預算優先級設定已呈現，但完整跨分類預算挪用帳本與同月多重超支分配演算法仍需下一輪實作。
- 目前是可互動原型，不是可直接上架的正式產品。


## iPhone 測試（PWA）
1. 將整個資料夾部署到支援 HTTPS 的靜態網站空間（例如 GitHub Pages、Cloudflare Pages 或 Netlify）。
2. 在 iPhone 使用 Safari 開啟部署後的 HTTPS 網址。
3. 點選「分享」→「加入主畫面」→「加入」。
4. 從主畫面圖示開啟日常喵喵。

注意：ZIP 不能直接安裝到 iPhone；必須先部署成 HTTPS 網站。此測試版資料仍儲存在該 iPhone 的 Safari／網頁 App 本機儲存空間，不會與電腦自動同步。


## v58
- Reworked all four visual themes so navigation, primary/secondary buttons, form controls, cards, hero panels, progress bars and modal surfaces change together.
