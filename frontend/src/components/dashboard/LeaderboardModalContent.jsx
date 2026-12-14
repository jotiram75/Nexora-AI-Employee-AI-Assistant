import React from 'react';
import { TrendingUp } from 'lucide-react';

const LeaderboardModalContent = ({ leaderboard, currentUserId }) => {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-3 bg-indigo-50 rounded-lg">
          <TrendingUp className="w-6 h-6 text-indigo-600" />
        </div>
        <h2 className="text-2xl font-bold text-slate-800">Full Leaderboard</h2>
      </div>
      <div className="space-y-3 max-h-[70vh] overflow-y-auto pr-2">
        {leaderboard.map((member, index) => (
          <div
            key={member.id}
            className={`flex items-center gap-4 p-4 rounded-lg transition-colors ${
              member.id === currentUserId ? 'bg-blue-50 border-2 border-blue-200' : 'bg-slate-50 border border-slate-200'
            }`}
          >
            <div className={`w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold flex-shrink-0 ${
              index === 0 ? 'bg-amber-100 text-amber-700' :
                index === 1 ? 'bg-slate-200 text-slate-700' :
                  index === 2 ? 'bg-orange-100 text-orange-700' :
                    'bg-slate-100 text-slate-600'
            }`}>
              {index + 1}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-lg text-slate-800 truncate">{member.fullName}</p>
              <p className="text-sm text-slate-600 truncate">{member.department}</p>
            </div>
            <div className="text-right flex-shrink-0">
              <p className="font-bold text-xl text-slate-800">{member.totalPoints}</p>
              <p className="text-sm text-slate-500">Level {member.level}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default LeaderboardModalContent;