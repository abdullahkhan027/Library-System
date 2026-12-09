import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { X } from 'lucide-react';
import { useStudentStore } from '../stores/studentStore';
import { useSettingsStore } from '../stores/settingsStore';
import { toast } from '../stores/toastStore';
import { FormLabel, Bi } from './Bilingual';

// Spec member form: Name, Member Number, Phone, Address, Note (+ Status only when
// enable_member_status is on). Anything not in this schema is never sent, so
// father_name / admission_number / course / class_name / cnic stay untouched.
const studentSchema = z.object({
  name: z.string().min(1, 'Member name is required'),
  student_id: z.string().default(''),
  phone: z.string().default(''),
  address: z.string().default(''),
  note: z.string().default(''),
  status: z.string().default('active'),
});

type StudentFormData = z.infer<typeof studentSchema>;

interface StudentModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentToEdit?: any | null;
}

export function StudentModal({ isOpen, onClose, studentToEdit }: StudentModalProps) {
  const { createStudent, updateStudent } = useStudentStore();
  const settings = useSettingsStore(s => s.settings);
  const showStatus = settings.enable_member_status !== '0';
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<StudentFormData>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(studentSchema) as any,
    defaultValues: {
      name: '',
      student_id: '',
      phone: '',
      address: '',
      note: '',
      status: 'active',
    },
  });

  useEffect(() => {
    if (isOpen) useSettingsStore.getState().fetchSettings();
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && studentToEdit) {
      reset({
        name: studentToEdit.name || '',
        student_id: studentToEdit.student_id || '',
        phone: studentToEdit.phone || '',
        address: studentToEdit.address || '',
        note: studentToEdit.note || '',
        status: studentToEdit.status || 'active',
      });
    } else if (isOpen) {
      reset({ name: '', student_id: '', phone: '', address: '', note: '', status: 'active' });
    }
  }, [isOpen, studentToEdit, reset]);

  if (!isOpen) return null;

  const onSubmit = async (data: StudentFormData) => {
    setLoading(true);
    setError(null);

    // Never send status when the setting hides it — otherwise a hidden status
    // would silently reset every member to "active". A blank member number means
    // "auto-generate" on create and "keep the current one" on edit.
    const payload: Partial<StudentFormData> = { ...data };
    if (!showStatus) delete payload.status;
    if (!payload.student_id) delete payload.student_id;

    let success = false;
    if (studentToEdit) {
      success = await updateStudent(studentToEdit.id, payload);
    } else {
      success = await createStudent(payload);
    }

    setLoading(false);

    if (success) {
      toast.success(studentToEdit ? 'Member updated' : 'Member added', data.name);
      onClose();
    } else {
      setError(useStudentStore.getState().error || (studentToEdit ? 'Failed to update member.' : 'Failed to create member.'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="bg-surface rounded-xl shadow-2xl w-full max-w-lg border border-border overflow-hidden">
        <div className="flex justify-between items-center p-6 border-b border-border bg-surface-hover/30">
          <h2 className="text-xl font-bold text-primary">
            {studentToEdit ? <Bi ur="ممبر میں تبدیلی" en="Edit Member" /> : <Bi ur="نیا ممبر" en="Add New Member" />}
          </h2>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-surface transition-colors text-text-secondary hover:text-text-primary">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="p-6">
          {error && (
            <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <FormLabel ur="ممبر کا نام" en="Name" required />
              <input type="text" {...register('name')} className={`input-field w-full ${errors.name ? 'border-red-500' : ''}`} placeholder="Member's full name" />
              {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name.message}</p>}
            </div>

            <div>
              <FormLabel ur="ممبر نمبر" en="Member Number" required />
              <input
                type="text"
                {...register('student_id')}
                className={`input-field w-full font-mono ${errors.student_id ? 'border-red-500' : ''}`}
                placeholder="STD-00001"
              />
              <p className="text-xs text-text-secondary mt-1">
                leave blank to auto-generate
              </p>
              {errors.student_id && <p className="text-xs text-red-500 mt-1">{errors.student_id.message}</p>}
            </div>

            <div>
              <FormLabel ur="فون نمبر" en="Phone" />
              <input type="text" {...register('phone')} className="input-field w-full" />
            </div>

            <div>
              <FormLabel ur="پتہ" en="Address" />
              <textarea {...register('address')} className="input-field w-full h-20 resize-none" />
            </div>

            <div>
              <FormLabel ur="نوٹ" en="Note" />
              <textarea {...register('note')} className="input-field w-full h-20 resize-none" placeholder="Optional note about this member..." />
            </div>

            {showStatus && (
              <div>
                <FormLabel ur="حیثیت" en="Status" />
                <select {...register('status')} className="input-field w-full">
                  <option value="active">Active</option>
                  <option value="graduated">Graduated</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            )}
          </div>

          <div className="mt-8 flex justify-end gap-3">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors">
              <Bi ur="منسوخ" en="Cancel" />
            </button>
            <button type="submit" disabled={loading} className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed">
              {loading ? 'Saving...' : studentToEdit ? <Bi ur="تبدیلیاں محفوظ کریں" en="Save Changes" /> : <Bi ur="ممبر شامل کریں" en="Add Member" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
