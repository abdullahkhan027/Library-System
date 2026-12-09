// ===========================
// Library Management Modal
// ===========================
// Admin-only dialog: list libraries, create a new one (optionally cloning
// the settings + physical structure of an existing library), rename and
// soft-delete. Deleting always creates an automatic backup first.
import React, { useEffect, useState } from 'react';
import { X, Plus, Pencil, Trash2, Check, AlertTriangle } from 'lucide-react';
import { Bi } from './Bilingual';
import { toast } from '../stores/toastStore';
import { useLibraryStore } from '../stores/libraryStore';

interface LibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function LibraryModal({ isOpen, onClose }: LibraryModalProps) {
  const { libraries, activeId, createLibrary, renameLibrary, deleteLibrary } = useLibraryStore();
  const [name, setName] = useState('');
  const [copyFrom, setCopyFrom] = useState<string>(activeId ? String(activeId) : '');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Clear stale errors each time the dialog opens
  useEffect(() => {
    if (isOpen) {
      setLocalError(null);
      setConfirmDeleteId(null);
      setRenamingId(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCreate = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    setLocalError(null);
    const ok = await createLibrary(name.trim(), copyFrom ? Number(copyFrom) : null);
    setBusy(false);
    if (!ok) {
      setLocalError(useLibraryStore.getState().error || 'Failed to create library');
    }
    // On success the app reloads and switches to the new library.
  };

  const startRename = (id: number, current: string) => {
    setRenamingId(id);
    setRenameValue(current);
    setConfirmDeleteId(null);
  };

  const handleRename = async () => {
    if (renamingId === null || !renameValue.trim()) return;
    setBusy(true);
    const ok = await renameLibrary(renamingId, renameValue.trim());
    setBusy(false);
    if (ok) {
      toast.success('Library renamed', renameValue.trim());
      setRenamingId(null);
    } else {
      setLocalError(useLibraryStore.getState().error || 'Failed to rename library');
    }
  };

  const handleDelete = async (id: number) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setBusy(true);
    const ok = await deleteLibrary(id);
    setBusy(false);
    setConfirmDeleteId(null);
    if (ok) {
      toast.success('Library deleted', 'An automatic backup was created before deletion.');
    } else {
      setLocalError(useLibraryStore.getState().error || 'Failed to delete library');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-surface rounded-xl shadow-2xl w-full max-w-2xl border border-border overflow-hidden max-h-[90vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="text-lg font-bold text-text-primary">
            <Bi ur="کتب خانے کا انتظام" en="Manage Libraries" />
          </h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface-hover text-text-secondary hover:text-text-primary transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {localError && (
            <div className="p-3 rounded-lg border border-red-500/20 bg-red-500/10 text-red-500 text-sm">
              {localError}
            </div>
          )}

          {/* Existing libraries */}
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-text-secondary mb-3">
              <Bi ur="موجودہ کتب خانے" en="Libraries" /> ({libraries.length})
            </h3>
            <div className="space-y-2">
              {libraries.map(lib => (
                <div key={lib.id} className="flex items-center gap-3 p-3 rounded-lg border border-border bg-surface-hover/30">
                  {lib.id === activeId && <Check className="w-4 h-4 text-primary shrink-0" />}
                  <div className="flex-1 min-w-0">
                    {renamingId === lib.id ? (
                      <input
                        type="text"
                        autoFocus
                        className="input-field w-full"
                        value={renameValue}
                        onChange={e => setRenameValue(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') handleRename(); if (e.key === 'Escape') setRenamingId(null); }}
                      />
                    ) : (
                      <span className="font-medium text-text-primary truncate block">{lib.name}</span>
                    )}
                  </div>
                  {renamingId === lib.id ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button onClick={handleRename} disabled={busy} className="text-xs px-2 py-1 rounded bg-primary/10 text-primary hover:bg-primary/20 disabled:opacity-50">
                        <Bi ur="محفوظ" en="Save" />
                      </button>
                      <button onClick={() => setRenamingId(null)} className="text-xs px-2 py-1 rounded text-text-secondary hover:bg-surface-hover">
                        <Bi ur="منسوخ" en="Cancel" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => startRename(lib.id, lib.name)} title="Rename"
                        className="p-1.5 rounded-lg text-text-secondary hover:text-primary hover:bg-surface-hover transition-colors">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(lib.id)}
                        disabled={busy || libraries.length <= 1}
                        title={libraries.length <= 1 ? 'The only library cannot be deleted' : 'Delete (auto-backup first)'}
                        className={`p-1.5 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${
                          confirmDeleteId === lib.id
                            ? 'bg-red-500/20 text-red-400'
                            : 'text-text-secondary hover:text-red-500 hover:bg-red-500/10'
                        }`}
                      >
                        {confirmDeleteId === lib.id ? <AlertTriangle className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {confirmDeleteId !== null && (
              <p className="text-xs text-red-400 mt-2">
                <Bi ur="دوبارہ دبائیں تو تصدیق ہوگی — ایک بیک اپ خودکار طور پر بن جائے گا" en="Press delete again to confirm — an automatic backup will be created first." />
              </p>
            )}
          </div>

          {/* Create */}
          <div className="rounded-xl border border-border p-4 space-y-3">
            <h3 className="text-sm font-semibold text-text-primary">
              <Bi ur="نیا کتب خانہ بنائیں" en="Create New Library" />
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-text-secondary mb-1"><Bi ur="نام" en="Name" /></label>
                <input
                  type="text"
                  className="input-field w-full"
                  placeholder={libraries.some(l => l.name.includes('Teachers')) ? 'e.g. Research Library' : 'e.g. Teachers Library'}
                  value={name}
                  onChange={e => setName(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleCreate(); }}
                />
              </div>
              <div>
                <label className="block text-xs text-text-secondary mb-1"><Bi ur="ساخت نقل کریں" en="Copy structure from" /></label>
                <select className="input-field w-full" value={copyFrom} onChange={e => setCopyFrom(e.target.value)}>
                  <option value="">None (empty structure)</option>
                  {libraries.map(l => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <p className="text-xs text-text-secondary">
              <Bi
                ur="ساخت میں کیٹیگریز، الماری/ریک/سیکشن اور سیٹنگز شامل ہیں — کتابیں اور ممبران کبھی نقل نہیں ہوتے"
                en="Structure includes categories, Almari/Rack/Section and settings — books and members are never copied."
              />
            </p>
            <button
              onClick={handleCreate}
              disabled={busy || !name.trim()}
              className="btn-primary flex items-center gap-2 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <Bi ur="بنائیں اور منتقل ہوں" en="Create & Switch" />
            </button>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-border flex justify-end">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors text-sm font-medium">
            <Bi ur="بند کریں" en="Close" />
          </button>
        </div>
      </div>
    </div>
  );
}
