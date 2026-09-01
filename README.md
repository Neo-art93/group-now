# 分組一下！

完全離線、免安裝的班級分組工具原型，目標平台為 Windows 10／11 x64。

完整產品範圍與驗收條件請見 [PRODUCT_SPEC.md](./PRODUCT_SPEC.md)。

## 下載與使用

請從 [GitHub Releases](https://github.com/Neo-art93/group-now/releases/latest) 下載最新的 `group-now-版本-Windows-x64-portable.zip`：

1. 將壓縮檔完整解壓縮到 USB；不要直接在壓縮檔內執行。
2. 雙擊 `分組一下-0.1.4-Windows-x64.exe`，不需安裝或管理員權限。
3. 分享版不含學校名稱、班級名單或分組歷程，首次開啟會從空白資料開始。

完整操作方式請參考壓縮包內的 `使用說明手冊.doc`。本工具適合個人或校內少量使用。

## 目前原型功能

- 以最大座號快速建立班級，並可手動補上姓名。
- 可從班級卡刪除重複或不再使用的班級；刪除前會再次確認，既有分組歷史紀錄保留。
- 匯入 `.xlsx` 或 Excel 97–2003 `.xls`，自動尋找包含座號／姓名表頭的工作表與表頭列，並可在預覽中調整欄位。
- 勾選本次出席學生與設定每組人數。
- 支援「不可同組」「必須同組」「自訂屬性平均」。
- 無法整除時平均分配，硬性條件無解時停止並說明。
- 逐組揭曉、音效、跳過動畫與全螢幕快捷鍵。
- 拖曳學生或點選兩人交換，並偵測限制與人數警告。
- 正式確認後儲存紀錄，重新啟動仍可讀回。
- 歷程頁可展開或收合完整分組名單，方便再次投影給全班檢視。
- 每筆歷程可另存一般版 Excel 或 A4 橫式 PDF；僅包含學校、班級、活動、日期、組別、座號與姓名，不匯出分組限制與自訂屬性。
- Electron context isolation、sandbox、外部導覽與權限封鎖。

## 開發

需求：Node.js 22。

```bash
npm install
npm run dev
```

測試與建置：

```bash
npm test
npm run build
npm audit
```

## Windows x64 可攜版

請在 Windows 10／11 x64 電腦執行：

```powershell
npm install
npm run dist:win
```

輸出位於 `release/分組一下-0.1.4-Windows-x64.exe`。將 `.exe` 放入 USB 後直接開啟；使用者資料會建立在同一層的 `分組一下資料` 資料夾。匯出時預設也存在執行檔所在位置，可在儲存視窗改選其他資料夾。

Windows 可能顯示「未知發行者」提示，因校內原型未購買程式碼簽署憑證。

## 驗收邊界

macOS 本機測試與產生檔案不能取代 Windows 實機驗收。正式標示 Windows portable 完成前，必須從 USB 在實際 Windows 10／11 x64 電腦走完匯入、分組、儲存、重開讀回流程。
