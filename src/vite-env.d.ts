/// <reference types="vite/client" />

interface Window {
  groupNow?: {
    loadData: () => Promise<import('./types').AppData>
    saveData: (data: import('./types').AppData) => Promise<{ ok: boolean; savedAt: string }>
    dataPath: () => Promise<string>
    exportRecord: (request: {
      format: import('./recordExport').RecordExportFormat
      model: import('./recordExport').RecordExportModel
      baseName: string
    }) => Promise<{ ok: boolean; canceled: boolean; fileName?: string }>
  }
}
