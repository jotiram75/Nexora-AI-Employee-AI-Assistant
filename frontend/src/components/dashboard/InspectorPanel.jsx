import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Mail,
  CheckSquare,
  BookOpen,
  Trophy,
  Plus,
  RefreshCw,
  ExternalLink,
  Trash2,
  Edit3,
  Check,
  Flame,
  Target,
  MessageSquare,
  Lock,
  HelpCircle,
  X,
} from 'lucide-react';
import { POINTS_PER_LEVEL } from '../common/constants';

const InspectorPanel = ({
  activeTab,
  setActiveTab,
  user,
  stats,
  digest,
  googleConnected,
  lastSyncedAt,
  onSyncNow,
  onConnectGoogle,
  onOpenEmailHelp,
  onOpenMeetingHelp,
  onOpenNewEvent,
  userTasks = [],
  onOpenNewTask,
  onCompleteTask,
  onEditTask,
  onDeleteTask,
  recommendations = [],
  userSkills = [],
  allSkills = [],
  onGenerateRecommendations,
  onStartSkill,
  onDismissRecommendation,
  onUpdateProficiency,
  achievements = [],
  leaderboardData,
  mobileDrawerOpen,
  onCloseMobileDrawer,
}) => {
  const [taskFilter, setTaskFilter] = useState('all'); // all | today | overdue | done
  const [skillQuery, setSkillQuery] = useState('');
  const [skillCategory, setSkillCategory] = useState('All');

  const totalPoints = stats?.totalPoints ?? user?.totalPoints ?? 0;
  const level = stats?.level ?? user?.level ?? 1;
  const levelProgress = totalPoints % POINTS_PER_LEVEL;
  const streakDays = stats?.streakDays ?? user?.streakDays ?? 0;

  const filteredTasks = useMemo(() => {
    const now = new Date();
    const todayStr = now.toDateString();
    return userTasks.filter((t) => {
      if (taskFilter === 'done') return t.completed;
      if (t.completed) return false;
      if (taskFilter === 'today') return t.dueDate && new Date(t.dueDate).toDateString() === todayStr;
      if (taskFilter === 'overdue') return t.dueDate && new Date(t.dueDate) < now;
      return true;
    });
  }, [userTasks, taskFilter]);

  const categories = useMemo(() => {
    const cats = new Set(allSkills.map((s) => s.category).filter(Boolean));
    return ['All', ...Array.from(cats)];
  }, [allSkills]);

  const filteredCatalog = useMemo(() => {
    return allSkills.filter((s) => {
      const matchCat = skillCategory === 'All' || s.category === skillCategory;
      const matchQ = !skillQuery.trim() || s.name.toLowerCase().includes(skillQuery.toLowerCase());
      return matchCat && matchQ;
    });
  }, [allSkills, skillCategory, skillQuery]);

  const top10 = Array.isArray(leaderboardData) ? leaderboardData : leaderboardData?.top10 || [];
  const myRank = leaderboardData?.myRank;
  const totalUsers = leaderboardData?.totalUsers || top10.length;

  const tabs = [
    { id: 'today', label: 'Today', icon: Calendar },
    { id: 'tasks', label: `Tasks (${userTasks.filter((t) => !t.completed).length})`, icon: CheckSquare },
    { id: 'learn', label: 'Learn', icon: BookOpen },
    { id: 'progress', label: 'Progress', icon: Trophy },
  ];

  const content = (
    <div className="flex flex-col h-full glass-panel lg:rounded-2xl overflow-hidden">
      {/* Segmented Pill Tab Bar */}
      <div className="flex items-center justify-between p-2.5 border-b border-line/70 flex-shrink-0 gap-2">
        <div role="tablist" aria-label="Workspace inspector" className="flex flex-1 gap-1 p-1 bg-input/90 border border-line rounded-xl overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 min-h-[34px] px-2.5 py-1.5 text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 whitespace-nowrap transition-all ${
                  active
                    ? 'bg-primary-gradient text-white shadow-sm'
                    : 'text-fg-muted hover:text-fg'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        {onCloseMobileDrawer && (
          <button
            type="button"
            aria-label="Close inspector"
            onClick={onCloseMobileDrawer}
            className="lg:hidden p-2 text-fg-muted hover:text-fg"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {activeTab === 'today' && (
          <>
            {/* Compact Stat Strip + XP Bar */}
            <div className="bg-raised border border-line rounded-card p-3 space-y-2.5">
              <div className="grid grid-cols-4 gap-2 text-center">
                <div>
                  <div className="flex items-center justify-center gap-1 text-ai text-xs font-semibold">
                    <Target className="w-3.5 h-3.5" /> {level}
                  </div>
                  <div className="text-[10px] text-fg-muted">Level</div>
                </div>
                <div>
                  <div className="flex items-center justify-center gap-1 text-info-fg text-xs font-semibold">
                    <MessageSquare className="w-3.5 h-3.5" /> {stats?.messagesSent || 0}
                  </div>
                  <div className="text-[10px] text-fg-muted">Messages</div>
                </div>
                <div>
                  <div className="flex items-center justify-center gap-1 text-gold text-xs font-semibold">
                    <Trophy className="w-3.5 h-3.5" /> {totalPoints}
                  </div>
                  <div className="text-[10px] text-fg-muted">Points</div>
                </div>
                <div>
                  <div className="flex items-center justify-center gap-1 text-streak text-xs font-semibold">
                    <Flame className="w-3.5 h-3.5" /> {streakDays}d
                  </div>
                  <div className="text-[10px] text-fg-muted">Streak</div>
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-fg-muted mb-1">
                  <span>Level {level} progress</span>
                  <span>{levelProgress} / {POINTS_PER_LEVEL} XP</span>
                </div>
                <div className="h-1.5 bg-input rounded-full overflow-hidden">
                  <div className="h-full bg-primary-gradient" style={{ width: `${levelProgress}%` }} />
                </div>
              </div>
            </div>

            {/* Digest Advice & Sync */}
            <div className="bg-raised border border-line rounded-card p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-fg">Priority Digest</span>
                <div className="flex items-center gap-1.5">
                  {googleConnected ? (
                    <button
                      type="button"
                      onClick={onSyncNow}
                      className="px-2.5 py-1 rounded-lg bg-primary-gradient text-white text-[11px] font-medium flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" /> Sync Now
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onConnectGoogle}
                      className="px-2.5 py-1 rounded-lg bg-primary-gradient text-white text-[11px] font-medium"
                    >
                      Connect Google
                    </button>
                  )}
                </div>
              </div>
              {lastSyncedAt && (
                <p className="text-[10px] text-fg-muted">Last synced: {new Date(lastSyncedAt).toLocaleTimeString()}</p>
              )}
              {digest?.advice || digest?.mentorGeneralAdvice ? (
                <p className="text-xs text-fg bg-surface border border-line rounded-control p-2.5 leading-relaxed">
                  {digest.advice || digest.mentorGeneralAdvice}
                </p>
              ) : (
                <p className="text-xs text-fg-muted">
                  Connect Google to see your upcoming meetings and urgent emails here.
                </p>
              )}

              {/* Per-source status */}
              {digest?.sources && (
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(digest.sources).map(([src, st]) => (
                    <span
                      key={src}
                      className={`text-[10px] px-2 py-0.5 rounded-full border ${
                        st === 'ok'
                          ? 'border-success-fg/40 text-success-fg bg-success-solid/10'
                          : st === 'scope_missing'
                          ? 'border-warning-line/40 text-warning-fg bg-warning-line/10'
                          : 'border-line text-fg-muted bg-surface'
                      }`}
                    >
                      {src}: {st}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Meetings */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-fg flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-info-fg" /> Upcoming Meetings ({digest?.meetings?.length || 0})
                </h4>
                <button
                  type="button"
                  onClick={onOpenNewEvent}
                  className="text-[11px] text-link hover:underline flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" /> New event
                </button>
              </div>
              {(digest?.meetings || []).map((m, idx) => (
                <div key={idx} className="bg-raised border border-line rounded-control p-2.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-fg truncate">{m.title}</span>
                    {m.startingSoon && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-warning-line/20 text-warning-fg">
                        Starting soon
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-fg-muted">{m.time}</p>
                  <div className="flex items-center gap-3 pt-1">
                    {m.meetLink && (
                      <a href={m.meetLink} target="_blank" rel="noreferrer" className="text-link hover:underline inline-flex items-center gap-1 text-[11px]">
                        Join <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {onOpenMeetingHelp && (
                      <button type="button" onClick={() => onOpenMeetingHelp(m)} className="text-fg-muted hover:text-fg inline-flex items-center gap-1 text-[11px]">
                        <HelpCircle className="w-3 h-3" /> Prep
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Urgent Emails */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-fg flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-warning-fg" /> Priority Emails ({digest?.emails?.length || 0})
              </h4>
              {(digest?.emails || []).map((em, idx) => (
                <div key={idx} className="bg-raised border border-line rounded-control p-2.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-fg truncate">{em.subject}</span>
                    {em.isUrgent && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-danger-solid/20 text-danger-fg">
                        Urgent
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-fg-muted truncate">{em.sender}</p>
                  <div className="flex items-center gap-3 pt-1">
                    {onOpenEmailHelp && (
                      <button type="button" onClick={() => onOpenEmailHelp(em)} className="text-link hover:underline text-[11px]">
                        AI Email Help
                      </button>
                    )}
                    {em.viewLink && (
                      <a href={em.viewLink} target="_blank" rel="noreferrer" className="text-fg-muted hover:text-fg inline-flex items-center gap-1 text-[11px]">
                        Open <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {activeTab === 'tasks' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1">
                {['all', 'today', 'overdue', 'done'].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTaskFilter(f)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium capitalize border ${
                      taskFilter === f
                        ? 'bg-primary-from/15 border-primary-from text-fg'
                        : 'border-line text-fg-muted hover:text-fg'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onOpenNewTask}
                className="px-2.5 py-1.5 rounded-lg bg-primary-gradient text-white text-xs font-medium flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> New
              </button>
            </div>

            {filteredTasks.length === 0 ? (
              <div className="bg-raised border border-line rounded-card p-4 text-center space-y-2">
                <p className="text-xs text-fg-muted">No tasks in this view.</p>
                <button type="button" onClick={onOpenNewTask} className="text-xs text-link hover:underline">
                  Create a task
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredTasks.map((task) => {
                  const isOverdue = !task.completed && task.dueDate && new Date(task.dueDate) < new Date();
                  return (
                    <div key={task.id} className="bg-raised border border-line rounded-control p-3 flex items-start gap-2.5">
                      <button
                        type="button"
                        aria-label={`Complete ${task.title}`}
                        onClick={() => !task.completed && onCompleteTask(task.id)}
                        className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center flex-shrink-0 ${
                          task.completed
                            ? 'bg-success-solid border-success-solid text-white'
                            : 'border-line-strong hover:border-link'
                        }`}
                      >
                        {task.completed && <Check className="w-3 h-3" />}
                      </button>
                      <div className="flex-1 min-w-0">
                        <p className={`text-xs font-medium ${task.completed ? 'line-through text-fg-muted' : 'text-fg'}`}>
                          {task.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px]">
                          <span className={`px-1.5 py-0.5 rounded ${
                            task.priority === 'HIGH' ? 'bg-danger-solid/15 text-danger-fg' :
                            task.priority === 'MEDIUM' ? 'bg-warning-line/15 text-warning-fg' :
                            'bg-info-fg/15 text-info-fg'
                          }`}>
                            {task.priority}
                          </span>
                          {task.dueDate && (
                            <span className={isOverdue ? 'text-danger-fg font-semibold' : 'text-fg-muted'}>
                              Due {new Date(task.dueDate).toLocaleDateString()}
                            </span>
                          )}
                          {task.sourceEmailSubject && (
                            <span className="text-fg-muted truncate max-w-[140px]">from email</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {onEditTask && (
                          <button type="button" aria-label="Edit task" onClick={() => onEditTask(task)} className="p-1 text-fg-muted hover:text-fg">
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button type="button" aria-label="Delete task" onClick={() => onDeleteTask(task.id)} className="p-1 text-fg-muted hover:text-danger-fg">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'learn' && (
          <div className="space-y-4">
            {/* Recommended */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-fg">Recommended Skills</h4>
                <button
                  type="button"
                  onClick={onGenerateRecommendations}
                  className="text-[11px] text-link hover:underline"
                >
                  Generate
                </button>
              </div>
              {recommendations.length === 0 ? (
                <div className="bg-raised border border-line rounded-card p-3 flex items-center justify-between gap-2">
                  <p className="text-xs text-fg-muted">No recommendations yet.</p>
                  <button
                    type="button"
                    onClick={onGenerateRecommendations}
                    className="px-2.5 py-1 rounded-lg bg-primary-gradient text-white text-[11px] font-medium"
                  >
                    Generate
                  </button>
                </div>
              ) : (
                recommendations.map((rec) => (
                  <div key={rec.id} className="bg-raised border border-line rounded-control p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-fg">{rec.skill?.name}</span>
                      <span className="text-[10px] text-info-fg">{Math.round(rec.score)}% match</span>
                    </div>
                    <p className="text-[11px] text-fg-muted">{rec.reason}</p>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onStartSkill(rec.skill?.id)}
                        className="px-2.5 py-1 rounded-lg bg-primary-gradient text-white text-[11px] font-medium"
                      >
                        Start Learning
                      </button>
                      <button
                        type="button"
                        onClick={() => onDismissRecommendation(rec.id)}
                        className="px-2.5 py-1 rounded-lg border border-line text-fg-muted text-[11px] hover:text-fg"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* My Skills */}
            {userSkills.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-fg">My Skills ({userSkills.length})</h4>
                {userSkills.map((us) => (
                  <div key={us.id} className="bg-raised border border-line rounded-control p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-fg">{us.skill?.name}</span>
                      <span className="text-fg-muted">{us.proficiencyLevel}% • {us.timesPracticed || 0}x</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={us.proficiencyLevel || 0}
                      onChange={(e) => onUpdateProficiency(us.skill?.id, Number(e.target.value))}
                      className="w-full accent-primary-from"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Browse Catalog */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-fg">Skill Catalog</h4>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={skillQuery}
                  onChange={(e) => setSkillQuery(e.target.value)}
                  placeholder="Search skills..."
                  className="flex-1 bg-input border border-line rounded-lg px-2.5 py-1.5 text-xs text-fg placeholder:text-fg-placeholder"
                />
                <select
                  value={skillCategory}
                  onChange={(e) => setSkillCategory(e.target.value)}
                  className="bg-input border border-line rounded-lg px-2 py-1.5 text-xs text-fg"
                >
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {filteredCatalog.slice(0, 12).map((s) => (
                  <div key={s.id} className="bg-raised border border-line rounded-lg p-2 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-medium text-fg">{s.name}</p>
                      <p className="text-[10px] text-fg-muted">{s.category} • {s.difficultyLevel}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartSkill(s.id)}
                      className="px-2 py-1 rounded bg-surface border border-line text-[11px] text-link hover:border-line-strong"
                    >
                      Enroll
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'progress' && (
          <div className="space-y-4">
            {/* Achievements Grid */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-fg">Achievements ({achievements.length})</h4>
              <div className="space-y-2">
                {achievements.map((ua) => {
                  const ach = ua.achievement || ua;
                  const target = ach.targetValue || 1;
                  const progress = ua.progress || 0;
                  const pct = Math.min(100, Math.round((progress / target) * 100));
                  return (
                    <div key={ua.id || ach.id} className="bg-raised border border-line rounded-control p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-fg flex items-center gap-1.5">
                          <span>{ach.iconUrl || '🏆'}</span>
                          <span>{ach.name}</span>
                        </span>
                        {ua.completed ? (
                          <span className="text-success-fg flex items-center gap-1 text-[11px] font-semibold">
                            <Check className="w-3.5 h-3.5" /> Done
                          </span>
                        ) : progress > 0 ? (
                          <span className="text-fg-muted text-[11px]">{progress}/{target}</span>
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-fg-muted" />
                        )}
                      </div>
                      <div className="h-1.5 bg-input rounded-full overflow-hidden">
                        <div
                          className={`h-full ${ua.completed ? 'bg-success-solid' : 'bg-primary-gradient'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Leaderboard */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-fg">Leaderboard</h4>
                {myRank && (
                  <span className="text-[11px] text-gold font-medium">
                    You are #{myRank} of {totalUsers}
                  </span>
                )}
              </div>
              {top10.length <= 1 ? (
                <div className="bg-raised border border-line rounded-control p-3 text-xs text-fg-muted">
                  You are #1 with {totalPoints} pts. Earn XP through chat, tasks, and streaks to stay ahead!
                </div>
              ) : (
                <div className="space-y-1.5">
                  {top10.map((u, i) => {
                    const isMe = u.id === user?.id;
                    return (
                      <div
                        key={u.id}
                        className={`rounded-lg px-3 py-2 flex items-center justify-between text-xs border ${
                          isMe ? 'bg-primary-from/15 border-primary-from text-fg' : 'bg-raised border-line text-fg'
                        }`}
                      >
                        <span>
                          <span className="font-bold text-gold mr-2">#{i + 1}</span>
                          {u.fullName}
                        </span>
                        <span className="font-semibold text-fg-muted">{u.totalPoints} pts</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed right panel (lg+) */}
      <aside className="hidden lg:block w-[370px] xl:w-[410px] 2xl:w-[430px] h-full flex-shrink-0 py-3 pr-3">
        {content}
      </aside>

      {/* Tablet slide-over drawer (sm..lg) */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex justify-end bg-black/50 backdrop-blur-sm">
          <div className="w-full sm:w-[400px] h-full">{content}</div>
        </div>
      )}
    </>
  );
};

export default InspectorPanel;
