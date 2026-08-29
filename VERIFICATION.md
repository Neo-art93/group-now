# 原型驗收紀錄

更新日期：2026-08-29

## 目前結論

狀態：`partial`

- 使用者已實際試用原型，回覆「測試過很滿意」。此項確認涵蓋目前原型的操作體驗與介面方向。
- 使用者已在 Windows USB 實機確認：檔案完整、免安裝、免管理員權限、資料保存在 USB、關閉後可讀回、整包搬移正常。
- Windows 實機使用 `0.1.0` 匯入驗收名單時發生 `Cannot read properties of undefined (reading 'sheets')`；已在 `0.1.1` 修正，待 Windows 針對 Excel 匯入重新驗收。
- 使用者提供的 `201.xls` 為真正 Excel 97–2003 BIFF8 檔；`0.1.2` 已加入 `.xls`、非首列表頭及純數字座號前導零支援，待 Windows 實機重新驗收。
- `0.1.3` 已加入班級刪除：逐班刪除按鈕、二次確認、選取狀態清理；既有分組歷史紀錄保留。
- 分組核心、Excel 匯入與班級刪除測試：3 個測試檔、10 項測試全部通過。
- Production renderer build：通過。
- Windows x64 portable 封裝：已產生並完成檔案 read-back。
- UI 實跑：已走通建立班級、設定出席、限制分組、逐組揭曉、手動交換、違規警告、正式儲存及重新載入讀回。
- UI 實跑期間瀏覽器 console error：0。
- 套件安全稽核於 2026-08-29 修正後重新執行，結果為 0 vulnerabilities。

## Windows 產物

- 檔案：`release/分組一下-0.1.3-Windows-x64.exe`
- 大小：101,461,198 bytes（約 97 MB）
- SHA-256：`1606024065aeeecbc99625a73263a5fb64661671a627d525c3a0b5281a97488d`
- 封裝 read-back：portable 檔為 Windows PE/Nullsoft self-extracting archive；解開的主程式為 PE32+ x86-64 GUI executable；`app.asar` 內版本為 `0.1.3`，並包含班級刪除、歷史保留提示及指定班級移除邏輯。

## 尚待獨立驗證

下列項目仍未取得 `0.1.3` Windows 實機證據，因此不能標示完整課堂流程正式完成：

1. 使用 `release/分組一下-0.1.3-Windows-x64.exe` 匯入 `201.xls`。
2. 確認預覽自動選中「座號」與「姓名」，顯示 24 筆有效名單資料。
3. 按下「確認匯入」，確認座號不因 `01`／`1` 產生重複學生。
4. 使用匯入後的名單完成一次分組並儲存、關閉、重開讀回。
5. 建立一個重複班級，取消一次刪除，再確認刪除；重開後班級不應復原，既有歷史紀錄仍可查看。

`independent_verification: unavailable`
