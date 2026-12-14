import React from 'react';
import ChatSection from './ChatSection';
import RecommendationsSection from './RecommendationsSection';
import AchievementsSection from './AchievementsSection';
import LeaderboardSection from './LeaderboardSection';
import ProfileSection from './ProfileSection';
import SmallStatCard from './SmallStatCard';
import { Target, MessageSquare, Trophy, TrendingUp } from 'lucide-react';

const Dashboard = ({
  user,
  stats,
  recommendations,
  achievements,
  leaderboard,
  chatMessages,
  chatInput,
  setChatInput,
  sendMessage,
  sendingMessage,
  handleKeyPress,
  setActiveModal,
  showSuggestions,
  setShowSuggestions,
  suggestions,
  loadDashboardData,
  PriorityUpdatesSection,
  agentSteps = [],
  pendingConfirmation = null,
  onApproveStep,
  onRejectStep,
  onUndoStep
}) => {
  return (
    <div className="flex-1 flex gap-4 p-4 overflow-hidden">
      <div className="w-[35%] flex flex-col h-full">
        <ChatSection
          chatMessages={chatMessages}
          chatInput={chatInput}
          setChatInput={setChatInput}
          sendMessage={sendMessage}
          sendingMessage={sendingMessage}
          handleKeyPress={handleKeyPress}
          onExpand={() => setActiveModal('chat')}
          showSuggestions={showSuggestions}
          setShowSuggestions={setShowSuggestions}
          suggestions={suggestions}
          agentSteps={agentSteps}
          pendingConfirmation={pendingConfirmation}
          onApproveStep={onApproveStep}
          onRejectStep={onRejectStep}
          onUndoStep={onUndoStep}
        />
      </div>

      <div className="w-[40%] flex flex-col gap-3 h-full overflow-hidden">
        <div className="grid grid-cols-4 gap-2 flex-shrink-0">
          <SmallStatCard icon={Target} label="Level" value={stats?.level || 0} color="blue" />
          <SmallStatCard icon={MessageSquare} label="Messages" value={stats?.messagesSent || 0} color="green" />
          <SmallStatCard icon={Trophy} label="Points" value={stats?.totalPoints || 0} color="amber" />
          <SmallStatCard icon={TrendingUp} label="Streak" value={`${stats?.dailyStreak || 0}d`} color="indigo" />
        </div>

        <div className="h-[40%] min-h-0">
          <PriorityUpdatesSection />
        </div>

        <div className="flex-1 min-h-0">
          <RecommendationsSection
            recommendations={recommendations}
            user={user}
            loadDashboardData={loadDashboardData}
            onExpand={() => setActiveModal('recommendations')}
          />
        </div>
      </div>

      <div className="w-[25%] flex flex-col gap-3 h-full overflow-hidden">
        <div className="h-[30%] min-h-0">
          <AchievementsSection
            achievements={achievements}
            onExpand={() => setActiveModal('achievements')}
          />
        </div>
        <div className="h-[35%] min-h-0">
          <LeaderboardSection
            leaderboard={leaderboard}
            currentUserId={user.id}
            onExpand={() => setActiveModal('leaderboard')}
          />
        </div>
        <div className="flex-1 min-h-0">
          <ProfileSection
            user={user}
            stats={stats}
            onExpand={() => setActiveModal('profile')}
          />
        </div>
      </div>
    </div>
  );
};

export default Dashboard;