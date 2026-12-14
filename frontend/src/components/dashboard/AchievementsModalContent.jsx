import React from 'react';
import { Trophy } from 'lucide-react';

const AchievementsModalContent = ({ achievements }) => {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-3 bg-amber-50 rounded-lg">
          <Trophy className="w-6 h-6 text-amber-600" />
        </div>
        <h2 className="text-2xl font-bold text-slate-800">All Achievements</h2>
      </div>
      <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-2">
        {achievements.length === 0 ? (
          <p className="text-slate-500 text-center py-8">No achievements yet.</p>
        ) : (
          achievements.map((achievement) => (
            <div key={achievement.id} className="bg-slate-50 border border-slate-200 rounded-lg p-6">
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1">
                  <h4 className="font-semibold text-lg mb-2 text-slate-800">{achievement.achievement?.name || achievement.name}</h4>
                  <p className="text-sm text-slate-600">{achievement.achievement?.description || achievement.description}</p>
                </div>
                {achievement.completed && (
                  <span className="text-sm bg-emerald-50 text-emerald-600 px-3 py-1 rounded ml-3">✓ Completed</span>
                )}
              </div>
              <div className="mb-3">
                <div className="h-3 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-orange-500"
                    style={{ width: `${(achievement.progress || 0) * 100}%` }}
                  />
                </div>
              </div>
              <p className="text-sm text-slate-500">{Math.round((achievement.progress || 0) * 100)}% complete • {achievement.achievement?.pointsReward || achievement.pointsReward} points reward</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default AchievementsModalContent;