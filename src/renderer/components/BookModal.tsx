import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X, BookOpen, Layers, Search, Book as BookIcon, FileText, Camera, Tag,
  MapPin, Package, CheckCircle, GitBranch, Hash, ChevronDown, ChevronUp, AlertCircle
} from 'lucide-react';
import { useBookStore } from '../stores/bookStore';
import { useSettingsStore } from '../stores/settingsStore';
import { api } from '../httpClient';
import { toast } from '../stores/toastStore';
import { BOOK_TYPES, BOOK_STATUSES, BOOK_CONDITIONS, RESEARCH_STATUSES, LANGUAGES, biLabel } from '../../shared/constants';
import { ImagePicker } from './ImagePicker';
import { AutocompleteInput } from './AutocompleteInput';
import { FormLabel, Bi } from './Bilingual';
import type { Almari, Rack, Section, Category, SubCategory, Book, BookCopy } from '../../shared/types';

interface BookModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookToEdit?: Book | null;
}

interface FormState {
  book_type: string;
  title: string;
  title_ar: string;
  title_ur: string;
  author: string;
  isbn: string;
  publisher: string;
  edition: string;
  language: string;
  translator: string;
  pages: string;
  keywords: string;
  category_id: string;
  sub_category_id: string;
  almari_id: string;
  rack_id: string;
  section_id: string;
  condition: string;
  status: string;
  description: string;
  is_verified: boolean;
  verified_by: string;
  volume_structure: 'single' | 'multi';
  total_volumes: number;
  volume_number: number;
  section_number: number;
  parent_book_id: number;
  book_number: string;
  copy_number: string;
  is_borrowable: boolean;
  has_copies: boolean;
  cover_image: string | null;
  placement_image: string | null;
  good_copies: number;
  bad_copies: number;
  total_copies: number;
  copies_per_jild: number;
  good_copies_per_jild: number;
  bad_copies_per_jild: number;
}

const defaultForm: FormState = {
  book_type: 'single',
  title: '',
  title_ar: '',
  title_ur: '',
  author: '',
  isbn: '',
  publisher: '',
  edition: '',
  language: 'Arabic',
  translator: '',
  pages: '',
  keywords: '',
  category_id: '',
  sub_category_id: '',
  almari_id: '',
  rack_id: '',
  section_id: '',
  condition: 'good',
  status: 'available',
  description: '',
  is_verified: false,
  verified_by: '',
  volume_structure: 'single',
  total_volumes: 1,
  volume_number: 0,
  section_number: 0,
  parent_book_id: 0,
  book_number: '',
  copy_number: '1',
  is_borrowable: true,
  has_copies: true,
  cover_image: null,
  placement_image: null,
  good_copies: 0,
  bad_copies: 0,
  total_copies: 1,
  copies_per_jild: 1,
  good_copies_per_jild: 0,
  bad_copies_per_jild: 0,
};

export function BookModal({ isOpen, onClose, bookToEdit }: BookModalProps) {
  const { createBook, updateBook } = useBookStore();
  const settings = useSettingsStore(s => s.settings);
  const showSubcategory = settings.enable_subcategory !== '0';
  const showBookImage = settings.enable_book_image !== '0';

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormData] = useState<FormState>({ ...defaultForm });
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [volumes, setVolumes] = useState<Book[]>([]);
  const [loadingVolumes, setLoadingVolumes] = useState(false);
  const [children, setChildren] = useState<Book[]>([]);
  const [loadingChildren, setLoadingChildren] = useState(false);

  const [almaris, setAlmaris] = useState<Almari[]>([]);
  const [racks, setRacks] = useState<Rack[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subCategories, setSubCategories] = useState<SubCategory[]>([]);

  const [parentSearch, setParentSearch] = useState('');
  const [parentResults, setParentResults] = useState<Book[]>([]);
  const [selectedParent, setSelectedParent] = useState<Book | null>(null);

  // Per-copy shelf locations — every physical copy of every Jild can sit on
  // its own Almari / Rack / Section.
  const [copiesByVolume, setCopiesByVolume] = useState<Record<number, BookCopy[]>>({});
  const [bookCopies, setBookCopies] = useState<BookCopy[]>([]);
  const [copyLoc, setCopyLoc] = useState<Record<number, { almari_id: string; rack_id: string; section_id: string }>>({});
  const [copyRacks, setCopyRacks] = useState<Record<number, Rack[]>>({});
  const [copySections, setCopySections] = useState<Record<number, Section[]>>({});
  const [savingCopy, setSavingCopy] = useState<number | null>(null);
  const [expandedVolumes, setExpandedVolumes] = useState<Record<number, boolean>>({});

  const [serialTop, setSerialTop] = useState('');
  const [serialDup, setSerialDup] = useState(false);
  const [checkingSerial, setCheckingSerial] = useState(false);
  const serialSeq = useRef(0);

  useEffect(() => {
    if (!isOpen) return;
    api.getAlmari().then(res => {
      if (res.success && res.data) setAlmaris(res.data as Almari[]);
    });
    api.getCategories().then(res => {
      if (res.success && res.data) setCategories(res.data as Category[]);
    });
    useSettingsStore.getState().fetchSettings();
  }, [isOpen]);

  useEffect(() => {
    if (formData.almari_id) {
      api.getRacksByAlmari(Number(formData.almari_id)).then(res => {
        if (res.success && res.data) setRacks(res.data as Rack[]);
      });
    } else {
      setRacks([]);
      setSections([]);
    }
  }, [formData.almari_id]);

  useEffect(() => {
    if (formData.rack_id) {
      api.getSectionsByRack(Number(formData.rack_id)).then(res => {
        if (res.success && res.data) setSections(res.data as Section[]);
      });
    } else {
      setSections([]);
    }
  }, [formData.rack_id]);

  useEffect(() => {
    if (formData.category_id && showSubcategory) {
      api.getSubCategoriesByCategory(Number(formData.category_id)).then(res => {
        if (res.success && res.data) setSubCategories(res.data as SubCategory[]);
      });
    } else {
      setSubCategories([]);
    }
  }, [formData.category_id, showSubcategory]);

  // Prefill next book number when category changes (create only)
  useEffect(() => {
    if (isOpen && !bookToEdit && formData.category_id) {
      api.getNextBookNumber(Number(formData.category_id)).then(res => {
        if (res.success && res.data) {
          setFormData(prev => ({ ...prev, book_number: String(res.data!.book_number) }));
        }
      });
    }
  }, [isOpen, bookToEdit, formData.category_id]);

  // Suggest next copy number for title (create only)
  useEffect(() => {
    if (isOpen && !bookToEdit && formData.title.trim().length > 1) {
      const t = setTimeout(async () => {
        const res = await api.getNextCopyNumber(formData.title);
        if (res.success && res.data) {
          setFormData(prev => ({ ...prev, copy_number: String(res.data!.copy_number) }));
        }
      }, 400);
      return () => clearTimeout(t);
    }
  }, [isOpen, bookToEdit, formData.title]);

  // Live serial duplicate check
  const runSerialCheck = useCallback(async () => {
    const bn = parseInt(formData.book_number);
    if (!bn || bn < 1) {
      setSerialTop('');
      setSerialDup(false);
      return;
    }
    const seq = ++serialSeq.current;
    setCheckingSerial(true);
    try {
      const res = await api.checkSerial({
        category_id: formData.category_id ? Number(formData.category_id) : null,
        sub_category_id: formData.sub_category_id ? Number(formData.sub_category_id) : null,
        book_number: bn,
        exclude_id: bookToEdit?.id ?? null,
      });
      if (seq !== serialSeq.current) return;
      if (res.success && res.data) {
        setSerialTop(res.data.serial_top);
        setSerialDup(res.data.duplicate);
      }
    } finally {
      if (seq === serialSeq.current) setCheckingSerial(false);
    }
  }, [formData.category_id, formData.sub_category_id, formData.book_number, bookToEdit]);

  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(runSerialCheck, 250);
    return () => clearTimeout(t);
  }, [isOpen, runSerialCheck]);

  useEffect(() => {
    if (parentSearch.length > 2) {
      const delay = setTimeout(async () => {
        const res = await api.searchBooks(parentSearch);
        if (res.success && res.data) {
          const filtered = res.data.filter(b =>
            formData.book_type === 'jild' ? b.book_type === 'collection' : b.book_type === 'jild'
          );
          setParentResults(filtered);
        }
      }, 300);
      return () => clearTimeout(delay);
    } else {
      setParentResults([]);
    }
  }, [parentSearch, formData.book_type]);

  useEffect(() => {
    if (isOpen && bookToEdit) {
      api.getBookById(bookToEdit.id).then(res => {
        const src = (res.success && res.data ? res.data : bookToEdit) as Book;
        const bt = src.book_type || (src.is_multi_volume ? 'collection' : src.parent_book_id ? 'jild' : 'single');
        setFormData({
          ...defaultForm,
          book_type: bt,
          title: src.title || '',
          title_ar: src.title_ar || '',
          title_ur: src.title_ur || '',
          author: src.author || '',
          isbn: src.isbn || '',
          publisher: src.publisher || '',
          edition: src.edition || '',
          language: src.language || 'Arabic',
          translator: src.translator || '',
          pages: src.pages?.toString() || '',
          keywords: src.keywords || '',
          category_id: src.category_id ? String(src.category_id) : '',
          sub_category_id: src.sub_category_id ? String(src.sub_category_id) : '',
          almari_id: src.almari_id ? String(src.almari_id) : '',
          rack_id: src.rack_id ? String(src.rack_id) : '',
          section_id: src.section_id ? String(src.section_id) : '',
          condition: src.condition || 'good',
          status: src.status || 'available',
          description: src.description || '',
          is_verified: src.is_verified === 1 || (src as any).is_verified === true,
          verified_by: src.verified_by || '',
          volume_structure: bt === 'collection' || src.is_multi_volume ? 'multi' : 'single',
          total_volumes: src.total_volumes ?? 1,
          volume_number: src.volume_number ?? 0,
          section_number: src.section_number ?? 0,
          parent_book_id: src.parent_book_id ?? 0,
          book_number: src.book_number != null ? String(src.book_number) : '',
          copy_number: src.copy_number != null ? String(src.copy_number) : '1',
          is_borrowable: (src.is_borrowable ?? 1) !== 0,
          has_copies: (src.total_copies ?? 0) > 0,
          cover_image: src.cover_image || null,
          placement_image: src.placement_image || null,
          total_copies: src.total_copies ?? 1,
          good_copies: src.good_copies ?? 0,
          bad_copies: src.bad_copies ?? 0,
        });
        setVolumes([]);
        setChildren([]);
        setCopiesByVolume({});
        setBookCopies([]);
        setCopyLoc({});
        setCopyRacks({});
        setCopySections({});
        setExpandedVolumes({});
        if (src.parent_book_id) {
          setSelectedParent({
            id: src.parent_book_id,
            title: src.parent_book_title || `Book #${src.parent_book_id}`,
            accession_number: '',
          } as Book);
        } else {
          setSelectedParent(null);
        }
        if (bt === 'collection') {
          setLoadingVolumes(true);
          useBookStore.getState().getVolumes(src.id).then(v => { setVolumes(v); setLoadingVolumes(false); });
        }
        if (bt === 'jild') {
          setLoadingChildren(true);
          useBookStore.getState().getChildren(src.id).then(c => { setChildren(c); setLoadingChildren(false); });
        }
      });
    } else if (isOpen) {
      setFormData({ ...defaultForm });
      setVolumes([]);
      setChildren([]);
      setCopiesByVolume({});
      setBookCopies([]);
      setCopyLoc({});
      setCopyRacks({});
      setCopySections({});
      setExpandedVolumes({});
      setSelectedParent(null);
      setParentSearch('');
      setParentResults([]);
      setSerialTop('');
      setSerialDup(false);
      setShowAdvanced(false);
      setError(null);
    }
  }, [isOpen, bookToEdit]);

  const editIsCollection = !!bookToEdit && (bookToEdit.book_type === 'collection' || bookToEdit.is_multi_volume === 1);

  // Seed per-copy location state and the rack/section option lists
  const seedCopies = useCallback((copies: BookCopy[]) => {
    const nextLoc: Record<number, { almari_id: string; rack_id: string; section_id: string }> = {};
    for (const c of copies) {
      nextLoc[c.id] = {
        almari_id: c.almari_id ? String(c.almari_id) : '',
        rack_id: c.rack_id ? String(c.rack_id) : '',
        section_id: c.section_id ? String(c.section_id) : '',
      };
    }
    setCopyLoc(prev => ({ ...prev, ...nextLoc }));

    const almariIds = Array.from(new Set(copies.map(c => c.almari_id).filter((v): v is number => !!v)));
    const rackIds = Array.from(new Set(copies.map(c => c.rack_id).filter((v): v is number => !!v)));

    for (const almariId of almariIds) {
      api.getRacksByAlmari(almariId).then(res => {
        if (!res.success || !res.data) return;
        const list = res.data as Rack[];
        setCopyRacks(prev => {
          const next = { ...prev };
          copies.filter(c => c.almari_id === almariId).forEach(c => { next[c.id] = list; });
          return next;
        });
      });
    }
    for (const rackId of rackIds) {
      api.getSectionsByRack(rackId).then(res => {
        if (!res.success || !res.data) return;
        const list = res.data as Section[];
        setCopySections(prev => {
          const next = { ...prev };
          copies.filter(c => c.rack_id === rackId).forEach(c => { next[c.id] = list; });
          return next;
        });
      });
    }
  }, []);

  // Load physical copies of every Jild when a collection is opened for edit
  useEffect(() => {
    if (!isOpen || !bookToEdit || !editIsCollection || volumes.length === 0) return;
    let cancelled = false;
    api.getVolumeCopies(bookToEdit.id).then(res => {
      if (cancelled || !res.success || !res.data) return;
      const grouped: Record<number, BookCopy[]> = {};
      const copies = res.data as BookCopy[];
      for (const c of copies) {
        if (!grouped[c.book_id]) grouped[c.book_id] = [];
        grouped[c.book_id].push(c);
      }
      setCopiesByVolume(grouped);
      seedCopies(copies);
      setExpandedVolumes(prev => {
        const next = { ...prev };
        for (const v of volumes) if (next[v.id] === undefined) next[v.id] = false;
        return next;
      });
    });
    return () => { cancelled = true; };
  }, [isOpen, bookToEdit?.id, editIsCollection, volumes, seedCopies]);

  // Copies of a single title / Jild (collection parents have none themselves)
  useEffect(() => {
    if (!isOpen || !bookToEdit || editIsCollection) {
      setBookCopies([]);
      return;
    }
    let cancelled = false;
    api.getBookCopies(bookToEdit.id).then(res => {
      if (cancelled || !res.success || !res.data) return;
      setBookCopies(res.data as BookCopy[]);
      seedCopies(res.data as BookCopy[]);
    });
    return () => { cancelled = true; };
  }, [isOpen, bookToEdit?.id, editIsCollection, seedCopies]);

  // Change one physical copy's location and save it immediately.
  const changeCopyLocation = async (
    copyId: number,
    bookId: number,
    field: 'almari_id' | 'rack_id' | 'section_id',
    value: string
  ) => {
    const base = copyLoc[copyId];
    if (!base) return;
    const next = { ...base, [field]: value } as typeof base;
    if (field === 'almari_id') { next.rack_id = ''; next.section_id = ''; }
    if (field === 'rack_id') { next.section_id = ''; }

    setCopyLoc(prev => ({ ...prev, [copyId]: next }));

    if (field === 'almari_id') {
      setCopyRacks(prev => ({ ...prev, [copyId]: [] }));
      setCopySections(prev => ({ ...prev, [copyId]: [] }));
      if (next.almari_id) {
        const res = await api.getRacksByAlmari(Number(next.almari_id));
        if (res.success && res.data) setCopyRacks(prev => ({ ...prev, [copyId]: res.data as Rack[] }));
      }
    }
    if (field === 'rack_id') {
      setCopySections(prev => ({ ...prev, [copyId]: [] }));
      if (next.rack_id) {
        const res = await api.getSectionsByRack(Number(next.rack_id));
        if (res.success && res.data) setCopySections(prev => ({ ...prev, [copyId]: res.data as Section[] }));
      }
    }

    setSavingCopy(copyId);
    try {
      const res = await api.updateCopyLocation(copyId, {
        almari_id: next.almari_id ? Number(next.almari_id) : null,
        rack_id: next.rack_id ? Number(next.rack_id) : null,
        section_id: next.section_id ? Number(next.section_id) : null,
      });
      if (res.success && res.data) {
        const saved = res.data;
        const patch = (c: BookCopy) => (c.id === copyId ? { ...c, ...saved } : c);
        setCopiesByVolume(prev => {
          const nextMap: Record<number, BookCopy[]> = {};
          for (const [key, list] of Object.entries(prev)) nextMap[Number(key)] = list.map(patch);
          return nextMap;
        });
        setBookCopies(prev => prev.map(patch));
        toast.success(`Copy ${saved.copy_number} location saved`);
        // Refresh the Jild header so mirrored counts/status stay accurate
        api.getBookById(bookId).then(r => {
          if (r.success && r.data) setVolumes(prev => prev.map(v => (v.id === bookId ? (r.data as Book) : v)));
        });
      } else {
        toast.error('Could not save copy location', res.error || '');
      }
    } finally {
      setSavingCopy(null);
    }
  };

  const copyStatusClass = (status: string) => {
    if (status === 'available') return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
    if (status === 'issued') return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
    if (status === 'lost') return 'bg-red-500/10 text-red-500 border-red-500/20';
    return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
  };

  const renderCopyEditor = (copy: BookCopy) => {
    const loc = copyLoc[copy.id] || { almari_id: '', rack_id: '', section_id: '' };
    const busy = savingCopy === copy.id;
    return (
      <div key={copy.id} className="px-3 py-2">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-semibold text-text-primary">Copy {copy.copy_number}</span>
          <div className="flex items-center gap-2">
            {busy && <span className="text-[11px] text-text-secondary animate-pulse">Saving...</span>}
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium border capitalize ${copyStatusClass(copy.status)}`}>
              {copy.status}
            </span>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <select
            value={loc.almari_id}
            disabled={busy}
            onChange={e => changeCopyLocation(copy.id, copy.book_id, 'almari_id', e.target.value)}
            className="input-field w-full text-xs py-1.5"
            aria-label={`Almari for copy ${copy.copy_number}`}
          >
            <option value="">Almari</option>
            {almaris.map(a => (
              <option key={a.id} value={a.id}>{a.name} ({a.almari_number})</option>
            ))}
          </select>
          <select
            value={loc.rack_id}
            disabled={busy || !loc.almari_id}
            onChange={e => changeCopyLocation(copy.id, copy.book_id, 'rack_id', e.target.value)}
            className="input-field w-full text-xs py-1.5"
            aria-label={`Rack for copy ${copy.copy_number}`}
          >
            <option value="">Rack</option>
            {(copyRacks[copy.id] || []).map(r => (
              <option key={r.id} value={r.id}>Rack {r.rack_number}</option>
            ))}
          </select>
          <select
            value={loc.section_id}
            disabled={busy || !loc.rack_id}
            onChange={e => changeCopyLocation(copy.id, copy.book_id, 'section_id', e.target.value)}
            className="input-field w-full text-xs py-1.5"
            aria-label={`Section for copy ${copy.copy_number}`}
          >
            <option value="">Section</option>
            {(copySections[copy.id] || []).map(s => (
              <option key={s.id} value={s.id}>
                {s.section_number}{s.label ? ` (${s.label})` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>
    );
  };

  if (!isOpen) return null;

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }) as FormState);
  };

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setFormData(prev => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      setError('Book Name is required');
      return;
    }
    if (serialDup) {
      setError(`Serial number already exists: ${serialTop}───${formData.book_number}`);
      return;
    }
    // Location: Almari + Rack are mandatory; Section is optional
    if (!formData.almari_id || !formData.rack_id) {
      setError('Almari and Rack are required.');
      return;
    }
    if ((formData.book_type === 'jild' || formData.book_type === 'kitaab') && !selectedParent && !formData.parent_book_id) {
      setError(`Please select a parent ${formData.book_type === 'jild' ? 'collection' : 'Jild'}`);
      return;
    }

    setLoading(true);
    setError(null);

    const parentId = selectedParent?.id || formData.parent_book_id || null;
    const isCollection = formData.book_type === 'collection' || (!bookToEdit && formData.volume_structure === 'multi');
    const isJild = formData.book_type === 'jild';
    const isKitaab = formData.book_type === 'kitaab';

    const payload: any = {
      title: formData.title.trim(),
      title_ar: formData.title_ar,
      title_ur: formData.title_ur,
      author: formData.author,
      isbn: formData.isbn,
      publisher: formData.publisher,
      edition: formData.edition,
      language: formData.language,
      translator: formData.translator,
      pages: formData.pages ? Number(formData.pages) : null,
      keywords: formData.keywords,
      category_id: formData.category_id ? Number(formData.category_id) : null,
      sub_category_id: formData.sub_category_id ? Number(formData.sub_category_id) : null,
      almari_id: formData.almari_id ? Number(formData.almari_id) : null,
      rack_id: formData.rack_id ? Number(formData.rack_id) : null,
      section_id: formData.section_id ? Number(formData.section_id) : null,
      condition: formData.condition,
      status: formData.status,
      description: formData.description,
      is_verified: formData.is_verified ? 1 : 0,
      verified_by: formData.verified_by,
      book_number: formData.book_number ? Number(formData.book_number) : null,
      copy_number: formData.copy_number ? Number(formData.copy_number) : 1,
      cover_image: formData.cover_image,
      placement_image: formData.placement_image,
      is_borrowable: formData.is_borrowable ? 1 : 0,
      book_type: isCollection ? 'collection' : formData.book_type,
      is_multi_volume: isCollection ? 1 : 0,
      // undefined (not 0) for fields that don't apply to this type, so the
      // server stores NULL instead of a misleading "Jild 0 / Section 0"
      total_volumes: isCollection ? Number(formData.total_volumes) || 1 : undefined,
      volume_number: isJild ? Number(formData.volume_number) || 0 : undefined,
      section_number: isKitaab ? Number(formData.section_number) || 0 : undefined,
      parent_book_id: parentId,
      total_copies: isCollection
        ? Number(formData.copies_per_jild) || 1
        : formData.has_copies
          ? Number(formData.total_copies) || 1
          : (bookToEdit ? bookToEdit.total_copies : 1),
      good_copies: isCollection ? Number(formData.good_copies_per_jild) || 0 : Number(formData.good_copies) || 0,
      bad_copies: isCollection ? Number(formData.bad_copies_per_jild) || 0 : Number(formData.bad_copies) || 0,
    };

    // Preserve issued-count on edit when adjusting total_copies
    if (bookToEdit && !isCollection) {
      const issued = Math.max(0, (bookToEdit.total_copies ?? 0) - (bookToEdit.available_copies ?? 0));
      payload.available_copies = Math.max(0, (payload.total_copies ?? 1) - issued);
    } else {
      payload.available_copies = payload.total_copies;
    }

    let success = false;
    if (bookToEdit) {
      success = await updateBook(bookToEdit.id, payload);
    } else {
      success = await createBook(payload);
    }
    setLoading(false);

    if (success) {
      toast.success(bookToEdit ? 'Book updated' : 'Book added', formData.title);
      setFormData({ ...defaultForm });
      onClose();
    } else {
      setError(useBookStore.getState().error || (bookToEdit ? 'Failed to update book.' : 'Failed to create book.'));
    }
  };

  const isCollection = formData.book_type === 'collection' || (!bookToEdit && formData.volume_structure === 'multi');
  const isJild = formData.book_type === 'jild';
  const isKitaab = formData.book_type === 'kitaab';
  const isSingle = !isCollection && !isJild && !isKitaab;
  const showLocation = true; // mandatory for every book / volume
  const selectedCategory = categories.find(c => c.id === Number(formData.category_id));
  const selectedSub = subCategories.find(s => s.id === Number(formData.sub_category_id));

  const serialLine1 = serialTop || (
    selectedCategory?.category_number != null
      ? (selectedSub?.seq != null
        ? `${selectedCategory.category_number}.${selectedSub.seq}`
        : String(selectedCategory.category_number))
      : ''
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="bg-surface rounded-xl shadow-2xl w-full max-w-xl border border-border max-h-[90vh] flex flex-col">
        <div className="flex justify-between items-center p-6 border-b border-border bg-surface-hover/30 shrink-0">
          <h2 className="text-xl font-bold text-primary">
            {bookToEdit ? <Bi ur="کتاب میں تبدیلی" en="Edit Book" /> : <Bi ur="نئی کتاب شامل کریں" en="Add New Book" />}
          </h2>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-surface transition-colors text-text-secondary hover:text-text-primary">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1 min-h-0">
          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          {/* 1. Classification */}
          <div className="rounded-xl border border-border/50 p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-1.5">
              <Tag className="w-4 h-4 text-primary" /> <Bi ur="درجہ بندی" en="Classification" />
            </h3>
            <div className="space-y-4">
              <div>
                <FormLabel ur="مین کیٹگری" en="Main Category" required />
                <select
                  name="category_id"
                  value={formData.category_id}
                  onChange={(e) => {
                    handleChange(e);
                    setFormData(prev => ({ ...prev, sub_category_id: '' }));
                  }}
                  className="input-field w-full"
                  required
                >
                  <option value="">Select Category...</option>
                  {categories.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.category_number != null ? `${c.category_number}. ` : ''}{c.name}
                    </option>
                  ))}
                </select>
              </div>
              {showSubcategory && (
                <div>
                  <FormLabel ur="سب کیٹگری" en="Subcategory" />
                  <select
                    name="sub_category_id"
                    value={formData.sub_category_id}
                    onChange={handleChange}
                    className="input-field w-full"
                    disabled={!formData.category_id}
                  >
                    <option value="">Select Subcategory...</option>
                    {subCategories.map(sc => (
                      <option key={sc.id} value={sc.id}>
                        {sc.seq != null ? `${sc.seq}. ` : ''}{sc.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* 2. Book Information */}
          <div className="rounded-xl border border-border/50 p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-primary" /> <Bi ur="کتاب کی معلومات" en="Book Information" />
            </h3>
            <div className="space-y-4">
              <AutocompleteInput
                kind="title"
                ur="کتاب کا نام"
                label="Book Name"
                value={formData.title}
                onChange={(v) => setField('title', v)}
                placeholder="Enter or search book title..."
                required
              />
              <div className="grid grid-cols-2 gap-4">
                <AutocompleteInput
                  kind="author"
                  ur="مصنف"
                  label="Author"
                  value={formData.author}
                  onChange={(v) => setField('author', v)}
                  placeholder="Search author..."
                />
                <AutocompleteInput
                  kind="publisher"
                  ur="ناشر"
                  label="Publisher"
                  value={formData.publisher}
                  onChange={(v) => setField('publisher', v)}
                  placeholder="Search publisher..."
                />
              </div>
              <div>
                <FormLabel ur="ایڈیشن / طبعہ" en="Edition" />
                <input
                  type="text"
                  name="edition"
                  value={formData.edition}
                  onChange={handleChange}
                  className="input-field w-full"
                  placeholder="e.g., 2nd Edition"
                />
              </div>
            </div>
          </div>

          {/* 3. Serial Number */}
          <div className="rounded-xl border border-border/50 p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-1.5">
              <Hash className="w-4 h-4 text-primary" /> <Bi ur="سیریال نمبر" en="Serial Number" />
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <FormLabel ur="کتاب نمبر" en="Book Number" required />
                <input
                  type="number"
                  name="book_number"
                  min="1"
                  value={formData.book_number}
                  onChange={handleChange}
                  className="input-field w-full"
                  placeholder="Auto-filled"
                />
                <p className="text-xs text-text-secondary mt-1">Suggested from category sequence</p>
              </div>
              {/* Two-line serial preview (spec order: Book Number → Serial Number → Copy Number) */}
              <div className="col-span-2 p-3 bg-surface-hover rounded-lg border border-border/50 font-mono text-center">
                <div className="text-sm text-text-secondary">{serialLine1 || '—'}</div>
                <div className="text-xs text-text-secondary select-none">───</div>
                <div className="text-lg font-semibold text-primary">
                  {formData.book_number || '—'}
                </div>
                {checkingSerial && (
                  <div className="text-xs text-text-secondary mt-1 animate-pulse">Checking...</div>
                )}
                {serialDup && !checkingSerial && (
                  <div className="text-xs text-red-500 mt-1 flex items-center justify-center gap-1">
                    <AlertCircle className="w-3 h-3" /> Serial already exists
                  </div>
                )}
                {!serialDup && !checkingSerial && serialLine1 && formData.book_number && (
                  <div className="text-xs text-emerald-500 mt-1">Serial available</div>
                )}
              </div>
              <div>
                <FormLabel ur="کاپی نمبر" en="Copy Number" required />
                <input
                  type="number"
                  name="copy_number"
                  min="1"
                  value={formData.copy_number}
                  onChange={handleChange}
                  className="input-field w-full"
                />
                <p className="text-xs text-text-secondary mt-1">Suggested for this title</p>
              </div>
            </div>
          </div>

          {/* 4. Volumes / Structure */}
          <div className="rounded-xl border border-border/50 p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-primary" /> <Bi ur="جلدیں" en="Volumes" />
            </h3>
            {!bookToEdit ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  {(['single', 'multi'] as const).map(v => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setField('volume_structure', v)}
                      className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border text-sm font-medium transition-all ${
                        formData.volume_structure === v
                          ? 'bg-primary/10 text-primary border-primary/30 shadow-sm'
                          : 'bg-surface text-text-secondary border-border hover:border-primary/30 hover:text-text-primary'
                      }`}
                    >
                      {v === 'single' ? <BookIcon className="w-4 h-4" /> : <Layers className="w-4 h-4" />}
                      {v === 'single' ? <Bi ur="واحد کتاب" en="Single Book" /> : <Bi ur="کثیر الجلد" en="Multi-Volume" />}
                    </button>
                  ))}
                </div>
                {formData.volume_structure === 'multi' && (
                  <div>
                    <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="کل جلدیں" en="Total Volumes" /></label>
                    <input
                      type="number"
                      name="total_volumes"
                      min="2"
                      max="500"
                      value={formData.total_volumes}
                      onChange={handleChange}
                      className="input-field w-40"
                    />
                    <p className="text-xs text-text-secondary mt-1">Individual volume records will be created automatically.</p>
                    <div className="grid grid-cols-3 gap-4 mt-3">
                      <div>
                        <FormLabel ur="فی جلد کاپیاں" en="Copies / Volume" />
                        <input type="number" name="copies_per_jild" min="1" value={formData.copies_per_jild} onChange={handleChange} className="input-field w-full" />
                      </div>
                      <div>
                        <FormLabel ur="اچھی" en="Good" />
                        <input type="number" name="good_copies_per_jild" min="0" value={formData.good_copies_per_jild} onChange={handleChange} className="input-field w-full" />
                      </div>
                      <div>
                        <FormLabel ur="خراب" en="Bad" />
                        <input type="number" name="bad_copies_per_jild" min="0" value={formData.bad_copies_per_jild} onChange={handleChange} className="input-field w-full" />
                      </div>
                    </div>
                    <p className="text-xs text-text-secondary mt-2">
                      Copies start on the shelf chosen below. After saving, open the collection and expand each Jild to give every copy its own Almari / Rack / Section.
                    </p>
                  </div>
                )}
                {!bookToEdit && isJild && (
                  <p className="text-xs text-text-secondary">Jild structure is managed under Advanced → Book Type when editing collections.</p>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2 px-3 py-2 bg-primary/5 border border-primary/20 rounded-lg text-sm">
                {isCollection && <Layers className="w-4 h-4 text-primary" />}
                {isJild && <BookOpen className="w-4 h-4 text-primary" />}
                {isKitaab && <FileText className="w-4 h-4 text-primary" />}
                {isSingle && <BookIcon className="w-4 h-4 text-primary" />}
                <span className="font-medium text-text-primary">
                  {BOOK_TYPES.find(t => t.value === formData.book_type)?.label || formData.book_type}
                </span>
                {isCollection && <span className="text-text-secondary ml-auto">{formData.total_volumes} volumes</span>}
              </div>
            )}

            {bookToEdit && isCollection && (
              <div className="mt-3">
                <h4 className="text-sm font-medium text-text-secondary mb-2 flex items-center gap-1.5">
                  <Layers className="w-4 h-4" /> <Bi ur="جلدیں" en="Jilds / Volumes" />
                </h4>
                {loadingVolumes ? (
                  <div className="text-sm text-text-secondary py-2">Loading...</div>
                ) : volumes.length === 0 ? (
                  <div className="text-sm text-text-secondary py-2">No volumes found.</div>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    <p className="text-xs text-text-secondary">
                      Expand a Jild to give each physical copy its own shelf.
                    </p>
                    {volumes.map(v => {
                      const copies = copiesByVolume[v.id] || [];
                      const expanded = !!expandedVolumes[v.id];
                      const available = v.available_copies ?? copies.filter(c => c.status === 'available').length;
                      const total = v.total_copies ?? copies.length;
                      return (
                        <div key={v.id} className="bg-surface-hover rounded-lg border border-border/50 text-sm">
                          <button
                            type="button"
                            onClick={() => setExpandedVolumes(prev => ({ ...prev, [v.id]: !expanded }))}
                            className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-surface/60 transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              <span className="bg-primary/10 text-primary px-2 py-0.5 rounded text-xs font-medium">Jild {v.volume_number}</span>
                              <span className="font-mono text-xs text-text-secondary">{v.accession_number}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-text-secondary tabular-nums">{available} / {total} available</span>
                              {expanded ? <ChevronUp className="w-4 h-4 text-text-secondary" /> : <ChevronDown className="w-4 h-4 text-text-secondary" />}
                            </div>
                          </button>
                          {expanded && (
                            <div className="border-t border-border/40 divide-y divide-border/30">
                              {copies.length === 0 ? (
                                <div className="px-3 py-2 text-xs text-text-secondary">No physical copies found for this Jild.</div>
                              ) : (
                                copies.map(renderCopyEditor)
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {bookToEdit && !isCollection && bookCopies.length > 0 && (
              <div className="mt-3">
                <h4 className="text-sm font-medium text-text-secondary mb-2 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4" /> <Bi ur="طبعی نسخے" en="Physical Copies" />
                </h4>
                <p className="text-xs text-text-secondary mb-2">Each copy can sit on a different shelf.</p>
                <div className="bg-surface-hover rounded-lg border border-border/50 divide-y divide-border/30 max-h-64 overflow-y-auto">
                  {bookCopies.map(renderCopyEditor)}
                </div>
              </div>
            )}

            {bookToEdit && isJild && (
              <div className="mt-3">
                <h4 className="text-sm font-medium text-text-secondary mb-2 flex items-center gap-1.5">
                  <FileText className="w-4 h-4" /> Internal Books / Kitaab
                </h4>
                {loadingChildren ? (
                  <div className="text-sm text-text-secondary py-2">Loading...</div>
                ) : children.length === 0 ? (
                  <div className="text-sm text-text-secondary py-2">No internal books added yet.</div>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {children.map(c => (
                      <div key={c.id} className="flex items-center justify-between bg-surface-hover rounded-lg px-3 py-2 border border-border/50 text-sm">
                        <div className="flex items-center gap-2">
                          {c.section_number ? <span className="bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded text-xs font-medium">#{c.section_number}</span> : null}
                          <span>{c.title}</span>
                        </div>
                        <span className="text-xs text-text-secondary">{c.total_copies > 0 ? `${c.total_copies} copies` : 'Metadata only'}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 5. Research Status + Condition */}
          <div className="rounded-xl border border-border/50 p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4 text-primary" /> <Bi ur="حیثیت و حالت" en="Status & Condition" />
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <FormLabel ur="تحقیقی حیثیت" en="Research Status" />
                <select
                  name="is_verified"
                  value={formData.is_verified ? '1' : '0'}
                  onChange={(e) => setField('is_verified', e.target.value === '1')}
                  className="input-field w-full"
                >
                  {RESEARCH_STATUSES.map(rs => (
                    <option key={rs.value} value={rs.value}>{biLabel(rs)}</option>
                  ))}
                </select>
              </div>
              <div>
                <FormLabel ur="کتاب کی حالت" en="Condition" />
                <select
                  name="condition"
                  value={formData.condition}
                  onChange={handleChange}
                  className="input-field w-full"
                >
                  {BOOK_CONDITIONS.map(c => (
                    <option key={c.value} value={c.value}>{biLabel(c)}</option>
                  ))}
                </select>
              </div>
            </div>
            {formData.is_verified && (
              <div className="mt-3">
                <FormLabel ur="تصدیق کنندہ کا نام" en="Verified By" />
                <input
                  type="text"
                  name="verified_by"
                  value={formData.verified_by}
                  onChange={handleChange}
                  className="input-field w-full"
                  placeholder="Name of the verifier"
                />
              </div>
            )}
            {bookToEdit && (
              <div className="mt-3">
                <FormLabel ur="موجودہ حیثیت" en="Current Status" />
                <select name="status" value={formData.status} onChange={handleChange} className="input-field w-full">
                  {BOOK_STATUSES.map(s => (
                    <option key={s.value} value={s.value}>{biLabel(s)}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* 6. Location */}
          {showLocation && (
            <div className="rounded-xl border border-border/50 p-4">
              <h3 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-primary" /> <Bi ur="لوکشن" en="Location" />
                <span className="ml-auto text-[10px] font-medium text-amber-500 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded">
                  <Bi ur="ضروری" en="Required" />
                </span>
              </h3>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <FormLabel ur="الماری" en="Almari" required />
                  <select
                    name="almari_id"
                    value={formData.almari_id}
                    onChange={(e) => {
                      handleChange(e);
                      setFormData(prev => ({ ...prev, rack_id: '', section_id: '' }));
                    }}
                    className="input-field w-full"
                    required
                  >
                    <option value="">Select Almari...</option>
                    {almaris.map(a => (
                      <option key={a.id} value={a.id}>{a.name} ({a.almari_number})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <FormLabel ur="ریک" en="Rack" required />
                  <select
                    name="rack_id"
                    value={formData.rack_id}
                    onChange={(e) => {
                      handleChange(e);
                      setFormData(prev => ({ ...prev, section_id: '' }));
                    }}
                    className="input-field w-full"
                    disabled={!formData.almari_id}
                    required
                  >
                    <option value="">Select Rack...</option>
                    {racks.map(r => (
                      <option key={r.id} value={r.id}>Rack {r.rack_number}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <FormLabel ur="شعبہ / سیکشن" en="Section" />
                  <select
                    name="section_id"
                    value={formData.section_id}
                    onChange={handleChange}
                    className="input-field w-full"
                    disabled={!formData.rack_id}
                  >
                    <option value="">Select Section...</option>
                    {sections.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.section_number}{s.label ? ` (${s.label})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {isCollection && (
                <p className="text-xs text-text-secondary mt-2">
                  This becomes the default shelf for every volume and copy; each copy can later be moved to a different rack.
                </p>
              )}
              {formData.rack_id && sections.length === 0 && (
                <p className="text-xs text-text-secondary mt-2">No sections defined for this rack yet. You can add them from Almari &amp; Racks.</p>
              )}
            </div>
          )}

          {/* 7. Note */}
          <div className="rounded-xl border border-border/50 p-4">
            <label className="block text-sm font-semibold text-text-primary mb-2">
              <Bi ur="نوٹ" en="Note" />
            </label>
            <textarea
              name="description"
              value={formData.description}
              onChange={handleChange}
              className="input-field w-full h-20 resize-none"
              placeholder="Optional notes about this book..."
            />
          </div>

          {/* 8. Advanced (collapsed) */}
          <div className="rounded-xl border border-border/50">
            <button
              type="button"
              onClick={() => setShowAdvanced(v => !v)}
              className="w-full flex items-center justify-between p-4 text-sm font-semibold text-text-primary hover:bg-surface-hover/50 transition-colors rounded-xl"
            >
              <span className="flex items-center gap-1.5">
                <GitBranch className="w-4 h-4 text-primary" /> <Bi ur="مزید" en="Advanced" />
              </span>
              {showAdvanced ? <ChevronUp className="w-4 h-4 text-text-secondary" /> : <ChevronDown className="w-4 h-4 text-text-secondary" />}
            </button>
            {showAdvanced && (
              <div className="px-4 pb-4 space-y-4 border-t border-border/50 pt-4">
                {/* Pictures */}
                {showBookImage && (
                  <div>
                    <h4 className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5" /> <Bi ur="تصاویر" en="Pictures" />
                    </h4>
                    <div className="grid grid-cols-2 gap-4">
                      <ImagePicker
                        value={formData.cover_image}
                        onChange={(val) => setField('cover_image', val)}
                        label="Cover Photo"
                        description="Upload or paste image of the book cover"
                      />
                      <ImagePicker
                        value={formData.placement_image}
                        onChange={(val) => setField('placement_image', val)}
                        label="Shelf Location Photo"
                        description="Show where this book is placed"
                      />
                    </div>
                  </div>
                )}

                {/* Extra titles */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <FormLabel ur="عنوان (عربی)" en="Title (Arabic)" />
                    <input type="text" name="title_ar" value={formData.title_ar} onChange={handleChange} className="input-field w-full" dir="rtl" />
                  </div>
                  <div>
                    <FormLabel ur="عنوان (اردو)" en="Title (Urdu)" />
                    <input type="text" name="title_ur" value={formData.title_ur} onChange={handleChange} className="input-field w-full font-urdu" dir="rtl" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <FormLabel ur="آئی ایس بی این" en="ISBN" />
                    <input type="text" name="isbn" value={formData.isbn} onChange={handleChange} className="input-field w-full" />
                  </div>
                  <div>
                    <FormLabel ur="زبان" en="Language" />
                    <select name="language" value={formData.language} onChange={handleChange} className="input-field w-full">
                      {LANGUAGES.map(l => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <FormLabel ur="ترجمہ کار" en="Translator" />
                    <input type="text" name="translator" value={formData.translator} onChange={handleChange} className="input-field w-full" />
                  </div>
                  <div>
                    <FormLabel ur="صفحات" en="Pages" />
                    <input type="number" name="pages" min="0" value={formData.pages} onChange={handleChange} className="input-field w-full" />
                  </div>
                </div>

                <div>
                  <FormLabel ur="کلیدی الفاظ" en="Keywords" />
                  <input type="text" name="keywords" value={formData.keywords} onChange={handleChange} className="input-field w-full" placeholder="Comma-separated keywords" />
                </div>

                {/* Copies (single non-collection) */}
                {!isCollection && (
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <FormLabel ur="کل نسخے" en="Total Copies" />
                      <input type="number" name="total_copies" min="1" value={formData.total_copies} onChange={handleChange} className="input-field w-full" />
                    </div>
                    <div>
                      <FormLabel ur="اچھی حالت" en="Good Condition" />
                      <input type="number" name="good_copies" min="0" value={formData.good_copies} onChange={handleChange} className="input-field w-full" />
                    </div>
                    <div>
                      <FormLabel ur="خراب حالت" en="Bad Condition" />
                      <input type="number" name="bad_copies" min="0" value={formData.bad_copies} onChange={handleChange} className="input-field w-full" />
                    </div>
                  </div>
                )}

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.is_borrowable}
                    onChange={(e) => setField('is_borrowable', e.target.checked)}
                    className="w-4 h-4 rounded border-border bg-surface text-primary focus:ring-primary"
                  />
                  <span className="text-sm text-text-primary">
                    <Bi ur="قرضی / ادائیش کے لیے قابل" en="Borrowable (can be issued to members)" />
                  </span>
                </label>

                {/* Hierarchy for jild / kitaab edit or parent selection */}
                {(isJild || isKitaab) && (
                  <div className="space-y-3 border-t border-border/50 pt-3">
                    <h4 className="text-xs font-semibold text-text-secondary uppercase tracking-wider"><Bi ur="سلسلہ" en="Hierarchy" /></h4>
                    {selectedParent ? (
                      <div className="flex items-center justify-between p-3 border border-border rounded-lg bg-surface">
                        <div>
                          <div className="font-medium text-sm">{selectedParent.title}</div>
                          <div className="text-xs text-text-secondary">{selectedParent.accession_number}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => { setSelectedParent(null); setParentSearch(''); }}
                          className="text-red-500 hover:text-red-400 text-xs"
                        >
                          <Bi ur="تبدیل کریں" en="Change" />
                        </button>
                      </div>
                    ) : (
                      <div className="relative">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
                        <input
                          type="text"
                          value={parentSearch}
                          onChange={e => setParentSearch(e.target.value)}
                          className="input-field w-full pl-9 text-sm"
                          placeholder={isJild ? 'Search collection by title...' : 'Search jild by title...'}
                        />
                        {parentResults.length > 0 && (
                          <div className="absolute top-full left-0 right-0 mt-1 bg-surface border border-border rounded-lg shadow-lg max-h-36 overflow-y-auto z-10">
                            {parentResults.map(p => (
                              <div
                                key={p.id}
                                className="p-2.5 hover:bg-surface-hover cursor-pointer border-b border-border last:border-0 text-sm"
                                onClick={() => { setSelectedParent(p); setParentSearch(''); setParentResults([]); }}
                              >
                                <div className="font-medium">{p.title}</div>
                                <div className="text-xs text-text-secondary">{p.accession_number}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    {isJild && (
                      <div>
                        <FormLabel ur="جلد نمبر" en="Volume / Jild Number" />
                        <input type="number" name="volume_number" min="1" max="500" value={formData.volume_number} onChange={handleChange} className="input-field w-40" />
                      </div>
                    )}
                    {isKitaab && (
                      <div>
                        <FormLabel ur="شعبہ نمبر" en="Section Number" />
                        <input type="number" name="section_number" min="1" value={formData.section_number} onChange={handleChange} className="input-field w-40" />
                      </div>
                    )}
                  </div>
                )}

                {/* Book type note for create single */}
                {isSingle && !bookToEdit && formData.volume_structure === 'single' && (
                  <p className="text-sm text-text-secondary">Single book — no hierarchical structure.</p>
                )}
              </div>
            )}
          </div>

          {/* Live serial blocker */}
          {serialDup && (
            <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-500 rounded-lg text-sm font-medium">
              Cannot save: serial {serialLine1}───{formData.book_number} already exists.
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2 sticky bottom-0 bg-surface pt-3 -mx-6 px-6 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors"
            >
              <Bi ur="منسوخ" en="Cancel" />
            </button>
            <button
              type="submit"
              disabled={loading || serialDup || checkingSerial}
              className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Saving...' : bookToEdit ? <Bi ur="تبدیلیاں محفوظ کریں" en="Save Changes" /> : <Bi ur="کتاب شامل کریں" en="Add Book" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
