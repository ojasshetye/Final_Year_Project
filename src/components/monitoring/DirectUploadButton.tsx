import React, { useId, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { useAppStore } from '../../context/AppStoreContext';
import type { DatasetCategory } from '../../types';
import { cn } from '../../utils/formatters';

export interface DirectUploadButtonProps {
  label?: string;
  size?: 'sm' | 'md';
  variant?: 'primary' | 'secondary' | 'ghost';
  locationId?: string;
  category?: DatasetCategory;
  className?: string;
  onUploaded?: () => void;
}

export function DirectUploadButton({
  label = 'Upload Video',
  size = 'md',
  variant = 'secondary',
  locationId,
  category,
  className,
  onUploaded,
}: DirectUploadButtonProps) {
  const { uploadDatasetVideos } = useAppStore();
  const inputId = useId();
  const [uploading, setUploading] = useState(false);

  const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    setUploading(true);
    try {
      await uploadDatasetVideos(files, { locationId, category });
      onUploaded?.();
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const sizeClass = size === 'sm' ? 'h-9 px-3 text-meta' : 'h-10 px-4 text-body';
  const variantClass =
    variant === 'primary'
      ? 'bg-accent-strong text-white hover:bg-accent-hover shadow-sm'
      : variant === 'ghost'
        ? 'bg-transparent text-content-secondary hover:bg-elevated hover:text-content'
        : 'border border-line bg-surface/80 text-content hover:bg-elevated';

  return (
    <label
      htmlFor={inputId}
      className={cn(
        'relative inline-flex cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-btn font-medium transition focus-within:ring-2 focus-within:ring-accent focus-within:ring-offset-2 focus-within:ring-offset-canvas',
        uploading && 'pointer-events-none opacity-65',
        sizeClass,
        variantClass,
        className,
      )}
    >
      <input
        id={inputId}
        type="file"
        accept="video/*,.mp4,.webm,.mov,.m4v,.ogg"
        multiple
        disabled={uploading}
        onChange={handleChange}
        className="sr-only"
      />
      {uploading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        <Upload className="h-4 w-4" aria-hidden="true" />
      )}
      <span>{uploading ? 'Uploading…' : label}</span>
    </label>
  );
}
