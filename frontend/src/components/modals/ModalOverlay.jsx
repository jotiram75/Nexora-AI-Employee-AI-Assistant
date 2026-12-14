import React, { useEffect } from 'react';
import { X } from 'lucide-react';

const ModalOverlay = ({ onClose, title, children }) => {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Dialog'}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center sm:p-4"
    >
      <div className="w-full h-full sm:h-auto sm:max-h-[88dvh] sm:max-w-3xl bg-raised border-0 sm:border sm:border-line sm:rounded-card shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-line flex-shrink-0">
          <h3 className="text-base font-semibold text-fg">{title || 'Details'}</h3>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="p-2 rounded-control text-fg-muted hover:text-fg hover:bg-surface min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
};

export default ModalOverlay;
