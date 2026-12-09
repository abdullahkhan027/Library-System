import React, { useEffect, useRef, useState } from 'react';
import { useStudentStore } from '../stores/studentStore';
import { Search, Plus, Users as UsersIcon, Trash2, Trash, ChevronLeft, ChevronRight } from 'lucide-react';
import { STUDENT_STATUSES, biLabel } from '../../shared/constants';
import { formatDbDate } from '../../shared/utils';
import { StudentModal } from '../components/StudentModal';
import { IssueModal } from '../components/IssueModal';
import { ExportButton } from '../components/ExportButton';
import { StudentHistoryPanel } from '../components/StudentHistoryPanel';
import { Bi } from '../components/Bilingual';
import { toast } from '../stores/toastStore';
import { useSettingsStore } from '../stores/settingsStore';

export default function StudentsPage() {
  const {
    students, total, loading, fetchStudents, fetchAllStudents, resetFilters, filters, deleteStudent, error,
    recycleStudents, recycleTotal, fetchRecycleStudents, restoreStudent, purgeStudent
  } = useStudentStore();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [studentToEdit, setStudentToEdit] = useState<any>(null);
  const [searchText, setSearchText] = useState('');
  
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [studentForIssue, setStudentForIssue] = useState<any>(null);
  const [confirmDelete, setConfirmDelete] = useState<any>(null);
  const [historyStudent, setHistoryStudent] = useState<any>(null);
  // Spec req 15: Member Status off → hide the field, column, filter and export
  const statusEnabled = useSettingsStore(s => s.settings.enable_member_status) !== '0';
  const [view, setView] = useState<'directory' | 'recycle'>('directory');
  const [confirmPurge, setConfirmPurge] = useState<any>(null);

  useEffect(() => {
    fetchStudents();
    // Persisted filters are cleared on unmount so the next visit starts clean
    // (the inputs above are local state and would otherwise not match them).
    return () => resetFilters();
  }, []);

  // Debounced search: typing no longer fires one request per keystroke
  const firstSearchRun = useRef(true);
  useEffect(() => {
    if (firstSearchRun.current) {
      firstSearchRun.current = false;
      return;
    }
    const timer = setTimeout(() => {
      fetchStudents({ search: searchText, page: 1 });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const page = filters.page || 1;
  const limit = filters.limit || 20;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const handleDelete = async () => {
    if (!confirmDelete) return;
    const ok = await deleteStudent(confirmDelete.id);
    if (ok) {
      toast.success('Member moved to Recycle Bin', confirmDelete.name);
      setConfirmDelete(null);
    } else {
      toast.error('Delete failed', useStudentStore.getState().error || 'Could not delete student');
    }
  };

  const handleRestore = async (id: number) => {
    const ok = await restoreStudent(id);
    if (ok) toast.success('Member restored');
    else toast.error('Restore failed', useStudentStore.getState().error || '');
  };

  const handlePurge = async () => {
    if (!confirmPurge) return;
    const ok = await purgeStudent(confirmPurge.id);
    if (ok) {
      toast.success('Member permanently deleted', confirmPurge.name);
      setConfirmPurge(null);
    } else {
      toast.error('Purge failed', useStudentStore.getState().error || '');
    }
  };

  return (
    <div className="p-8 h-full flex flex-col">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-primary flex items-center gap-2">
            <UsersIcon className="w-8 h-8" />
            <Bi stack ur="ممبر ڈائریکٹری" en="Members Directory" />
          </h1>
          <p className="text-text-secondary mt-1">
            Manage member profiles and borrowing eligibility ({total} total)
          </p>
        </div>
        <div className="flex gap-2 items-center">
          <div className="view-toggle mr-2">
            <button
              className={view === 'directory' ? 'active' : ''}
              onClick={() => setView('directory')}
              title="Directory"
            >
              <UsersIcon className="w-4 h-4" />
            </button>
            <button
              className={view === 'recycle' ? 'active' : ''}
              onClick={() => { setView('recycle'); fetchRecycleStudents(); }}
              title="Recycle Bin"
            >
              <Trash className="w-4 h-4" />
            </button>
          </div>
            <ExportButton
              data={students}
              fetchAll={fetchAllStudents}
              columns={[
                { key: 'student_id', label: 'Member Number' },
                { key: 'name', label: 'Name' },
                { key: 'father_name', label: 'Father Name' },
                { key: 'course', label: 'Course' },
                { key: 'class_name', label: 'Class' },
                { key: 'phone', label: 'Phone' },
                { key: 'address', label: 'Address' },
                { key: 'note', label: 'Note' },
                ...(statusEnabled ? [{ key: 'status', label: 'Status', render: (s: any) => s.status?.toUpperCase() }] : []),
              ]}
              filename="members-directory"
              title="Members Directory"
            />
            <button
              className="btn-primary flex items-center gap-2"
              onClick={() => {
                setStudentToEdit(null);
                setIsModalOpen(true);
              }}
            >
              <Plus className="w-5 h-5" />
              <Bi ur="نیا ممبر" en="Add New Member" />
            </button>
        </div>
      </div>

      <div className="glass-panel p-4 mb-6 flex gap-4 items-center">
        <div className="relative flex-1">
          <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input 
            type="text" 
            placeholder="Search by name, member number, phone or address..." 
            className="input-field pl-10"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
        </div>
        {statusEnabled && (
        <select 
          className="input-field w-48"
          value={(filters.filters?.status as string) || ''}
          onChange={(e) => fetchStudents({ filters: { ...filters.filters, status: e.target.value }, page: 1 })}
        >
          <option value="">All Statuses</option>
          {STUDENT_STATUSES.map(s => (
            <option key={s.value} value={s.value}>{biLabel(s)}</option>
          ))}
        </select>
        )}
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg border border-red-500/20 bg-red-500/10 text-red-500 text-sm">
          {error}
        </div>
      )}

      {view === 'recycle' ? (
      <div className="glass-panel flex-1 overflow-hidden flex flex-col">
        <div className="p-4 border-b border-border text-sm text-text-secondary">
          Recycle Bin ({recycleTotal} item{recycleTotal === 1 ? '' : 's'}) — restore or permanently delete
        </div>
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-surface/50">
                <th className="p-4 font-medium text-text-secondary"><Bi ur="ممبر نمبر" en="Member Number" /></th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="نام" en="Name" /></th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="حذف کی تاریخ" en="Deleted At" /></th>
                <th className="p-4 font-medium text-text-secondary text-right"><Bi ur="کارروائیاں" en="Actions" /></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={4} className="p-8 text-center text-text-secondary">Loading...</td></tr>
              ) : recycleStudents.length === 0 ? (
                <tr><td colSpan={4} className="p-8 text-center text-text-secondary">Recycle Bin is empty.</td></tr>
              ) : (
                recycleStudents.map(s => (
                  <tr key={s.id} className="border-b border-border hover:bg-surface-hover/50 transition-colors">
                    <td className="p-4 font-mono text-sm">{s.student_id}</td>
                    <td className="p-4">
                      <div className="font-medium text-text-primary">{s.name}</div>
                      <div className="text-sm text-text-secondary">{s.father_name}</div>
                    </td>
                    <td className="p-4 text-text-secondary text-sm">
                      {s.deleted_at ? formatDbDate(s.deleted_at, 'MMM dd, yyyy h:mm a') : '-'}
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => handleRestore(s.id)}
                          className="text-emerald-500 hover:text-emerald-600 px-3 py-1 rounded hover:bg-emerald-500/10 transition-colors text-sm font-medium"
                        >
                          <Bi ur="بحالی" en="Restore" />
                        </button>
                        <button
                          onClick={() => setConfirmPurge(s)}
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
      <div className="glass-panel flex-1 overflow-hidden flex flex-col">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-surface/50">
                <th className="p-4 font-medium text-text-secondary"><Bi ur="ممبر نمبر" en="Member Number" /></th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="نام" en="Name" /></th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="کورس / کلاس" en="Course / Class" /></th>
                <th className="p-4 font-medium text-text-secondary"><Bi ur="فون" en="Phone" /></th>
        <th className="p-4 font-medium text-text-secondary"><Bi ur="پتہ" en="Address" /></th>
        {statusEnabled && <th className="p-4 font-medium text-text-secondary"><Bi ur="حیثیت" en="Status" /></th>}
        <th className="p-4 font-medium text-text-secondary text-right"><Bi ur="کارروائیاں" en="Actions" /></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
            <tr><td colSpan={statusEnabled ? 7 : 6} className="p-8 text-center text-text-secondary">Loading members...</td></tr>
          ) : students.length === 0 ? (
            <tr><td colSpan={statusEnabled ? 7 : 6} className="p-8 text-center text-text-secondary">No members found.</td></tr>
              ) : (
                students.map(student => (
                  <tr key={student.id} className="border-b border-border hover:bg-surface-hover/50 transition-colors cursor-pointer">
                    <td className="p-4 font-mono text-sm">{student.student_id}</td>
                    <td className="p-4">
                      <div className="font-medium text-text-primary">{student.name}</div>
                      <div className="text-sm text-text-secondary">{student.father_name}</div>
                    </td>
                    <td className="p-4 text-text-secondary">
                      <div>{student.course || '-'}</div>
                      <div className="text-sm">{student.class_name || '-'}</div>
                    </td>
                    <td className="p-4 text-text-secondary">{student.phone || '-'}</td>
                    <td className="p-4 text-text-secondary text-sm max-w-[16rem]">
                      <span className="line-clamp-2">{student.address || '-'}</span>
                    </td>
                    {statusEnabled && (
                    <td className="p-4">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium border
                        ${student.status === 'active' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' : 
                          student.status === 'graduated' ? 'bg-blue-500/10 text-blue-500 border-blue-500/20' : 
                          'bg-gray-500/10 text-gray-500 border-gray-500/20'}`}>
                        {biLabel(STUDENT_STATUSES.find(s => s.value === student.status) || { label: student.status })}
                      </span>
                    </td>
                    )}
                    <td className="p-4 text-right">
                      <div className="flex justify-end gap-2">
                        {(!statusEnabled || student.status === 'active') && (
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              setStudentForIssue(student);
                              setIsIssueModalOpen(true);
                            }}
                            className="text-blue-500 hover:text-blue-600 px-3 py-1 rounded hover:bg-blue-500/10 transition-colors text-sm font-medium"
                          >
                            <Bi ur="کتاب ادا کریں" en="Issue Book" />
                          </button>
                        )}
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            setStudentToEdit(student);
                            setIsModalOpen(true);
                          }}
                          className="text-primary hover:text-primary-hover px-3 py-1 rounded hover:bg-primary/10 transition-colors text-sm font-medium"
                        >
                          <Bi ur="ترمیم" en="Edit" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setHistoryStudent(student);
                          }}
                          className="text-emerald-500 hover:text-emerald-600 px-3 py-1 rounded hover:bg-emerald-500/10 transition-colors text-sm font-medium"
                          title="Issued, returned & overdue history"
                        >
                          <Bi ur="تاریخ" en="History" />
                        </button>
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDelete(student);
                          }}
                          className="text-red-500 hover:text-red-400 px-2 py-1 rounded hover:bg-red-500/10 transition-colors text-sm font-medium"
                          title="Move to Recycle Bin"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="p-4 border-t border-border flex items-center justify-between text-sm">
          <span className="text-text-secondary">
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => fetchStudents({ page: page - 1 })}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border hover:bg-surface-hover disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              <Bi ur="پچھلا" en="Previous" />
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => fetchStudents({ page: page + 1 })}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border hover:bg-surface-hover disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <Bi ur="اگلا" en="Next" />
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    )}
      
      <StudentModal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        studentToEdit={studentToEdit}
      />

      <IssueModal
        isOpen={isIssueModalOpen}
        onClose={() => setIsIssueModalOpen(false)}
        preSelectedStudent={studentForIssue}
      />

      {historyStudent && (
        <StudentHistoryPanel
          studentId={historyStudent.id}
          studentName={historyStudent.name}
          onClose={() => setHistoryStudent(null)}
        />
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-surface rounded-xl shadow-2xl w-full max-w-md border border-border p-6">
            <h2 className="text-xl font-bold text-primary mb-2"><Bi ur="ریسائیکل بن میں بھیجیں؟" en="Move to Recycle Bin?" /></h2>
            <p className="text-sm text-text-secondary mb-4">
              <span className="font-medium text-text-primary">{confirmDelete.name}</span> ({confirmDelete.student_id}) will be removed from the directory. You can restore later from the Recycle Bin.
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
              <span className="font-medium text-text-primary">{confirmPurge.name}</span> ({confirmPurge.student_id}) will be permanently deleted. This cannot be undone.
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
