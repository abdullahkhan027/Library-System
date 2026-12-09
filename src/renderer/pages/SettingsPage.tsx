import React, { useEffect, useState } from 'react';
import { useSettingsStore } from '../stores/settingsStore';
import { useLibraryStore } from '../stores/libraryStore';
import { Settings as SettingsIcon, Save, Moon, Sun, Globe, Library as LibraryIcon } from 'lucide-react';
import { Bi } from '../components/Bilingual';
import { toast } from '../stores/toastStore';

export default function SettingsPage() {
  const { settings, loading, fetchSettings, updateSettings } = useSettingsStore();
  const { libraries, activeId } = useLibraryStore();
  const activeLibrary = libraries.find(l => l.id === activeId);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchSettings();
  }, []);

  useEffect(() => {
    setFormData(settings);
  }, [settings]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));

    if (name === 'theme') {
      if (value === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const ok = await updateSettings(formData);
      if (ok) {
        toast.success('Settings saved', 'System settings have been updated successfully.');
      } else {
        toast.error('Could not save settings', 'The server rejected the change. Please try again.');
      }
    } catch (err: any) {
      toast.error('Could not save settings', err?.message || '');
    } finally {
      setSaving(false);
    }
  };

  if (loading && Object.keys(settings).length === 0) {
    return <div className="p-8"><Bi ur="ترتیبات لوڈ ہو رہی ہیں…" en="Loading settings…" /></div>;
  }

  return (
    <div className="p-8 h-full overflow-y-auto">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-primary flex items-center gap-2">
            <SettingsIcon className="w-8 h-8" />
            <Bi ur="سسٹم ترتیبات" en="System Settings" />
          </h1>
          <p className="text-text-secondary mt-1"><Bi ur="لائبریری کی عمومی ترتیبات ترتیب دیں" en="Configure global library application preferences" /></p>
        </div>
        {activeLibrary && (
          <div className="hidden lg:flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-surface-hover/30 text-xs text-text-secondary">
            <LibraryIcon className="w-4 h-4 text-primary" />
            <Bi ur="ترتیبات کا اطلاق" en="Editing settings for" />
            <span className="font-semibold text-text-primary">{activeLibrary.name}</span>
          </div>
        )}
        <button 
          className="btn-primary flex items-center gap-2"
          onClick={handleSave}
          disabled={saving}
        >
          <Save className="w-5 h-5" />
          {saving ? <Bi ur="محفوظ ہو رہا ہے…" en="Saving…" /> : <Bi ur="تبدیلیاں محفوظ کریں" en="Save Changes" />}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* General Settings */}
        <div className="glass-panel p-6 space-y-6">
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2 border-b border-border pb-2">
            <Globe className="w-5 h-5 text-text-secondary" />
            <Bi ur="عمومی معلومات" en="General Information" />
          </h2>
          
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="لائبریری کا نام" en="Library Name" /></label>
            <input 
              type="text" 
              name="library_name"
              value={formData.library_name || ''} 
              onChange={handleChange}
              className="input-field" 
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="لائبریری کا پتہ" en="Library Address" /></label>
            <input 
              type="text" 
              name="library_address"
              value={formData.library_address || ''} 
              onChange={handleChange}
              className="input-field" 
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="رابطہ نمبر" en="Contact Phone" /></label>
            <input 
              type="text" 
              name="library_phone"
              value={formData.library_phone || ''} 
              onChange={handleChange}
              className="input-field" 
            />
          </div>
        </div>

        {/* Circulation Policies */}
        <div className="glass-panel p-6 space-y-6">
          <h2 className="text-xl font-bold mb-4 border-b border-border pb-2"><Bi ur="قرضہ دینے کی پالیسیاں" en="Circulation Policies" /></h2>
          
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="فی دن جرمانہ (روپے)" en="Fine Per Day (PKR)" /></label>
            <input 
              type="number" 
              name="fine_per_day"
              value={formData.fine_per_day || ''} 
              onChange={handleChange}
              className="input-field" 
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="طے شدہ امانتی ایام" en="Default Borrow Days" /></label>
            <input 
              type="number" 
              name="default_borrow_days"
              value={formData.default_borrow_days || ''} 
              onChange={handleChange}
              className="input-field" 
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="فی طالب علم زیادہ سے زیادہ کتب" en="Max Books Per Student" /></label>
            <input 
              type="number" 
              name="max_books_per_student"
              value={formData.max_books_per_student || ''} 
              onChange={handleChange}
              className="input-field" 
            />
          </div>
        </div>

        {/* Feature Toggles */}
        <div className="glass-panel p-6 space-y-6 md:col-span-2">
          <h2 className="text-xl font-bold mb-4 border-b border-border pb-2"><Bi ur="فیچر آن / آف" en="Feature Toggles" /></h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { key: 'enable_subcategory', label: 'Subcategory fields', desc: 'Show category/subcategory selectors on books' },
              { key: 'enable_book_image', label: 'Book image', desc: 'Show cover / shelf photo field' },
              { key: 'enable_member_status', label: 'Member status', desc: 'Show status field for students' },
              { key: 'enable_reservation', label: 'Reservations', desc: 'Allow reserving checked-out books' },
              { key: 'enable_notification', label: 'Notifications', desc: 'Due-soon and overdue alerts' },
              { key: 'enable_change_history', label: 'Change history', desc: 'Log book field changes' },
              { key: 'enable_qr', label: 'QR codes', desc: 'QR code support (future)' },
            ].map(t => {
              const on = formData[t.key] !== '0';
              return (
                <label key={t.key} className="flex items-start gap-3 p-3 rounded-lg border border-border hover:bg-surface-hover/50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => setFormData(prev => ({ ...prev, [t.key]: on ? '0' : '1' }))}
                    className="mt-0.5 w-4 h-4 accent-primary"
                  />
                  <span>
                    <span className="font-medium text-sm block">{t.label}</span>
                    <span className="text-xs text-text-secondary">{t.desc}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        {/* UI & System Preferences */}
        <div className="glass-panel p-6 space-y-6 md:col-span-2">
          <h2 className="text-xl font-bold mb-4 border-b border-border pb-2 flex items-center gap-2">
            <Moon className="w-5 h-5 text-text-secondary" />
            <Bi ur="سسٹم ترتیبات" en="System Preferences" />
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="تھیم" en="Theme" /></label>
              <select 
                name="theme"
                value={formData.theme || 'dark'} 
                onChange={handleChange}
                className="input-field"
              >
                <option value="dark">Dark Theme</option>
                <option value="light">Light Theme</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="طے شدہ زبان" en="Default Language" /></label>
              <select 
                name="language"
                value={formData.language || 'en'} 
                onChange={handleChange}
                className="input-field"
              >
                <option value="en">English</option>
                <option value="ur">Urdu</option>
                <option value="ar">Arabic</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1"><Bi ur="بارکوڈ فارمٹ" en="Barcode Format" /></label>
              <select 
                name="barcode_format"
                value={formData.barcode_format || 'CODE128'} 
                onChange={handleChange}
                className="input-field"
              >
                <option value="CODE128">CODE128</option>
                <option value="CODE39">CODE39</option>
              </select>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
