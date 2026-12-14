import React from 'react';
import { Trophy, Maximize2 } from 'lucide-react';

const AchievementsSection = ({ achievements, onExpand }) => {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm h-full flex flex-col overflow-hidden">
      <div className="flex items-center justify-between mb-3 flex-shrink-0">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-amber-50 rounded-lg">
            <Trophy className="w-4 h-4 text-amber-600" />
          </div>
          <h3 className="font-semibold text-base text-slate-800">Achievements</h3>
        </div>
        <button
          onClick={onExpand}
          className="p-1.5 hover:bg-amber-50 rounded-lg transition-colors"
          title="Expand"
        >
          <Maximize2 className="w-4 h-4 text-amber-600" />
        </button>
      </div>
      <div className="flex-1 min-h-0 space-y-2">
        {achievements.length === 0 ? (
          <p className="text-slate-500 text-xs">No achievements yet.</p>
        ) : (
          achievements.slice(0, 2).map((achievement) => (
            <div key={achievement.id} className="bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div className="flex items-start justify-between mb-2">
                <h4 className="font-semibold text-xs text-slate-800 flex-1 line-clamp-1">{achievement.achievement?.name || achievement.name}</h4>
                {achievement.completed && (
                  <span className="text-xs bg-emerald-50 text-emerald-600 px-2 py-0.5 rounded ml-2">✓</span>
                )}
              </div>
              <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-orange-500"
                  style={{ width: `${(achievement.progress || 0) * 100}%` }}
                />
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default AchievementsSection;