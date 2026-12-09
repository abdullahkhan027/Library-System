import React, { useEffect, useState } from 'react';
import { useBackupStore } from '../stores/backupStore';
import { useLibraryStore } from '../stores/libraryStore';
import { Database, Download, Upload, AlertTriangle, RefreshCw } from 'lucide-react';
import { Bi } from '../components/Bilingual';
import { formatDbDate } from '../../shared/utils';

export default function BackupPage() {
  const { backups, loading, fetchBackups, createBackup, restoreBackup, exportDatabase } = useBackupStore();
  const { libraries, activeId } = useLibraryStore();
  const activeLibrary = libraries.find(l => l.id === activeId);
  const [actionLoading, setActionLoading] = useState(false);
  const [exportPath, setExportPath] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    fetchBackups();
  }, []);

  const showMessage = (type: 'success' | 'error', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 4000);
  };

  const handleCreate = async () => {
    setActionLoading(true);
    const ok = await createBackup();
    setActionLoading(false);
    if (ok) showMessage('success', 'Backup created successfully in data/backups/ folder.');
    else showMessage('error', 'Failed to create backup.');
  };

  const handleRestore = async (filepath: string) => {
    if (!window.confirm('WARNING: Restoring a backup will overwrite all current data. Are you absolutely sure?')) return;
    setActionLoading(true);
    const ok = await restoreBackup(filepath);
    setActionLoading(false);
    if (ok) showMessage('success', 'Database restored successfully!');
    else showMessage('error', 'Failed to restore backup.');
  };

  const handleExport = async () => {
    if (!exportPath.trim()) {
      showMessage('error', 'Please enter an export file path (e.g. C:\\Users\\YourName\\Desktop\\library_export.db)');
      return;
    }
    setActionLoading(true);
    const ok = await exportDatabase(exportPath.trim());
    setActionLoading(false);
    if (ok) showMessage('success', `Database exported to: ${exportPath}`);
    else showMessage('error', 'Export failed. Check the path and try again.');
  };

  const formatBytes = (bytes: number) => {
    if (!bytes) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="p-8 h-full flex flex-col overflow-y-auto">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-primary flex items-center gap-2">
            <Database className="w-8 h-8" />
            <Bi ur="ڈیٹابیس بیک اپ و بحالی" en="Database Backup & Restore" />
          </h1>
          <p className="text-text-secondary mt-1">
            <Bi ur="ڈیٹا کے نقصان سے بچاؤ کے لیے بیک اپ منظم کریں" en="Manage system backups to prevent data loss" />
            {activeLibrary && (
              <span className="block text-xs mt-1">
                <Bi ur="فعال کتب خانہ:" en="Active library:" />{' '}
                <span className="font-semibold text-text-primary">{activeLibrary.name}</span>
              </span>
            )}
          </p>
        </div>
        <button
          className="btn-primary flex items-center gap-2"
          onClick={handleCreate}
          disabled={actionLoading}
        >
          <Database className="w-5 h-5" />
          {actionLoading ? <Bi ur="کام ہو رہا ہے…" en="Working…" /> : <Bi ur="بیک اپ بنائیں" en="Create Backup" />}
        </button>
      </div>

      {message && (
        <div className={`mb-6 p-4 rounded-lg border ${message.type === 'success' ? 'bg-success/10 border-success/20 text-success' : 'bg-danger/10 border-danger/20 text-danger'}`}>
          {message.text}
        </div>
      )}

      <div className="glass-panel p-6 border-l-4 border-l-yellow-500 mb-6 flex gap-4 items-start">
        <AlertTriangle className="w-6 h-6 text-yellow-500 flex-shrink-0 mt-1" />
        <div>
          <h3 className="font-bold text-yellow-400 mb-1"><Bi ur="اہم اطلاع" en="Important Notice" /></h3>
          <p className="text-sm text-text-secondary">
            Backups are automatically saved in the <code className="bg-surface px-1 rounded">data/backups/</code> folder inside the project and contain only the active library's data.
            To export to another location, enter a full file path below and click Export.
          </p>
        </div>
      </div>

      {/* Export section */}
      <div className="glass-panel p-6 mb-6">
        <h2 className="font-bold text-lg mb-4 flex items-center gap-2">
          <Download className="w-5 h-5 text-text-secondary" />
          <Bi ur="ڈیٹابیس کسی اور راستے پر برآمد" en="Export Database to Custom Path" />
        </h2>
        <div className="flex gap-3">
          <input
            type="text"
            className="input-field flex-1"
            placeholder="e.g. C:\Users\YourName\Desktop\library_export.db"
            value={exportPath}
            onChange={e => setExportPath(e.target.value)}
          />
          <button
            className="btn-secondary flex items-center gap-2 whitespace-nowrap"
            onClick={handleExport}
            disabled={actionLoading}
          >
            <Download className="w-5 h-5" />
            <Bi ur="برآمد" en="Export" />
          </button>
        </div>
      </div>

      <div className="glass-panel flex-1 overflow-hidden flex flex-col">
        <div className="p-4 border-b border-border bg-surface flex justify-between items-center">
          <h2 className="font-bold text-lg"><Bi ur="بیک اپ کی تاریخ" en="Backup History" /></h2>
          <button onClick={fetchBackups} className="p-2 hover:bg-surface-hover rounded text-text-secondary hover:text-text-primary transition-colors">
            <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
        <div className="overflow-x-auto flex-1 p-4">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-text-secondary text-sm border-b border-border">
                <th className="pb-3 font-medium"><Bi ur="تاریخ و وقت" en="Date & Time" /></th>
                <th className="pb-3 font-medium"><Bi ur="فائل کا نام" en="Filename" /></th>
                <th className="pb-3 font-medium"><Bi ur="حجم" en="Size" /></th>
                <th className="pb-3 font-medium text-right"><Bi ur="کارروائی" en="Action" /></th>
              </tr>
            </thead>
            <tbody>
              {backups.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-text-secondary">
                    <Bi ur="ابھی کوئی بیک اپ موجود نہیں — شروع کرنے کے لیے ایک بنائیں" en="No backups found. Create one to get started." />
                  </td>
                </tr>
              ) : (
                backups.map((backup) => (
                  <tr key={backup.id} className="border-b border-border hover:bg-surface/50 transition-colors">
                    <td className="py-4 font-medium">{formatDbDate(backup.created_at, 'MMM dd, yyyy h:mm a')}</td>
                    <td className="py-4 text-text-secondary font-mono text-sm">{backup.filename}</td>
                    <td className="py-4 text-text-secondary">{formatBytes(backup.file_size)}</td>
                    <td className="py-4 text-right">
                      <button
                        onClick={() => handleRestore(backup.filepath)}
                        disabled={actionLoading}
                        className="inline-flex items-center gap-1 px-3 py-1 bg-yellow-500/10 text-yellow-400 hover:bg-yellow-500/20 border border-yellow-500/20 rounded text-sm font-medium transition-colors"
                      >
                        <Upload className="w-4 h-4" />
                        <Bi ur="بحالی کریں" en="Restore" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
