import React, { useState } from 'react';
import { authAPI, enhancedChatAPI, userAPI } from '../../services/api';

const SettingsModalContent = ({ user, setUser, theme, onChangeTheme, onLogout }) => {
  const [locale, setLocale] = useState(user?.locale || 'en');
  const [timezone, setTimezone] = useState(
    user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  );
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState('');

  const savePreferences = async (e) => {
    e.preventDefault();
    try {
      const updated = await userAPI.updatePreferences(user.id, { locale, timezone });
      setUser(updated);
      localStorage.setItem('user', JSON.stringify(updated));
      setMsg('Preferences saved.');
    } catch (err) {
      setMsg(err.message);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    try {
      const res = await authAPI.changePassword({ userId: user.id, currentPassword, newPassword });
      setMsg(res?.message || 'Password updated.');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setMsg(err.message);
    }
  };

  const handleClearSyncedData = async () => {
    if (!window.confirm('Clear all your indexed emails, meetings, and app data from RAG?')) return;
    try {
      await enhancedChatAPI.clearAppData(String(user.id));
      setMsg('Synced app data cleared.');
    } catch (err) {
      setMsg(err.message);
    }
  };

  return (
    <div className="space-y-6 text-sm text-fg">
      {msg && (
        <div className="p-3 rounded-control bg-info-fg/15 border border-info-fg/30 text-xs text-info-fg">
          {msg}
        </div>
      )}

      {/* Theme */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold text-fg-muted uppercase tracking-wider">Appearance</h4>
        <div className="grid grid-cols-3 gap-2">
          {['midnight', 'daylight', 'system'].map((th) => (
            <button
              key={th}
              type="button"
              onClick={() => onChangeTheme(th)}
              className={`min-h-[40px] rounded-control border text-xs font-medium capitalize ${
                theme === th ? 'border-primary-from bg-primary-from/15 text-fg' : 'border-line text-fg-muted'
              }`}
            >
              {th}
            </button>
          ))}
        </div>
      </div>

      {/* Locale & Timezone */}
      <form onSubmit={savePreferences} className="space-y-3 border-t border-line pt-4">
        <h4 className="text-xs font-semibold text-fg-muted uppercase tracking-wider">Locale &amp; Timezone</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-fg-muted mb-1">Language</label>
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value)}
              className="w-full min-h-[42px] bg-input border border-line rounded-control px-3 text-xs text-fg"
            >
              <option value="en">English (en)</option>
              <option value="fr">Français (fr)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-fg-muted mb-1">Timezone</label>
            <input
              type="text"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full min-h-[42px] bg-input border border-line rounded-control px-3 text-xs text-fg"
            />
          </div>
        </div>
        <button type="submit" className="px-4 py-2 rounded-control bg-primary-gradient text-white text-xs font-semibold">
          Save Preferences
        </button>
      </form>

      {/* Change Password */}
      <form onSubmit={handlePasswordChange} className="space-y-3 border-t border-line pt-4">
        <h4 className="text-xs font-semibold text-fg-muted uppercase tracking-wider">Security</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current password"
            className="min-h-[42px] bg-input border border-line rounded-control px-3 text-xs text-fg placeholder:text-fg-placeholder"
          />
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (8+ chars, letter + digit)"
            className="min-h-[42px] bg-input border border-line rounded-control px-3 text-xs text-fg placeholder:text-fg-placeholder"
          />
        </div>
        <button type="submit" className="px-4 py-2 rounded-control bg-raised border border-line text-xs font-medium text-fg hover:border-line-strong">
          Change Password
        </button>
      </form>

      {/* Data Controls */}
      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        <button
          type="button"
          onClick={handleClearSyncedData}
          className="px-4 py-2 rounded-control border border-danger-fg/40 text-danger-fg text-xs font-medium hover:bg-danger-solid/10"
        >
          Clear my synced data
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="px-4 py-2 rounded-control border border-line text-fg-muted text-xs font-medium hover:text-fg"
        >
          Sign out of all devices
        </button>
      </div>
    </div>
  );
};

export default SettingsModalContent;
