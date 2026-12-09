import React, { useState, useEffect, useCallback } from 'react';
import {
  X, Book as BookIcon, Layers, ChevronRight, FileText, BookOpen,
  MapPin, Hash, Tag, Calendar, CheckCircle, AlertCircle, Copy,
  BookMarked, User, Building, Globe, DollarSign, BookMarked as BarcodeIcon,
  StickyNote, History, BookmarkPlus, Search, Users
} from 'lucide-react';
import { BOOK_STATUSES } from '../../shared/constants';
import { api } from '../httpClient';
import { Bi } from './Bilingual';
import { toast } from '../stores/toastStore';
import { useSettingsStore } from '../stores/settingsStore';
import { formatDbDate } from '../../shared/utils';
import type { Book, BookCopy, Student } from '../../shared/types';

interface BookDetailModalProps {
  book: Book;
  ancestors: Book[];
  onClose: () => void;
  onEdit: () => void;
  onIssue: () => void;
}

function statusBadge(status: string, isBorrowable: number, availableCopies: number) {
  if (isBorrowable === 0) {
    return { en: 'REFERENCE', cls: 'bg-violet-500/10 text-violet-500 border-violet-500/20' };
  }
  if (availableCopies <= 0) {
    return { en: 'UNAVAILABLE', cls: 'bg-red-500/10 text-red-500 border-red-500/20' };
  }
  const map: Record<string, string> = {
    available: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
    issued: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
    lost: 'bg-red-500/10 text-red-500 border-red-500/20',
    damaged: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
    reserved: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
    unavailable: 'bg-red-500/10 text-red-500 border-red-500/20',
  };
  return {
    en: BOOK_STATUSES.find(s => s.value === status)?.label || status.toUpperCase(),
    cls: map[status] || 'bg-gray-500/10 text-gray-500 border-gray-500/20',
  };
}

function typeIcon(type: string) {
  switch (type) {
    case 'collection': return <Layers className="w-4 h-4 text-accent" />;
    case 'jild': return <BookOpen className="w-4 h-4 text-amber-500" />;
    case 'kitaab': return <FileText className="w-4 h-4 text-violet-500" />;
    default: return <BookIcon className="w-4 h-4 text-emerald-500" />;
  }
}

function typeLabel(type: string, volume?: number | null, section?: number | null) {
  switch (type) {
    case 'collection': return 'Collection';
    case 'jild': return `Jild ${volume ?? ''}`;
    case 'kitaab': return `Section ${section ?? ''}`;
    default: return 'Single Book';
  }
}

function ImageLightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
  }, [onClose]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 backdrop-blur-md cursor-zoom-out animate-fade-in"
      onClick={onClose}
    >
      <button
        onClick={onClose}
        className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors z-10"
      >
        <X className="w-6 h-6" />
      </button>
      <div className="relative max-w-[90vw] max-h-[90vh] animate-scale-in">
        <img
          src={src}
          alt={alt}
          className="max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
          onClick={e => e.stopPropagation()}
        />
        <div className="absolute bottom-0 left-0 right-0 text-center py-2 text-sm text-white/70 bg-gradient-to-t from-black/50 to-transparent rounded-b-lg">
          {alt}
        </div>
      </div>
    </div>
  );
}

export function BookDetailModal({ book, ancestors, onClose, onEdit, onIssue }: BookDetailModalProps) {
  // Book image fields/buttons are hidden entirely when enable_book_image is off
  const imagesEnabled = useSettingsStore(s => s.settings.enable_book_image) !== '0';
  const status = statusBadge(book.status, book.is_borrowable, book.available_copies ?? 0);
  const isCollection = book.book_type === 'collection';
  const hasImages = imagesEnabled && !!(book.cover_image || book.placement_image);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; alt: string } | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [copies, setCopies] = useState<BookCopy[]>([]);

  useEffect(() => {
    if (isCollection) { setCopies([]); return; }
    let cancelled = false;
    api.getBookCopies(book.id).then(res => {
      if (!cancelled && res.success && res.data) setCopies(res.data as BookCopy[]);
    });
    return () => { cancelled = true; };
  }, [book.id, isCollection]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await api.getBookHistory(book.id);
      if (res.success && res.data) setHistory(res.data as any[]);
      else setHistory([]);
    } catch {
      setHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  }, [book.id]);

  useEffect(() => {
    if (showHistory && history.length === 0 && !historyLoading) loadHistory();
  }, [showHistory]);

  // --- Reservations (spec toggle: enable_reservation — hold on return) ---
  const reservationsEnabled = useSettingsStore(s => s.settings.enable_reservation) !== '0';
  // Change history is hidden when enable_change_history is switched off
  const historyEnabled = useSettingsStore(s => s.settings.enable_change_history) !== '0';
  const [reservations, setReservations] = useState<any[]>([]);
  const [reserveOpen, setReserveOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [memberResults, setMemberResults] = useState<Student[]>([]);
  const [savingReservation, setSavingReservation] = useState(false);

  const loadReservations = useCallback(async () => {
    try {
      const res = await api.getReservations({ book_id: book.id, status: 'all', limit: 20 });
      if (res.success && res.data) setReservations((res.data as any).items || []);
    } catch {
      setReservations([]);
    }
  }, [book.id]);

  useEffect(() => { if (reservationsEnabled) loadReservations(); }, [reservationsEnabled, loadReservations]);

  useEffect(() => {
    if (!memberSearch.trim()) { setMemberResults([]); return; }
    const timer = setTimeout(async () => {
      const res = await api.getStudents({ search: memberSearch, page: 1, limit: 6 });
      if (res.success && res.data) setMemberResults(res.data.items);
    }, 250);
    return () => clearTimeout(timer);
  }, [memberSearch]);

  const createReservation = async (studentId: number) => {
    setSavingReservation(true);
    const res = await api.createReservation({ book_id: book.id, student_id: studentId });
    setSavingReservation(false);
    if (res.success) {
      toast.success('Reservation saved');
      setMemberSearch(''); setMemberResults([]); setReserveOpen(false);
      loadReservations();
    } else {
      toast.error('Reservation failed', res.error || '');
    }
  };

  const cancelReservation = async (id: number) => {
    const res = await api.cancelReservation(id);
    if (res.success) {
      toast.success('Reservation cancelled');
      loadReservations();
    } else {
      toast.error('Could not cancel', res.error || '');
    }
  };

  const fulfillReservation = async (id: number) => {
    const res = await api.fulfillReservation(id);
    if (res.success) {
      toast.success('Reservation fulfilled');
      loadReservations();
    } else {
      toast.error('Could not fulfill', res.error || '');
    }
  };

  return (
    <>
    {lightboxImage && (
      <ImageLightbox src={lightboxImage.src} alt={lightboxImage.alt} onClose={() => setLightboxImage(null)} />
    )}
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-surface rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto border border-border mx-4"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b border-border bg-surface/95 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            {typeIcon(book.book_type)}
            <div>
              <h2 className="text-lg font-bold text-text-primary">{book.title}</h2>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-xs text-text-secondary font-mono">{book.accession_number}</span>
                {book.book_type !== 'collection' && (
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${status.cls}`}>
              {status.en}
                  </span>
                )}
              </div>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-surface-hover text-text-secondary hover:text-text-primary transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          {/* Images row */}
          {hasImages && (
            <div className="grid grid-cols-2 gap-4">
              {book.cover_image && (
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5"><Bi ur="جلد کی تصویر" en="Cover Photo" /></label>
                  <img
                    src={book.cover_image}
                    alt="Cover"
                    className="w-full h-52 object-cover rounded-xl border border-border bg-background cursor-zoom-in hover:opacity-80 hover:shadow-lg transition-all"
                    onClick={() => setLightboxImage({ src: book.cover_image!, alt: 'Cover Photo' })}
                  />
                </div>
              )}
              {book.placement_image && (
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5"><Bi ur="شیلف مقام" en="Shelf Location" /></label>
                  <img
                    src={book.placement_image}
                    alt="Shelf placement"
                    className="w-full h-52 object-cover rounded-xl border border-border bg-background cursor-zoom-in hover:opacity-80 hover:shadow-lg transition-all"
                    onClick={() => setLightboxImage({ src: book.placement_image!, alt: 'Shelf Location' })}
                  />
                </div>
              )}
            </div>
          )}

          {/* Breadcrumb ancestry */}
          {ancestors.length > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-text-secondary bg-surface-hover/50 rounded-lg px-3 py-2 border border-border/50">
              {typeIcon(ancestors[0].book_type)}
              {ancestors.map((a, i) => (
                <React.Fragment key={a.id}>
                  {i > 0 && <ChevronRight className="w-3 h-3 text-text-secondary/40" />}
                  <span className="text-text-primary font-medium">{a.title}</span>
                  <span className="text-text-secondary/40 text-[10px] font-mono">{a.accession_number}</span>
                </React.Fragment>
              ))}
            </div>
          )}

          {/* Info grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {book.author && (
              <div className="bg-surface-hover/30 rounded-xl p-3 border border-border/50">
                <div className="flex items-center gap-1.5 text-text-secondary text-xs mb-1">
                  <User className="w-3.5 h-3.5" /> <Bi ur="مصنف" en="Author" />
                </div>
                <div className="text-sm font-medium text-text-primary">{book.author}</div>
              </div>
            )}
            {book.publisher && (
              <div className="bg-surface-hover/30 rounded-xl p-3 border border-border/50">
                <div className="flex items-center gap-1.5 text-text-secondary text-xs mb-1">
                  <Building className="w-3.5 h-3.5" /> <Bi ur="ناشر" en="Publisher" />
                </div>
                <div className="text-sm font-medium text-text-primary">{book.publisher}</div>
              </div>
            )}
            {book.isbn && (
              <div className="bg-surface-hover/30 rounded-xl p-3 border border-border/50">
                <div className="flex items-center gap-1.5 text-text-secondary text-xs mb-1">
                  <BarcodeIcon className="w-3.5 h-3.5" /> <Bi ur="شناختی نمبر" en="ISBN" />
                </div>
                <div className="text-sm font-mono text-text-primary">{book.isbn}</div>
              </div>
            )}
            {book.edition && (
              <div className="bg-surface-hover/30 rounded-xl p-3 border border-border/50">
                <div className="flex items-center gap-1.5 text-text-secondary text-xs mb-1">
                  <Hash className="w-3.5 h-3.5" /> <Bi ur="نسخہ / اشاعت" en="Edition" />
                </div>
                <div className="text-sm font-medium text-text-primary">{book.edition}</div>
              </div>
            )}
            {book.language && (
              <div className="bg-surface-hover/30 rounded-xl p-3 border border-border/50">
                <div className="flex items-center gap-1.5 text-text-secondary text-xs mb-1">
                  <Globe className="w-3.5 h-3.5" /> <Bi ur="زبان" en="Language" />
                </div>
                <div className="text-sm font-medium text-text-primary">{book.language}</div>
              </div>
            )}
            {book.publication_year && (
              <div className="bg-surface-hover/30 rounded-xl p-3 border border-border/50">
                <div className="flex items-center gap-1.5 text-text-secondary text-xs mb-1">
                  <Calendar className="w-3.5 h-3.5" /> <Bi ur="سال" en="Year" />
                </div>
                <div className="text-sm font-medium text-text-primary">{book.publication_year}</div>
              </div>
            )}
            {book.pages && (
              <div className="bg-surface-hover/30 rounded-xl p-3 border border-border/50">
                <div className="flex items-center gap-1.5 text-text-secondary text-xs mb-1">
                  <FileText className="w-3.5 h-3.5" /> <Bi ur="صفحات" en="Pages" />
                </div>
                <div className="text-sm font-medium text-text-primary tabular-nums">{book.pages}</div>
              </div>
            )}
            {!isCollection && book.almari_number && (
              <div className="bg-surface-hover/30 rounded-xl p-3 border border-border/50">
                <div className="flex items-center gap-1.5 text-text-secondary text-xs mb-1">
                  <MapPin className="w-3.5 h-3.5" /> <Bi ur="مقام" en="Location" />
                </div>
                <div className="text-sm font-medium text-text-primary">
                  <span className="text-accent">{book.almari_number}</span>
                  <span className="text-text-secondary mx-1">/</span>
                  <span className="text-primary">{book.rack_number || '-'}</span>
                  {book.section_label && (
                    <>
                      <span className="text-text-secondary mx-1">/</span>
                      <span className="text-emerald-500">{book.section_label}</span>
                    </>
                  )}
                  {book.position_number && <span className="text-text-secondary"> · Pos {book.position_number}</span>}
                </div>
              </div>
            )}
            {book.category_name && (
              <div className="bg-surface-hover/30 rounded-xl p-3 border border-border/50">
                <div className="flex items-center gap-1.5 text-text-secondary text-xs mb-1">
                  <Tag className="w-3.5 h-3.5" /> <Bi ur="کیٹگری" en="Category" />
                </div>
                <div className="text-sm font-medium text-text-primary">
                  {book.category_name}
                  {book.sub_category_name && <span className="text-text-secondary"> / {book.sub_category_name}</span>}
                </div>
              </div>
            )}
            {book.translator && (
              <div className="bg-surface-hover/30 rounded-xl p-3 border border-border/50">
                <div className="flex items-center gap-1.5 text-text-secondary text-xs mb-1">
                  <User className="w-3.5 h-3.5" /> <Bi ur="مترجم" en="Translator" />
                </div>
                <div className="text-sm font-medium text-text-primary">{book.translator}</div>
              </div>
            )}
            <div className="bg-surface-hover/30 rounded-xl p-3 border border-border/50">
              <div className="flex items-center gap-1.5 text-text-secondary text-xs mb-1">
                <BookMarked className="w-3.5 h-3.5" /> <Bi ur="قسم" en="Type" />
              </div>
              <div className="text-sm font-medium text-text-primary">{typeLabel(book.book_type, book.volume_number, book.section_number)}</div>
            </div>
            <div className="bg-surface-hover/30 rounded-xl p-3 border border-border/50">
              <div className="flex items-center gap-1.5 text-text-secondary text-xs mb-1">
                <CheckCircle className="w-3.5 h-3.5" /> <Bi ur="تحقیق کی حیثیت" en="Research Status" />
              </div>
              <div className="text-sm font-medium">
                {book.is_verified ? (
                  <span className="text-emerald-500"><Bi ur="مُحَقَّق (تصدیق شدہ)" en="Verified" /> {book.verified_by ? `(${book.verified_by})` : ''}</span>
                ) : (
                  <span className="text-amber-500"><Bi ur="غیر مُحَقَّق (غیر تصدیق شدہ)" en="Not Verified" /></span>
                )}
              </div>
            </div>
            {book.condition && (
              <div className="bg-surface-hover/30 rounded-xl p-3 border border-border/50">
                <div className="flex items-center gap-1.5 text-text-secondary text-xs mb-1">
                  <AlertCircle className="w-3.5 h-3.5" /> <Bi ur="کتاب کی حالت" en="Condition" />
                </div>
                <div className="text-sm font-medium text-text-primary capitalize">{book.condition}</div>
              </div>
            )}
            {book.purchase_price != null && book.purchase_price > 0 && (
              <div className="bg-surface-hover/30 rounded-xl p-3 border border-border/50">
                <div className="flex items-center gap-1.5 text-text-secondary text-xs mb-1">
                  <DollarSign className="w-3.5 h-3.5" /> <Bi ur="قیمت" en="Price" />
                </div>
                <div className="text-sm font-medium text-text-primary tabular-nums">Rs. {book.purchase_price}</div>
              </div>
            )}
          </div>

          {/* Copies bar (not for collection) */}
          {!isCollection && (
            <div className="bg-background/50 rounded-xl p-4 border border-border">
              <div className="flex items-center justify-between mb-2">
                <div className="text-sm font-medium text-text-primary flex items-center gap-1.5">
                  <Copy className="w-4 h-4 text-text-secondary" /> <Bi ur="نسخے" en="Copies" />
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-emerald-500 font-semibold tabular-nums">{book.available_copies ?? book.total_copies ?? 1} available</span>
                  <span className="text-text-secondary">/ {book.total_copies ?? 1} total</span>
                </div>
              </div>
              <div className="w-full h-2 bg-background rounded-full overflow-hidden border border-border/50">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all"
                  style={{ width: `${Math.min(100, ((book.available_copies ?? 0) / (book.total_copies ?? 1)) * 100)}%` }}
                />
              </div>
              <div className="flex justify-between mt-1.5 text-[10px] text-text-secondary tabular-nums">
                <span>{book.good_copies ?? 0} good</span>
                <span>{book.bad_copies ?? 0} bad</span>
              </div>
              {copies.length > 0 && (
                <div className="mt-3 pt-3 border-t border-border/50 divide-y divide-border/30">
                  {copies.map(c => (
                    <div key={c.id} className="flex items-center justify-between py-1.5 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-text-primary">Copy {c.copy_number}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] capitalize ${
                          c.status === 'available' ? 'bg-emerald-500/10 text-emerald-500'
                          : c.status === 'issued' ? 'bg-blue-500/10 text-blue-500'
                          : c.status === 'lost' ? 'bg-red-500/10 text-red-500'
                          : 'bg-amber-500/10 text-amber-500'
                        }`}>{c.status}</span>
                        <span className="text-text-secondary capitalize">{c.condition}</span>
                      </div>
                      <div className="text-text-secondary text-right">
                        {[c.almari_name, c.rack_number ? `Rack ${c.rack_number}` : '', c.section_label ? `Sec ${c.section_label}` : ''].filter(Boolean).join(' / ') || 'No shelf assigned'}
                        {c.status === 'issued' && c.issued_to ? ` • ${c.issued_to}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Note */}
          {book.description && (
            <div>
              <h3 className="text-sm font-semibold text-text-primary mb-2 flex items-center gap-1.5">
                <StickyNote className="w-4 h-4 text-primary" /> <Bi ur="نوٹ" en="Note" />
              </h3>
              <p className="text-sm text-text-secondary leading-relaxed">{book.description}</p>
            </div>
          )}

          {/* Keywords */}
          {book.keywords && (
            <div>
              <h3 className="text-sm font-semibold text-text-primary mb-2"><Bi ur="کلیدی الفاظ" en="Keywords" /></h3>
              <div className="flex flex-wrap gap-1.5">
                {book.keywords.split(',').filter(Boolean).map(kw => (
                  <span key={kw.trim()} className="px-2 py-0.5 rounded text-xs font-medium bg-surface border border-border text-text-secondary">
                    #{kw.trim()}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Multilingual titles */}
          {(book.title_ar || book.title_ur) && (
            <div className="grid grid-cols-2 gap-4 p-4 bg-surface-hover/20 rounded-xl border border-border/50">
              {book.title_ar && (
                <div>
                  <span className="text-xs text-text-secondary">Arabic</span>
                  <div className="text-lg font-arabic mt-1" dir="rtl">{book.title_ar}</div>
                </div>
              )}
              {book.title_ur && (
                <div>
                  <span className="text-xs text-text-secondary">Urdu</span>
                  <div className="text-lg font-urdu mt-1" dir="rtl">{book.title_ur}</div>
                </div>
              )}
            </div>
          )}

          {/* Reservations (spec toggle: enable_reservation) */}
          {reservationsEnabled && (
            <div className="border-t border-border/50 pt-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="flex items-center gap-1.5 text-sm font-medium text-text-secondary">
                  <BookmarkPlus className="w-4 h-4" />
                  <Bi ur="رزرویشنز" en="Reservations" />
                  <span className="text-text-secondary/60">({reservations.length})</span>
                </h3>
                <button
                  onClick={() => setReserveOpen(v => !v)}
                  className="text-sm font-medium text-primary hover:text-primary-hover flex items-center gap-1"
                >
                  {reserveOpen
                    ? <Bi ur="بند کریں" en="Close" />
                    : <><BookmarkPlus className="w-4 h-4" /><Bi ur="نیا رزرویشن" en="New Reservation" /></>}
                </button>
              </div>

              {reserveOpen && (
                <div className="mb-3 rounded-lg border border-border bg-surface p-3">
                  <label className="block text-xs text-text-secondary mb-1">
                    <Bi ur="ممبر تلاش کریں" en="Search member" />
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-text-secondary" />
                    <input
                      className="input-field pl-8 text-sm"
                      placeholder="name or member number"
                      value={memberSearch}
                      onChange={e => setMemberSearch(e.target.value)}
                      autoFocus
                    />
                  </div>
                  {memberResults.length > 0 && (
                    <ul className="mt-2 divide-y divide-border max-h-40 overflow-y-auto">
                      {memberResults.map(m => (
                        <li key={m.id}>
                          <button
                            disabled={savingReservation}
                            onClick={() => createReservation(m.id)}
                            className="w-full text-left px-2 py-2 hover:bg-surface-hover rounded flex items-center justify-between gap-2 text-sm disabled:opacity-50"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <Users className="w-4 h-4 text-text-secondary shrink-0" />
                              <span className="truncate text-text-primary">{m.name}</span>
                            </span>
                            <span className="font-mono text-xs text-text-secondary shrink-0">{m.student_id}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {reservations.length === 0 ? (
                <p className="text-sm text-text-secondary">No reservations yet.</p>
              ) : (
                <ul className="space-y-2">
                  {reservations.map(r => (
                    <li key={r.id} className="flex items-center justify-between gap-2 bg-surface-hover/30 border border-border/50 rounded-lg px-3 py-2 text-sm">
                      <span className="min-w-0">
                        <span className="text-text-primary font-medium truncate block">{r.student_name}</span>
                        <span className="text-xs text-text-secondary">{r.student_number} • {formatDbDate(r.reservation_date)}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        <span className={`text-[11px] px-2 py-0.5 rounded-full border ${
                          r.status === 'pending' ? 'bg-amber-500/10 text-amber-500 border-amber-500/20'
                          : r.status === 'fulfilled' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                          : 'bg-surface text-text-secondary border-border'}`}>
                          {r.status === 'pending' ? `Pending #${r.queue_position}`
                            : r.status === 'fulfilled' ? 'Fulfilled'
                            : 'Cancelled'}
                        </span>
                        {r.status === 'pending' && (
                          <>
                            <button onClick={() => fulfillReservation(r.id)} className="text-xs text-emerald-500 hover:text-emerald-400">
                              <Bi ur="پوری کریں" en="Fulfill" />
                            </button>
                            <button onClick={() => cancelReservation(r.id)} className="text-xs text-red-500 hover:text-red-400">
                              <Bi ur="منسوخ" en="Cancel" />
                            </button>
                          </>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Change History (spec toggle: enable_change_history) */}
          {historyEnabled && (
          <div className="border-t border-border/50 pt-4">
            <button
              onClick={() => setShowHistory(v => !v)}
              className="flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-primary transition-colors"
            >
              <History className="w-4 h-4" />
              {showHistory ? <Bi ur="تاریخ چھپائیں" en="Hide Change History" /> : <Bi ur="تاریخ دکھائیں" en="Show Change History" />}
            </button>
            {showHistory && (
              <div className="mt-3 space-y-2">
                {historyLoading ? (
                  <p className="text-sm text-text-secondary"><Bi ur="تاریخ لوڈ ہو رہی ہے…" en="Loading history…" /></p>
                ) : history.length === 0 ? (
                  <p className="text-sm text-text-secondary"><Bi ur="ابھی کوئی تبدیلی درج نہیں" en="No changes recorded yet." /></p>
                ) : (
                  history.map((h: any) => (
                    <div key={h.id} className="bg-surface-hover/30 rounded-lg p-3 border border-border/50">
                      <div className="flex justify-between text-xs text-text-secondary mb-1">
                        <span className="font-medium text-text-primary">
                          {h.action === 'field_change' ? <Bi ur="فیلڈ میں ترمیم" en="Field updated" /> : (h.action || 'update')}
                          {h.user_name ? <Bi ur={`کی ${h.user_name}`} en={` by ${h.user_name}`} /> : ''}
                        </span>
                        <span>{h.created_at ? formatDbDate(h.created_at, 'MMM dd, yyyy h:mm a') : ''}</span>
                      </div>
                      {(h.old_value != null || h.new_value != null) && (
                        <div className="text-xs text-text-secondary">
                          <span className="font-mono">{h.old_value != null ? String(h.old_value) : '—'}</span>
                          {' → '}
                          <span className="font-mono">{h.new_value != null ? String(h.new_value) : '—'}</span>
                        </div>
                      )}
                    </div>
                  ))
                )}
               </div>
             )}
           </div>
           )}

           {/* Timestamps */}
          <div className="flex justify-between text-[10px] text-text-secondary/60 border-t border-border/50 pt-3">
            <span>Created: {formatDbDate(book.created_at, 'MMM dd, yyyy h:mm a')}</span>
            <span>Updated: {formatDbDate(book.updated_at, 'MMM dd, yyyy h:mm a')}</span>
          </div>
        </div>

        {/* Footer actions */}
        <div className="sticky bottom-0 flex justify-end gap-3 px-6 py-4 border-t border-border bg-surface/95 backdrop-blur-sm">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors text-sm font-medium">
            <Bi ur="بند کریں" en="Close" />
          </button>
          {book.book_type !== 'collection' && (
            <>
              {book.is_borrowable !== 0 && (book.available_copies ?? 0) > 0 && (
                <button
                  onClick={onIssue}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white transition-colors text-sm font-medium shadow-sm"
                >
                  <BookOpen className="w-4 h-4" />
                  <Bi ur="کتاب ادا کریں" en="Issue Book" />
                </button>
              )}
              <button
                onClick={onEdit}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary hover:bg-primary/90 text-white transition-colors text-sm font-medium shadow-sm"
              >
                <BookIcon className="w-4 h-4" />
                <Bi ur="کتاب میں ترمیم" en="Edit Book" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
    </>
  );
}
