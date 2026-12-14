import React from 'react';
import { User, Maximize2 } from 'lucide-react';

const ProfileSection = ({ user, stats, onExpand }) => {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm h-full flex flex-col overflow-hidden">
      <div className="flex items-center justify-between mb-3 flex-shrink-0">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-slate-50 rounded-lg">
            <User className="w-4 h-4 text-slate-600" />
          </div>
          <h3 className="font-semibold text-base text-slate-800">Profile</h3>
        </div>
        <button
          onClick={onExpand}
          className="p-1.5 hover:bg-slate-50 rounded-lg transition-colors"
          title="Expand"
        >
          <Maximize2 className="w-4 h-4 text-slate-600" />
        </button>
      </div>
      <div className="flex items-center gap-3 flex-shrink-0">
        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-base font-bold text-white flex-shrink-0">
          {user.fullName.split(' ').map(n => n[0]).join('')}
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="font-bold text-sm text-slate-800 truncate">{user.fullName}</h4>
          <p className="text-xs text-slate-600 truncate">@{user.username}</p>
        </div>
      </div>
    </div>
  );
};

export default ProfileSection;