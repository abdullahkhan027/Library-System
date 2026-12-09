import React, { useEffect, useCallback, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useBookStore } from '../stores/bookStore';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Plus, Book as BookIcon, Layers, ChevronRight, ChevronDown, ChevronLeft,
  FileText, BookOpen, X, Grid3X3, Table2, Hash, Tags, BookMarked,
  LayoutGrid, Trash, Trash2, Printer, CheckSquare, Square, SlidersHorizontal
} from 'lucide-react';
import { BOOK_STATUSES, BOOK_CONDITIONS, RESEARCH_STATUSES, biLabel } from '../../shared/constants';
import { BookModal } from '../components/BookModal';
import { BookDetailModal } from '../components/BookDetailModal';
import { IssueModal } from '../components/IssueModal';
import { ExportButton } from '../components/ExportButton';
import { LabelPrintDialog } from '../components/LabelPrintDialog';
import { Bi } from '../components/Bilingual';
import { useSettingsStore } from '../stores/settingsStore';
import { toast } from '../stores/toastStore';
import { api } from '../httpClient';
import { formatDbDate } from '../../shared/utils';
import type { Category, SubCategory, Book, Rack, Section } from '../../shared/types';

const PAGE_SIZES = [20, 50, 100, 200];

export default function BooksPage() {
  const {
    books, total, loading, fetchBooks, filters, deleteBook, error,
    recycleBooks, recycleTotal, fetchRecycleBooks, restoreBook, purgeBook
  } = useBookStore();
  const libraryName = useSettingsStore(s => s.settings.library_name);
  const subcatEnabled = useSettingsStore(s => s.settings.enable_subcategory) !== '0';
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [bookToEdit, setBookToEdit] = React.useState<any>(null);
  const [view, setView] = useState<'catalog' | 'recycle'>('catalog');
  const [confirmDelete, setConfirmDelete] = useState<Book | null>(null);
  const [confirmPurge, setConfirmPurge] = useState<Book | null>(null);

  // Label printing (spec: batch labels)
  const [selectedBooks, setSelectedBooks] = useState<Record<number, Book>>({});
  const [isLabelDialogOpen, setIsLabelDialogOpen] = useState(false);
  const selectedBookList = Object.values(selectedBooks);

  const [isIssueModalOpen, setIsIssueModalOpen] = React.useState(false);
  const [bookForIssue, setBookForIssue] = React.useState<any>(null);

  // Detail modal
  const [detailBook, setDetailBook] = useState<Book | null>(null);
  const [detailAncestors, setDetailAncestors] = useState<Book[]>([]);

  const [categories, setCategories] = React.useState<Category[]>([]);
  const [subCategories, setSubCategories] = React.useState<SubCategory[]>([]);

  const [selectedCategory, setSelectedCategory] = React.useState('');
  const [selectedSubCategory, setSelectedSubCategory] = React.useState('');
  // Extra filters (spec req 10): rack, section, copy number, research status, condition
  const [moreFiltersOpen, setMoreFiltersOpen] = React.useState(false);
  const [rackId, setRackId] = React.useState('');
  const [sectionId, setSectionId] = React.useState('');
  const [copyNumber, setCopyNumber] = React.useState('');
  const [researchFilter, setResearchFilter] = React.useState('');
  const [conditionFilter, setConditionFilter] = React.useState('');
  const [racks, setRacks] = React.useState<Rack[]>([]);
  const [sections, setSections] = React.useState<Section[]>([]);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  // Search autocomplete
  const [suggestions, setSuggestions] = useState<Book[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(-1);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Debounced catalog search: fetch once typing settles instead of per keystroke.
  const [searchText, setSearchText] = useState(filters.search || '');
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => setSearchText(filters.search || ''), [filters.search]);

  // Options for the extra filter row (spec req 10)
  useEffect(() => {
    api.getAllRacks().then(res => { if (res.success && res.data) setRacks(res.data as Rack[]); });
    api.getAllSections().then(res => { if (res.success && res.data) setSections(res.data as Section[]); });
  }, []);

  const applyExtraFilter = useCallback((key: string, value: string) => {
    fetchBooks({ filters: { ...filters.filters, [key]: value }, page: 1 });
  }, [fetchBooks, filters.filters]);

  const resetExtraFilters = useCallback(() => {
    setRackId(''); setSectionId(''); setCopyNumber(''); setResearchFilter(''); setConditionFilter('');
  }, []);

  const activeExtraCount = [rackId, sectionId, copyNumber, conditionFilter].filter(Boolean).length
    + (researchFilter !== '' ? 1 : 0);
  useEffect(() => () => { if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current); }, []);

  const clearSearchDebounce = useCallback(() => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
  }, []);

  /** Run a search right now (keyword / author / autocomplete clicks). */
  const applySearch = useCallback((value: string) => {
    clearSearchDebounce();
    setSearchText(value);
    fetchBooks({ search: value, page: 1 });
  }, [fetchBooks, clearSearchDebounce]);

  // Quick search launched from the dashboard (req 14): { state: { q } }
  const location = useLocation();
  useEffect(() => {
    const q = (location.state as { q?: string } | null)?.q;
    if (q) applySearch(String(q));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  /** Type-into-the-box search: wait 300ms for the user to stop typing. */
  const queueSearch = useCallback((value: string) => {
    setSearchText(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => fetchBooks({ search: value, page: 1 }), 300);
  }, [fetchBooks]);

  // Tree view state
  const [expandedIds, setExpandedIds] = React.useState<Set<number>>(new Set());
  const [childrenCache, setChildrenCache] = React.useState<Record<number, Book[]>>({});
  const [loadingChildren, setLoadingChildren] = React.useState<Set<number>>(new Set());

  // Clear childrenCache whenever top-level books are re-fetched from the store
  // (after create/edit/issue/return) so expanded tree shows fresh data
  useEffect(() => {
    setChildrenCache({});
  }, [books]);

  const handleRefresh = useCallback(() => {
    setChildrenCache({});
    setExpandedIds(new Set());
    fetchBooks();
  }, [fetchBooks]);

  // --- Server-side pagination (BookService.getAll) ---
  const page = filters.page || 1;
  const limit = filters.limit || 20;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const rangeStart = total === 0 ? 0 : (page - 1) * limit + 1;
  const rangeEnd = Math.min(total, page * limit);
  const gotoPage = (p: number) => fetchBooks({ page: Math.min(Math.max(1, p), totalPages) });
  const pageNumbers = React.useMemo(() => {
    const pages = new Set<number>([1, totalPages, page]);
    for (let p = page - 2; p <= page + 2; p++) if (p >= 1 && p <= totalPages) pages.add(p);
    return [...pages].sort((a, b) => a - b);
  }, [page, totalPages]);

  // --- Label selection (batch label printing) ---
  const pageRoots = React.useMemo(() => books.filter(b => !b.parent_book_id), [books]);
  const toggleSelect = useCallback((book: Book) => {
    setSelectedBooks(prev => {
      const next: Record<number, Book> = { ...prev };
      if (next[book.id]) delete next[book.id];
      else next[book.id] = book;
      return next;
    });
  }, []);
  const allOnPageSelected = pageRoots.length > 0 && pageRoots.every(b => !!selectedBooks[b.id]);
  const toggleSelectPage = () => {
    setSelectedBooks(prev => {
      const next: Record<number, Book> = { ...prev };
      if (allOnPageSelected) pageRoots.forEach(b => delete next[b.id]);
      else pageRoots.forEach(b => { next[b.id] = b; });
      return next;
    });
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    const ok = await deleteBook(confirmDelete.id);
    if (ok) {
      toast.success('Book moved to Recycle Bin', confirmDelete.title);
      setConfirmDelete(null);
      setChildrenCache({});
      setExpandedIds(new Set());
    } else {
      toast.error('Delete failed', useBookStore.getState().error || 'Could not delete book');
    }
  };

  const handleRestore = async (id: number) => {
    const ok = await restoreBook(id);
    if (ok) toast.success('Book restored');
    else toast.error('Restore failed', useBookStore.getState().error || '');
  };

  const handlePurge = async () => {
    if (!confirmPurge) return;
    const ok = await purgeBook(confirmPurge.id);
    if (ok) {
      toast.success('Book permanently deleted', confirmPurge.title);
      setConfirmPurge(null);
    } else {
      toast.error('Purge failed', useBookStore.getState().error || '');
    }
  };

  const flattenedBooks = React.useMemo(() => {
    const flat: Book[] = [];
    const addRecursive = (b: Book) => {
      flat.push(b);
      if (childrenCache[b.id]) childrenCache[b.id].forEach(addRecursive);
    };
    books.forEach(addRecursive);
    return flat;
  }, [books, childrenCache]);

  useEffect(() => {
    fetchBooks();
    api.getCategories().then(res => {
      if (res.success && res.data) setCategories(res.data as Category[]);
    });
  }, []);

  useEffect(() => {
    if (selectedCategory) {
      api.getSubCategoriesByCategory(Number(selectedCategory)).then(res => {
        if (res.success && res.data) setSubCategories(res.data as SubCategory[]);
      });
    } else {
      setSubCategories([]);
    }
  }, [selectedCategory]);

  // Search autocomplete: debounced suggestions
  const fetchSuggestions = useCallback((query: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query || query.length < 2) { setSuggestions([]); setShowSuggestions(false); return; }
    debounceRef.current = setTimeout(async () => {
      const res = await api.searchBooks(query);
      if (res.success && res.data) {
        setSuggestions(res.data.slice(0, 8));
        setShowSuggestions(true);
        setSelectedSuggestionIndex(-1);
      }
    }, 250);
  }, []);

  // Close suggestions on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSearchKeyDown = (e: React.KeyboardEvent) => {
    if (!showSuggestions || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedSuggestionIndex(i => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedSuggestionIndex(i => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && selectedSuggestionIndex >= 0) {
      e.preventDefault();
      const book = suggestions[selectedSuggestionIndex];
      setShowSuggestions(false);
      applySearch(book.title);
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
    }
  };

  // Determine active filters for pill display
  const activeFilters = React.useMemo(() => {
    const pills: { key: string; label: string; onRemove: () => void }[] = [];
    const f = filters.filters;
    const cat = categories.find(c => c.id === Number(selectedCategory));
    const sub = subCategories.find(s => s.id === Number(selectedSubCategory));
    if (cat) pills.push({ key: 'category', label: `Category: ${cat.name}`, onRemove: () => { setSelectedCategory(''); setSelectedSubCategory(''); fetchBooks({ filters: { ...f, category_id: '', sub_category_id: '' }, page: 1 }); } });
    if (subcatEnabled && sub) pills.push({ key: 'subcategory', label: `Sub-category: ${sub.name}`, onRemove: () => { setSelectedSubCategory(''); fetchBooks({ filters: { ...f, sub_category_id: '' }, page: 1 }); } });
    if (f?.status) {
      const s = BOOK_STATUSES.find(s => s.value === f.status);
      pills.push({ key: 'status', label: `Status: ${s?.label || f.status}`, onRemove: () => fetchBooks({ filters: { ...f, status: '' }, page: 1 }) });
    }
    if (rackId) {
      const r = racks.find(r => r.id === Number(rackId));
      pills.push({ key: 'rack', label: `Rack: ${r?.rack_number || rackId}`, onRemove: () => { setRackId(''); fetchBooks({ filters: { ...f, rack_id: '' }, page: 1 }); } });
    }
    if (sectionId) {
      const s = sections.find(s => s.id === Number(sectionId));
      pills.push({ key: 'section', label: `Section: ${s?.section_number || sectionId}`, onRemove: () => { setSectionId(''); fetchBooks({ filters: { ...f, section_id: '' }, page: 1 }); } });
    }
    if (copyNumber) {
      pills.push({ key: 'copy', label: `Copy: ${copyNumber}`, onRemove: () => { setCopyNumber(''); fetchBooks({ filters: { ...f, copy_number: '' }, page: 1 }); } });
    }
    if (researchFilter !== '') {
      const r = RESEARCH_STATUSES.find(r => r.value === researchFilter);
      pills.push({ key: 'research', label: `Research: ${r ? biLabel(r) : researchFilter}`, onRemove: () => { setResearchFilter(''); fetchBooks({ filters: { ...f, is_verified: '' }, page: 1 }); } });
    }
    if (conditionFilter) {
      const c = BOOK_CONDITIONS.find(c => c.value === conditionFilter);
      pills.push({ key: 'condition', label: `Condition: ${c ? biLabel(c) : conditionFilter}`, onRemove: () => { setConditionFilter(''); fetchBooks({ filters: { ...f, condition: '' }, page: 1 }); } });
    }
    if (filters.search) pills.push({ key: 'search', label: `Search: "${filters.search}"`, onRemove: () => applySearch('') });
    return pills;
  }, [filters, selectedCategory, selectedSubCategory, categories, subCategories, applySearch,
      rackId, sectionId, copyNumber, researchFilter, conditionFilter, racks, sections, subcatEnabled]);

  const toggleExpand = useCallback(async (bookId: number) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(bookId)) {
        next.delete(bookId);
      } else {
        next.add(bookId);
      }
      return next;
    });

    // Fetch children if not cached
    if (!childrenCache[bookId]) {
      setLoadingChildren(prev => new Set(prev).add(bookId));
      const res = await api.getBookChildren(bookId);
      if (res.success && res.data) {
        setChildrenCache(prev => ({ ...prev, [bookId]: res.data! }));
      }
      setLoadingChildren(prev => {
        const next = new Set(prev);
        next.delete(bookId);
        return next;
      });
    }
  }, [childrenCache]);

  const hasExpandable = (book: Book) => book.book_type === 'collection' || book.book_type === 'jild';
  const isExpanded = (bookId: number) => expandedIds.has(bookId);
  const getChildren = (bookId: number) => childrenCache[bookId] || [];

  const openDetail = useCallback(async (book: Book) => {
    setDetailBook(book);
    try {
      const res = await api.getBookAncestors(book.id);
      if (res.success && res.data) setDetailAncestors(res.data as Book[]);
      else setDetailAncestors([]);
    } catch { setDetailAncestors([]); }
  }, []);

  const renderBookRow = (book: Book, depth: number = 0) => {
    const expandable = hasExpandable(book);
    const expanded = isExpanded(book.id);
    const childItems = getChildren(book.id);
    const isLoadingChild = loadingChildren.has(book.id);
    const hasChildren = childItems.length > 0 || isLoadingChild;

    const indentStyle = { paddingLeft: `${16 + depth * 24}px` };

    return (
        <React.Fragment key={book.id}>
          <tr className="border-b border-border hover:bg-surface-hover/50 transition-colors cursor-pointer"
            onClick={() => openDetail(book)}>
          <td className="p-4 font-mono text-sm" style={indentStyle}>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); toggleSelect(book); }}
                className="shrink-0 text-text-secondary hover:text-primary transition-colors"
                title={selectedBooks[book.id] ? 'Deselect' : 'Select for label'}
              >
                {selectedBooks[book.id]
                  ? <CheckSquare className="w-4 h-4 text-primary" />
                  : <Square className="w-4 h-4" />}
              </button>
              {expandable && (
                <button
                  onClick={(e) => { e.stopPropagation(); toggleExpand(book.id); }}
                  className="p-0.5 rounded hover:bg-surface transition-colors"
                >
                  {isLoadingChild ? (
                    <span className="w-4 h-4 block text-text-secondary text-xs animate-pulse">...</span>
                  ) : expanded ? (
                    <ChevronDown className="w-4 h-4 text-text-secondary" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-text-secondary" />
                  )}
                </button>
              )}
              {depth > 0 && !expandable && <span className="w-5" />}
              {book.cover_image && depth === 0 && (
                <img src={book.cover_image} alt="" className="w-7 h-7 rounded object-cover border border-border/50 shrink-0" />
              )}
              {book.book_type === 'kitaab' && <FileText className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
              {book.book_type === 'jild' && <BookOpen className="w-3.5 h-3.5 text-primary shrink-0" />}
              {book.book_type === 'collection' && <Layers className="w-3.5 h-3.5 text-accent shrink-0" />}
              <span className="truncate max-w-[120px]">{book.accession_number}</span>
            </div>
          </td>
          <td className="p-4">
            <div className="font-medium text-text-primary">{book.title}</div>
            <div className="text-sm text-text-secondary font-urdu">{book.title_ur} {book.title_ar}</div>
            {depth > 0 && book.ancestor_titles && (
              <div className="text-xs text-text-secondary/60 mt-0.5 truncate max-w-[250px]">{book.ancestor_titles}</div>
            )}
            {book.keywords && depth === 0 && (
              <div className="flex flex-wrap gap-1 mt-1.5">
                {book.keywords.split(',').filter(Boolean).slice(0, 4).map(kw => (
                  <span
                    key={kw.trim()}
                    onClick={(e) => { e.stopPropagation(); applySearch(kw.trim()); }}
                    className="keyword-tag"
                  >
                    {kw.trim()}
                  </span>
                ))}
                {book.keywords.split(',').filter(Boolean).length > 4 && (
                  <span className="text-[10px] text-text-secondary/60 self-center">+{book.keywords.split(',').filter(Boolean).length - 4}</span>
                )}
              </div>
            )}
          </td>
          <td className="p-4">
            {book.author ? (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  applySearch(book.author);
                }}
                className="text-text-secondary hover:text-primary hover:underline transition-colors text-left"
                title={`Show all books by ${book.author}`}
              >
                {book.author}
              </button>
            ) : (
              <span className="text-text-secondary">-</span>
            )}
          </td>
          <td className="p-4">
            {book.book_type === 'collection' ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-accent/10 text-accent border border-accent/20">
                <Layers className="w-3 h-3" /> {book.total_volumes} <span>vols</span>
              </span>
            ) : book.book_type === 'jild' ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-amber-500/10 text-amber-500 border border-amber-500/20">
                <BookOpen className="w-3 h-3" /> <span>Vol</span> {book.volume_number}
              </span>
            ) : book.book_type === 'kitaab' ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-violet-500/10 text-violet-500 border border-violet-500/20">
                <FileText className="w-3 h-3" /> {book.section_number ? <span><span>Section</span> {book.section_number}</span> : <span>Book</span>}
              </span>
            ) : (
              <span className="text-text-secondary text-sm">{book.edition || '-'}</span>
            )}
            {book.parent_book_title && depth === 0 && (
              <div className="text-xs text-text-secondary mt-0.5"><Bi ur="کا ذیلی" en="of" /> {book.parent_book_title}</div>
            )}
          </td>
          <td className="p-4">
            {book.book_type === 'collection' ? (
              <span className="text-text-secondary text-sm">—</span>
            ) : book.book_type === 'kitaab' && book.total_copies === 0 ? (
              <span className="text-text-secondary text-sm"><Bi ur="صرف معلوماتی" en="Metadata only" /></span>
            ) : (
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-text-primary font-semibold tabular-nums">{(book.available_copies ?? book.total_copies ?? 1)}</span>
                  <span className="text-emerald-500 font-medium text-xs">available</span>
                  <span className="text-text-secondary text-xs">/ {book.total_copies ?? 1} total</span>
                </div>
                <div className="flex items-center gap-1">
                  <div className="w-24 h-1.5 bg-background rounded-full overflow-hidden border border-border/50">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all"
                      style={{ width: `${Math.min(100, ((book.available_copies ?? 0) / (book.total_copies ?? 1)) * 100)}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-text-secondary tabular-nums">
                    {book.good_copies ?? 0}g / {book.bad_copies ?? 0}b
                  </span>
                </div>
              </div>
            )}
          </td>
          <td className="p-4">
            {book.is_verified ? (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-500 border border-emerald-500/20" title={book.verified_by ? `Verified by: ${book.verified_by}` : ''}>
                <span>Verified</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-amber-500/10 text-amber-500 border border-amber-500/20">
                <span>Unverified</span>
              </span>
            )}
          </td>
          <td className="p-4">
            {book.book_type !== 'collection' && book.almari_number ? (
              <div className="flex items-center gap-1 text-sm bg-surface rounded px-2 py-1 border border-border w-max">
                <span className="text-accent">{book.almari_number || '-'}</span>
                <span className="text-text-secondary">/</span>
                <span className="text-primary">{book.rack_number || '-'}</span>
                {book.section_label && (
                  <>
                    <span className="text-text-secondary">/</span>
                    <span className="text-emerald-500">{book.section_label}</span>
                  </>
                )}
              </div>
            ) : (
              <span className="text-text-secondary text-sm">—</span>
            )}
          </td>
          <td className="p-4">
            {book.book_type === 'collection' ? (
              <span className="px-2 py-1 rounded-full text-xs font-medium border bg-accent/10 text-accent border-accent/20">
                <span>SET</span>
              </span>
            ) : book.is_borrowable === 0 ? (
              <span className="px-2 py-1 rounded-full text-xs font-medium border bg-violet-500/10 text-violet-500 border-violet-500/20">
                <span>REFERENCE</span>
              </span>
            ) : (book.available_copies ?? 1) <= 0 ? (
              <span className="px-2 py-1 rounded-full text-xs font-medium border bg-red-500/10 text-red-500 border-red-500/20">
                <span>UNAVAILABLE</span>
              </span>
            ) : book.status === 'unavailable' ? (
              <span className="px-2 py-1 rounded-full text-xs font-medium border bg-red-500/10 text-red-500 border-red-500/20">
                <span>UNAVAILABLE</span>
              </span>
            ) : (
              <span className={`px-2 py-1 rounded-full text-xs font-medium border
                ${book.status === 'available' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' :
                  book.status === 'issued' ? 'bg-blue-500/10 text-blue-500 border-blue-500/20' :
                  'bg-red-500/10 text-red-500 border-red-500/20'}`}>
                <span>
                  {BOOK_STATUSES.find(s => s.value === book.status)?.label || book.status}
                </span>
              </span>
            )}
          </td>
          <td className="p-4 text-right">
            <div className="flex justify-end gap-2">
              {book.is_borrowable !== 0 && (book.available_copies ?? 0) > 0 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setBookForIssue(book);
                    setIsIssueModalOpen(true);
                  }}
                  className="text-emerald-500 hover:text-emerald-600 px-3 py-1 rounded hover:bg-emerald-500/10 transition-colors text-sm font-medium"
                >
                  <Bi ur="ادا کریں" en="Issue" />
                </button>
              )}
              {book.book_type !== 'collection' && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setBookToEdit(book);
                    setIsModalOpen(true);
                  }}
                  className="text-primary hover:text-primary-hover px-3 py-1 rounded hover:bg-primary/10 transition-colors text-sm font-medium"
                >
                  <Bi ur="ترمیم" en="Edit" />
                </button>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setConfirmDelete(book);
                }}
                className="text-red-500 hover:text-red-400 px-2 py-1 rounded hover:bg-red-500/10 transition-colors text-sm font-medium"
                title="Move to Recycle Bin"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </td>
        </tr>
        {expanded && hasChildren && childItems.map(child => renderBookRow(child, depth + 1))}
      </React.Fragment>
    );
  };

  return (
    <div className="p-8 h-full flex flex-col">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-primary flex items-center gap-2">
            <BookIcon className="w-8 h-8" />
            <Bi ur="کتابوں کی فہرست" en="Book Catalog" />
          </h1>
          <p className="text-text-secondary mt-1">
            <Bi ur="لائبریری کی کتب اور انوینٹری" en="Manage library books and inventory" />
            <span className="mx-1">({total} total)</span>
          </p>
        </div>
        <div className="flex gap-2 items-center">
          {/* Directory / Recycle toggle */}
          <div className="view-toggle mr-2">
            <button
              className={view === 'catalog' ? 'active' : ''}
              onClick={() => setView('catalog')}
              title="Catalog"
            >
              <BookIcon className="w-4 h-4" />
            </button>
            <button
              className={view === 'recycle' ? 'active' : ''}
              onClick={() => { setView('recycle'); fetchRecycleBooks(); }}
              title="Recycle Bin"
            >
              <Trash className="w-4 h-4" />
            </button>
          </div>
          {/* View mode toggle (catalog only) */}
          {view === 'catalog' && (
          <div className="view-toggle mr-2">
            <button
              className={viewMode === 'table' ? 'active' : ''}
              onClick={() => setViewMode('table')}
              title="Table view"
            >
              <Table2 className="w-4 h-4" />
            </button>
            <button
              className={viewMode === 'cards' ? 'active' : ''}
              onClick={() => setViewMode('cards')}
              title="Card view"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
          )}
          {view === 'catalog' && (
            <button
              onClick={() => setIsLabelDialogOpen(true)}
              disabled={selectedBookList.length === 0}
              title={selectedBookList.length === 0 ? 'Select books first' : 'Print labels for the selected books'}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Printer className="w-4 h-4" />
              <Bi ur="لیبل چھاپیں" en="Print Labels" />
              {selectedBookList.length > 0 && (
                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-primary/10 text-primary tabular-nums">
                  {selectedBookList.length}
                </span>
              )}
            </button>
          )}
          <ExportButton
            data={flattenedBooks}
            columns={[
              { key: 'id', label: 'ID' },
              { key: 'title', label: 'Title' },
              { key: 'author', label: 'Author' },
              { key: 'book_type', label: 'Type', render: (b) => b.book_type?.toUpperCase() || 'SINGLE' },
              { key: 'total_copies', label: 'Total Copies' },
              { key: 'available_copies', label: 'Available' },
              { key: 'status', label: 'Status', render: (b) => BOOK_STATUSES.find(s => s.value === b.status)?.label || b.status },
            ]}
            filename="books-catalog"
            title="Book Catalog"
            pdfDialogProps={{ currentFilters: filters, totalBooks: total, libraryName }}
          />
          {view === 'catalog' && (
          <button
            className="btn-primary flex items-center gap-2"
            onClick={() => {
              setBookToEdit(null);
              setIsModalOpen(true);
            }}
          >
            <Plus className="w-5 h-5" />
            <Bi ur="نئی کتاب شامل کریں" en="Add New Book" />
          </button>
          )}
        </div>
      </div>

      {view === 'recycle' ? (
      <div className="glass-panel flex-1 overflow-hidden flex flex-col">
        <div className="p-4 border-b border-border text-sm text-text-secondary">
          <Bi ur="ریسائیکل بن" en="Recycle Bin" /> ({recycleTotal}) — restore or permanently delete
        </div>
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-surface/50">
                <th className="p-4 font-medium text-text-secondary"><Bi ur="شمارہ رسید" en="Accession #" /></th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="عنوان" en="Title" /></th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="مصنف" en="Author" /></th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="حذف کی تاریخ" en="Deleted At" /></th>
                <th className="p-4 font-medium text-text-secondary text-right"><Bi ur="کارروائیاں" en="Actions" /></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="p-8 text-center text-text-secondary">Loading...</td></tr>
              ) : recycleBooks.length === 0 ? (
                <tr><td colSpan={5} className="p-8 text-center text-text-secondary">Recycle Bin is empty.</td></tr>
              ) : (
                recycleBooks.map(b => (
                  <tr key={b.id} className="border-b border-border hover:bg-surface-hover/50 transition-colors">
                    <td className="p-4 font-mono text-sm">{b.accession_number}</td>
                    <td className="p-4">
                      <div className="font-medium text-text-primary">{b.title}</div>
                      <div className="text-sm text-text-secondary font-urdu">{b.title_ur || b.title_ar || ''}</div>
                    </td>
                    <td className="p-4 text-text-secondary text-sm">{b.author || '-'}</td>
                    <td className="p-4 text-text-secondary text-sm">
                      {(b as any).deleted_at ? formatDbDate((b as any).deleted_at, 'MMM dd, yyyy h:mm a') : '-'}
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => handleRestore(b.id)}
                          className="text-emerald-500 hover:text-emerald-600 px-3 py-1 rounded hover:bg-emerald-500/10 transition-colors text-sm font-medium"
                        >
                          <Bi ur="بحالی" en="Restore" />
                        </button>
                        <button
                          onClick={() => setConfirmPurge(b)}
                          className="text-red-500 hover:text-red-400 px-3 py-1 rounded hover:bg-red-500/10 transition-colors text-sm font-medium"
                        >
                          <Bi ur="ہمیشہ کے لیے حذف" en="Delete Forever" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      ) : (
      <>
      <div className="glass-panel p-4 mb-2 flex gap-4 items-center">
        <div className="relative flex-1" ref={searchRef}>
          <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input
            ref={searchInputRef}
            type="text"
            placeholder="Search by title, author, publisher, ISBN, accession number, or topic..."
            className="input-field pl-10"
            value={searchText}
            onChange={(e) => {
              queueSearch(e.target.value);
              fetchSuggestions(e.target.value);
            }}
            onKeyDown={handleSearchKeyDown}
            onFocus={() => { if (suggestions.length > 0) setShowSuggestions(true); }}
          />
          {/* Autocomplete dropdown */}
          <AnimatePresence>
            {showSuggestions && suggestions.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="absolute top-full left-0 right-0 mt-1 z-30 bg-surface border border-border rounded-lg shadow-xl overflow-hidden"
              >
                {suggestions.map((book, idx) => (
                  <div
                    key={book.id}
                    className={`autocomplete-item ${idx === selectedSuggestionIndex ? 'active' : ''}`}
                    onMouseDown={() => {
                      setShowSuggestions(false);
                      applySearch(book.title);
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate">{book.title}</div>
                        <div className="text-xs text-text-secondary truncate">
                          {book.author ? `${book.author} · ` : ''}
                          <span className="font-mono">{book.accession_number}</span>
                        </div>
                      </div>
                      <span className={`ml-2 text-[10px] font-medium px-1.5 py-0.5 rounded
                        ${book.book_type === 'collection' ? 'text-accent bg-accent/10' :
                          book.book_type === 'jild' ? 'text-amber-500 bg-amber-500/10' :
                          book.book_type === 'kitaab' ? 'text-violet-500 bg-violet-500/10' :
                          'text-emerald-500 bg-emerald-500/10'}`}>
                        {book.book_type === 'collection' ? <span>SET</span> :
                         book.book_type === 'jild' ? <span>JILD</span> :
                         book.book_type === 'kitaab' ? <span>KTB</span> : <span>BOOK</span>}
                      </span>
                    </div>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <select
          className="input-field w-40"
          value={selectedCategory}
          onChange={(e) => {
            setSelectedCategory(e.target.value);
            setSelectedSubCategory('');
            fetchBooks({
              filters: { ...filters.filters, category_id: e.target.value, sub_category_id: '' },
              sortBy: e.target.value ? 'category_sequence' : 'created_at',
              page: 1
            });
          }}
        >
          <option value="">All Categories</option>
          {categories.map(c => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>

        {/* Subcategory filter hidden entirely when enable_subcategory is off (req 15) */}
        {subcatEnabled && (
        <select
          className="input-field w-40"
          value={selectedSubCategory}
          onChange={(e) => {
            setSelectedSubCategory(e.target.value);
            fetchBooks({
              filters: { ...filters.filters, sub_category_id: e.target.value },
              page: 1
            });
          }}
          disabled={!selectedCategory}
        >
          <option value="">All Sub-Categories</option>
          {subCategories.map(sc => (
            <option key={sc.id} value={sc.id}>{sc.name}</option>
          ))}
        </select>
        )}

        <select
          className="input-field w-40"
          value={(filters.filters?.status as string) || ''}
          onChange={(e) => fetchBooks({ filters: { ...filters.filters, status: e.target.value }, page: 1 })}
        >
          <option value="">All Statuses</option>
          {BOOK_STATUSES.map(s => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>

        <button
          onClick={() => setMoreFiltersOpen(v => !v)}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm font-medium transition-colors shrink-0
            ${moreFiltersOpen ? 'border-primary text-primary bg-primary/10' : 'border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover'}`}
          title="Rack, section, copy, research & condition"
        >
          <SlidersHorizontal className="w-4 h-4" />
          <Bi ur="مزید فلٹرز" en="More Filters" />
          {activeExtraCount > 0 && (
            <span className="ml-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-primary text-white tabular-nums">{activeExtraCount}</span>
          )}
        </button>
      </div>

      {/* Extra filters (spec req 10) — Rack, Section, Copy, Research Status, Condition */}
      {moreFiltersOpen && (
        <div className="glass-panel p-4 mb-2 flex flex-wrap gap-4 items-end">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-text-secondary"><Bi ur="ریک" en="Rack" /></span>
            <select
              className="input-field w-40"
              value={rackId}
              onChange={e => { setRackId(e.target.value); applyExtraFilter('rack_id', e.target.value); }}
            >
              <option value="">All Racks</option>
              {racks.map(r => (
                <option key={r.id} value={r.id}>{r.rack_number}{r.label ? ` — ${r.label}` : ''}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs text-text-secondary"><Bi ur="سیکشن" en="Section" /></span>
            <select
              className="input-field w-40"
              value={sectionId}
              onChange={e => { setSectionId(e.target.value); applyExtraFilter('section_id', e.target.value); }}
            >
              <option value="">All Sections</option>
              {sections.map(s => (
                <option key={s.id} value={s.id}>{s.section_number}{s.rack_number ? ` (R${s.rack_number})` : ''}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs text-text-secondary"><Bi ur="کاپی نمبر" en="Copy Number" /></span>
            <select
              className="input-field w-36"
              value={copyNumber}
              onChange={e => { setCopyNumber(e.target.value); applyExtraFilter('copy_number', e.target.value); }}
            >
              <option value="">All Copies</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs text-text-secondary"><Bi ur="تحقیقی حیثیت" en="Research Status" /></span>
            <select
              className="input-field w-52"
              value={researchFilter}
              onChange={e => { setResearchFilter(e.target.value); applyExtraFilter('is_verified', e.target.value); }}
            >
              <option value="">All</option>
              {RESEARCH_STATUSES.map(r => (
                <option key={r.value} value={r.value}>{biLabel(r)}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs text-text-secondary"><Bi ur="کتاب کی حالت" en="Book Condition" /></span>
            <select
              className="input-field w-44"
              value={conditionFilter}
              onChange={e => { setConditionFilter(e.target.value); applyExtraFilter('condition', e.target.value); }}
            >
              <option value="">All Conditions</option>
              {BOOK_CONDITIONS.map(c => (
                <option key={c.value} value={c.value}>{biLabel(c)}</option>
              ))}
            </select>
          </div>

          <button
            onClick={() => { resetExtraFilters(); fetchBooks({ filters: { ...filters.filters, rack_id: '', section_id: '', copy_number: '', is_verified: '', condition: '' }, page: 1 }); }}
            className="text-xs text-text-secondary hover:text-primary transition-colors font-medium underline underline-offset-2 pb-2"
          >
            <Bi ur="یہ فلٹرز صاف کریں" en="Clear these filters" />
          </button>
        </div>
      )}

      {/* Active filter pills */}
      <AnimatePresence>
        {activeFilters.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-3 flex flex-wrap items-center gap-2 px-1"
          >
            <span className="text-xs text-text-secondary font-medium mr-1"><Bi ur="فلٹرز" en="Filters" />:</span>
            {activeFilters.map(pill => (
              <motion.span
                key={pill.key}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="filter-pill"
              >
                {pill.key === 'search' && <Search className="w-3 h-3" />}
                {pill.key === 'category' && <Layers className="w-3 h-3" />}
                {pill.key === 'subcategory' && <Tags className="w-3 h-3" />}
                {pill.key === 'status' && <BookMarked className="w-3 h-3" />}
                {pill.label}
                <button onClick={pill.onRemove} className="ml-0.5 hover:text-white transition-colors">
                  <X className="w-3 h-3" />
                </button>
              </motion.span>
            ))}
            <button
              onClick={() => {
                setSelectedCategory('');
                setSelectedSubCategory('');
                resetExtraFilters();
                clearSearchDebounce();
                setSearchText('');
                fetchBooks({ search: '', filters: {}, page: 1, sortBy: 'created_at' });
              }}
              className="text-xs text-text-secondary hover:text-primary transition-colors font-medium ml-1 underline underline-offset-2"
            >
              <Bi ur="سب صاف کریں" en="Clear All" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="glass-panel flex-1 overflow-hidden flex flex-col">
        {viewMode === 'table' ? (
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-surface/50">
                <th className="p-4 font-medium text-text-secondary">
                  <span className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleSelectPage}
                      className="text-text-secondary hover:text-primary transition-colors"
                      title="Select all books on this page"
                    >
                      {allOnPageSelected ? <CheckSquare className="w-4 h-4 text-primary" /> : <Square className="w-4 h-4" />}
                    </button>
                    <Bi ur="شمارہ رسید" en="Accession #" />
                  </span>
                </th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="عنوان" en="Title" /></th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="مصنف" en="Author" /></th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="جلد / اشاعت" en="Jild / Edition" /></th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="نسخے" en="Copies" /></th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="تحقیقی حیثیت" en="Research Status" /></th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="مقام" en="Location" /></th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="حیثیت" en="Status" /></th>
                <th className="p-4 font-medium text-text-secondary text-right"><Bi ur="کارروائیاں" en="Actions" /></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={`skel-${i}`} className="border-b border-border">
                    {Array.from({ length: 9 }).map((__, j) => (
                      <td key={j} className="p-4"><div className="skeleton h-5" style={{ width: j === 1 ? '70%' : j === 2 ? '50%' : '60%' }} /></td>
                    ))}
                  </tr>
                ))
              ) : books.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-12 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <BookIcon className="w-12 h-12 text-text-secondary/30" />
                      <p className="text-text-secondary text-lg font-medium">No books found</p>
                      <p className="text-text-secondary/60 text-sm max-w-md">
                        {filters.search || Object.values(filters.filters || {}).some(v => v) ?
                          'Try adjusting your search or filters to find what you\'re looking for.' :
                          'Your library is empty. Start by adding your first book.'}
                      </p>
                      {!(filters.search || Object.values(filters.filters || {}).some(v => v)) && (
                        <button
                          onClick={() => { setBookToEdit(null); setIsModalOpen(true); }}
                          className="btn-primary flex items-center gap-2 mt-2"
                        >
                          <Plus className="w-4 h-4" />
                          <Bi ur="پہلی کتاب شامل کریں" en="Add Your First Book" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                books.filter(book => !book.parent_book_id).map(book => renderBookRow(book, 0))
              )}
            </tbody>
          </table>
        </div>
        ) : (
          /* Card view */
          <div className="overflow-y-auto flex-1 p-4">
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="glass-panel p-4 space-y-3">
                    <div className="skeleton h-5 w-3/4" />
                    <div className="skeleton h-4 w-1/2" />
                    <div className="flex gap-2">
                      <div className="skeleton h-6 w-16" />
                      <div className="skeleton h-6 w-16" />
                    </div>
                    <div className="skeleton h-3 w-full" />
                  </div>
                ))}
              </div>
            ) : books.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full gap-3">
                <BookIcon className="w-16 h-16 text-text-secondary/20" />
                <p className="text-text-secondary text-lg font-medium">No books found</p>
                <p className="text-text-secondary/60 text-sm max-w-md text-center">
                  Try adjusting your search or filters.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {flattenedBooks.map(book => (
                  <motion.div
                    key={book.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="glass-panel p-4 card-hover cursor-pointer border border-border relative overflow-hidden group"
                    onClick={() => openDetail(book)}
                  >
                    {/* Top accent bar */}
                    <div className={`absolute top-0 left-0 right-0 h-0.5
                      ${book.book_type === 'collection' ? 'bg-accent' :
                        book.book_type === 'jild' ? 'bg-amber-500' :
                        book.book_type === 'kitaab' ? 'bg-violet-500' :
                        book.is_borrowable === 0 ? 'bg-violet-500' :
                        (book.available_copies ?? 0) <= 0 ? 'bg-red-500' : 'bg-emerald-500'}`}
                    />

                    {/* Cover thumbnail */}
                    {book.cover_image && (
                      <div className="-mx-4 -mt-4 mb-2">
                        <img src={book.cover_image} alt="" className="w-full h-28 object-cover rounded-t-xl" />
                      </div>
                    )}

                    {/* Header */}
                    <div className="flex items-start justify-between gap-2 mt-1">
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-text-primary truncate">{book.title}</div>
                        {book.author && (
                          <button
                            onClick={(e) => { e.stopPropagation(); applySearch(book.author); }}
                            className="text-xs text-text-secondary hover:text-primary hover:underline transition-colors mt-0.5"
                          >
                            {book.author}
                          </button>
                        )}
                      </div>
                      <span className={`shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded
                        ${book.book_type === 'collection' ? 'text-accent bg-accent/10 border border-accent/20' :
                          book.book_type === 'jild' ? 'text-amber-500 bg-amber-500/10 border border-amber-500/20' :
                          book.book_type === 'kitaab' ? 'text-violet-500 bg-violet-500/10 border border-violet-500/20' :
                          'text-emerald-500 bg-emerald-500/10 border border-emerald-500/20'}`}>
                        {book.book_type === 'collection' ? <span>SET</span> :
                         book.book_type === 'jild' ? <span><span>JILD</span> {book.volume_number ?? ''}</span> :
                         book.book_type === 'kitaab' ? <span>KTB</span> : <span>BOOK</span>}
                      </span>
                    </div>

                    {/* Accession + Status */}
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-xs font-mono text-text-secondary">{book.accession_number}</span>
                      {book.book_type !== 'collection' && (
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium border
                          ${book.is_borrowable === 0 ? 'bg-violet-500/10 text-violet-500 border-violet-500/20' :
                            (book.available_copies ?? 0) <= 0 ? 'bg-red-500/10 text-red-500 border-red-500/20' :
                            book.status === 'available' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' :
                            book.status === 'issued' ? 'bg-blue-500/10 text-blue-500 border-blue-500/20' :
                            'bg-red-500/10 text-red-500 border-red-500/20'}`}>
                          {book.is_borrowable === 0
                            ? <span>Reference</span>
                            : <span>{BOOK_STATUSES.find(s => s.value === book.status)?.label || book.status}</span>}
                        </span>
                      )}
                    </div>

                    {/* Copies bar */}
                    {book.book_type !== 'collection' && book.total_copies > 0 && (
                      <div className="mt-2">
                        <div className="flex items-center justify-between text-xs text-text-secondary mb-1">
                          <span>{(book.available_copies ?? 0)} / {book.total_copies} available</span>
                          <span className="tabular-nums">{book.good_copies ?? 0}g / {book.bad_copies ?? 0}b</span>
                        </div>
                        <div className="w-full h-1.5 bg-background rounded-full overflow-hidden border border-border/50">
                          <div
                            className="h-full bg-emerald-500 rounded-full transition-all"
                            style={{ width: `${Math.min(100, ((book.available_copies ?? 0) / book.total_copies) * 100)}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Location */}
                    {book.book_type !== 'collection' && book.almari_number && (
                      <div className="flex items-center gap-1 mt-2 text-xs text-text-secondary/60">
                        <span className="text-accent">{book.almari_number}</span>
                        <span>/</span>
                        <span className="text-primary">{book.rack_number || '-'}</span>
                        {book.section_label && (
                          <>
                            <span>/</span>
                            <span className="text-emerald-500">{book.section_label}</span>
                          </>
                        )}
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="flex gap-2 mt-3 pt-2 border-t border-border/50 opacity-0 group-hover:opacity-100 transition-opacity">
                      {book.is_borrowable !== 0 && (book.available_copies ?? 0) > 0 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setBookForIssue(book);
                            setIsIssueModalOpen(true);
                          }}
                          className="text-xs text-emerald-500 hover:text-emerald-400 px-2 py-1 rounded hover:bg-emerald-500/10 transition-colors font-medium"
                        >
                          <Bi ur="ادا کریں" en="Issue" />
                        </button>
                      )}
                      {book.book_type !== 'collection' && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setBookToEdit(book);
                            setIsModalOpen(true);
                          }}
                          className="text-xs text-primary hover:text-primary-hover px-2 py-1 rounded hover:bg-primary/10 transition-colors font-medium"
                        >
                          <Bi ur="ترمیم" en="Edit" />
                        </button>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDelete(book);
                        }}
                        className="text-xs text-red-500 hover:text-red-400 px-2 py-1 rounded hover:bg-red-500/10 transition-colors font-medium"
                        title="Move to Recycle Bin"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Pagination */}
        <div className="border-t border-border bg-surface/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-text-secondary">
          <div>
            {total === 0 ? (
              <span>No books</span>
            ) : (
              <span>
                Showing{' '}
                <span className="text-text-primary font-medium tabular-nums">{rangeStart}–{rangeEnd}</span>{' '}
                of <span className="text-text-primary font-medium tabular-nums">{total}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <select
              className="input-field w-28 py-1 text-xs"
              value={limit}
              onChange={(e) => fetchBooks({ limit: Number(e.target.value), page: 1 })}
              title="Rows per page"
            >
              {PAGE_SIZES.map(sz => (
                <option key={sz} value={sz}>{sz} / page</option>
              ))}
            </select>

            <button
              onClick={() => gotoPage(page - 1)}
              disabled={page <= 1}
              title="Previous page"
              className="px-2 py-1 rounded border border-border text-text-secondary hover:text-text-primary disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {pageNumbers.map((n, i) => (
              <React.Fragment key={n}>
                {i > 0 && n - pageNumbers[i - 1] > 1 && (
                  <span className="px-1 text-text-secondary/60">…</span>
                )}
                <button
                  onClick={() => gotoPage(n)}
                  className={`min-w-8 px-2 py-1 rounded border transition-colors ${
                    n === page
                      ? 'border-primary bg-primary/10 text-primary font-semibold'
                      : 'border-border text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {n}
                </button>
              </React.Fragment>
            ))}

            <button
              onClick={() => gotoPage(page + 1)}
              disabled={page >= totalPages}
              title="Next page"
              className="px-2 py-1 rounded border border-border text-text-secondary hover:text-text-primary disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
      </>
      )}

      <LabelPrintDialog
          isOpen={isLabelDialogOpen}
          onClose={() => setIsLabelDialogOpen(false)}
          books={selectedBookList}
        />

      <BookModal
        isOpen={isModalOpen}
        onClose={() => { setIsModalOpen(false); handleRefresh(); }}
        bookToEdit={bookToEdit}
      />

      <IssueModal
        isOpen={isIssueModalOpen}
        onClose={() => { setIsIssueModalOpen(false); handleRefresh(); }}
        preSelectedBook={bookForIssue}
      />

      {detailBook && (
        <BookDetailModal
          book={detailBook}
          ancestors={detailAncestors}
          onClose={() => setDetailBook(null)}
          onEdit={() => {
            setDetailBook(null);
            setBookToEdit(detailBook);
            setIsModalOpen(true);
          }}
          onIssue={() => {
            setDetailBook(null);
            setBookForIssue(detailBook);
            setIsIssueModalOpen(true);
          }}
        />
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-surface rounded-xl shadow-2xl w-full max-w-md border border-border p-6">
            <h2 className="text-xl font-bold text-primary mb-2"><Bi ur="ریسائیکل بن میں بھیجیں؟" en="Move to Recycle Bin?" /></h2>
            <p className="text-sm text-text-secondary mb-4">
              <span className="font-medium text-text-primary">{confirmDelete.title}</span> ({confirmDelete.accession_number}){' '}
              <span>It will be removed from the catalog and can be restored from the Recycle Bin later.</span>
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-lg text-text-secondary hover:bg-surface-hover transition-colors font-medium"
              >
                <Bi ur="منسوخ" en="Cancel" />
              </button>
              <button
                onClick={handleDelete}
                className="px-4 py-2 rounded-lg bg-red-500 hover:bg-red-600 text-white transition-colors font-medium"
              >
                <Bi ur="حذف کریں" en="Delete" />
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmPurge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-surface rounded-xl shadow-2xl w-full max-w-md border border-border p-6">
            <h2 className="text-xl font-bold text-red-500 mb-2"><Bi ur="ہمیشہ کے لیے حذف؟" en="Delete Forever?" /></h2>
            <p className="text-sm text-text-secondary mb-4">
              <span className="font-medium text-text-primary">{confirmPurge.title}</span> ({confirmPurge.accession_number}){' '}
              <span>This will be deleted forever. It cannot be undone.</span>
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmPurge(null)}
                className="px-4 py-2 rounded-lg text-text-secondary hover:bg-surface-hover transition-colors font-medium"
              >
                <Bi ur="منسوخ" en="Cancel" />
              </button>
              <button
                onClick={handlePurge}
                className="px-4 py-2 rounded-lg bg-red-500 hover:bg-red-600 text-white transition-colors font-medium"
              >
                <Bi ur="ہمیشہ کے لیے حذف" en="Delete Forever" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
