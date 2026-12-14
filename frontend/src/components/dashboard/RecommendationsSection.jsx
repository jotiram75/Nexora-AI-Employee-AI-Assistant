import React from 'react';
import { Target, Maximize2 } from 'lucide-react';

const RecommendationsSection = ({ recommendations, user, loadDashboardData, onExpand }) => {
    return (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm h-full flex flex-col">
            <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-emerald-50 rounded-lg">
                        <Target className="w-4 h-4 text-emerald-600" />
                    </div>
                    <h3 className="font-semibold text-base text-slate-800">Skill Recommendations</h3>
                </div>
                <button
                    onClick={onExpand}
                    className="p-1.5 hover:bg-emerald-50 rounded-lg transition-colors"
                    title="Expand"
                >
                    <Maximize2 className="w-4 h-4 text-emerald-600" />
                </button>
            </div>
            <div className="space-y-2 mb-4 flex-1">
                {recommendations.length === 0 ? (
                    <div className="flex items-center justify-center h-full">
                        <p className="text-slate-500 text-xs text-center">No recommendations yet.</p>
                    </div>
                ) : (
                    recommendations.slice(0, 3).map((rec) => (
                        <div key={rec.id} className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                            <h4 className="font-semibold text-xs text-slate-800 mb-1 line-clamp-1">{rec.skill.name}</h4>
                            <div className="flex items-center gap-2">
                                <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-gradient-to-r from-emerald-500 to-teal-500"
                                        style={{ width: `${rec.score}%` }}
                                    />
                                </div>
                                <span className="text-xs text-slate-600">{rec.score}%</span>
                            </div>
                        </div>
                    ))
                )}
            </div>

            <button
                onClick={async () => {
                    try {
                        await recommendationAPI.generateRecommendations(user.id);
                        alert('Recommendations generated successfully!');
                        loadDashboardData();
                    } catch (e) {
                        alert('Error generating recommendations: ' + e.message);
                    }
                }}
                className="w-full py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-700 transition-colors"
            >
                Generate Recommendations
            </button>
        </div>
    );
};

export default RecommendationsSection;