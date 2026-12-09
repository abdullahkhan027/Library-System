// ===========================
// PDF Export (Chromium-rendered)
// Renders a standalone HTML document in a hidden window and prints it with
// webContents.printToPDF — Chromium shapes Urdu/Arabic/Nastaliq correctly,
// which jsPDF's built-in fonts cannot do.
// ===========================
import { BrowserWindow, dialog, app } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

interface PdfExportPayload {
  html: string;
  defaultFilename: string;
}

export async function exportPdfHandler(payload: PdfExportPayload) {
  let win: BrowserWindow | null = null;
  let tmpFile = '';
  try {
    if (!payload || typeof payload.html !== 'string' || !payload.html.trim()) {
      return { success: false, error: 'No document content supplied for the PDF.' };
    }

    tmpFile = path.join(os.tmpdir(), `library-catalog-export-${Date.now()}.html`);
    fs.writeFileSync(tmpFile, payload.html, 'utf8');

    win = new BrowserWindow({
      show: false,
      width: 900,
      height: 1200,
      backgroundColor: '#ffffff',
      webPreferences: { sandbox: true, contextIsolation: true },
    });

    await win.loadFile(tmpFile);

    // Wait for local webfonts to settle so Urdu/Arabic text is shaped before printing.
    try {
      await win.webContents.executeJavaScript(
        'document.fonts && document.fonts.ready ? document.fonts.ready.then(() => true) : true',
        true
      );
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 150));

    const pdf = await win.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate:
        '<div style="width:100%;text-align:center;font-size:8px;color:#9ca3af;">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
      margins: { top: 0.4, bottom: 0.55, left: 0.4, right: 0.4 },
    });

    const safeName = String(payload.defaultFilename || 'catalog').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'catalog';
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Save catalog PDF',
      defaultPath: path.join(app.getPath('downloads'), `${safeName}.pdf`),
      filters: [{ name: 'PDF Documents', extensions: ['pdf'] }],
    });
    if (canceled || !filePath) {
      return { success: false, canceled: true };
    }

    fs.writeFileSync(filePath, pdf);
    return { success: true, path: filePath };
  } catch (error: any) {
    console.error('[PDF Export] Failed:', error);
    return { success: false, error: error?.message || 'PDF export failed' };
  } finally {
    if (win && !win.isDestroyed()) win.destroy();
    if (tmpFile) {
      try {
        fs.unlinkSync(tmpFile);
      } catch {}
    }
  }
}
