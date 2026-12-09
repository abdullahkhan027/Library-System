import React, { useEffect, useState } from 'react';
import { useCategoryStore } from '../stores/categoryStore';
import { useSettingsStore } from '../stores/settingsStore';
import { Plus, X, Layers, Edit2, Trash2, PlusCircle, ChevronDown, ChevronRight } from 'lucide-react';
import { toast } from '../stores/toastStore';
import { FormLabel, Bi } from '../components/Bilingual';

export default function CategoriesPage() {
  const { categories, subCategories, loading, fetchCategories, fetchAllSubCategories, createCategory, updateCategory, deleteCategory, createSubCategory, updateSubCategory, deleteSubCategory } = useCategoryStore();
  // Sub-category UI is hidden entirely when the feature is switched off in Settings
  const subcatEnabled = useSettingsStore(s => s.settings.enable_subcategory) !== '0';

  const [isCatModalOpen, setIsCatModalOpen] = useState(false);
  const [catToEdit, setCatToEdit] = useState<any>(null);
  const [catData, setCatData] = useState({ name: '', name_ar: '', name_ur: '', description: '', category_number: null as number | null });

  const [isSubModalOpen, setIsSubModalOpen] = useState(false);
  const [subToEdit, setSubToEdit] = useState<any>(null);
  const [subData, setSubData] = useState({ category_id: 0, name: '', name_ar: '', name_ur: '' });

  const [expandedCats, setExpandedCats] = useState<Record<number, boolean>>({});
  const [formLoading, setFormLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ type: 'category' | 'subcategory'; id: number; name: string } | null>(null);

  useEffect(() => {
    fetchCategories();
    fetchAllSubCategories();
  }, []);

  const handleCatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catData.name) { setError('Category name is required.'); return; }
    if (catData.category_number !== null && catData.category_number < 1) {
      setError('Category number must be 1 or more.');
      return;
    }

    const payload = {
      name: catData.name,
      name_ar: catData.name_ar,
      name_ur: catData.name_ur,
      description: catData.description,
      category_number: catData.category_number,
    };

    setFormLoading(true);
    setError(null);
    let success = false;
    if (catToEdit) {
      success = await updateCategory(catToEdit.id, payload);
    } else {
      success = await createCategory(payload);
    }
    setFormLoading(false);
    if (success) {
      toast.success(catToEdit ? 'Category updated' : 'Category added', catData.name);
      setIsCatModalOpen(false);
      setCatToEdit(null);
      setCatData({ name: '', name_ar: '', name_ur: '', description: '', category_number: null });
    } else {
      setError(useCategoryStore.getState().error || `Failed to ${catToEdit ? 'update' : 'create'} category.`);
    }
  };

  const handleSubSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subData.name || !subData.category_id) { setError('Sub-category name and parent category are required.'); return; }

    setFormLoading(true);
    setError(null);
    let success = false;
    if (subToEdit) {
      success = await updateSubCategory(subToEdit.id, subData);
    } else {
      success = await createSubCategory(subData);
    }
    setFormLoading(false);
    if (success) {
      toast.success(subToEdit ? 'Sub-category updated' : 'Sub-category added', subData.name);
      setIsSubModalOpen(false);
      setSubToEdit(null);
      setSubData({ category_id: 0, name: '', name_ar: '', name_ur: '' });
    } else {
      setError(useCategoryStore.getState().error || `Failed to ${subToEdit ? 'update' : 'create'} sub-category.`);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setFormLoading(true);
    setError(null);
    let success = false;
    if (confirmDelete.type === 'category') {
      success = await deleteCategory(confirmDelete.id);
    } else {
      success = await deleteSubCategory(confirmDelete.id);
    }
    setFormLoading(false);
    if (success) {
      toast.success(confirmDelete.type === 'category' ? 'Category deleted' : 'Sub-category deleted', confirmDelete.name);
      setConfirmDelete(null);
    } else {
      setError(`Failed to delete ${confirmDelete.type}.`);
    }
  };

  const openCatModal = (cat?: any) => {
    setError(null);
    if (cat) {
      setCatToEdit(cat);
      setCatData({
        name: cat.name, name_ar: cat.name_ar || '', name_ur: cat.name_ur || '',
        description: cat.description || '',
        category_number: cat.category_number ?? null,
      });
    } else {
      setCatToEdit(null);
      setCatData({ name: '', name_ar: '', name_ur: '', description: '', category_number: null });
    }
    setIsCatModalOpen(true);
  };

  const openSubModal = (sub?: any, presetCategoryId?: number) => {
    setError(null);
    if (sub) {
      setSubToEdit(sub);
      setSubData({ category_id: sub.category_id, name: sub.name, name_ar: sub.name_ar || '', name_ur: sub.name_ur || '' });
    } else {
      setSubToEdit(null);
      setSubData({ category_id: presetCategoryId || 0, name: '', name_ar: '', name_ur: '' });
    }
    setIsSubModalOpen(true);
  };

  const toggleExpand = (id: number) => {
    setExpandedCats(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const getSubsForCategory = (catId: number) => subCategories.filter(s => s.category_id === catId);

  return (
    <div className="p-8 h-full flex flex-col">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-primary flex items-center gap-2">
            <Layers className="w-8 h-8" />
            <span>Categories</span>
          </h1>
          <p className="text-text-secondary mt-1">Manage book categories and sub-categories</p>
        </div>
        <div className="flex gap-3">
          {subcatEnabled && (
            <button className="btn-secondary flex items-center gap-2" onClick={() => openSubModal()}>
              <PlusCircle className="w-5 h-5" />
              <Bi ur="سب کیٹگری شامل کریں" en="Add Sub-Category" />
            </button>
          )}
          <button className="btn-primary flex items-center gap-2" onClick={() => openCatModal()}>
            <Plus className="w-5 h-5" />
            <Bi ur="کیٹگری شامل کریں" en="Add Category" />
          </button>
        </div>
      </div>

      <div className="glass-panel flex-1 overflow-hidden flex flex-col">
        <div className="overflow-x-auto flex-1 p-6">
          {loading && categories.length === 0 ? (
            <div className="text-center text-text-secondary py-8">Loading categories...</div>
          ) : categories.length === 0 ? (
            <div className="text-center text-text-secondary py-8">No categories found. Add one to get started!</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {categories.map(cat => {
                const subs = getSubsForCategory(cat.id);
                return (
                  <div key={cat.id} className="bg-surface/50 border border-border rounded-xl p-5 hover:border-primary/50 transition-colors">
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="bg-primary/15 text-primary px-2 py-0.5 rounded text-xs font-mono font-semibold"
                            title="Category number (top line of the serial number)"
                          >
                            {cat.category_number ?? '—'}
                          </span>
                          <h3 className="font-bold text-lg text-primary truncate">{cat.name}</h3>
                        </div>
                        <div className="flex flex-wrap gap-2 mt-1">
                          {cat.name_ar && <span className="text-sm text-text-secondary font-arabic" dir="rtl">{cat.name_ar}</span>}
                          {cat.name_ur && <span className="text-sm text-text-secondary font-urdu" dir="rtl">{cat.name_ur}</span>}
                        </div>
                      </div>
                      {subcatEnabled && (
                        <div className="bg-primary/10 text-primary px-3 py-1 rounded-full text-sm font-medium ml-2 whitespace-nowrap">
                          {subs.length}
                        </div>
                      )}
                    </div>

                    {cat.description && (
                      <p className="text-sm text-text-secondary mb-3 line-clamp-2">{cat.description}</p>
                    )}

                    {subcatEnabled && subs.length > 0 && (
                      <div className="mt-3">
                        <button
                          onClick={() => toggleExpand(cat.id)}
                          className="flex items-center gap-1 text-xs text-text-secondary hover:text-text-primary mb-2 transition-colors"
                        >
                          {expandedCats[cat.id] ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                          {expandedCats[cat.id] ? 'Hide' : 'Show'} Sub-Categories
                        </button>
                        {expandedCats[cat.id] && (
                          <div className="space-y-1.5">
                            {subs.map(sub => (
                              <div key={sub.id} className="flex items-center justify-between bg-surface-hover rounded-lg px-3 py-2 border border-border/50">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className="text-[11px] font-mono text-primary bg-primary/10 px-1.5 py-0.5 rounded"
                                      title="Subcategory number (second part of the serial top line)"
                                    >
                                      {cat.category_number ?? '—'}.{sub.seq ?? '?'}
                                    </span>
                                    <div className="text-sm font-medium truncate">{sub.name}</div>
                                  </div>
                                  <div className="flex gap-2 text-xs text-text-secondary mt-0.5">
                                    {sub.name_ar && <span className="font-arabic" dir="rtl">{sub.name_ar}</span>}
                                    {sub.name_ur && <span className="font-urdu" dir="rtl">{sub.name_ur}</span>}
                                  </div>
                                </div>
                                <div className="flex gap-1 ml-2 shrink-0">
                                  <button onClick={() => openSubModal(sub)} className="p-1.5 rounded text-text-secondary hover:text-primary hover:bg-primary/10 transition-colors" title="Edit Sub-Category">
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button onClick={() => setConfirmDelete({ type: 'subcategory', id: sub.id, name: sub.name })} className="p-1.5 rounded text-text-secondary hover:text-red-500 hover:bg-red-500/10 transition-colors" title="Delete Sub-Category">
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex justify-between items-center border-t border-border pt-4 mt-4">
                      {subcatEnabled ? (
                        <button onClick={() => openSubModal(undefined, cat.id)} className="flex items-center gap-1 text-primary hover:text-primary-hover text-sm font-medium px-2 py-1 rounded hover:bg-primary/10 transition-colors">
                          <PlusCircle className="w-3.5 h-3.5" />
                          Add Sub
                        </button>
                      ) : (
                        <span />
                      )}
                      <div className="flex gap-1">
                        <button onClick={() => openCatModal(cat)} className="p-1.5 rounded text-text-secondary hover:text-primary hover:bg-primary/10 transition-colors" title="Edit Category">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button onClick={() => setConfirmDelete({ type: 'category', id: cat.id, name: cat.name })} className="p-1.5 rounded text-text-secondary hover:text-red-500 hover:bg-red-500/10 transition-colors" title="Delete Category">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Category Modal */}
      {isCatModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-surface rounded-xl shadow-2xl w-full max-w-md border border-border overflow-hidden">
            <div className="flex justify-between items-center p-6 border-b border-border bg-surface-hover/30">
              <h2 className="text-xl font-bold text-primary">
                <Bi ur={catToEdit ? 'کیٹگری درست کریں' : 'نئی کیٹگری'} en={catToEdit ? 'Edit Category' : 'Add New Category'} />
              </h2>
              <button onClick={() => setIsCatModalOpen(false)} className="p-2 rounded-full hover:bg-surface transition-colors text-text-secondary hover:text-text-primary">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCatSubmit} className="p-6 space-y-4">
              {error && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg text-sm">{error}</div>
              )}

              <div className="grid grid-cols-[1fr_2fr] gap-4">
                <div>
                  <FormLabel ur="نمبر کیٹگری" en="Category Number" />
                  <input
                    type="number"
                    min={1}
                    value={catData.category_number ?? ''}
                    onChange={e => setCatData({ ...catData, category_number: e.target.value === '' ? null : parseInt(e.target.value) })}
                    className="input-field w-full font-mono"
                    placeholder="Auto"
                  />
                  <p className="text-xs text-text-secondary mt-1">Leave empty to use the next number</p>
                </div>
                <div>
                  <FormLabel ur="کیٹگری کا نام" en="Category Name" required />
                  <input type="text" required value={catData.name} onChange={e => setCatData({ ...catData, name: e.target.value })} className="input-field w-full" placeholder="e.g., Quran Studies" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <FormLabel ur="عربی نام" en="Name (Arabic)" />
                  <input type="text" value={catData.name_ar} onChange={e => setCatData({ ...catData, name_ar: e.target.value })} className="input-field w-full font-arabic" placeholder="Arabic name (optional)" dir="rtl" />
                </div>
                <div>
                  <FormLabel ur="اردو نام" en="Name (Urdu)" />
                  <input type="text" value={catData.name_ur} onChange={e => setCatData({ ...catData, name_ur: e.target.value })} className="input-field w-full font-urdu" placeholder="Urdu name (optional)" dir="rtl" />
                </div>
              </div>

              <div>
                <FormLabel ur="تفصیل" en="Description" />
                <textarea value={catData.description} onChange={e => setCatData({ ...catData, description: e.target.value })} className="input-field w-full h-24 resize-none" placeholder="Optional description..."></textarea>
              </div>

              <div className="mt-8 flex justify-end gap-3 pt-4 border-t border-border">
                <button type="button" onClick={() => setIsCatModalOpen(false)} className="px-4 py-2 rounded-lg font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover">Cancel</button>
                <button type="submit" disabled={formLoading} className="btn-primary">{formLoading ? 'Saving...' : catToEdit ? 'Save Changes' : 'Add Category'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sub-Category Modal */}
      {subcatEnabled && isSubModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-surface rounded-xl shadow-2xl w-full max-w-md border border-border overflow-hidden">
            <div className="flex justify-between items-center p-6 border-b border-border bg-surface-hover/30">
              <h2 className="text-xl font-bold text-primary">
                <Bi ur={subToEdit ? 'سب کیٹگری درست کریں' : 'نئی سب کیٹگری'} en={subToEdit ? 'Edit Sub-Category' : 'Add New Sub-Category'} />
              </h2>
              <button onClick={() => setIsSubModalOpen(false)} className="p-2 rounded-full hover:bg-surface transition-colors text-text-secondary hover:text-text-primary">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubSubmit} className="p-6 space-y-4">
              {error && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg text-sm">{error}</div>
              )}

              <div>
                <FormLabel ur="والد کیٹگری" en="Parent Category" required />
                <select required value={subData.category_id} onChange={e => setSubData({ ...subData, category_id: parseInt(e.target.value) || 0 })} className="input-field w-full">
                  <option value={0} disabled>Select a category...</option>
                  {categories.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.category_number ?? '—'}. {cat.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <FormLabel ur="سب کیٹگری کا نام" en="Sub-Category Name" required />
                <input type="text" required value={subData.name} onChange={e => setSubData({ ...subData, name: e.target.value })} className="input-field w-full" placeholder="e.g., Tafsir Ibn Kathir" />
                <p className="text-xs text-text-secondary mt-1">
                  New sub-category number: {subData.category_id ? `${categories.find(c => c.id === subData.category_id)?.category_number ?? '—'}.${(subCategories.filter(s => s.category_id === subData.category_id).reduce((m, s) => Math.max(m, s.seq ?? 0), 0)) + 1}` : '—'}.
                  {' '}Book numbers continue across sub-categories.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <FormLabel ur="عربی نام" en="Name (Arabic)" />
                  <input type="text" value={subData.name_ar} onChange={e => setSubData({ ...subData, name_ar: e.target.value })} className="input-field w-full font-arabic" placeholder="Arabic name (optional)" dir="rtl" />
                </div>
                <div>
                  <FormLabel ur="اردو نام" en="Name (Urdu)" />
                  <input type="text" value={subData.name_ur} onChange={e => setSubData({ ...subData, name_ur: e.target.value })} className="input-field w-full font-urdu" placeholder="Urdu name (optional)" dir="rtl" />
                </div>
              </div>

              <div className="mt-8 flex justify-end gap-3 pt-4 border-t border-border">
                <button type="button" onClick={() => setIsSubModalOpen(false)} className="px-4 py-2 rounded-lg font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover">Cancel</button>
                <button type="submit" disabled={formLoading} className="btn-primary">{formLoading ? 'Saving...' : subToEdit ? 'Save Changes' : 'Add Sub-Category'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-surface rounded-xl shadow-2xl w-full max-w-sm border border-border overflow-hidden p-6">
            <h2 className="text-xl font-bold text-primary mb-3">Confirm Delete</h2>
            <p className="text-text-secondary mb-6">
              Are you sure you want to delete <strong className="text-text-primary">{confirmDelete.name}</strong>?
              {confirmDelete.type === 'category' && <span className="block mt-1 text-sm text-red-400">This will also delete all sub-categories under it.</span>}
            </p>
            {error && <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg text-sm mb-4">{error}</div>}
            <div className="flex justify-end gap-3">
              <button onClick={() => { setConfirmDelete(null); setError(null); }} className="px-4 py-2 rounded-lg font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover">Cancel</button>
              <button onClick={handleDelete} disabled={formLoading} className="px-4 py-2 rounded-lg font-medium bg-red-500 text-white hover:bg-red-600 transition-colors">{formLoading ? 'Deleting...' : 'Delete'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}