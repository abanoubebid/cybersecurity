import React, { useEffect } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { CardImage } from '../types';

interface ImageZoomModalProps {
  image: CardImage | null;
  onClose: () => void;
}

export const ImageZoomModal: React.FC<ImageZoomModalProps> = ({ image, onClose }) => {
  useEffect(() => {
    if (!image) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [image, onClose]);

  if (!image) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Zoomed card image"
      onClick={onClose}
    >
      <div
        className="relative max-w-4xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close image zoom"
          className="absolute top-3 right-3 z-10 p-2 rounded-full bg-slate-900/70 hover:bg-slate-900 text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="bg-slate-950 flex items-center justify-center max-h-[78vh] overflow-auto">
          <img
            src={image.url}
            alt={image.name || 'Card illustration'}
            className="max-w-full max-h-[76vh] object-contain"
          />
        </div>

        <div className="px-4 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div>
            <span className="font-semibold text-[#111c33]">{image.source}</span>
            {' • '}
            <span>{image.license}</span>
            {image.author ? <span>{` • ${image.author}`}</span> : null}
          </div>
          {image.sourceUrl && (
            <a
              href={image.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#2563eb] hover:underline font-semibold"
            >
              <span>View Source</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
