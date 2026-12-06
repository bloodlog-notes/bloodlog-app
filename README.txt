血檢日誌 PWA 初始版
====================

這是個人測試原型。請先部署「程式檔」，再用 iPhone Safari 開啟網站。
抽血資料及 PDF 不會送到 GitHub Pages；它們儲存在目前裝置、目前網站來源的瀏覽器 IndexedDB 中，並在寫入前使用 AES-GCM 加密。

重要限制與注意事項
------------------
1. GitHub Pages 上的程式碼是公開可讀的，但不應包含任何個人醫療資料。
2. 此版本沒有任何分析、廣告、追蹤或第三方程式庫。
3. 這是 PWA，不是 App Store 原生 App。此版本使用資料庫密碼，不支援 Face ID。
4. 忘記密碼無法復原資料。請妥善保存密碼。
5. 清除 Safari 網站資料、移除網站資料或更換裝置，可能導致資料遺失。已加入加密備份／還原原型及各檢驗項目獨立趨勢圖，但尚未完成完整安全測試。請先用虛構資料測試，不要輸入真實病歷。備份檔需使用獨立備份密碼，忘記備份密碼無法還原。
6. iPhone 上請使用 Safari 開啟 HTTPS 網址，再選「分享」>「加入主畫面」。
7. 若未來更改網站網域或路徑，瀏覽器可能視為不同網站，舊資料不會自動出現。
8. 此版本是開發中的原型，不應作為唯一醫療紀錄保存方式。

部署至 GitHub Pages（簡要）
--------------------------
1. 在 GitHub 建立一個新的 Public repository，例如 bloodlog-app。
2. 將 ZIP 解壓縮，把 index.html、style.css、app.js、manifest.webmanifest、sw.js、README.txt 上傳到 repository 根目錄。
3. 在 repository 的 Settings > Pages。
4. 在 Build and deployment 選 Deploy from a branch。
5. Branch 選 main，資料夾選 /(root)，按 Save。
6. 等待 GitHub Pages 顯示網站網址，再用 iPhone Safari 開啟。

趨勢圖會依檢驗項目及單位分組，依日期繪製數值折線，並列出每筆報告的參考區間。趨勢圖只供觀察，不代表診斷或判讀。

建議先在 iPhone 上用虛構資料完成測試。正式放入真實資料前，應先完成加密備份／還原、趨勢圖及資料遺失測試。
