import React, { useState, useCallback } from 'react';
import { X, FileText, Loader2, ArrowUpDown } from 'lucide-react';
import { api } from '../httpClient';
import { toast } from '../stores/toastStore';
import { buildCatalogHtml, bookFieldValue } from '../lib/catalogPdf';
import { exportPdfViaDesktop } from '../lib/exportPdf';
import type { Book, PaginatedRequest } from '../../shared/types';

interface ExportDialogProps {
  isOpen: boolean;
  onClose: () => void;
  currentFilters: PaginatedRequest;
  totalBooks: number;
  filename: string;
  title: string;
  libraryName?: string;
}

function sortByAccession(books: Book[]): Book[] {
  return [...books].sort((a, b) => {
    const aParts = a.accession_number?.split('.').map(Number) || [0];
    const bParts = b.accession_number?.split('.').map(Number) || [0];
    const len = Math.max(aParts.length, bParts.length);
    for (let i = 0; i < len; i++) {
      const aVal = aParts[i] ?? 0;
      const bVal = bParts[i] ?? 0;
      if (aVal !== bVal) return aVal - bVal;
    }
    return 0;
  });
}

const SORT_OPTIONS = [
  { value: 'title', label: 'Title' },
  { value: 'author', label: 'Author' },
  { value: 'category_name', label: 'Category' },
  { value: 'book_type', label: 'Type' },
  { value: 'status', label: 'Status' },
  { value: 'isbn', label: 'ISBN' },
  { value: 'publisher', label: 'Publisher' },
  { value: 'section_number', label: 'Section Number' },
  { value: 'total_copies', label: 'Total Copies' },
  { value: 'accession_number', label: 'Accession #' },
  { value: 'created_at', label: 'Date Added' },
] as const;

export function ExportDialog({ isOpen, onClose, currentFilters, totalBooks, filename, title, libraryName }: ExportDialogProps) {
  const [scope, setScope] = useState<'filtered' | 'all'>('filtered');
  const [sortBy, setSortBy] = useState('title');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [loading, setLoading] = useState(false);

  const generatePdf = useCallback(async () => {
    setLoading(true);
    try {
      let allBooks: Book[];
      if (scope === 'all') {
        const res = await api.getBooks({ page: 1, limit: 999999, filters: { root_only: 0 } });
        if (!res.success || !res.data) {
          toast.error('Failed to fetch books', res.error || 'Unknown error');
          setLoading(false);
          return;
        }
        allBooks = res.data.items;
      } else {
        const fetchFilters = { ...currentFilters, page: 1, limit: totalBooks > 0 ? totalBooks : 999999 };
        const res = await api.getBooks(fetchFilters);
        if (!res.success || !res.data) {
          toast.error('Failed to fetch books', res.error || 'Unknown error');
          setLoading(false);
          return;
        }
        allBooks = res.data.items;
      }

      if (sortBy === 'accession_number') {
        allBooks = sortByAccession(allBooks);
        if (sortOrder === 'desc') allBooks.reverse();
      } else {
        allBooks.sort((a, b) => {
          const va = bookFieldValue(a, sortBy).toLowerCase();
          const vb = bookFieldValue(b, sortBy).toLowerCase();
          return sortOrder === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
        });
      }

      const sortLabel = `${SORT_OPTIONS.find(o => o.value === sortBy)?.label || sortBy} (${sortOrder === 'asc' ? 'A-Z' : 'Z-A'})`;
      const generatedAt = new Date();
      const html = buildCatalogHtml(allBooks, {
        title,
        libraryName: libraryName || 'Madrasa Library',
        scopeLabel: scope === 'all' ? 'Complete Catalog' : 'Current search & filters',
        sortLabel,
        generatedAt,
      });

      // Rendered by the Electron main process (Chromium printToPDF) so Urdu /
      // Arabic text is shaped correctly — jsPDF's built-in fonts cannot do this.
      const isoDate = generatedAt.toISOString().slice(0, 10);
      const result = await exportPdfViaDesktop(html, `${filename}-${isoDate}`);

      if (result.success) {
        toast.success('PDF exported', `${allBooks.length} books — ${result.path || `${filename}.pdf`}`);
        onClose();
      } else if (!result.canceled) {
        toast.error('Export failed', result.error || 'An unexpected error occurred');
      }
    } catch (err: any) {
      toast.error('Export failed', err.message || 'An unexpected error occurred');
    }
    setLoading(false);
  }, [scope, sortBy, sortOrder, currentFilters, totalBooks, filename, title, libraryName, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-surface rounded-xl shadow-xl border border-border w-full max-w-md mx-4 overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="text-lg font-semibold text-text-primary flex items-center gap-2">
            <FileText className="w-5 h-5 text-red-500" />
            Export PDF
          </h2>
          <button onClick={onClose} className="text-text-secondary hover:text-text-primary transition-colors rounded-lg p-1 hover:bg-surface-hover">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Scope */}
          <div>
            <label className="block text-sm font-medium text-text-primary mb-3">Export Scope</label>
            <div className="space-y-2">
              <label className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${scope === 'filtered' ? 'border-primary bg-primary/5' : 'border-border hover:bg-surface-hover'}`}>
                <input type="radio" name="scope" value="filtered" checked={scope === 'filtered'}
                  onChange={() => setScope('filtered')} className="mt-0.5 accent-primary" />
                <div>
                  <div className="text-sm font-medium text-text-primary">Current View</div>
                  <div className="text-xs text-text-secondary mt-0.5">Books matching current search & filters ({totalBooks} total)</div>
                </div>
              </label>
              <label className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${scope === 'all' ? 'border-primary bg-primary/5' : 'border-border hover:bg-surface-hover'}`}>
                <input type="radio" name="scope" value="all" checked={scope === 'all'}
                  onChange={() => setScope('all')} className="mt-0.5 accent-primary" />
                <div>
                  <div className="text-sm font-medium text-text-primary">Complete Catalog</div>
                  <div className="text-xs text-text-secondary mt-0.5">All books in the library (ignores current search/filters)</div>
                </div>
              </label>
            </div>
          </div>

          {/* Sort */}
          <div>
            <label className="block text-sm font-medium text-text-primary mb-2">Sort By</label>
            <div className="flex gap-2">
              <select value={sortBy} onChange={e => setSortBy(e.target.value)}
                className="input-field flex-1 text-sm">
                {SORT_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              <button onClick={() => setSortOrder(o => o === 'asc' ? 'desc' : 'asc')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-surface hover:bg-surface-hover text-text-secondary hover:text-text-primary transition-colors text-sm font-medium whitespace-nowrap">
                <ArrowUpDown className="w-3.5 h-3.5" />
                {sortOrder === 'asc' ? 'A-Z' : 'Z-A'}
              </button>
            </div>
          </div>

          {/* Summary */}
          <div className="bg-background/50 rounded-lg p-4 border border-border space-y-1.5">
            {[
              ['Scope', scope === 'all' ? 'Complete Catalog' : 'Current View'],
              ['Sorted by', `${SORT_OPTIONS.find(o => o.value === sortBy)?.label} (${sortOrder === 'asc' ? 'A-Z' : 'Z-A'})`],
              ['Books to export', String(scope === 'all' ? 'All books' : totalBooks)],
            ].map(([label, value]) => (
              <div key={label as string} className="flex justify-between text-xs">
                <span className="text-text-secondary">{label}</span>
                <span className="font-medium text-text-primary">{value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-border bg-background/30">
          <button onClick={onClose}
            className="px-4 py-2 rounded-lg border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors text-sm font-medium">
            Cancel
          </button>
          <button onClick={generatePdf} disabled={loading}
            className="px-5 py-2 rounded-lg bg-red-500 hover:bg-red-600 disabled:bg-red-300 text-white transition-colors text-sm font-medium flex items-center gap-2 shadow-sm">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            {loading ? 'Generating...' : 'Generate PDF'}
          </button>
        </div>
      </div>
    </div>
  );
}
