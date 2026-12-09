// ===========================
// Catalog PDF document builder
// Produces a standalone HTML document that the Electron main process renders
// with Chromium (printToPDF). Because Chromium does full Unicode text shaping,
// Urdu / Arabic titles render correctly — something jsPDF's built-in fonts
// cannot do. Also fixes location/serial formatting to match the on-screen UI.
// ===========================
import type { Book } from '../../shared/types';
import { formatDbDate } from '../../shared/utils';
import { serialTopLine } from '../components/LabelPrintDialog';

export interface CatalogPdfMeta {
  title: string;
  libraryName: string;
  scopeLabel: string;
  sortLabel: string;
  generatedAt: Date;
}

export function bookTypeLabel(book: Book): string {
  switch (book.book_type) {
    case 'collection': return 'SET';
    case 'jild': return `Jild ${book.section_number ?? ''}`.trim();
    case 'kitaab': return `Sec ${book.section_number ?? ''}`.trim();
    default: return 'Single';
  }
}

// Value used for the dialog's sort dropdown.
export function bookFieldValue(book: Book, field: string): string {
  switch (field) {
    case 'book_type': return bookTypeLabel(book);
    case 'status': return (book.status || '').toUpperCase();
    case 'total_copies': return String(book.total_copies ?? 1);
    case 'available_copies': return String(book.available_copies ?? book.total_copies ?? 1);
    case 'good_copies': return String(book.good_copies ?? 0);
    case 'bad_copies': return String(book.bad_copies ?? 0);
    case 'section_number':
      // Journal: sort by the physical shelf section (matches the PDF display);
      // fall back to the structural part number for jild/kitaab rows.
      return book.section_label || (book.section_number != null ? String(book.section_number) : '-');
    case 'isbn': return book.isbn || '-';
    case 'publisher': return book.publisher || '-';
    case 'category_name': return book.category_name || '-';
    case 'sub_category_name': return book.sub_category_name || '-';
    case 'author': return book.author || '-';
    case 'almari_number': return book.almari_number || '-';
    case 'rack_number': return book.rack_number || '-';
    case 'created_at': return formatDbDate(book.created_at);
    case 'updated_at': return formatDbDate(book.updated_at);
    case 'parent_book_title': return book.parent_book_title || '-';
    default: return String((book as any)[field] ?? '-');
  }
}

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function dash(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-';
  return String(value);
}

// Human serial: "3.2───15". Child rows have no serial of their own, so they
// fall back to the accession number.
export function serialText(book: Book): string {
  if (book.book_number != null) {
    const top = serialTopLine(book);
    return top ? `${top}───${book.book_number}` : String(book.book_number);
  }
  return book.accession_number || '-';
}

// Physical shelf location, raw values joined like the on-screen app:
// "01 / R-01 / A" (almari number / rack number / section label).
export function locationText(book: Book): string {
  const parts = [book.almari_number, book.rack_number, book.section_label].filter(Boolean);
  return parts.length ? parts.join(' / ') : '-';
}

function urduLines(book: Book): string {
  const lines: string[] = [];
  if (book.title_ur) lines.push(`<div class="ur" dir="rtl">${esc(book.title_ur)}</div>`);
  if (book.title_ar && book.title_ar !== book.title_ur) lines.push(`<div class="ur" dir="rtl">${esc(book.title_ar)}</div>`);
  return lines.join('');
}

function fieldRow(label: string, value: unknown): string {
  const v = dash(value);
  if (v === '-') return '';
  return `<div class="f"><span class="fl">${esc(label)}</span><span class="fv" dir="auto">${esc(v)}</span></div>`;
}

function formatGeneratedDate(date: Date): string {
  return date.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

export function buildCatalogHtml(books: Book[], meta: CatalogPdfMeta): string {
  const libName = meta.libraryName || 'Madrasa Library';

  const summaryRows = books.map((book, i) => `
    <tr>
      <td class="c">${i + 1}</td>
      <td class="mono">${esc(serialText(book))}</td>
      <td class="title-cell" dir="auto">
        <div>${esc(book.title)}</div>
        ${urduLines(book)}
      </td>
      <td dir="auto">${esc(dash(book.author))}</td>
      <td>${esc(bookTypeLabel(book))}</td>
      <td class="c">${book.total_copies ?? 1}</td>
      <td class="c">${book.available_copies ?? book.total_copies ?? 1}</td>
      <td class="c">${esc((book.status || '').toUpperCase())}</td>
      <td>${esc(locationText(book))}</td>
    </tr>`).join('');

  const detailCards = books.map((book, i) => {
    const partNumber = (book.book_type === 'kitaab' || book.book_type === 'jild')
      && book.section_number != null && book.section_number > 0
      ? String(book.section_number)
      : '-';

    const leftCol = [
      fieldRow('Author', book.author),
      fieldRow('Translator', book.translator),
      fieldRow('Publisher', book.publisher),
      fieldRow('ISBN', book.isbn),
      fieldRow('Pub. Year', book.publication_year),
      fieldRow('Edition', book.edition),
      fieldRow('Language', book.language),
    ].join('');

    const rightCol = [
      fieldRow('Category', book.category_name),
      fieldRow('Sub-Cat.', book.sub_category_name),
      fieldRow('Shelf Section', book.section_label),
      fieldRow('Almari', book.almari_number),
      fieldRow('Rack', book.rack_number),
      fieldRow('Position', book.position_number),
      fieldRow('Part #', partNumber),
      fieldRow('Accession #', book.accession_number),
    ].join('');

    const extraCol = [
      fieldRow('Barcode', book.barcode),
      fieldRow('Pages', book.pages != null && book.pages > 0 ? book.pages : '-'),
      fieldRow('Condition', book.condition),
      fieldRow('Purch. Date', book.purchase_date ? formatDbDate(book.purchase_date) : '-'),
      fieldRow('Purch. Price', book.purchase_price != null && book.purchase_price > 0 ? book.purchase_price : '-'),
      fieldRow('Borrowable', book.is_borrowable ? 'Yes' : 'No'),
      fieldRow('Verified', book.is_verified ? (book.verified_by ? `Yes (${book.verified_by})` : 'Yes') : 'No'),
      fieldRow('Parent', book.parent_book_title),
    ].join('');

    const description = book.description
      ? `<div class="block"><span class="fl">Description</span><span class="fv italic" dir="auto">${esc(book.description)}</span></div>`
      : '';
    const keywords = book.keywords
      ? `<div class="block"><span class="fl">Keywords</span><span class="fv" dir="auto">${esc(book.keywords)}</span></div>`
      : '';

    return `
    <article class="card">
      <header>
        <div class="card-title" dir="auto">${i + 1}. ${esc(book.title)}</div>
        <div class="card-ur">${urduLines(book)}</div>
        <div class="muted">[${esc(bookTypeLabel(book))}] &bull; ${esc((book.status || '').toUpperCase())} &bull; Serial: <span class="mono">${esc(serialText(book))}</span> &bull; ID: ${book.id}</div>
      </header>
      <div class="grid">
        <div class="col">${leftCol}</div>
        <div class="col">${rightCol}</div>
        <div class="col">${extraCol}</div>
      </div>
      <div class="copies"><b>Copies:</b> Total: ${book.total_copies ?? 1} &middot; Avail: ${book.available_copies ?? book.total_copies ?? 1} &middot; Good: ${book.good_copies ?? 0} &middot; Bad: ${book.bad_copies ?? 0}</div>
      ${description}
      ${keywords}
    </article>`;
  }).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(meta.title)}</title>
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: 'Segoe UI', 'Noto Naskh Arabic', 'Urdu Typesetting', 'Jameel Noori Nastaleeq', 'Noto Nastaliq Urdu', system-ui, Arial, sans-serif;
    color: #374151;
    font-size: 12px;
    line-height: 1.45;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .ur {
    font-family: 'Noto Nastaliq Urdu', 'Urdu Typesetting', 'Jameel Noori Nastaleeq', 'Noto Naskh Arabic', 'Segoe UI', serif;
    direction: rtl;
    unicode-bidi: isolate;
    line-height: 2;
    color: #1f2937;
  }
  .mono { font-family: 'Consolas', 'Courier New', monospace; }
  .muted { color: #6b7280; font-size: 10px; }
  .c { text-align: center; }
  .italic { font-style: italic; color: #4b5563; }

  .cover { page-break-after: always; break-after: page; padding: 55mm 22mm 0; text-align: center; }
  .cover-rule { border-top: 2px solid #10b981; margin-bottom: 12mm; }
  .cover-rule.thin { border-top-width: 1px; margin: 8mm 18mm 10mm; }
  .cover-lib { font-size: 26px; letter-spacing: 2px; color: #10b981; margin: 0 0 4mm; }
  .cover-title { font-size: 21px; color: #374151; font-weight: 600; margin: 0; }
  .cover-info { font-size: 12px; color: #6b7280; }
  .cover-foot { margin-top: 45mm; font-size: 9px; color: #9ca3af; }

  h2.section-h { font-size: 16px; color: #10b981; margin: 0 0 2mm; }
  .section-sub { margin: 0 0 4mm; }

  table { width: 100%; border-collapse: collapse; font-size: 9px; }
  thead { display: table-header-group; }
  th {
    background: #10b981; color: #ffffff; font-size: 9px; font-weight: 600;
    text-align: left; padding: 4px 5px;
  }
  td { border: 1px solid #d1d5db; padding: 3.5px 5px; vertical-align: top; }
  tbody tr:nth-child(even) { background: #f9fafb; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  .title-cell { min-width: 34mm; }

  .summary { page-break-after: always; break-after: page; }
  .details h2.section-h { margin-bottom: 3mm; }
  .card { border-bottom: 1px solid #10b981; padding: 8px 0 10px; break-inside: avoid; page-break-inside: avoid; }
  .card:last-child { border-bottom: none; }
  .card-title { font-size: 12.5px; font-weight: 700; color: #10b981; }
  .card-ur { margin: 1px 0 2px; }
  .grid { display: flex; gap: 12px; margin-top: 4px; }
  .col { flex: 1 1 0; min-width: 0; }
  .f { display: flex; gap: 5px; padding: 0.5px 0; }
  .fl {
    flex: 0 0 64px; color: #9ca3af; font-size: 8.5px; text-transform: uppercase;
    letter-spacing: 0.03em; padding-top: 1.5px;
  }
  .fv { flex: 1 1 0; min-width: 0; font-size: 10px; color: #1f2937; overflow-wrap: anywhere; }
  .copies { margin-top: 5px; padding-top: 3px; border-top: 1px solid #e5e7eb; font-size: 9.5px; color: #374151; }
  .block { margin-top: 3px; }
  .block .fl { display: block; flex: none; margin-bottom: 1px; }
  .block .fv { display: block; }
</style>
</head>
<body>
  <section class="cover">
    <div class="cover-rule"></div>
    <div class="cover-lib">${esc(libName.toUpperCase())}</div>
    <h1 class="cover-title">${esc(meta.title)}</h1>
    <div class="cover-rule thin"></div>
    <div class="cover-info">
      <div>Generated: ${esc(formatGeneratedDate(meta.generatedAt))}</div>
      <div>Total Books: ${books.length}</div>
      <div>Scope: ${esc(meta.scopeLabel)}</div>
      <div>Sorted By: ${esc(meta.sortLabel)}</div>
    </div>
    <div class="cover-foot">Generated by ${esc(libName)} Library System</div>
  </section>

  <section class="summary">
    <h2 class="section-h">${esc(meta.title)} — Catalog Summary</h2>
    <div class="muted section-sub">${books.length} books &bull; ${esc(meta.sortLabel)}</div>
    <table>
      <thead>
        <tr>
          <th>#</th><th>Serial</th><th>Title</th><th>Author</th><th>Type</th>
          <th>Total</th><th>Avail</th><th>Status</th><th>Location</th>
        </tr>
      </thead>
      <tbody>${summaryRows}
      </tbody>
    </table>
  </section>

  <section class="details">
    <h2 class="section-h">Book Details</h2>
    ${detailCards}
  </section>
</body>
</html>`;
}
