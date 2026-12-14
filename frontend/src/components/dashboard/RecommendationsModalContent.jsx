import React from 'react';
import { Target } from 'lucide-react';
import { recommendationAPI } from '../../services/api';

const RecommendationsModalContent = ({ recommendations, user, loadDashboardData }) => {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-3 bg-emerald-50 rounded-lg">
          <Target className="w-6 h-6 text-emerald-600" />
        </div>
        <h2 className="text-2xl font-bold text-slate-800">All Recommendations</h2>
      </div>
      <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-2">
        {recommendations.length === 0 ? (
          <p className="text-slate-500 text-center py-8">No recommendations yet.</p>
        ) : (
          recommendations.map((rec) => (
            <div key={rec.id} className="bg-slate-50 border border-slate-200 rounded-lg p-6">
              <div className="mb-4">
                <h4 className="font-semibold text-lg mb-2 text-slate-800">{rec.skill.name}</h4>
                <p className="text-sm text-slate-600 mb-2">{rec.skill.description}</p>
                <p className="text-sm text-slate-500">{rec.reason}</p>
              </div>
              <div className="flex items-center gap-2 mb-4">
                <div className="flex-1 h-3 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-500"
                    style={{ width: `${rec.score}%` }}
                  />
                </div>
                <span className="text-sm text-slate-600 font-medium">{rec.score}%</span>
              </div>
              <button
                onClick={async () => {
                  try {
                    await recommendationAPI.startLearningSkill(user.id, rec.skill.id);
                    alert('Started learning: ' + rec.skill.name);
                    loadDashboardData();
                  } catch (e) {
                    alert('Error: ' + e.message);
                  }
                }}
                className="w-full py-3 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg text-sm font-medium text-emerald-700 transition-colors"
              >
                Start Learning
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default RecommendationsModalContent;