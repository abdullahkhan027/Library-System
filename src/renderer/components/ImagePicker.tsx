import React, { useRef, useEffect, useState } from 'react';
import { Camera, Upload, X, Clipboard, Image as ImageIcon } from 'lucide-react';
import { toast } from '../stores/toastStore';

interface ImagePickerProps {
  value: string | null;
  onChange: (value: string | null) => void;
  label: string;
  description?: string;
}

// Phone photos are several MB and are stored inline as base64 in the database;
// they are downscaled/compressed before they ever reach the API (the JSON body
// limit is 25mb and huge payloads make every list response slow).
const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.82;
const MAX_INPUT_BYTES = 15 * 1024 * 1024;

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function fileToCompressedBase64(file: File): Promise<string> {
  const dataUrl = await fileToBase64(file);
  if (file.type === 'image/gif') return dataUrl; // keep animations intact
  try {
    const img = await loadImage(dataUrl);
    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
    if (scale === 1 && dataUrl.length < 1_200_000) return dataUrl;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.fillStyle = '#ffffff'; // flat background for transparent PNG → JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  } catch {
    return dataUrl;
  }
}

export function ImagePicker({ value, onChange, label, description }: ImagePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  // Paste handler
  useEffect(() => {
    const handler = (e: ClipboardEvent) => {
      if (!dropRef.current) return;
      const rect = dropRef.current.getBoundingClientRect();
      // Only handle paste when this picker has focus (last clicked within)
      const active = document.activeElement;
      if (active && dropRef.current.contains(active)) {
        const items = e.clipboardData?.items;
        if (items) {
          for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (item.type.startsWith('image/')) {
              e.preventDefault();
              const file = item.getAsFile();
              if (file) handleImageFile(file);
              return;
            }
          }
        }
      }
    };
    document.addEventListener('paste', handler);
    return () => document.removeEventListener('paste', handler);
  }, [onChange]);

  const handleImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    if (file.size > MAX_INPUT_BYTES) {
      toast.error('Image is too large', 'Please choose an image under 15 MB.');
      return;
    }
    fileToCompressedBase64(file)
      .then(base64 => onChange(base64))
      .catch(() => toast.error('Could not read image', file.name));
  };

  const handleFile = (file: File) => {
    if (file && file.type.startsWith('image/')) {
      handleImageFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  return (
    <div ref={dropRef} tabIndex={0} className="outline-none">
      <label className="block text-sm font-medium text-text-secondary mb-2">{label}</label>
      {description && <p className="text-xs text-text-secondary/60 mb-2">{description}</p>}

      {value ? (
        <div className="relative group">
          <img
            src={value}
            alt={label}
            className="w-full h-40 object-cover rounded-lg border border-border bg-background"
          />
          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex items-center gap-1 px-3 py-1.5 bg-white/20 hover:bg-white/30 text-white rounded-lg text-xs font-medium transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              Change
            </button>
            <button
              type="button"
              onClick={() => onChange(null)}
              className="flex items-center gap-1 px-3 py-1.5 bg-red-500/60 hover:bg-red-500/80 text-white rounded-lg text-xs font-medium transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              Remove
            </button>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
          />
        </div>
      ) : (
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => inputRef.current?.click()}
          className={`w-full h-40 flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed cursor-pointer transition-all ${
            isDragOver
              ? 'border-primary bg-primary/10'
              : 'border-border hover:border-primary/50 hover:bg-surface-hover'
          }`}
        >
          {isDragOver ? (
            <>
              <ImageIcon className="w-8 h-8 text-primary" />
              <span className="text-sm text-primary font-medium">Drop image here</span>
            </>
          ) : (
            <>
              <Camera className="w-8 h-8 text-text-secondary" />
              <span className="text-sm text-text-secondary font-medium">Click to browse</span>
              <span className="text-xs text-text-secondary/60 flex items-center gap-1">
                <Clipboard className="w-3 h-3" /> or paste from clipboard (Ctrl+V)
              </span>
              <span className="text-xs text-text-secondary/60">or drag & drop an image</span>
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
          />
        </div>
      )}
    </div>
  );
}
