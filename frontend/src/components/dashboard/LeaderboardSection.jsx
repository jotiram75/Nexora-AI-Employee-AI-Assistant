import React from 'react';
import { TrendingUp, Maximize2 } from 'lucide-react';

const LeaderboardSection = ({ leaderboard, currentUserId, onExpand }) => {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm h-full flex flex-col overflow-hidden">
      <div className="flex items-center justify-between mb-3 flex-shrink-0">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-indigo-50 rounded-lg">
            <TrendingUp className="w-4 h-4 text-indigo-600" />
          </div>
          <h3 className="font-semibold text-base text-slate-800">Leaderboard</h3>
        </div>
        <button
          onClick={onExpand}
          className="p-1.5 hover:bg-indigo-50 rounded-lg transition-colors"
          title="Expand"
        >
          <Maximize2 className="w-4 h-4 text-indigo-600" />
        </button>
      </div>
      <div className="flex-1 min-h-0 space-y-2">
        {leaderboard.slice(0, 5).map((member, index) => (
          <div
            key={member.id}
            className={`flex items-center gap-2 p-2 rounded-lg transition-colors ${
              member.id === currentUserId ? 'bg-blue-50 border border-blue-200' : 'bg-slate-50'
            }`}
          >
            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
              index === 0 ? 'bg-amber-100 text-amber-700' :
                index === 1 ? 'bg-slate-200 text-slate-700' :
                  index === 2 ? 'bg-orange-100 text-orange-700' :
                    'bg-slate-100 text-slate-600'
            }`}>
              {index + 1}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-xs text-slate-800 truncate">{member.fullName}</p>
            </div>
            <div className="text-right flex-shrink-0">
              <p className="font-semibold text-xs text-slate-800">{member.totalPoints}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default LeaderboardSection;