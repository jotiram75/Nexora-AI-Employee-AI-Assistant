import React from 'react';
import { MessageSquare, Plug, Workflow, Activity, Shield, Settings } from 'lucide-react';

const NavRail = ({ activeSection, onSelect, isAdmin }) => {
  const items = [
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    { id: 'integrations', label: 'Integrations', icon: Plug },
    { id: 'workflows', label: 'Workflows', icon: Workflow },
    { id: 'audit', label: 'Activity', icon: Activity },
    ...(isAdmin ? [{ id: 'admin', label: 'Admin', icon: Shield }] : []),
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <aside
      aria-label="Primary navigation"
      className="hidden sm:flex flex-col w-[68px] hover:w-48 transition-all duration-200 glass-panel border-y-0 border-l-0 py-4 px-2.5 gap-1.5 group overflow-hidden flex-shrink-0"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeSection === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-label={item.label}
            onClick={() => onSelect(item.id)}
            className={`relative min-h-[44px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium transition-all duration-150 whitespace-nowrap ${
              active
                ? 'bg-primary-gradient text-white shadow-md'
                : 'text-fg-muted hover:text-fg hover:bg-raised/80'
            }`}
          >
            <Icon className="w-[18px] h-[18px] flex-shrink-0" />
            <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-150">
              {item.label}
            </span>
          </button>
        );
      })}
    </aside>
  );
};

export default NavRail;
