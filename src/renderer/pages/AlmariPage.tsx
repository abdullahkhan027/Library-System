import React, { useEffect, useState } from 'react';
import { useAlmariStore } from '../stores/almariStore';
import { useSectionStore } from '../stores/sectionStore';
import { Plus, Archive, X, MapPin, AlignLeft, Trash2 } from 'lucide-react';
import { toast } from '../stores/toastStore';
import { Bi } from '../components/Bilingual';
import type { Section } from '../../shared/types';

export default function AlmariPage() {
  const { almaris, racks, loading, fetchAlmaris, fetchRacks, createAlmari, updateAlmari, createRack, updateRack, deleteRack } = useAlmariStore();
  const { sections, fetchAll, createSection, updateSection, deleteSection } = useSectionStore();

  const [isAlmariModalOpen, setIsAlmariModalOpen] = useState(false);
  const [almariToEdit, setAlmariToEdit] = useState<any>(null);
  const [almariData, setAlmariData] = useState({ name: '', almari_number: '', description: '', total_racks: 5 });

  const [isRackModalOpen, setIsRackModalOpen] = useState(false);
  const [rackToEdit, setRackToEdit] = useState<any>(null);
  const [rackData, setRackData] = useState({ label: '', capacity: 0 });

  const [isAddRackModalOpen, setIsAddRackModalOpen] = useState(false);
  const [addRackAlmariId, setAddRackAlmariId] = useState<number>(0);
  const [addRackData, setAddRackData] = useState({ label: '', capacity: 50 });

  const [expandedAlmaris, setExpandedAlmaris] = useState<Record<number, boolean>>({});
  const [expandedRacks, setExpandedRacks] = useState<Record<number, boolean>>({});

  const [isSectionModalOpen, setIsSectionModalOpen] = useState(false);
  const [sectionToEdit, setSectionToEdit] = useState<Section | null>(null);
  const [sectionData, setSectionData] = useState({ rack_id: 0, section_number: '', label: '' });

  const [formLoading, setFormLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAlmaris();
    fetchRacks();
    fetchAll();
  }, []);

  const handleAlmariSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!almariData.name || !almariData.almari_number || (!almariToEdit && almariData.total_racks < 1)) {
      setError('Please fill all required fields correctly.');
      return;
    }

    setFormLoading(true);
    setError(null);
    
    let success = false;
    if (almariToEdit) {
      success = await updateAlmari(almariToEdit.id, {
        name: almariData.name,
        almari_number: almariData.almari_number,
        description: almariData.description
      });
    } else {
      success = await createAlmari(almariData);
    }
    
    setFormLoading(false);

    if (success) {
      toast.success(almariToEdit ? 'Almari updated' : 'Almari created', almariData.name);
      setIsAlmariModalOpen(false);
      setAlmariToEdit(null);
      setAlmariData({ name: '', almari_number: '', description: '', total_racks: 5 });
    } else {
      setError(`Failed to ${almariToEdit ? 'update' : 'create'} Almari.`);
    }
  };

  const handleRackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rackToEdit || rackData.capacity < 1) return;

    setFormLoading(true);
    setError(null);
    const success = await updateRack(rackToEdit.id, {
      label: rackData.label,
      capacity: rackData.capacity
    });
    setFormLoading(false);

    if (success) {
      toast.success('Rack updated', rackData.label || `Rack ${rackToEdit?.rack_number}`);
      setIsRackModalOpen(false);
      setRackToEdit(null);
    } else {
      setError('Failed to update Rack. Capacity cannot be lower than current books.');
    }
  };

  const openAddRackModal = (almariId: number) => {
    setError(null);
    setAddRackAlmariId(almariId);
    setAddRackData({ label: '', capacity: 50 });
    setIsAddRackModalOpen(true);
  };

  const handleAddRackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addRackAlmariId || addRackData.capacity < 1) return;
    setFormLoading(true);
    setError(null);
    const success = await createRack({
      almari_id: addRackAlmariId,
      label: addRackData.label.trim() || undefined,
      capacity: addRackData.capacity,
    });
    setFormLoading(false);
    if (success) {
      toast.success('Rack added', addRackData.label.trim() || undefined);
      setIsAddRackModalOpen(false);
    } else {
      setError(useAlmariStore.getState().error || 'Failed to add rack.');
    }
  };

  const handleRackDelete = async (rack: any) => {
    const ok = await deleteRack(rack.id);
    if (ok) {
      toast.success('Rack deleted', rack.label || rack.rack_number);
    } else {
      toast.error('Cannot delete rack', useAlmariStore.getState().error || 'Unknown error');
    }
  };

  const toggleAlmariExpand = (id: number) => {
    setExpandedAlmaris(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const openAlmariModal = (almari?: any) => {
    setError(null);
    if (almari) {
      setAlmariToEdit(almari);
      setAlmariData({
        name: almari.name,
        almari_number: almari.almari_number,
        description: almari.description || '',
        total_racks: almari.total_racks
      });
    } else {
      setAlmariToEdit(null);
      setAlmariData({ name: '', almari_number: '', description: '', total_racks: 5 });
    }
    setIsAlmariModalOpen(true);
  };

  const openRackModal = (rack: any) => {
    setError(null);
    setRackToEdit(rack);
    setRackData({ label: rack.label || '', capacity: rack.capacity });
    setIsRackModalOpen(true);
  };

  const openSectionModal = (rackId: number, section?: Section) => {
    setError(null);
    if (section) {
      setSectionToEdit(section);
      setSectionData({ rack_id: section.rack_id, section_number: section.section_number, label: section.label || '' });
    } else {
      setSectionToEdit(null);
      setSectionData({ rack_id: rackId, section_number: '', label: '' });
    }
    setIsSectionModalOpen(true);
  };

  const handleSectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sectionData.rack_id || !sectionData.section_number.trim()) {
      setError('Section number is required.');
      return;
    }
    setFormLoading(true);
    setError(null);
    let success = false;
    if (sectionToEdit) {
      success = await updateSection(sectionToEdit.id, {
        section_number: sectionData.section_number,
        label: sectionData.label,
      });
    } else {
      success = await createSection(sectionData);
    }
    setFormLoading(false);
    if (success) {
      toast.success(sectionToEdit ? 'Section updated' : 'Section added', sectionData.section_number);
      setIsSectionModalOpen(false);
      setSectionToEdit(null);
      setSectionData({ rack_id: 0, section_number: '', label: '' });
    } else {
      setError(useSectionStore.getState().error || `Failed to ${sectionToEdit ? 'update' : 'create'} section.`);
    }
  };

  const handleSectionDelete = async (section: Section) => {
    const ok = await deleteSection(section.id);
    if (ok) {
      toast.success('Section deleted', section.section_number);
    } else {
      toast.error('Cannot delete section', useSectionStore.getState().error || 'Unknown error');
    }
  };

  return (
    <div className="p-8 h-full flex flex-col">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-primary flex items-center gap-2">
            <Archive className="w-8 h-8" />
            <Bi ur="الماری اور ریکس" en="Almari & Racks" />
          </h1>
          <p className="text-text-secondary mt-1"><Bi ur="کتب کے جسمانی مقامات منظم کریں" en="Manage physical locations for books" /></p>
        </div>
        <button 
          className="btn-primary flex items-center gap-2"
          onClick={() => openAlmariModal()}
        >
          <Plus className="w-5 h-5" />
          <Bi ur="نئی الماری" en="Add New Almari" />
        </button>
      </div>

      <div className="glass-panel flex-1 overflow-hidden flex flex-col">
        <div className="overflow-x-auto flex-1 p-6">
          {loading && almaris.length === 0 ? (
            <div className="text-center text-text-secondary py-8"><Bi ur="لوڈ ہو رہا ہے…" en="Loading locations..." /></div>
          ) : almaris.length === 0 ? (
            <div className="text-center text-text-secondary py-8"><Bi ur="کوئی الماری نہیں ملی — شروع کرنے کے لیے ایک شامل کریں!" en="No Almaris found. Add one to get started!" /></div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {almaris.map(almari => {
                const almariRacks = racks.filter(r => r.almari_id === almari.id);
                const totalBooks = almariRacks.reduce((acc, r) => acc + r.current_count, 0);
                const totalCapacity = almariRacks.reduce((acc, r) => acc + r.capacity, 0);

                return (
                  <div key={almari.id} className="bg-surface/50 border border-border rounded-xl p-5 hover:border-primary/50 transition-colors">
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h3 className="font-bold text-lg text-primary">{almari.name}</h3>
                        <div className="flex items-center gap-1 text-sm text-text-secondary mt-1">
                          <MapPin className="w-4 h-4" />
                          <span><Bi ur="نمبر" en="Number" />: {almari.almari_number}</span>
                        </div>
                      </div>
                      <div className="bg-primary/10 text-primary px-3 py-1 rounded-full text-sm font-medium">
                        <Bi ur={`${almari.total_racks} ریکس`} en={`${almari.total_racks} Racks`} />
                      </div>
                    </div>
                    
                    <p className="text-sm text-text-secondary mb-4 min-h-[40px]">
                      {almari.description || <span className="text-text-secondary/70">No description provided.</span>}
                    </p>

                    <div className="bg-surface p-3 rounded-lg border border-border mb-4">
                      <div className="flex justify-between text-sm mb-2">
                        <span className="text-text-secondary"><Bi ur="کل کتب" en="Total Books" /></span>
                        <span className="font-medium">{totalBooks} / {totalCapacity} <span className="text-text-secondary"><Bi ur="گنجائش" en="Capacity" /></span></span>
                      </div>
                      <div className="w-full bg-surface-hover rounded-full h-2 overflow-hidden">
                        <div 
                          className="bg-primary h-full rounded-full transition-all"
                          style={{ width: `${totalCapacity > 0 ? Math.min(100, (totalBooks / totalCapacity) * 100) : 0}%` }}
                        ></div>
                      </div>
                    </div>

                    <div className="flex justify-between items-center border-t border-border pt-4">
                      <button 
                        onClick={() => openAlmariModal(almari)}
                        className="text-primary hover:text-primary-hover text-sm font-medium px-2 py-1 rounded hover:bg-primary/10 transition-colors"
                      >
                        <Bi ur="الماری میں ترمیم" en="Edit Almari" />
                      </button>
                      <button 
                        onClick={() => toggleAlmariExpand(almari.id)}
                        className="text-text-secondary hover:text-text-primary text-sm font-medium px-2 py-1 rounded hover:bg-surface transition-colors"
                      >
                        {expandedAlmaris[almari.id] ? <Bi ur="ریکس چھپائیں" en="Hide Racks" /> : <Bi ur="ریکس دکھائیں" en="View Racks" />}
                      </button>
                    </div>

                    {expandedAlmaris[almari.id] && (
                      <div className="mt-4 space-y-2 border-t border-border pt-4">
                        <div className="flex justify-end">
                          <button
                            onClick={() => openAddRackModal(almari.id)}
                            className="text-emerald-500 hover:bg-emerald-500/10 px-2 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1"
                            title="Add rack"
                          >
                            <Plus className="w-3 h-3" /> <Bi ur="ریک" en="Rack" />
                          </button>
                        </div>
                        {almariRacks.map(rack => {
                          const rackSections = sections.filter(s => s.rack_id === rack.id);
                          return (
                            <div key={rack.id} className="bg-surface-hover p-2 rounded border border-border/50">
                              <div className="flex items-center justify-between">
                                <div>
                                  <div className="font-medium text-sm">{rack.label || rack.rack_number}</div>
                                  <div className="text-xs text-text-secondary">
                                    {rack.current_count} / {rack.capacity} <Bi ur="کتب" en="books" />
                                    {rackSections.length > 0 && <span> · {rackSections.length} {rackSections.length === 1 ? <Bi ur="سیکشن" en="section" /> : <Bi ur="سیکشنز" en="sections" />}</span>}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1">
                                  <button
                                    onClick={() => openSectionModal(rack.id)}
                                    className="text-emerald-500 hover:bg-emerald-500/10 px-2 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1"
                                    title="Add section"
                                  >
                                    <Plus className="w-3 h-3" /> <Bi ur="سیکشن" en="Section" />
                                  </button>
                                  <button
                                    onClick={() => openRackModal(rack)}
                                    className="text-primary hover:bg-primary/10 px-2 py-1 rounded text-xs font-medium transition-colors"
                                  >
                                    <Bi ur="ترمیم" en="Edit" />
                                  </button>
                                  <button
                                    onClick={() => handleRackDelete(rack)}
                                    className="text-red-500 hover:bg-red-500/10 px-2 py-1 rounded text-xs font-medium transition-colors"
                                    title="Delete rack (only if empty)"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                              {rackSections.length > 0 && (
                                <div className="mt-2 space-y-1">
                                  {rackSections.map(sec => (
                                    <div key={sec.id} className="flex items-center justify-between bg-surface px-2 py-1 rounded border border-border/40 text-xs">
                                      <span className="flex items-center gap-1.5">
                                        <AlignLeft className="w-3 h-3 text-text-secondary" />
                                        <span className="font-medium">{sec.section_number}</span>
                                        {sec.label && <span className="text-text-secondary">({sec.label})</span>}
                                      </span>
                                      <span className="flex items-center gap-1">
                                        <button
                                          onClick={() => openSectionModal(rack.id, sec)}
                                          className="text-primary hover:text-primary-hover px-1"
                                          title="Edit section"
                                        >
                                          <Bi ur="ترمیم" en="Edit" />
                                        </button>
                                        <button
                                          onClick={() => handleSectionDelete(sec)}
                                          className="text-red-500 hover:text-red-400 px-1"
                                          title="Delete section"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Almari Modal */}
      {isAlmariModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-surface rounded-xl shadow-2xl w-full max-w-md border border-border overflow-hidden">
            <div className="flex justify-between items-center p-6 border-b border-border bg-surface-hover/30">
              <h2 className="text-xl font-bold text-primary">{almariToEdit ? <Bi ur="الماری میں ترمیم" en="Edit Almari" /> : <Bi ur="نئی الماری شامل کریں" en="Add New Almari" />}</h2>
              <button onClick={() => setIsAlmariModalOpen(false)} className="p-2 rounded-full hover:bg-surface transition-colors text-text-secondary hover:text-text-primary">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleAlmariSubmit} className="p-6 space-y-4">
              {error && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg text-sm">
                  {error}
                </div>
              )}
              
              {!almariToEdit && (
                <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-lg text-sm text-blue-400 mb-4">
                  <strong><Bi ur="نوٹ" en="Note" />:</strong> <Bi ur="ریکس 'کل ریکس' کے خانے کے مطابق خودکار طور پر بنائے جائیں گے!" en="Racks will be generated automatically based on the 'Total Racks' field!" />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="الماری کا نام" en="Almari Name" /> *</label>
                <input 
                  type="text" required
                  value={almariData.name} onChange={e => setAlmariData({ ...almariData, name: e.target.value })}
                  className="input-field w-full" placeholder="e.g., Fiqh Section A" 
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="الماری کوڈ/نمبر" en="Almari Code/Number" /> *</label>
                  <input 
                    type="text" required
                    value={almariData.almari_number} onChange={e => setAlmariData({ ...almariData, almari_number: e.target.value })}
                    className="input-field w-full" placeholder="e.g., AL-01" 
                  />
                </div>
                {!almariToEdit && (
                  <div>
                    <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="کل ریکس" en="Total Racks" /> *</label>
                    <input 
                      type="number" min="1" max="50" required
                      value={almariData.total_racks} onChange={e => setAlmariData({ ...almariData, total_racks: parseInt(e.target.value) || 0 })}
                      className="input-field w-full" 
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="تفصیل" en="Description" /></label>
                <textarea 
                  value={almariData.description} onChange={e => setAlmariData({ ...almariData, description: e.target.value })}
                  className="input-field w-full h-24 resize-none" placeholder="Optional details about this Almari..."
                ></textarea>
              </div>

              <div className="mt-8 flex justify-end gap-3 pt-4 border-t border-border">
                <button type="button" onClick={() => setIsAlmariModalOpen(false)} className="px-4 py-2 rounded-lg font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover"><Bi ur="منسوخ" en="Cancel" /></button>
                <button type="submit" disabled={formLoading} className="btn-primary">{formLoading ? <Bi ur="محفوظ ہو رہا ہے…" en="Saving…" /> : almariToEdit ? <Bi ur="تبدیلیاں محفوظ کریں" en="Save Changes" /> : <Bi ur="الماری اور ریکس شامل کریں" en="Add Almari & Racks" />}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Section Modal */}
      {isSectionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-surface rounded-xl shadow-2xl w-full max-w-sm border border-border overflow-hidden">
            <div className="flex justify-between items-center p-6 border-b border-border bg-surface-hover/30">
              <h2 className="text-xl font-bold text-primary">{sectionToEdit ? <Bi ur="سیکشن میں ترمیم" en="Edit Section" /> : <Bi ur="سیکشن شامل کریں" en="Add Section" />}</h2>
              <button onClick={() => setIsSectionModalOpen(false)} className="p-2 rounded-full hover:bg-surface transition-colors text-text-secondary hover:text-text-primary">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSectionSubmit} className="p-6 space-y-4">
              {error && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg text-sm">{error}</div>
              )}
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="سیکشن نمبر" en="Section Number" /> *</label>
                <input
                  type="text" required
                  value={sectionData.section_number}
                  onChange={e => setSectionData({ ...sectionData, section_number: e.target.value })}
                  className="input-field w-full"
                  placeholder="e.g., A, 1, S1"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="لیبل (اختیاری)" en="Label (optional)" /></label>
                <input
                  type="text"
                  value={sectionData.label}
                  onChange={e => setSectionData({ ...sectionData, label: e.target.value })}
                  className="input-field w-full"
                  placeholder="e.g., Top shelf"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setIsSectionModalOpen(false)} className="px-4 py-2 rounded-lg font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover"><Bi ur="منسوخ" en="Cancel" /></button>
                <button type="submit" disabled={formLoading} className="btn-primary">{formLoading ? <Bi ur="محفوظ ہو رہا ہے…" en="Saving…" /> : sectionToEdit ? <Bi ur="تبدیلیاں محفوظ کریں" en="Save Changes" /> : <Bi ur="سیکشن شامل کریں" en="Add Section" />}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Rack Modal */}
      {isAddRackModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-surface rounded-xl shadow-2xl w-full max-w-sm border border-border overflow-hidden">
            <div className="flex justify-between items-center p-6 border-b border-border bg-surface-hover/30">
              <h2 className="text-xl font-bold text-primary"><Bi ur="نیا ریک شامل کریں" en="Add New Rack" /></h2>
              <button onClick={() => setIsAddRackModalOpen(false)} className="p-2 rounded-full hover:bg-surface transition-colors text-text-secondary hover:text-text-primary">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddRackSubmit} className="p-6 space-y-4">
              {error && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg text-sm">{error}</div>
              )}
              <p className="text-xs text-text-secondary">
                <Bi ur="ریک نمبر خودکار طور پر جاری رہے گا (R-01، R-02 …)" en="The rack number continues automatically (R-01, R-02, …)." />
              </p>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="ریک لیبل (اختیاری)" en="Rack Label (optional)" /></label>
                <input
                  type="text"
                  value={addRackData.label}
                  onChange={e => setAddRackData({ ...addRackData, label: e.target.value })}
                  className="input-field w-full"
                  placeholder="e.g., Hadith shelves"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="گنجائش (زیادہ سے زیادہ کتب)" en="Capacity (Max Books)" /></label>
                <input
                  type="number" min="1" required
                  value={addRackData.capacity}
                  onChange={e => setAddRackData({ ...addRackData, capacity: parseInt(e.target.value) || 0 })}
                  className="input-field w-full"
                />
              </div>
              <div className="mt-8 flex justify-end gap-3 pt-4 border-t border-border">
                <button type="button" onClick={() => setIsAddRackModalOpen(false)} className="px-4 py-2 rounded-lg font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover"><Bi ur="منسوخ" en="Cancel" /></button>
                <button type="submit" disabled={formLoading} className="btn-primary">{formLoading ? <Bi ur="محفوظ ہو رہا ہے…" en="Saving…" /> : <Bi ur="ریک شامل کریں" en="Add Rack" />}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rack Modal */}
      {isRackModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-surface rounded-xl shadow-2xl w-full max-w-sm border border-border overflow-hidden">
            <div className="flex justify-between items-center p-6 border-b border-border bg-surface-hover/30">
              <h2 className="text-xl font-bold text-primary"><Bi ur="ریک میں ترمیم" en="Edit Rack" /></h2>
              <button onClick={() => setIsRackModalOpen(false)} className="p-2 rounded-full hover:bg-surface transition-colors text-text-secondary hover:text-text-primary">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleRackSubmit} className="p-6 space-y-4">
              {error && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg text-sm">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="ریک لیبل" en="Rack Label" /></label>
                <input 
                  type="text" 
                  value={rackData.label} onChange={e => setRackData({ ...rackData, label: e.target.value })}
                  className="input-field w-full" placeholder="e.g., Rack 1" 
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="گنجائش (زیادہ سے زیادہ کتب)" en="Capacity (Max Books)" /></label>
                <input 
                  type="number" min={rackToEdit?.current_count || 1} required
                  value={rackData.capacity} onChange={e => setRackData({ ...rackData, capacity: parseInt(e.target.value) || 0 })}
                  className="input-field w-full" 
                />
                {rackToEdit && (
                  <p className="text-xs text-text-secondary mt-1">
                    <Bi ur={`فی الحال ${rackToEdit.current_count} کتب رکھی ہیں`} en={`Currently holds ${rackToEdit.current_count} books.`} />
                  </p>
                )}
              </div>

              <div className="mt-8 flex justify-end gap-3 pt-4 border-t border-border">
                <button type="button" onClick={() => setIsRackModalOpen(false)} className="px-4 py-2 rounded-lg font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover"><Bi ur="منسوخ" en="Cancel" /></button>
                <button type="submit" disabled={formLoading} className="btn-primary">{formLoading ? <Bi ur="محفوظ ہو رہا ہے…" en="Saving…" /> : <Bi ur="تبدیلیاں محفوظ کریں" en="Save Changes" />}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
