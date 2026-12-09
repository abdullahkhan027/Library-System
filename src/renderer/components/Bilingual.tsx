import React from 'react';

// ===========================
// UI labels
// The app renders English-only labels. The `ur` props are kept in the public
// signatures so existing call sites stay source-compatible, but they are
// intentionally ignored.
// ===========================

interface FormLabelProps {
  ur: string;
  en: string;
  required?: boolean;
  className?: string;
}

/** Field label: English only, same size/weight as before. */
export function FormLabel({ en, required, className = '' }: FormLabelProps) {
  return (
    <label className={`block text-sm font-medium mb-1 ${className}`}>
      <span className="text-text-primary">{en}</span>
      {required && <span className="text-danger"> *</span>}
    </label>
  );
}

interface BiProps {
  ur: string;
  en: string;
  /** Retained for source compatibility; labels render in English only. */
  stack?: boolean;
  required?: boolean;
  className?: string;
  enClassName?: string;
}

export function Bi({ en, required, className = '', enClassName = '' }: BiProps) {
  return (
    <span className={className}>
      <span className={enClassName || undefined}>
        {en}
        {required && <span className="text-danger"> *</span>}
      </span>
    </span>
  );
}
