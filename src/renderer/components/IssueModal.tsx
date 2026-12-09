import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { X, Search, BookOpen } from 'lucide-react';
import { useIssueStore } from '../stores/issueStore';
import { api } from '../httpClient';
import { toast } from '../stores/toastStore';
import type { Book, BookCopy, Student } from '../../shared/types';
import { getDefaultDueDate, todayLocalDateString } from '../../shared/utils';
import { BOOK_CONDITIONS, biLabel } from '../../shared/constants';
import { FormLabel, Bi } from './Bilingual';

// Local calendar date (UTC toISOString would shift the date before 5am PKT)
const today = () => todayLocalDateString();

const issueSchema = z.object({
  issue_date: z.string().min(1, 'Issue date is required'),
  expected_return_date: z.string().min(1, 'Return date is required'),
  condition_at_issue: z.string().min(1),
  notes: z.string().optional(),
});

type IssueFormData = z.infer<typeof issueSchema>;

interface IssueModalProps {
  isOpen: boolean;
  onClose: () => void;
  preSelectedStudent?: Student | null;
  preSelectedBook?: Book | null;
}

export function IssueModal({ isOpen, onClose, preSelectedStudent, preSelectedBook }: IssueModalProps) {
  const { issueBook } = useIssueStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [studentSearch, setStudentSearch] = useState('');
  const [bookSearch, setBookSearch] = useState('');

  const [studentsResult, setStudentsResult] = useState<Student[]>([]);
  const [booksResult, setBooksResult] = useState<Book[]>([]);

  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [copies, setCopies] = useState<BookCopy[]>([]);
  const [selectedCopyIds, setSelectedCopyIds] = useState<number[]>([]);

  const isMultiVolume = !!selectedBook && (selectedBook.is_multi_volume === 1 || selectedBook.book_type === 'collection');

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<IssueFormData>({
    resolver: zodResolver(issueSchema),
    defaultValues: {
      issue_date: today(),
      expected_return_date: getDefaultDueDate(),
      condition_at_issue: 'good',
      notes: '',
    },
  });

  // Default condition at issue to whatever the book currently holds
  useEffect(() => {
    if (selectedBook?.condition) {
      setValue('condition_at_issue', selectedBook.condition);
    }
  }, [selectedBook, setValue]);

  useEffect(() => {
    if (isOpen) {
      setSelectedStudent(preSelectedStudent || null);
      setSelectedBook(preSelectedBook || null);
      setStudentSearch('');
      setBookSearch('');
      setStudentsResult([]);
      setBooksResult([]);
      setCopies([]);
      setSelectedCopyIds([]);
      setError(null);
      reset({
        issue_date: today(),
        expected_return_date: getDefaultDueDate(),
        condition_at_issue: preSelectedBook?.condition || 'good',
        notes: '',
      });
    }
  }, [isOpen, preSelectedStudent, preSelectedBook, reset]);

  useEffect(() => {
    setCopies([]);
    setSelectedCopyIds([]);
    if (!selectedBook) return;

    const isCollection = selectedBook.is_multi_volume === 1 || selectedBook.book_type === 'collection';
    const request = isCollection
      ? api.getVolumeCopies(selectedBook.id)
      : api.getBookCopies(selectedBook.id);

    let cancelled = false;
    request.then(res => {
      if (cancelled || !res.success || !res.data) return;
      const available = (res.data as BookCopy[]).filter(c => c.status === 'available');
      setCopies(available);
      // Convenience for a single title with exactly one copy on the shelf
      if (!isCollection && available.length === 1) setSelectedCopyIds([available[0].id]);
    });
    return () => { cancelled = true; };
  }, [selectedBook]);

  useEffect(() => {
    if (studentSearch.length > 2 && !selectedStudent) {
      const delay = setTimeout(async () => {
        const res = await api.getStudents({ search: studentSearch, limit: 10 });
        if (res.success && res.data) setStudentsResult(res.data.items);
      }, 300);
      return () => clearTimeout(delay);
    } else {
      setStudentsResult([]);
    }
  }, [studentSearch, selectedStudent]);

  useEffect(() => {
    if (bookSearch.length > 2 && !selectedBook) {
      const delay = setTimeout(async () => {
        const res = await api.searchBooks(bookSearch);
        if (res.success && res.data) setBooksResult(res.data);
      }, 300);
      return () => clearTimeout(delay);
    } else {
      setBooksResult([]);
    }
  }, [bookSearch, selectedBook]);

  const toggleCopy = (id: number) => {
    setSelectedCopyIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  if (!isOpen) return null;

  const onSubmit = async (data: IssueFormData) => {
    if (!selectedStudent) {
      setError('Please select a member.');
      return;
    }
    if (!selectedBook) {
      setError('Please select a book.');
      return;
    }
    if (selectedStudent.status !== 'active') {
      setError('Cannot issue books to inactive or graduated members.');
      return;
    }
    if (isMultiVolume) {
      if (copies.length === 0) {
        setError('This collection has no available copies to issue.');
        return;
      }
    }
    if (copies.length > 0) {
      if (selectedCopyIds.length === 0) {
        setError('Please select at least one physical copy to issue.');
        return;
      }
    } else if ((selectedBook.available_copies ?? 0) <= 0) {
      setError('This book is currently not available (no copies left).');
      return;
    }

    setLoading(true);
    setError(null);

    const success = await issueBook({
      student_id: selectedStudent.id,
      book_id: selectedBook.id,
      copy_ids: copies.length > 0 ? selectedCopyIds : undefined,
      issue_date: data.issue_date,
      expected_return_date: data.expected_return_date,
      condition_at_issue: data.condition_at_issue,
      notes: data.notes,
    });

    setLoading(false);

    if (success) {
      const label = copies.length > 1
        ? `${selectedBook.title} (${selectedCopyIds.length} cop${selectedCopyIds.length > 1 ? 'ies' : 'y'})`
        : selectedBook.title;
      toast.success('Issued successfully', `${label} → ${selectedStudent.name}`);
      onClose();
    } else {
      setError(useIssueStore.getState().error || 'Failed to issue the book. Please try again.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="bg-surface rounded-xl shadow-2xl w-full max-w-lg border border-border overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center p-6 border-b border-border bg-surface-hover/30 shrink-0">
          <h2 className="text-xl font-bold text-primary"><Bi ur="کتاب ادا کریں" en="Issue Book" /></h2>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-surface transition-colors text-text-secondary hover:text-text-primary">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="p-6 overflow-y-auto">
          {error && (
            <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div className="space-y-6">
            {/* Student Selection */}
            <div>
              <FormLabel ur="ممبر منتخب کریں" en="Select Member" />
              {selectedStudent ? (
                <div className="flex items-center justify-between p-3 border border-border rounded-lg bg-surface">
                  <div>
                    <div className="font-medium">{selectedStudent.name}</div>
                    <div className="text-xs text-text-secondary">{selectedStudent.student_id} • {selectedStudent.course}</div>
                  </div>
                  {!preSelectedStudent && (
                    <button type="button" onClick={() => { setSelectedStudent(null); setStudentSearch(''); }} className="text-danger hover:text-red-400 text-sm"><Bi ur="تبدیلی" en="Change" /></button>
                  )}
                </div>
              ) : (
                <div className="relative">
                  <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
                  <input type="text" value={studentSearch} onChange={e => setStudentSearch(e.target.value)} className="input-field w-full pl-10" placeholder="Search member by name or number..." />
                  {studentsResult.length > 0 && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-surface border border-border rounded-lg shadow-lg max-h-48 overflow-y-auto z-10">
                      {studentsResult.map(s => (
                        <div key={s.id} className="p-3 hover:bg-surface-hover cursor-pointer border-b border-border last:border-0" onClick={() => setSelectedStudent(s)}>
                          <div className="font-medium">{s.name}</div>
                          <div className="text-xs text-text-secondary">{s.student_id} {s.status !== 'active' ? `(${s.status})` : ''}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Book Selection */}
            <div>
              <FormLabel ur="کتاب منتخب کریں" en="Select Book" />
              {selectedBook ? (
                <div className="flex items-center justify-between p-3 border border-border rounded-lg bg-surface">
                  <div>
                    <div className="font-medium">{selectedBook.title}</div>
                    <div className="text-xs text-text-secondary">{selectedBook.accession_number} • {selectedBook.author || 'Unknown'} • {selectedBook.available_copies ?? 1} / {selectedBook.total_copies ?? 1} avail</div>
                  </div>
                  {!preSelectedBook && (
                    <button type="button" onClick={() => { setSelectedBook(null); setBookSearch(''); }} className="text-danger hover:text-red-400 text-sm"><Bi ur="تبدیلی" en="Change" /></button>
                  )}
                </div>
              ) : (
                <div className="relative">
                  <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
                  <input type="text" value={bookSearch} onChange={e => setBookSearch(e.target.value)} className="input-field w-full pl-10" placeholder="Search book by title or accession #..." />
                  {booksResult.length > 0 && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-surface border border-border rounded-lg shadow-lg max-h-48 overflow-y-auto z-10">
                      {booksResult.map(b => (
                        <div key={b.id} className="p-3 hover:bg-surface-hover cursor-pointer border-b border-border last:border-0" onClick={() => setSelectedBook(b)}>
                          <div className="font-medium">{b.title}</div>
                          <div className="text-xs text-text-secondary">{b.accession_number} {(b.available_copies ?? 0) > 0 ? `(${b.available_copies ?? 1} avail)` : '(No copies available)'}</div>
                          {b.ancestor_titles && <div className="text-xs text-text-secondary/60 mt-0.5">{b.ancestor_titles}</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Physical copy selection — each copy has its own shelf location */}
            {(copies.length > 0 || isMultiVolume) && (
              <div>
                <FormLabel ur="نسخے منتخب کریں" en="Select Copies" required />
                <div className="border border-border rounded-lg divide-y divide-border max-h-56 overflow-y-auto">
                  {copies.length === 0 ? (
                    <div className="p-3 text-sm text-text-secondary">No available copies found.</div>
                  ) : (
                    copies.map(c => (
                      <label
                        key={c.id}
                        className="flex items-center gap-3 p-3 cursor-pointer hover:bg-surface-hover/50 transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={selectedCopyIds.includes(c.id)}
                          onChange={() => toggleCopy(c.id)}
                          className="w-4 h-4 accent-primary"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-sm truncate">
                            {c.volume_number != null ? `Jild ${c.volume_number}` : (c.book_title || selectedBook?.title || 'Book')}
                            <span className="ml-2 text-text-secondary font-normal">Copy {c.copy_number}</span>
                          </div>
                          <div className="text-xs text-text-secondary">
                            {c.book_accession || c.volume_number != null ? `${c.book_accession || ''} ` : ''}
                            {c.almari_name ? `• ${c.almari_name}` : ''}
                            {c.rack_number ? ` • Rack ${c.rack_number}` : ' • No rack assigned'}
                            {c.section_label ? ` • Sec ${c.section_label}` : ''}
                          </div>
                        </div>
                        <BookOpen className="w-4 h-4 text-text-secondary shrink-0" />
                      </label>
                    ))
                  )}
                </div>
                {copies.length > 0 && (
                  <p className="text-xs text-text-secondary mt-1">
                    {selectedCopyIds.length} of {copies.length} selected
                  </p>
                )}
              </div>
            )}

            {/* Dates + condition at issue */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <FormLabel ur="ادائیش کی تاریخ" en="Issue Date" required />
                <input type="date" {...register('issue_date')} className={`input-field w-full ${errors.issue_date ? 'border-red-500' : ''}`} />
                {errors.issue_date && <p className="text-xs text-red-500 mt-1">{errors.issue_date.message}</p>}
              </div>
              <div>
                <FormLabel ur="واپسی کی مقررہ تاریخ" en="Expected Return Date" required />
                <input type="date" {...register('expected_return_date')} className={`input-field w-full ${errors.expected_return_date ? 'border-red-500' : ''}`} />
                {errors.expected_return_date && <p className="text-xs text-red-500 mt-1">{errors.expected_return_date.message}</p>}
              </div>
            </div>

            <div>
              <FormLabel ur="ادائیش کے وقت کتاب کی حالت" en="Condition at Issue" />
              <select {...register('condition_at_issue')} className="input-field w-full">
                {BOOK_CONDITIONS.map(c => (
                  <option key={c.value} value={c.value}>{biLabel(c)}</option>
                ))}
              </select>
            </div>

            {/* Notes */}
            <div>
              <FormLabel ur="نوٹ (اختیاری)" en="Notes (Optional)" />
              <textarea {...register('notes')} className="input-field w-full h-20 resize-none" placeholder="Any special instructions or condition notes..." />
            </div>
          </div>

          <div className="mt-8 flex justify-end gap-3 shrink-0 pt-4 border-t border-border">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors">
              <Bi ur="منسوخ" en="Cancel" />
            </button>
            <button type="submit" disabled={loading || !selectedStudent || !selectedBook} className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed">
              {loading ? 'Issuing...' : <Bi ur="کتاب ادا کریں" en="Issue Book" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
