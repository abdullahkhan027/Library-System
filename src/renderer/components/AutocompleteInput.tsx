import React, { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { api } from '../httpClient';
import { FormLabel } from './Bilingual';
import type { LookupKind, NameLookup } from '../../shared/types';

interface AutocompleteInputProps {
  kind: LookupKind;
  value: string;
  onChange: (value: string) => void;
  label: string;
  /** Urdu primary label; renders the bilingual form label when present */
  ur?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
}

export function AutocompleteInput({
  kind,
  value,
  onChange,
  label,
  ur,
  placeholder,
  required,
  disabled,
}: AutocompleteInputProps) {
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<NameLookup[]>([]);
  const [highlight, setHighlight] = useState(-1);
  const wrapRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const listId = `lookup-${kind}`;

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const search = (q: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      const res = await api.searchLookups(kind, q);
      if (res.success && res.data) {
        setResults(res.data);
        setHighlight(-1);
        setOpen(true);
      } else {
        setResults([]);
        setOpen(false);
      }
    }, 200);
  };

  const handleOpen = () => {
    if (disabled) return;
    setOpen(true);
    search(value);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlight(i => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight(i => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && highlight >= 0) {
      e.preventDefault();
      onChange(results[highlight].name);
      setOpen(false);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapRef} className="relative">
      {ur ? (
        <FormLabel ur={ur} en={label} required={required} />
      ) : (
        <label className="block text-sm font-medium text-text-secondary mb-1">{label}{required && ' *'}</label>
      )}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary pointer-events-none" />
        <input
          type="text"
          value={value}
          required={required}
          disabled={disabled}
          autoComplete="off"
          className="input-field w-full pl-9 pr-8"
          placeholder={placeholder || `Search ${label.toLowerCase()}...`}
          onChange={(e) => {
            onChange(e.target.value);
            search(e.target.value);
            setOpen(true);
          }}
          onFocus={handleOpen}
          onKeyDown={handleKeyDown}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
        />
        {value && !disabled && (
          <button
            type="button"
            onClick={() => { onChange(''); setOpen(false); }}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-surface text-text-secondary hover:text-text-primary"
            aria-label="Clear"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      {open && results.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute top-full left-0 right-0 mt-1 z-20 bg-surface border border-border rounded-lg shadow-xl max-h-44 overflow-y-auto"
        >
          {results.map((r, idx) => (
            <li
              key={r.id}
              role="option"
              aria-selected={idx === highlight}
              className={`px-3 py-2 text-sm cursor-pointer border-b border-border last:border-0 ${
                idx === highlight ? 'bg-primary/10 text-primary' : 'text-text-primary hover:bg-surface-hover'
              }`}
              onMouseDown={() => {
                onChange(r.name);
                setOpen(false);
              }}
            >
              {r.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
