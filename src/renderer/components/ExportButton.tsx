import React, { useRef, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import * as XLSX from 'xlsx';
import { toast } from '../stores/toastStore';
import { ExportDialog } from './ExportDialog';
import type { PaginatedRequest } from '../../shared/types';

interface Column {
  key: string;
  label: string;
  render?: (item: any) => string;
}

interface ExportButtonProps {
  data: any[];
  columns: Column[];
  filename: string;
  title: string;
  /** Optional: fetch the full filtered result set instead of exporting only
   *  the rows currently on screen. */
  fetchAll?: () => Promise<any[]>;
  pdfDialogProps?: {
    currentFilters: PaginatedRequest;
    totalBooks: number;
    libraryName?: string;
  };
}

export function ExportButton({ data, columns, filename, title, fetchAll, pdfDialogProps }: ExportButtonProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pdfDialogOpen, setPdfDialogOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const exportExcel = async () => {
    setBusy(true);
    try {
      const source = fetchAll ? await fetchAll() : data;
      const rows = source.map(item =>
        columns.map(col => (col.render ? col.render(item) : String(item[col.key] ?? '')))
      );
      const ws = XLSX.utils.aoa_to_sheet([columns.map(c => c.label), ...rows]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
      XLSX.writeFile(wb, `${filename}.xlsx`);
      toast.success('Exported to Excel', `${rows.length} row(s) — ${filename}.xlsx`);
    } catch (err: any) {
      toast.error('Export failed', err?.message || 'Could not export the data');
    } finally {
      setBusy(false);
      setOpen(false);
    }
  };

  return (
    <>
      <div className="relative" ref={ref}>
        <button
          onClick={() => setOpen(!open)}
          disabled={busy}
          className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border bg-surface hover:bg-surface-hover text-text-secondary hover:text-text-primary transition-colors text-sm font-medium disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          {busy ? 'Exporting…' : 'Export'}
        </button>
        {open && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
            <div className="absolute right-0 top-full mt-1 z-20 bg-surface border border-border rounded-lg shadow-xl overflow-hidden min-w-[180px]">
              <button onClick={exportExcel} className="flex items-center gap-2 w-full px-4 py-2.5 text-sm text-text-primary hover:bg-surface-hover transition-colors">
                <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
                Export as Excel
              </button>
              {pdfDialogProps && (
                <button onClick={() => { setOpen(false); setPdfDialogOpen(true); }}
                  className="flex items-center gap-2 w-full px-4 py-2.5 text-sm text-text-primary hover:bg-surface-hover transition-colors">
                  <FileText className="w-4 h-4 text-red-500" />
                  Export as PDF
                </button>
              )}
            </div>
          </>
        )}
      </div>
      {pdfDialogProps && (
        <ExportDialog
          isOpen={pdfDialogOpen}
          onClose={() => setPdfDialogOpen(false)}
          currentFilters={pdfDialogProps.currentFilters}
          totalBooks={pdfDialogProps.totalBooks}
          filename={filename}
          title={title}
          libraryName={pdfDialogProps.libraryName}
        />
      )}
    </>
  );
}
