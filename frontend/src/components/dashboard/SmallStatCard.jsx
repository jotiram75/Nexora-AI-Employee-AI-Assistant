import React from 'react';

const SmallStatCard = ({ icon: Icon, label, value, color }) => {
  const colors = {
    blue: 'from-blue-50 to-blue-100 border-blue-200',
    green: 'from-emerald-50 to-emerald-100 border-emerald-200',
    amber: 'from-amber-50 to-amber-100 border-amber-200',
    indigo: 'from-indigo-50 to-indigo-100 border-indigo-200'
  };
  const iconColors = {
    blue: 'text-blue-600',
    green: 'text-emerald-600',
    amber: 'text-amber-600',
    indigo: 'text-indigo-600'
  };

  return (
    <div className={`bg-gradient-to-br ${colors[color]} border rounded-xl p-3`}>
      <Icon className={`w-4 h-4 ${iconColors[color]} mb-1.5`} />
      <div className="text-lg font-bold text-slate-800">{value}</div>
      <p className="text-xs text-slate-600">{label}</p>
    </div>
  );
};

export default SmallStatCard;