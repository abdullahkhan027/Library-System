import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useIssueStore } from '../stores/issueStore';
import { Search, BookOpen, RotateCcw, AlertCircle, X, BookMarked, Filter, RefreshCw, MapPin } from 'lucide-react';
import { toast } from '../stores/toastStore';
import { IssueModal } from '../components/IssueModal';
import { StudentHistoryPanel } from '../components/StudentHistoryPanel';
import { api } from '../httpClient';
import { BOOK_CONDITIONS, biLabel } from '../../shared/constants';
import { Bi, FormLabel } from '../components/Bilingual';
import { daysBetweenDates, formatDbDate, todayLocalDateString } from '../../shared/utils';
import type { IssueItem } from '../../shared/types';

// ─────────────────────────────────────────────────────────
// Helper: days overdue (local calendar days, matches the server)
// ─────────────────────────────────────────────────────────
function calcDaysOverdue(expectedDate: string) {
  const diff = daysBetweenDates(String(expectedDate).slice(0, 10), todayLocalDateString());
  return diff > 0 ? diff : 0;
}

// ─────────────────────────────────────────────────────────
// Return Modal
// ─────────────────────────────────────────────────────────
function ReturnModal({ issue, onClose }: { issue: any; onClose: () => void }) {
  const { returnBook } = useIssueStore();
  const [condition, setCondition] = useState('good');
  const [damageNotes, setDamageNotes] = useState('');
  const [lostNotes, setLostNotes] = useState('');
  const [isLost, setIsLost] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<IssueItem[]>([]);
  const [selectedItemIds, setSelectedItemIds] = useState<number[]>([]);
  const [itemsLoading, setItemsLoading] = useState(true);

  const daysOverdue = calcDaysOverdue(issue.expected_return_date);
  const estimatedFine = daysOverdue * (issue.fine_per_day || 10);
  const multiItem = items.length > 1;

  useEffect(() => {
    api.getIssueItems(issue.id).then(res => {
      if (res.success && res.data) {
        const open = (res.data as IssueItem[]).filter(it => it.status === 'issued');
        setItems(open);
        setSelectedItemIds(open.map(it => it.id));
      }
      setItemsLoading(false);
    });
  }, [issue.id]);

  const toggleItem = (id: number) => {
    setSelectedItemIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (multiItem && selectedItemIds.length === 0) {
      setError('Select at least one item to return.');
      return;
    }
    setLoading(true);
    setError(null);
    const success = await returnBook({
      issue_id: issue.id,
      item_ids: multiItem ? selectedItemIds : undefined,
      condition_on_return: isLost ? 'bad' : condition,
      damage_notes: damageNotes,
      lost_notes: lostNotes,
      is_lost: isLost,
    });
    setLoading(false);
    if (success) {
      const n = multiItem ? selectedItemIds.length : 1;
      toast.success(
        n > 1 ? `${n} items returned` : 'Book returned',
        `${issue.book_title} → ${issue.student_name}`
      );
      onClose();
    }
    else setError(useIssueStore.getState().error || 'Failed to process return. Please try again.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="bg-surface rounded-xl shadow-2xl w-full max-w-md border border-border overflow-hidden">
        <div className="p-6 border-b border-border bg-surface-hover/30">
          <h2 className="text-xl font-bold text-primary"><Bi ur="کتاب واپسی" en="Return Book" /></h2>
          <p className="text-sm text-text-secondary mt-1">
            <span className="font-medium text-text-primary">{issue.book_title}</span> —{' '}
            borrowed by <span className="font-medium text-text-primary">{issue.student_name}</span>
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto max-h-[70vh]">
          {error && <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg text-sm">{error}</div>}

          {daysOverdue > 0 && (
            <div className="p-3 bg-orange-500/10 border border-orange-500/20 text-orange-400 rounded-lg text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                <strong>{daysOverdue} days</strong> overdue. Estimated fine: <strong>Rs. {estimatedFine}</strong>
              </span>
            </div>
          )}

          {/* Single-item return: show the borrowed volume's shelf location for reshelving (spec req 13) */}
          {!multiItem && !itemsLoading && items.length === 1 && (items[0].almari_name || items[0].rack_number) && (
            <div className="p-3 bg-surface-hover rounded-lg border border-border/50 flex items-start gap-2">
              <MapPin className="w-4 h-4 text-primary mt-0.5 shrink-0" />
              <div className="text-sm">
                <div className="text-xs text-text-secondary">
                  <Bi ur="اصل مقام — واپسی پر یہیں رکھیں" en="Original location — reshelve here" />
                </div>
                <div className="font-medium text-text-primary">
                  {items[0].copy_label ? `${items[0].copy_label} • ` : ''}
                  {[items[0].almari_name, items[0].rack_number ? `R${items[0].rack_number}` : '', items[0].section_label ? `S${items[0].section_label}` : ''].filter(Boolean).join(' / ')}
                </div>
              </div>
            </div>
          )}

          {/* Multi-item partial return */}
          {multiItem && (
            <div>
              <FormLabel ur="واپسی کے اشیاء" en="Items to Return" required />
              <div className="border border-border rounded-lg divide-y divide-border max-h-40 overflow-y-auto">
                {itemsLoading ? (
                  <div className="p-3 text-sm text-text-secondary animate-pulse">Loading items...</div>
                ) : items.length === 0 ? (
                  <div className="p-3 text-sm text-text-secondary">No open items.</div>
                ) : (
                  items.map(it => (
                    <label key={it.id} className="flex items-center gap-3 p-3 cursor-pointer hover:bg-surface-hover/50">
                      <input
                        type="checkbox"
                        checked={selectedItemIds.includes(it.id)}
                        onChange={() => toggleItem(it.id)}
                        className="w-4 h-4 accent-emerald-500"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate">
                          {it.volume_label ? `${it.volume_label} — ` : ''}{it.book_title}
                          {it.copy_label ? <span className="text-text-secondary font-normal"> ({it.copy_label})</span> : null}
                        </div>
                        <div className="text-xs text-text-secondary">
                          {it.book_accession}
                          {it.almari_name || it.rack_number ? (
                            <span className="text-text-secondary/70">
                              {' • '}{[it.almari_name, it.rack_number ? `R${it.rack_number}` : '', it.section_label ? `S${it.section_label}` : ''].filter(Boolean).join(' / ')}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </label>
                  ))
                )}
              </div>
              <p className="text-xs text-text-secondary mt-1">{selectedItemIds.length} of {items.length} selected</p>
            </div>
          )}

          <div>
            <FormLabel ur="واپسی کے وقت کتاب کی حالت" en="Book Condition on Return" />
            <select
              value={condition}
              onChange={e => setCondition(e.target.value)}
              disabled={isLost}
              className="input-field w-full"
            >
              {BOOK_CONDITIONS.map(c => (
                <option key={c.value} value={c.value}>{biLabel(c)}</option>
              ))}
            </select>
          </div>

          {condition === 'bad' && !isLost && (
            <div>
              <FormLabel ur="نقصان کی تفصیل" en="Damage Notes" />
              <textarea
                value={damageNotes}
                onChange={e => setDamageNotes(e.target.value)}
                className="input-field w-full h-20 resize-none"
                placeholder="Describe the damage..."
              />
            </div>
          )}

          <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-surface">
            <input
              id="is-lost"
              type="checkbox"
              checked={isLost}
              onChange={e => setIsLost(e.target.checked)}
              className="w-4 h-4 accent-red-500"
            />
            <label htmlFor="is-lost" className="text-sm font-medium cursor-pointer text-red-400">
              <Bi ur="گم شدہ نشان لگائیں (جرمانہ لگے گا)" en="Mark as Lost (will apply a fine)" />
            </label>
          </div>

          {isLost && (
            <div>
              <FormLabel ur="گم شدہ کتاب کی تفصیل" en="Lost Book Notes" />
              <textarea
                value={lostNotes}
                onChange={e => setLostNotes(e.target.value)}
                className="input-field w-full h-20 resize-none"
                placeholder="Details about the lost book..."
              />
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-text-secondary hover:bg-surface-hover transition-colors font-medium">
              <Bi ur="منسوخ" en="Cancel" />
            </button>
            <button
              type="submit"
              disabled={loading || (multiItem && selectedItemIds.length === 0)}
              className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Processing...' : <Bi ur="واپسی مکمل کریں" en="Confirm Return" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Main Issues Page
// ─────────────────────────────────────────────────────────
export default function IssuesPage() {
  const { issues, total, loading, fetchIssues, filters, renewIssue } = useIssueStore();
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [returnIssue, setReturnIssue] = useState<any>(null);
  const [summaryStudent, setSummaryStudent] = useState<any>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [renewingId, setRenewingId] = useState<number | null>(null);

  const handleRenew = async (issue: any) => {
    if (renewingId !== null) return;
    setRenewingId(issue.id);
    const ok = await renewIssue({ issue_id: issue.id });
    setRenewingId(null);
    if (ok) toast.success('Issue renewed', `${issue.book_title} — new due date extended`);
    else toast.error('Renew failed', useIssueStore.getState().error || 'Could not renew this issue');
  };

  useEffect(() => {
    fetchIssues({ page: 1, limit: 50 });
  }, []);

  const handleSearch = (val: string) => {
    setSearchTerm(val);
    fetchIssues({ search: val, page: 1 });
  };

  const handleStatusFilter = (val: string) => {
    setStatusFilter(val);
    fetchIssues({ filters: val ? { status: val } : {}, page: 1 });
  };

  const statusBadge = (status: string) => {
    const map: Record<string, string> = {
      issued: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
      overdue: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
      returned: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
      lost: 'bg-red-500/10 text-red-400 border-red-500/20',
    };
    return map[status] || 'bg-gray-500/10 text-gray-400 border-gray-500/20';
  };

  const statusLabel = (status: string) => ({
    issued: 'Issued',
    overdue: 'Overdue',
    returned: 'Returned',
    lost: 'Lost',
  } as Record<string, string>)[status] || status.toUpperCase();

  return (
    <div className="p-8 h-full flex flex-col">
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-primary flex items-center gap-2">
            <BookOpen className="w-8 h-8" />
            <Bi stack ur="ادائیش" en="Circulation" />
          </h1>
          <p className="text-text-secondary mt-1">
            Track issued books and borrowing history ({total} records)
          </p>
        </div>
        <button
          className="btn-primary flex items-center gap-2"
          onClick={() => setIsIssueModalOpen(true)}
        >
          <BookOpen className="w-5 h-5" />
          <Bi ur="نئی کتاب ادا کریں" en="Issue New Book" />
        </button>
      </div>

      {/* Filters */}
      <div className="glass-panel p-4 mb-2 flex gap-4 items-center">
        <div className="relative flex-1">
          <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input
            type="text"
            placeholder="Search by member name, book title, or issue ID..."
            className="input-field pl-10 w-full"
            value={searchTerm}
            onChange={e => handleSearch(e.target.value)}
          />
        </div>
        <select
          className="input-field w-44"
          value={statusFilter}
          onChange={e => handleStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          <option value="issued">Issued</option>
          <option value="overdue">Overdue</option>
          <option value="returned">Returned</option>
          <option value="lost">Lost</option>
        </select>
      </div>

      {/* Active filter pills */}
      <AnimatePresence>
        {(statusFilter || searchTerm) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-3 flex flex-wrap items-center gap-2 px-1"
          >
            <span className="text-xs text-text-secondary font-medium mr-1">Filters:</span>
            {statusFilter && (
              <motion.span
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="filter-pill"
              >
                <BookMarked className="w-3 h-3" />
                Status: {statusLabel(statusFilter)}
                <button onClick={() => handleStatusFilter('')} className="ml-0.5 hover:text-white transition-colors">
                  <X className="w-3 h-3" />
                </button>
              </motion.span>
            )}
            {searchTerm && (
              <motion.span
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="filter-pill"
              >
                <Search className="w-3 h-3" />
                Search: "{searchTerm}"
                <button onClick={() => handleSearch('')} className="ml-0.5 hover:text-white transition-colors">
                  <X className="w-3 h-3" />
                </button>
              </motion.span>
            )}
            <button
              onClick={() => { handleSearch(''); handleStatusFilter(''); }}
              className="text-xs text-text-secondary hover:text-primary transition-colors font-medium ml-1 underline underline-offset-2"
            >
              <Bi ur="سب صاف کریں" en="Clear All" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Table */}
      <div className="glass-panel flex-1 overflow-hidden flex flex-col">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-surface/50">
                <th className="p-4 font-medium text-text-secondary"><Bi ur="ایشو نمبر" en="Issue ID" /></th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="کتاب" en="Book" /></th>
                <th className="p-4 font-medium text-text-secondary">
                  <button className="flex items-center gap-1 hover:text-text-primary transition-colors" onClick={() => setSummaryStudent(null)}>
                    <Bi ur="ممبر" en="Member" />
                  </button>
                </th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="ادائیش کی تاریخ" en="Issue Date" /></th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="آخری تاریخ" en="Due Date" /></th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="حیثیت" en="Status" /></th>
                <th className="p-4 font-medium text-text-secondary text-right"><Bi ur="کارروائیاں" en="Actions" /></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={`skel-${i}`} className="border-b border-border">
                    {Array.from({ length: 7 }).map((__, j) => (
                      <td key={j} className="p-4"><div className="skeleton h-5" style={{ width: j === 1 ? '60%' : '50%' }} /></td>
                    ))}
                  </tr>
                ))
              ) : issues.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <BookOpen className="w-12 h-12 text-text-secondary/30" />
                      <p className="text-text-secondary text-lg font-medium">No records found</p>
                      <p className="text-text-secondary/60 text-sm max-w-md">
                        {searchTerm || statusFilter ?
                          'No circulation records match your search. Try different keywords or filters.' :
                          'No books have been issued yet. Start by issuing a book to a member.'}
                      </p>
                      {!searchTerm && !statusFilter && (
                        <button
                          onClick={() => setIsIssueModalOpen(true)}
                          className="btn-primary flex items-center gap-2 mt-2"
                        >
                          <BookOpen className="w-4 h-4" />
                          <Bi ur="پہلی کتاب ادا کریں" en="Issue First Book" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                issues.map(issue => {
                  const daysOverdue = (issue.status === 'issued' || issue.status === 'overdue')
                    ? calcDaysOverdue(issue.expected_return_date)
                    : 0;

                  return (
                    <tr key={issue.id} className="border-b border-border hover:bg-surface-hover/50 transition-colors">
                      <td className="p-4 font-mono text-xs text-text-secondary">{issue.issue_id}</td>
                      <td className="p-4">
                        <div className="font-medium text-text-primary max-w-xs truncate">{issue.book_title}</div>
                        <div className="text-xs text-text-secondary">{issue.book_accession}</div>
                      </td>
                      <td className="p-4">
                        <button
                          onClick={() => setSummaryStudent({ id: issue.student_id, name: issue.student_name })}
                          className="text-left hover:text-primary transition-colors group"
                        >
                          <div className="font-medium group-hover:underline">{issue.student_name}</div>
                          <div className="text-xs text-text-secondary">{issue.student_sid}</div>
                        </button>
                      </td>
                      <td className="p-4 text-sm text-text-secondary whitespace-nowrap">
                        {formatDbDate(issue.issue_date)}
                      </td>
                      <td className="p-4 text-sm whitespace-nowrap">
                        <div className={daysOverdue > 0 ? 'text-orange-400 font-medium' : 'text-text-secondary'}>
                          {formatDbDate(issue.expected_return_date)}
                        </div>
                        {daysOverdue > 0 && (
                          <div className="text-xs text-orange-400">{daysOverdue}d overdue</div>
                        )}
                      </td>
                      <td className="p-4">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium border ${statusBadge(issue.status)}`}>
                          {statusLabel(issue.status)}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        {(issue.status === 'issued' || issue.status === 'overdue') && (
                          <div className="flex justify-end gap-1">
                            <button
                              onClick={() => handleRenew(issue)}
                              disabled={renewingId === issue.id}
                              className="flex items-center gap-1 text-blue-500 hover:text-blue-400 px-2 py-1 rounded hover:bg-blue-500/10 transition-colors text-sm font-medium disabled:opacity-50"
                              title="Renew issue (extends due date)"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${renewingId === issue.id ? 'animate-spin' : ''}`} />
                              <Bi ur="تمدید" en="Renew" />
                            </button>
                            <button
                              onClick={() => setReturnIssue(issue)}
                              className="flex items-center gap-1 text-emerald-500 hover:text-emerald-400 px-2 py-1 rounded hover:bg-emerald-500/10 transition-colors text-sm font-medium"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <Bi ur="واپسی" en="Return" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modals */}
      <IssueModal isOpen={isIssueModalOpen} onClose={() => setIsIssueModalOpen(false)} />

      {returnIssue && (
        <ReturnModal
          issue={returnIssue}
          onClose={() => setReturnIssue(null)}
        />
      )}

      {summaryStudent && (
        <StudentHistoryPanel
          studentId={summaryStudent.id}
          studentName={summaryStudent.name}
          onClose={() => setSummaryStudent(null)}
        />
      )}
    </div>
  );
}
