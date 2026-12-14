import React from 'react';
import { User } from 'lucide-react';

const ProfileModalContent = ({ user, stats }) => {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-3 bg-slate-50 rounded-lg">
          <User className="w-6 h-6 text-slate-600" />
        </div>
        <h2 className="text-2xl font-bold text-slate-800">Profile Details</h2>
      </div>
      <div className="flex items-center gap-6 mb-8">
        <div className="w-24 h-24 rounded-full bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-3xl font-bold text-white flex-shrink-0">
          {user.fullName.split(' ').map(n => n[0]).join('')}
        </div>
        <div className="flex-1">
          <h3 className="text-2xl font-bold mb-1 text-slate-800">{user.fullName}</h3>
          <p className="text-slate-600">@{user.username}</p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex justify-between text-base py-3 border-b border-slate-200">
          <span className="text-slate-600">Email</span>
          <span className="text-slate-800 font-medium">{user.email}</span>
        </div>
        <div className="flex justify-between text-base py-3 border-b border-slate-200">
          <span className="text-slate-600">Department</span>
          <span className="text-slate-800 font-medium">{user.department}</span>
        </div>
        <div className="flex justify-between text-base py-3 border-b border-slate-200">
          <span className="text-slate-600">Level</span>
          <span className="text-slate-800 font-bold text-lg">{stats?.level || 0}</span>
        </div>
        <div className="flex justify-between text-base py-3 border-b border-slate-200">
          <span className="text-slate-600">Total Points</span>
          <span className="text-slate-800 font-bold text-lg">{stats?.totalPoints || 0}</span>
        </div>
        <div className="flex justify-between text-base py-3 border-b border-slate-200">
          <span className="text-slate-600">Messages Sent</span>
          <span className="text-slate-800 font-medium">{stats?.messagesSent || 0}</span>
        </div>
        <div className="flex justify-between text-base py-3">
          <span className="text-slate-600">Daily Streak</span>
          <span className="text-slate-800 font-medium">{stats?.dailyStreak || 0} days</span>
        </div>
      </div>
    </div>
  );
};

export default ProfileModalContent;