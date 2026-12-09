import React, { useMemo, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { Bi } from './Bilingual';
import type { Book } from '../../shared/types';

// ===========================
// Batch label printing (spec req 11)
// A4 sheets — 3 columns x 8 rows, 62 x 29.5 mm each. Content is the two-line
// Serial Number (same layout as the entry form: category/subcategory number
// over book number, separated by a rule) plus the book title underneath.
// The PDF itself stays Latin-only (jsPDF's built-in fonts have no Arabic/
// Urdu glyphs); the surrounding UI is English-only.
// ===========================

interface Props {
  isOpen: boolean;
  onClose: () => void;
  books: Book[];
}

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 6;
const MARGIN_Y = 8;
const COLS = 3;
const ROWS = 8;
const LABEL_W = 62;
const LABEL_H = 29.5;
const GAP_X = (PAGE_W - MARGIN_X * 2 - COLS * LABEL_W) / (COLS - 1);
const GAP_Y = (PAGE_H - MARGIN_Y * 2 - ROWS * LABEL_H) / (ROWS - 1);

// Top line of the serial: "2.1" under a subcategory, else the category number.
export function serialTopLine(book: { category_number?: number | null; sub_seq?: number | null }): string {
  const cat = book.category_number;
  if (cat === null || cat === undefined) return '';
  if (book.sub_seq !== null && book.sub_seq !== undefined) return `${cat}.${book.sub_seq}`;
  return String(cat);
}

export function LabelPrintDialog({ isOpen, onClose, books }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const printable = useMemo(() => books.filter(b => b && b.title), [books]);

  if (!isOpen) return null;

  const download = async () => {
    setBusy(true);
    setError('');
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

      printable.forEach((book, index) => {
        const col = index % COLS;
        const row = Math.floor(index / COLS) % ROWS;
        const sheet = Math.floor(index / (COLS * ROWS));
        if (index > 0 && col === 0 && row === 0) doc.addPage();

        const x = MARGIN_X + col * (LABEL_W + GAP_X);
        const y = MARGIN_Y + row * (LABEL_H + GAP_Y);
        void sheet;

        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.2);
        doc.rect(x, y, LABEL_W, LABEL_H);

        const centerX = x + LABEL_W / 2;
        const serialTop = serialTopLine(book);
        const serialBottom = book.book_number != null ? String(book.book_number) : '';

        // Line 1 — category/subcategory number (read-only, system-generated)
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(15);
        doc.setTextColor(15, 23, 42);
        doc.text(serialTop || '—', centerX, y + 9, { align: 'center' });

        // Rule between the two serial lines
        doc.setDrawColor(15, 23, 42);
        doc.setLineWidth(0.4);
        doc.line(x + 10, y + 11, x + LABEL_W - 10, y + 11);

        // Line 2 — book number (user-entered, serial bottom half)
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(15);
        doc.setTextColor(15, 23, 42);
        doc.text(serialBottom || '—', centerX, y + 17.4, { align: 'center' });

        // Title underneath (max 2 lines, centered)
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(30, 41, 59);
        const titleLines = (doc.splitTextToSize(String(book.title || ''), LABEL_W - 6) as string[]).slice(0, 2);
        titleLines.forEach((line, i) => doc.text(line, centerX, y + 22.4 + i * 3.2, { align: 'center' }));
      });

      doc.save('book-labels.pdf');
      onClose();
    } catch (e: any) {
      setError(e?.message || 'Could not build the label sheet');
    } finally {
      setBusy(false);
    }
  };

  const sheets = Math.max(1, Math.ceil(printable.length / (COLS * ROWS)));
  const sample = printable[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="bg-surface rounded-xl shadow-2xl w-full max-w-lg border border-border p-6">
        <div className="flex items-start justify-between mb-3">
          <h2 className="text-xl font-bold text-primary">
            <Bi ur="لیبل چھاپیں" en="Print Labels" />
          </h2>
          <button onClick={onClose} className="p-1 rounded hover:bg-surface-hover text-text-secondary" title="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-text-secondary mb-4">
          <span className="text-text-primary font-semibold tabular-nums">{printable.length}</span> book(s) selected,
          laid out on {sheets} A4 sheet{sheets === 1 ? '' : 's'} (3 × 8 labels, 62 × 29.5 mm).
        </p>

        {printable.length === 0 ? (
          <p className="text-sm text-danger mb-4">
            <Bi ur="کوئی کتاب منتخب نہیں — پہلے فہرست میں چیک لگائیں" en="No books selected — tick the checkboxes in the catalog first." />
          </p>
        ) : (
          <div className="rounded-lg border border-border bg-background p-4 mb-4">
            <div className="text-[10px] text-text-secondary mb-2">
              <Bi ur="مثال — نمونہ لیبل" en="Sample label" />
            </div>
            <div className="border border-slate-300 rounded p-2 w-64 h-32 flex flex-col items-center justify-start bg-white text-slate-900">
              <div className="font-bold text-[19px] leading-none pt-1">{serialTopLine(sample) || '—'}</div>
              <div className="border-t-2 border-slate-900 w-32 my-1.5" />
              <div className="font-bold text-[19px] leading-none">
                {sample?.book_number != null ? sample.book_number : '—'}
              </div>
              <div className="font-bold text-[10px] leading-tight line-clamp-2 text-center mt-2 px-1">{sample?.title}</div>
            </div>
          </div>
        )}

        {error && <p className="text-sm text-danger mb-3">{error}</p>}

        <div className="flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors font-medium"
          >
            <Bi ur="منسوخ" en="Cancel" />
          </button>
          <button
            onClick={download}
            disabled={busy || printable.length === 0}
            className="btn-primary flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Printer className="w-4 h-4" />
            {busy ? '...' : <Bi ur="PDF ڈاؤن لوڈ کریں" en="Download PDF" />}
          </button>
        </div>
      </div>
    </div>
  );
}
