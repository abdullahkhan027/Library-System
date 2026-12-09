import React, { useEffect, useState } from 'react';
import { api } from '../httpClient';
import { Bi } from './Bilingual';
import { daysBetweenDates, formatDbDate, todayLocalDateString } from '../../shared/utils';

// ─────────────────────────────────────────────────────────
// Member history panel (spec req 12): issued, returned and overdue
// history for one member. Shared by the Circulation page and the
// Members directory.
// ─────────────────────────────────────────────────────────

function calcDaysOverdue(expectedDate: string): number {
  const diff = daysBetweenDates(String(expectedDate).slice(0, 10), todayLocalDateString());
  return diff > 0 ? diff : 0;
}

export function StudentHistoryPanel({ studentId, studentName, onClose }: { studentId: number; studentName: string; onClose: () => void }) {
  const [issues, setIssues] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getIssues({ filters: { student_id: studentId }, limit: 100 }).then(res => {
      if (res.success && res.data) setIssues((res.data as any).items);
      setLoading(false);
    });
  }, [studentId]);

  const issued = issues.filter(i => i.status === 'issued' || i.status === 'overdue');
  const history = issues.filter(i => i.status === 'returned' || i.status === 'lost');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-surface h-full w-full max-w-md border-l border-border flex flex-col shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-6 border-b border-border bg-surface-hover/30">
          <h2 className="text-xl font-bold text-primary">{studentName}</h2>
          <p className="text-sm text-text-secondary mt-1">Book Borrowing History</p>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <p className="text-text-secondary text-sm animate-pulse">Loading...</p>
          ) : (
            <>
              {/* Currently Issued */}
              <div>
                <h3 className="text-sm font-semibold uppercase tracking-wider text-blue-400 mb-3">
                  <Bi ur="فی الحال ادا شدہ" en="Currently Issued" /> ({issued.length})
                </h3>
                {issued.length === 0 ? (
                  <p className="text-text-secondary text-sm">No books currently issued.</p>
                ) : (
                  <div className="space-y-2">
                    {issued.map(i => (
                      <div key={i.id} className="p-3 rounded-lg border border-border bg-surface-hover/30">
                        <div className="font-medium text-sm">{i.book_title}</div>
                        <div className="text-xs text-text-secondary mt-1">
                          Issued: {formatDbDate(i.issue_date)}
                          {' • '}Due: <span className={calcDaysOverdue(i.expected_return_date) > 0 ? 'text-orange-400 font-medium' : ''}>
                            {formatDbDate(i.expected_return_date)}
                          </span>
                          {calcDaysOverdue(i.expected_return_date) > 0 && (
                            <span className="ml-1 text-orange-400 font-medium">
                              ({calcDaysOverdue(i.expected_return_date)}d overdue)
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Past History */}
              {history.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-emerald-400 mb-3">
                    <Bi ur="پچھلا ریکارڈ" en="Past History" /> ({history.length})
                  </h3>
                  <div className="space-y-2">
                    {history.map(i => (
                      <div key={i.id} className="p-3 rounded-lg border border-border bg-surface-hover/20">
                        <div className="font-medium text-sm text-text-secondary">{i.book_title}</div>
                        <div className="text-xs text-text-secondary mt-1">
                          {i.status === 'lost' ? '❌ Lost' : '✓ Returned'} • {formatDbDate(i.issue_date)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
        <div className="p-4 border-t border-border">
          <button onClick={onClose} className="w-full px-4 py-2 rounded-lg text-text-secondary hover:bg-surface-hover transition-colors font-medium text-sm">
            <Bi ur="بند کریں" en="Close" />
          </button>
        </div>
      </div>
    </div>
  );
}
