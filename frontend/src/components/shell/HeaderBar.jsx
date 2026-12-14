import React, { useState } from 'react';
import { Bell, Search, Sparkles, ChevronDown, Sun, Moon, Monitor, Settings, LogOut, User as UserIcon, PanelRight } from 'lucide-react';
import { APP_NAME } from '../common/constants';

const HeaderBar = ({
  user,
  stats,
  integrations = [],
  systemStatus,
  pendingCount = 0,
  startingSoonCount = 0,
  theme,
  onChangeTheme,
  onOpenCommandBar,
  onOpenIntegrations,
  onOpenSettings,
  onOpenProfile,
  onToggleInspectorDrawer,
  onLogout,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  const connected = integrations.filter((i) => i.status === 'CONNECTED');
  const allHealthy = systemStatus?.api === 'healthy' && systemStatus?.rag === 'healthy';
  const initials = (user?.fullName || user?.username || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="flex-shrink-0 glass-panel border-t-0 border-x-0 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 z-30">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-primary-gradient flex items-center justify-center flex-shrink-0">
          <Sparkles className="w-4 h-4 text-white" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-sm sm:text-base font-bold tracking-tight text-fg truncate">{APP_NAME}</h1>
            <span
              title={`API: ${systemStatus?.api || 'unknown'} | RAG: ${systemStatus?.rag || 'unknown'} | LLM: ${systemStatus?.llm || 'unknown'}`}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                allHealthy
                  ? 'border-success-fg/30 bg-success-solid/15 text-success-fg'
                  : 'border-danger-fg/30 bg-danger-solid/15 text-danger-fg'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${allHealthy ? 'bg-success-fg animate-pulse' : 'bg-danger-fg'}`} />
              <span className="hidden sm:inline">{allHealthy ? 'Online' : 'Degraded'}</span>
            </span>
          </div>
          <p className="text-[11px] text-fg-muted truncate">
            {user?.department || 'General'} • Level {stats?.level || user?.level || 1}
          </p>
        </div>
      </div>

      {/* Connected Pills */}
      <div className="hidden md:flex items-center gap-1.5">
        {connected.slice(0, 3).map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={onOpenIntegrations}
            className="px-3 py-1 rounded-full glass-card text-xs text-fg flex items-center gap-1.5"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-success-fg" />
            <span>{c.displayName}</span>
          </button>
        ))}
        {connected.length > 3 && (
          <button
            type="button"
            onClick={onOpenIntegrations}
            className="px-2.5 py-1 rounded-full glass-card text-xs text-fg-muted hover:text-fg"
          >
            +{connected.length - 3}
          </button>
        )}
        {connected.length === 0 && (
          <button
            type="button"
            onClick={onOpenIntegrations}
            className="px-3 py-1 rounded-full glass-card text-xs text-fg-muted hover:text-fg"
          >
            + Connect tools
          </button>
        )}
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenIntegrations}
          className="md:hidden px-2.5 py-1.5 rounded-full glass-card text-[11px] text-fg flex items-center gap-1.5 min-h-[36px]"
        >
          <span className={`w-1.5 h-1.5 rounded-full ${connected.length > 0 ? 'bg-success-fg' : 'bg-fg-muted'}`} />
          <span>{connected.length} live</span>
        </button>

        <button
          type="button"
          aria-label="Open command bar"
          onClick={onOpenCommandBar}
          className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-input/90 border border-line hover:border-line-strong text-xs text-fg-muted hover:text-fg min-h-[36px] transition-colors"
        >
          <Search className="w-3.5 h-3.5" />
          <span>Search</span>
          <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-raised border border-line text-fg-muted">⌘K</kbd>
        </button>

        <button
          type="button"
          aria-label="Open Today inspector"
          onClick={onToggleInspectorDrawer}
          className="hidden sm:flex lg:hidden items-center gap-1.5 px-3 py-1.5 rounded-full glass-card text-xs text-fg min-h-[36px]"
        >
          <PanelRight className="w-4 h-4" />
          <span>Inspector</span>
        </button>

        <button
          type="button"
          aria-label="Notifications"
          onClick={onToggleInspectorDrawer}
          className="relative p-2 rounded-full glass-card text-fg-muted hover:text-fg min-h-[38px] min-w-[38px] flex items-center justify-center"
        >
          <Bell className="w-4 h-4" />
          {(pendingCount + startingSoonCount) > 0 && (
            <span className="absolute -top-0.5 -right-0.5 px-1.5 bg-warning-line text-canvas text-[10px] font-bold rounded-full">
              {pendingCount + startingSoonCount}
            </span>
          )}
        </button>

        {/* Avatar Menu */}
        <div className="relative">
          <button
            type="button"
            aria-label="User menu"
            onClick={() => setMenuOpen(!menuOpen)}
            className="flex items-center gap-1.5 p-1 pr-2.5 rounded-full glass-card min-h-[38px]"
          >
            <span className="w-7 h-7 rounded-full bg-primary-gradient text-white text-xs font-bold flex items-center justify-center">
              {initials}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-fg-muted" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-60 bg-raised border border-line rounded-2xl shadow-2xl p-2 z-50 space-y-1">
              <div className="px-3 py-2 border-b border-line">
                <p className="text-xs font-semibold text-fg truncate">{user?.fullName}</p>
                <p className="text-[11px] text-fg-muted truncate">@{user?.username} • {user?.department}</p>
              </div>
              <button
                type="button"
                onClick={() => { setMenuOpen(false); onOpenProfile(); }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-fg hover:bg-surface"
              >
                <UserIcon className="w-3.5 h-3.5" /> Profile &amp; Progress
              </button>
              <button
                type="button"
                onClick={() => { setMenuOpen(false); onOpenSettings(); }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-fg hover:bg-surface"
              >
                <Settings className="w-3.5 h-3.5" /> Settings
              </button>
              <div className="px-3 py-2 border-t border-b border-line">
                <p className="text-[10px] uppercase tracking-wider text-fg-muted mb-1.5">Theme</p>
                <div className="grid grid-cols-3 gap-1">
                  {[
                    { id: 'midnight', icon: Moon, label: 'Dark' },
                    { id: 'daylight', icon: Sun, label: 'Light' },
                    { id: 'system', icon: Monitor, label: 'Auto' },
                  ].map((th) => {
                    const Icon = th.icon;
                    return (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => onChangeTheme(th.id)}
                        className={`py-1.5 rounded-lg text-[11px] flex items-center justify-center gap-1 border ${
                          theme === th.id ? 'border-primary-from text-fg bg-primary-from/15' : 'border-line text-fg-muted'
                        }`}
                      >
                        <Icon className="w-3 h-3" /> {th.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setMenuOpen(false); onLogout(); }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-danger-fg hover:bg-danger-solid/15"
              >
                <LogOut className="w-3.5 h-3.5" /> Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default HeaderBar;
