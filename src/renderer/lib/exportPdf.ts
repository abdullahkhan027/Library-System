// Thin wrapper around the Electron preload bridge for PDF export.
// The document is rendered by the Electron main process (printToPDF), so it
// is only available inside the desktop app.

export interface ExportPdfResult {
  success: boolean;
  path?: string;
  canceled?: boolean;
  error?: string;
}

export async function exportPdfViaDesktop(html: string, defaultFilename: string): Promise<ExportPdfResult> {
  const api = (window as any).electronAPI;
  if (!api || typeof api.exportPdf !== 'function') {
    return { success: false, error: 'PDF export is only available in the desktop app.' };
  }
  try {
    const res = await api.exportPdf({ html, defaultFilename });
    return (res || { success: false, error: 'No response from the export service.' }) as ExportPdfResult;
  } catch (err: any) {
    return { success: false, error: err?.message || 'PDF export failed.' };
  }
}
