import React, { useEffect, useState } from 'react';
import { useLookupStore } from '../stores/lookupStore';
import { Plus, BookMarked, PenLine, Check, X } from 'lucide-react';
import { toast } from '../stores/toastStore';
import { Bi } from '../components/Bilingual';
import type { LookupKind, NameLookup } from '../../shared/types';

const TABS: { kind: LookupKind; label: string }[] = [
  { kind: 'title', label: 'Book Names' },
  { kind: 'author', label: 'Authors' },
  { kind: 'publisher', label: 'Publishers' },
];

export default function NamesPage() {
  const { lists, loading, fetchList, createEntry, renameEntry } = useLookupStore();
  const [activeKind, setActiveKind] = useState<LookupKind>('title');
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [formLoading, setFormLoading] = useState(false);

  useEffect(() => {
    fetchList(activeKind);
  }, [activeKind]);

  const entries = lists[activeKind] || [];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setFormLoading(true);
    setError(null);
    const ok = await createEntry(activeKind, newName.trim());
    setFormLoading(false);
    if (ok) {
      toast.success('Entry added', newName.trim());
      setNewName('');
    } else {
      setError(useLookupStore.getState().error || 'Failed to add entry.');
    }
  };

  const handleRename = async (id: number) => {
    if (!editName.trim()) return;
    setFormLoading(true);
    setError(null);
    const ok = await renameEntry(activeKind, id, editName.trim());
    setFormLoading(false);
    if (ok) {
      toast.success('Entry renamed', editName.trim());
      setEditingId(null);
      setEditName('');
    } else {
      setError(useLookupStore.getState().error || 'Failed to rename entry.');
    }
  };

  return (
    <div className="p-8 h-full flex flex-col">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-primary flex items-center gap-2">
            <BookMarked className="w-8 h-8" />
            <Bi ur="محفوظ نام" en="Saved Names" />
          </h1>
          <p className="text-text-secondary mt-1"><Bi ur="آٹو کمپلیٹ کے لیے استعمال ہونے والے کتاب، مصنف اور ناشر کے نام منظم کریں" en="Manage book names, authors, and publishers used for autocomplete" /></p>
        </div>
      </div>

      <div className="glass-panel p-4 mb-4 flex gap-2">
        {TABS.map(t => (
          <button
            key={t.kind}
            onClick={() => setActiveKind(t.kind)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeKind === t.kind
                ? 'bg-primary/10 text-primary border border-primary/30'
                : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover border border-transparent'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="glass-panel p-4 mb-4">
        <form onSubmit={handleCreate} className="flex gap-3">
          <input
            type="text"
            value={newName}
            onChange={e => setNewName(e.target.value)}
            className="input-field flex-1"
            placeholder={`Add new ${TABS.find(t => t.kind === activeKind)?.label.toLowerCase().replace(/s$/, '')}...`}
          />
          <button type="submit" disabled={formLoading || !newName.trim()} className="btn-primary flex items-center gap-2 disabled:opacity-50">
            <Plus className="w-4 h-4" />
            {formLoading ? <Bi ur="شامل ہو رہا ہے…" en="Adding…" /> : <Bi ur="شامل کریں" en="Add" />}
          </button>
        </form>
        {error && (
          <div className="mt-3 p-3 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg text-sm">
            {error}
          </div>
        )}
      </div>

      <div className="glass-panel flex-1 overflow-hidden flex flex-col">
        <div className="overflow-y-auto flex-1 p-4">
          {loading && entries.length === 0 ? (
            <div className="text-center text-text-secondary py-8"><Bi ur="لوڈ ہو رہا ہے…" en="Loading…" /></div>
          ) : entries.length === 0 ? (
            <div className="text-center text-text-secondary py-8"><Bi ur="ابھی کوئی نام نہیں — نیچے شامل کریں" en="No entries yet. Add one above." /></div>
          ) : (
            <div className="space-y-1.5">
              {entries.map((entry: NameLookup) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between bg-surface-hover rounded-lg px-3 py-2 border border-border/50"
                >
                  {editingId === entry.id ? (
                    <div className="flex items-center gap-2 flex-1 mr-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={e => setEditName(e.target.value)}
                        className="input-field flex-1 text-sm"
                        autoFocus
                        onKeyDown={e => {
                          if (e.key === 'Enter') handleRename(entry.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                      />
                      <button
                        onClick={() => handleRename(entry.id)}
                        disabled={formLoading}
                        className="p-1.5 text-emerald-500 hover:bg-emerald-500/10 rounded disabled:opacity-50"
                        title="Save"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        className="p-1.5 text-text-secondary hover:bg-surface rounded"
                        title="Cancel"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="text-sm text-text-primary">{entry.name}</span>
                      <button
                        onClick={() => {
                          setEditingId(entry.id);
                          setEditName(entry.name);
                          setError(null);
                        }}
                        className="p-1.5 text-primary hover:bg-primary/10 rounded transition-colors"
                        title="Rename"
                      >
                        <PenLine className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
