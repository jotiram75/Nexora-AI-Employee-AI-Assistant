import React, { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';

const CommandBar = ({ open, onClose, actions = [] }) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) onClose();
      }
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const filtered = actions.filter((a) =>
    a.label.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center pt-20 p-4">
      <div className="w-full max-w-lg bg-raised border border-line rounded-card shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-line">
          <Search className="w-4 h-4 text-fg-muted" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command or jump to a section..."
            className="flex-1 bg-transparent text-sm text-fg placeholder:text-fg-placeholder focus:outline-none"
          />
          <button type="button" aria-label="Close command bar" onClick={onClose} className="p-1 text-fg-muted hover:text-fg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="max-h-72 overflow-y-auto p-2 space-y-1">
          {filtered.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => { a.run(); onClose(); }}
              className="w-full text-left px-3 py-2.5 rounded-control text-sm text-fg hover:bg-surface flex items-center justify-between"
            >
              <span>{a.label}</span>
              <span className="text-xs text-fg-muted">{a.hint}</span>
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="p-4 text-center text-xs text-fg-muted">No matching commands.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default CommandBar;
