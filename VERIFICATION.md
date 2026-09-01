# 原型驗收紀錄

更新日期：2026-09-01

## 目前結論

狀態：`partial`

- 使用者已實際試用原型，回覆「測試過很滿意」。此項確認涵蓋目前原型的操作體驗與介面方向。
- 使用者已在 Windows USB 實機確認：檔案完整、免安裝、免管理員權限、資料保存在 USB、關閉後可讀回、整包搬移正常。
- Windows 實機使用 `0.1.0` 匯入驗收名單時發生 `Cannot read properties of undefined (reading 'sheets')`；已在 `0.1.1` 修正，待 Windows 針對 Excel 匯入重新驗收。
- 使用者提供的 `201.xls` 為真正 Excel 97–2003 BIFF8 檔；`0.1.2` 已加入 `.xls`、非首列表頭及純數字座號前導零支援，待 Windows 實機重新驗收。
- `0.1.3` 已加入班級刪除：逐班刪除按鈕、二次確認、選取狀態清理；既有分組歷史紀錄保留。
- `0.1.4` 已加入歷程完整名單展開／收合、單筆 Excel 匯出與 A4 橫式 PDF 匯出。
- 分組核心、Excel 匯入、班級刪除與歷程匯出測試：5 個測試檔、14 項測試全部通過。
- Production renderer build：通過。
- Windows x64 portable 封裝：已產生並完成檔案 read-back。
- 50 人／10 組資料已實際產生 Excel 與 PDF；Excel 結構與样式、PDF 兩頁分頁、繁體中文、組別 1～10 與學生 01～50 皆已 read-back 與視覺檢查。
- UI 實跑確認最新歷程預設展開，「查看名單／收合名單」、「Excel」與「PDF」按鈕存在且可操作。
- 使用說明手冊已從最終 `.doc` 重新轉為 PDF 驗收：8 頁，繁體中文、表格、新功能步驟與版本 0.1.4 正常。
- UI 實跑：已走通建立班級、設定出席、限制分組、逐組揭曉、手動交換、違規警告、正式儲存及重新載入讀回。
- UI 實跑期間瀏覽器 console error：0。
- 套件安全稽核於 2026-08-29 修正後重新執行，結果為 0 vulnerabilities。

## Windows 產物

- 檔案：`release/分組一下-0.1.4-Windows-x64.exe`
- 大小：103,326,847 bytes（約 99 MB）
- SHA-256：`0c8fa8a33838069e3bf8ce9abfaa619d3eaed577ba77f79509d7944d411e1081`
- 分享包：`分享包/group-now-0.1.4-Windows-x64-portable.zip`；SHA-256：`8ef1f96d245a08e9f93e6694494b82ad7193a4bbd9f99726d7e9553d2c17fef9`
- 封裝 read-back：portable 檔為 Windows PE/Nullsoft self-extracting archive；`app.asar` 內版本為 `0.1.4`，並包含 `record:export`、Excel 產生器、PDF `printToPDF` 與執行時 `exceljs` 依賴。分享 ZIP 共 3 個檔案，壓縮完整、中文路徑皆有 UTF-8 flag，資料檔的學校、班級與歷程皆為空。

## 尚待獨立驗證

下列項目仍未取得 `0.1.4` Windows 實機證據，因此不能標示新版完整課堂流程正式完成：

1. 使用 `release/分組一下-0.1.4-Windows-x64.exe` 匯入 `201.xls`。
2. 確認預覽自動選中「座號」與「姓名」，顯示 24 筆有效名單資料。
3. 按下「確認匯入」，確認座號不因 `01`／`1` 產生重複學生。
4. 使用匯入後的名單完成一次分組並儲存、關閉、重開讀回。
5. 建立一個重複班級，取消一次刪除，再確認刪除；重開後班級不應復原，既有歷史紀錄仍可查看。
6. 從「歷史」展開名單，分別另存 Excel 與 PDF，確認儲存對話框無需管理員權限。
7. 開啟匯出檔，確認組別、座號、姓名與畫面一致，且沒有分組限制與自訂屬性。

`independent_verification: unavailable`
