import React from 'react';
import { MessageSquare, Calendar, CheckSquare, BookOpen, MoreHorizontal } from 'lucide-react';

const BottomTabBar = ({ activeTab, onSelectTab, onOpenMore }) => {
  const tabs = [
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    { id: 'today', label: 'Today', icon: Calendar },
    { id: 'tasks', label: 'Tasks', icon: CheckSquare },
    { id: 'learn', label: 'Learn', icon: BookOpen },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="sm:hidden flex items-center justify-around bg-surface border-t border-line px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] flex-shrink-0"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelectTab(tab.id)}
            className={`min-h-[44px] min-w-[44px] flex flex-col items-center justify-center px-2 rounded-control text-[11px] font-medium ${
              active ? 'text-link' : 'text-fg-muted'
            }`}
          >
            <Icon className="w-5 h-5 mb-0.5" />
            <span>{tab.label}</span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={onOpenMore}
        className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center px-2 rounded-control text-[11px] font-medium text-fg-muted"
      >
        <MoreHorizontal className="w-5 h-5 mb-0.5" />
        <span>More</span>
      </button>
    </nav>
  );
};

export default BottomTabBar;
