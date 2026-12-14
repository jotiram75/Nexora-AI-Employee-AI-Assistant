import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  userAPI,
  gamificationAPI,
  chatAPI,
  recommendationAPI,
  googleAPI,
  enhancedChatAPI,
  taskAPI,
  authAPI,
  agentAPI,
  integrationsAPI,
  statusAPI,
} from './services/api';
import Login from './components/auth/Login';
import Register from './components/auth/Register';
import AuthWrapper from './components/auth/AuthWrapper';
import NavRail from './components/shell/NavRail';
import BottomTabBar from './components/shell/BottomTabBar';
import HeaderBar from './components/shell/HeaderBar';
import CommandBar from './components/shell/CommandBar';
import ChatSection from './components/dashboard/ChatSection';
import InspectorPanel from './components/dashboard/InspectorPanel';
import ModalOverlay from './components/modals/ModalOverlay';
import EmailHelpModal from './components/modals/EmailHelpModal';
import MeetingHelpModal from './components/modals/MeetingHelpModal';
import CalendarHelpModal from './components/modals/CalendarHelpModal';
import CreateEventModal from './components/modals/CreateEventModal';
import EditEventModal from './components/modals/EditEventModal';
import CreateTaskModal from './components/modals/CreateTaskModal';
import EditTaskModal from './components/modals/EditTaskModal';

const IntegrationsModalContent = lazy(() => import('./components/modals/IntegrationsModalContent'));
const AuditLogModalContent = lazy(() => import('./components/modals/AuditLogModalContent'));
const WorkflowsModalContent = lazy(() => import('./components/modals/WorkflowsModalContent'));
const AdminModalContent = lazy(() => import('./components/modals/AdminModalContent'));
const SettingsModalContent = lazy(() => import('./components/modals/SettingsModalContent'));

function resolveTheme(choice) {
  if (choice === 'system' && typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'daylight' : 'midnight';
  }
  return choice === 'daylight' ? 'daylight' : 'midnight';
}

export default function App() {
  // Theme state
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'midnight');

  // Auth states
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [authConfig, setAuthConfig] = useState({ appName: 'Nexora AI', googleSignIn: false, passwordReset: true, registrationOpen: true });
  const [loginForm, setLoginForm] = useState({ username: '', password: '', rememberMe: false });
  const [registerForm, setRegisterForm] = useState({
    username: '',
    password: '',
    confirmPassword: '',
    fullName: '',
    email: '',
    department: '',
  });
  const [isRegistering, setIsRegistering] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authFieldErrors, setAuthFieldErrors] = useState({});
  const [retryAfterSec, setRetryAfterSec] = useState(0);
  const [loading, setLoading] = useState(false);

  // Workspace states
  const [stats, setStats] = useState(null);
  const [achievements, setAchievements] = useState([]);
  const [leaderboardData, setLeaderboardData] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [userSkills, setUserSkills] = useState([]);
  const [allSkills, setAllSkills] = useState([]);
  const [digest, setDigest] = useState(null);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [integrations, setIntegrations] = useState([]);
  const [systemStatus, setSystemStatus] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);

  // Chat & Agent states
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [agentSteps, setAgentSteps] = useState([]);
  const [pendingConfirmation, setPendingConfirmation] = useState(null);
  const [undoableStep, setUndoableStep] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [activeRunId, setActiveRunId] = useState(null);
  const streamAbortRef = useRef(null);

  // Navigation & Modal states
  const [activeModal, setActiveModal] = useState(null);
  const [inspectorTab, setInspectorTab] = useState('today');
  const [mobileView, setMobileView] = useState('chat'); // chat | today | tasks | learn
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [commandBarOpen, setCommandBarOpen] = useState(false);
  const [rateLimitMsg, setRateLimitMsg] = useState('');

  // Tasks & Events modals
  const [userTasks, setUserTasks] = useState([]);
  const [selectedEmail, setSelectedEmail] = useState(null);
  const [showEmailHelp, setShowEmailHelp] = useState(false);
  const [showMeetingHelp, setShowMeetingHelp] = useState(false);
  const [showCalendarHelp, setShowCalendarHelp] = useState(false);
  const [showEventModal, setShowEventModal] = useState(false);
  const [showEventEditModal, setShowEventEditModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showTaskEditModal, setShowTaskEditModal] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [eventForm, setEventForm] = useState({ title: '', description: '', startTime: '', endTime: '', location: '' });

  // Apply theme
  useEffect(() => {
    const resolved = resolveTheme(theme);
    document.documentElement.setAttribute('data-theme', resolved);
    localStorage.setItem('theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', resolved === 'daylight' ? '#F4F6FB' : '#0B1220');
  }, [theme]);

  // Network & Auth expiry listeners
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    const onExpired = () => handleLogout();
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('auth:expired', onExpired);
    authAPI.getConfig().then(setAuthConfig).catch(() => {});
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('auth:expired', onExpired);
    };
  }, []);

  // Cmd+K shortcut
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandBarOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Load workspace data when user logs in
  useEffect(() => {
    if (user) {
      loadDashboardData();
      loadUserTasks();
      loadSuggestions();
    }
  }, [user?.id]);

  const resetForms = () => {
    setAuthError('');
    setAuthFieldErrors({});
    setRetryAfterSec(0);
  };

  const loadDashboardData = async () => {
    if (!user) return;
    const tz = user.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const lang = user.locale || 'en';
    try {
      const [statsData, chats, achievs, board, recs, skillsMine, catalog, intgList, statusRes, sessList] =
        await Promise.all([
          gamificationAPI.getUserStats(user.id),
          chatAPI.getRecentChatHistory(user.id, 20),
          gamificationAPI.getUserAchievements(user.id),
          gamificationAPI.getLeaderboard(user.id),
          recommendationAPI.getRecommendations(user.id),
          recommendationAPI.getUserSkills(user.id).catch(() => []),
          recommendationAPI.getAllSkills().catch(() => []),
          integrationsAPI.list(user.id).catch(() => []),
          statusAPI.getStatus(user.id).catch(() => null),
          agentAPI.listSessions(user.id).catch(() => []),
        ]);

      setStats(statsData);
      setChatMessages(Array.isArray(chats) ? [...chats].reverse() : []);
      setAchievements(achievs || []);
      setLeaderboardData(board);
      setRecommendations(recs || []);
      setUserSkills(skillsMine || []);
      setAllSkills(catalog || []);
      setIntegrations(intgList || []);
      setSystemStatus(statusRes);
      setSessions(Array.isArray(sessList) ? sessList : []);

      try {
        const digestData = await googleAPI.getCriticalDigest(user.id, tz, lang);
        setDigest(digestData);
        const gmailConnected = digestData?.sources?.gmail === 'ok' || (intgList || []).some((i) => i.key === 'gmail' && i.status === 'CONNECTED');
        setGoogleConnected(gmailConnected);
      } catch {
        setGoogleConnected(false);
        setDigest(null);
      }
    } catch (error) {
      if (error.status === 429) {
        setRateLimitMsg(`Rate limited. Retry in ${error.retryAfterSec || 30}s.`);
      }
    }
  };

  const loadUserTasks = async () => {
    if (!user) return;
    try {
      const tasks = await taskAPI.getUserTasks(user.id);
      setUserTasks(tasks || []);
    } catch {}
  };

  const loadSuggestions = async () => {
    if (!user) return;
    try {
      const res = await enhancedChatAPI.getSuggestions(user.id);
      if (res?.suggestions) setSuggestions(res.suggestions);
    } catch {}
  };

  const handleSyncNow = async () => {
    if (!user || !digest) return;
    try {
      const items = [
        ...(digest.emails || []).map((e) => ({ type: 'email', subject: e.subject, sender: e.sender })),
        ...(digest.meetings || []).map((m) => ({ type: 'meeting', title: m.title, time: m.time })),
      ];
      await enhancedChatAPI.indexAppData({ user_id: String(user.id), data_type: 'mixed', data_list: items });
      setLastSyncedAt(new Date().toISOString());
      await loadDashboardData();
    } catch (err) {
      alert('Sync failed: ' + err.message);
    }
  };

  const handleConnectGoogle = async () => {
    try {
      const url = await googleAPI.getAuthUrl(user.id);
      if (url) window.location.href = url;
    } catch (err) {
      alert(err.message);
    }
  };

  const handleLogin = async () => {
    if (!loginForm.username || !loginForm.password) {
      setAuthError('Enter both username/email and password.');
      return;
    }
    setLoading(true);
    setAuthError('');
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const lang = (navigator.language || 'en').slice(0, 2);
      const authData = await authAPI.login({
        username: loginForm.username,
        password: loginForm.password,
        rememberMe: Boolean(loginForm.rememberMe),
        timezone: tz,
        locale: lang,
      });
      localStorage.setItem('accessToken', authData.accessToken);
      localStorage.setItem('refreshToken', authData.refreshToken);
      localStorage.setItem('user', JSON.stringify(authData.user));
      setUser(authData.user);
    } catch (err) {
      setAuthError(err.message);
      if (err.retryAfterSec) setRetryAfterSec(err.retryAfterSec);
      setLoginForm((prev) => ({ ...prev, password: '' }));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    setLoading(true);
    setAuthError('');
    setAuthFieldErrors({});
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const lang = (navigator.language || 'en').slice(0, 2);
      const authData = await authAPI.register({
        ...registerForm,
        timezone: tz,
        locale: lang,
      });
      localStorage.setItem('accessToken', authData.accessToken);
      localStorage.setItem('refreshToken', authData.refreshToken);
      localStorage.setItem('user', JSON.stringify(authData.user));
      setUser(authData.user);
    } catch (err) {
      setAuthError(err.message);
      if (err.fields) setAuthFieldErrors(err.fields);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    const rt = localStorage.getItem('refreshToken');
    if (rt) {
      authAPI.logout(rt).catch(() => {});
    }
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    setUser(null);
    setChatMessages([]);
  };

  const stopStreaming = () => {
    streamAbortRef.current?.abort();
    if (activeRunId) {
      agentAPI.cancelRun(activeRunId).catch(() => {});
    }
    setSendingMessage(false);
  };

  const sendMessage = async (overrideText = null) => {
    const currentInput = (overrideText !== null ? overrideText : chatInput).trim();
    if (!currentInput || !user || sendingMessage) return;

    const newMsg = { id: Date.now(), userMessage: currentInput, botResponse: '', pointsEarned: 0 };
    setChatMessages((prev) => [...prev, newMsg]);
    if (overrideText === null) setChatInput('');
    setSendingMessage(true);
    setAgentSteps([]);
    setPendingConfirmation(null);

    const controller = new AbortController();
    streamAbortRef.current = controller;

    const onEvent = (eventType, data) => {
      if (eventType === 'run_started') {
        if (data?.run_id) setActiveRunId(data.run_id);
        if (data?.session_id) setActiveSessionId(data.session_id);
      } else if (eventType === 'token' && data?.text) {
        setChatMessages((prev) =>
          prev.map((m) => (m.id === newMsg.id ? { ...m, botResponse: (m.botResponse || '') + data.text } : m))
        );
      } else if (eventType === 'tool_result') {
        setAgentSteps((prev) => [...prev, data]);
        if (data?.undoable && data?.undoExpiresAt) {
          setUndoableStep(data);
        }
      } else if (eventType === 'confirmation_required') {
        setPendingConfirmation(data);
        setSendingMessage(false);
      } else if (eventType === 'error') {
        setSendingMessage(false);
      } else if (eventType === 'done') {
        setSendingMessage(false);
        if (data?.final_text) {
          setChatMessages((prev) =>
            prev.map((m) => (m.id === newMsg.id ? { ...m, botResponse: data.final_text, pointsEarned: 10 } : m))
          );
        }
      }
    };

    try {
      await agentAPI.streamMessage(user.id, currentInput, onEvent, activeSessionId, controller.signal);
      const newStats = await gamificationAPI.getUserStats(user.id);
      setStats(newStats);
    } catch (err) {
      if (err.name !== 'AbortError') {
        setChatMessages((prev) =>
          prev.map((m) => (m.id === newMsg.id ? { ...m, botResponse: `Error: ${err.message}` } : m))
        );
      }
    } finally {
      setSendingMessage(false);
    }
  };

  const handleApproveStep = async (stepId, editedArgs) => {
    setPendingConfirmation(null);
    setSendingMessage(true);
    try {
      await agentAPI.approveStep(stepId, editedArgs, (eventType, data) => {
        if (eventType === 'tool_result') {
          setAgentSteps((prev) => [...prev, data]);
          if (data?.undoable) setUndoableStep(data);
        }
        if (eventType === 'confirmation_required') {
          setPendingConfirmation(data);
          setSendingMessage(false);
        }
        if (eventType === 'error') {
          setSendingMessage(false);
        }
        if (eventType === 'token' && data?.text) {
          setChatMessages((prev) => prev.map((m, idx) => (idx === prev.length - 1 ? { ...m, botResponse: (m.botResponse || '') + data.text } : m)));
        }
        if (eventType === 'done') {
          setSendingMessage(false);
          if (data?.final_text) {
            setChatMessages((prev) => prev.map((m, idx) => (idx === prev.length - 1 ? { ...m, botResponse: data.final_text } : m)));
          }
        }
      });
    } finally {
      setSendingMessage(false);
    }
  };

  const handleRejectStep = async (stepId) => {
    setPendingConfirmation(null);
    setSendingMessage(true);
    try {
      await agentAPI.rejectStep(stepId, (eventType, data) => {
        if (eventType === 'tool_result') setAgentSteps((prev) => [...prev, data]);
        if (eventType === 'error') setSendingMessage(false);
        if (eventType === 'done') {
          setSendingMessage(false);
          if (data?.final_text) {
            setChatMessages((prev) => prev.map((m, idx) => (idx === prev.length - 1 ? { ...m, botResponse: data.final_text } : m)));
          }
        }
      });
    } finally {
      setSendingMessage(false);
    }
  };

  const handleUndoStep = async (stepId) => {
    try {
      const res = await agentAPI.undoStep(stepId);
      setUndoableStep(null);
      alert(res?.summary || res?.message || 'Action undone.');
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSelectSession = async (sessionId) => {
    setActiveSessionId(sessionId || null);
    if (!sessionId) {
      setChatMessages([]);
      setAgentSteps([]);
      return;
    }
    try {
      const detail = await agentAPI.getSession(sessionId);
      setChatMessages(detail?.messages || []);
      setAgentSteps(detail?.steps || []);
    } catch {}
  };

  const handleDeleteSession = async (sessionId) => {
    await agentAPI.deleteSession(sessionId);
    setActiveSessionId(null);
    setChatMessages([]);
    setAgentSteps([]);
    loadDashboardData();
  };

  const handleCreateEvent = async (e) => {
    e.preventDefault();
    try {
      await googleAPI.createEvent({
        userId: user.id,
        ...eventForm,
        startTime: new Date(eventForm.startTime).toISOString(),
        endTime: new Date(eventForm.endTime).toISOString(),
        isAllDay: false,
      });
      setShowEventModal(false);
      loadDashboardData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleUpdateEvent = async (updated) => {
    try {
      await googleAPI.updateEvent({ userId: user.id, ...updated });
      setShowEventEditModal(false);
      loadDashboardData();
    } catch (err) {
      alert(err.message);
    }
  };

  if (!user) {
    return (
      <AuthWrapper isRegistering={isRegistering} setIsRegistering={setIsRegistering} resetForms={resetForms}>
        {!isRegistering ? (
          <Login
            loginForm={loginForm}
            setLoginForm={setLoginForm}
            handleLogin={handleLogin}
            loading={loading}
            error={authError}
            retryAfterSec={retryAfterSec}
            authConfig={authConfig}
            setIsRegistering={setIsRegistering}
            resetForms={resetForms}
          />
        ) : (
          <Register
            registerForm={registerForm}
            setRegisterForm={setRegisterForm}
            handleRegister={handleRegister}
            loading={loading}
            error={authError}
            fieldErrors={authFieldErrors}
            setIsRegistering={setIsRegistering}
            resetForms={resetForms}
          />
        )}
      </AuthWrapper>
    );
  }

  const commandActions = [
    { id: 'cmd-chat', label: 'Go to AI Chat', hint: 'Chat', run: () => setMobileView('chat') },
    { id: 'cmd-int', label: 'Manage Integrations', hint: 'OAuth & MCP', run: () => setActiveModal('integrations') },
    { id: 'cmd-wf', label: 'Scheduled Workflows', hint: 'Automations', run: () => setActiveModal('workflows') },
    { id: 'cmd-act', label: 'Activity & Audit Log', hint: 'History', run: () => setActiveModal('audit') },
    { id: 'cmd-set', label: 'Settings & Theme', hint: 'Preferences', run: () => setActiveModal('settings') },
    ...(user.role === 'ADMIN' ? [{ id: 'cmd-adm', label: 'Admin Console', hint: 'Org', run: () => setActiveModal('admin') }] : []),
  ];

  const startingSoonCount = (digest?.meetings || []).filter((m) => m.startingSoon).length;

  return (
    <div className="h-[100dvh] bg-midnight-canvas text-fg flex flex-col overflow-hidden">
      {(isOffline || rateLimitMsg) && (
        <div role="alert" className="bg-danger-solid text-white text-xs px-4 py-1.5 text-center flex items-center justify-center gap-3">
          <span>{isOffline ? 'Network offline — composer disabled.' : rateLimitMsg}</span>
          {rateLimitMsg && (
            <button type="button" onClick={() => setRateLimitMsg('')} className="underline">Dismiss</button>
          )}
        </div>
      )}

      <HeaderBar
        user={user}
        stats={stats}
        integrations={integrations}
        systemStatus={systemStatus}
        pendingCount={pendingConfirmation ? 1 : 0}
        startingSoonCount={startingSoonCount}
        theme={theme}
        onChangeTheme={setTheme}
        onOpenCommandBar={() => setCommandBarOpen(true)}
        onOpenIntegrations={() => setActiveModal('integrations')}
        onOpenSettings={() => setActiveModal('settings')}
        onOpenProfile={() => { setInspectorTab('progress'); setMobileDrawerOpen(true); }}
        onToggleInspectorDrawer={() => setMobileDrawerOpen((o) => !o)}
        onLogout={handleLogout}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <NavRail
          activeSection={activeModal || 'chat'}
          isAdmin={user.role === 'ADMIN'}
          onSelect={(id) => {
            if (id === 'chat') {
              setActiveModal(null);
              setMobileView('chat');
            } else {
              setActiveModal(id);
            }
          }}
        />

        {/* Main Chat Canvas (hidden on mobile when another bottom tab is selected) */}
        <main className={`flex-1 flex flex-col min-w-0 min-h-0 sm:p-3 ${mobileView === 'chat' ? 'flex' : 'hidden sm:flex'}`}>
          <ChatSection
            chatMessages={chatMessages}
            chatInput={chatInput}
            setChatInput={setChatInput}
            sendMessage={sendMessage}
            stopStreaming={stopStreaming}
            sendingMessage={sendingMessage}
            suggestions={suggestions}
            agentSteps={agentSteps}
            pendingConfirmation={pendingConfirmation}
            onApproveStep={handleApproveStep}
            onRejectStep={handleRejectStep}
            onUndoStep={handleUndoStep}
            undoableStep={undoableStep}
            sessions={sessions}
            activeSessionId={activeSessionId}
            onSelectSession={handleSelectSession}
            onNewChat={() => handleSelectSession(null)}
            onDeleteSession={handleDeleteSession}
            isOffline={isOffline}
          />
        </main>

        {/* Mobile Inspector View (for Today, Tasks, Learn tabs on < 640px) */}
        {mobileView !== 'chat' && (
          <div className="flex-1 sm:hidden min-h-0 overflow-hidden flex flex-col">
            <InspectorPanel
              activeTab={mobileView}
              setActiveTab={(t) => setMobileView(t)}
              user={user}
              stats={stats}
              digest={digest}
              googleConnected={googleConnected}
              lastSyncedAt={lastSyncedAt}
              onSyncNow={handleSyncNow}
              onConnectGoogle={handleConnectGoogle}
              onOpenEmailHelp={(em) => { setSelectedEmail(em); setShowEmailHelp(true); }}
              onOpenMeetingHelp={() => setShowMeetingHelp(true)}
              onOpenNewEvent={() => setShowEventModal(true)}
              userTasks={userTasks}
              onOpenNewTask={() => setShowTaskModal(true)}
              onCompleteTask={(id) => taskAPI.completeTask(id).then(loadUserTasks)}
              onEditTask={(t) => { setEditingTask(t); setShowTaskEditModal(true); }}
              onDeleteTask={(id) => taskAPI.deleteTask(id).then(loadUserTasks)}
              recommendations={recommendations}
              userSkills={userSkills}
              allSkills={allSkills}
              onGenerateRecommendations={() => recommendationAPI.generateRecommendations(user.id).then(loadDashboardData)}
              onStartSkill={(sid) => recommendationAPI.startLearningSkill(user.id, sid).then(loadDashboardData)}
              onDismissRecommendation={(rid) => recommendationAPI.dismissRecommendation(rid).then(loadDashboardData)}
              onUpdateProficiency={(sid, val) => recommendationAPI.updateProficiency(user.id, sid, val).then(loadDashboardData)}
              achievements={achievements}
              leaderboardData={leaderboardData}
              mobileDrawerOpen={true}
            />
          </div>
        )}

        {/* Desktop & Tablet Inspector */}
        <InspectorPanel
          activeTab={inspectorTab}
          setActiveTab={setInspectorTab}
          user={user}
          stats={stats}
          digest={digest}
          googleConnected={googleConnected}
          lastSyncedAt={lastSyncedAt}
          onSyncNow={handleSyncNow}
          onConnectGoogle={handleConnectGoogle}
          onOpenEmailHelp={(em) => { setSelectedEmail(em); setShowEmailHelp(true); }}
          onOpenMeetingHelp={() => setShowMeetingHelp(true)}
          onOpenNewEvent={() => setShowEventModal(true)}
          userTasks={userTasks}
          onOpenNewTask={() => setShowTaskModal(true)}
          onCompleteTask={(id) => taskAPI.completeTask(id).then(loadUserTasks)}
          onEditTask={(t) => { setEditingTask(t); setShowTaskEditModal(true); }}
          onDeleteTask={(id) => taskAPI.deleteTask(id).then(loadUserTasks)}
          recommendations={recommendations}
          userSkills={userSkills}
          allSkills={allSkills}
          onGenerateRecommendations={() => recommendationAPI.generateRecommendations(user.id).then(loadDashboardData)}
          onStartSkill={(sid) => recommendationAPI.startLearningSkill(user.id, sid).then(loadDashboardData)}
          onDismissRecommendation={(rid) => recommendationAPI.dismissRecommendation(rid).then(loadDashboardData)}
          onUpdateProficiency={(sid, val) => recommendationAPI.updateProficiency(user.id, sid, val).then(loadDashboardData)}
          achievements={achievements}
          leaderboardData={leaderboardData}
          mobileDrawerOpen={mobileDrawerOpen}
          onCloseMobileDrawer={() => setMobileDrawerOpen(false)}
        />
      </div>

      <BottomTabBar
        activeTab={mobileView}
        onSelectTab={(t) => setMobileView(t)}
        onOpenMore={() => setCommandBarOpen(true)}
      />

      <CommandBar open={commandBarOpen} onClose={() => setCommandBarOpen(false)} actions={commandActions} />

      {/* Lazy-Loaded Workspace Modals */}
      <Suspense fallback={null}>
        {activeModal === 'integrations' && (
          <ModalOverlay onClose={() => setActiveModal(null)} title="Connected Services & MCP">
            <IntegrationsModalContent user={user} />
          </ModalOverlay>
        )}
        {activeModal === 'audit' && (
          <ModalOverlay onClose={() => setActiveModal(null)} title="Activity & Audit Log">
            <AuditLogModalContent user={user} />
          </ModalOverlay>
        )}
        {activeModal === 'workflows' && (
          <ModalOverlay onClose={() => setActiveModal(null)} title="Scheduled Workflows">
            <WorkflowsModalContent user={user} />
          </ModalOverlay>
        )}
        {activeModal === 'admin' && (
          <ModalOverlay onClose={() => setActiveModal(null)} title="Admin Console">
            <AdminModalContent />
          </ModalOverlay>
        )}
        {activeModal === 'settings' && (
          <ModalOverlay onClose={() => setActiveModal(null)} title="Settings & Preferences">
            <SettingsModalContent user={user} setUser={setUser} theme={theme} onChangeTheme={setTheme} onLogout={handleLogout} />
          </ModalOverlay>
        )}
      </Suspense>

      {/* Existing Feature Modals */}
      {showEmailHelp && selectedEmail && (
        <EmailHelpModal
          email={selectedEmail}
          user={user}
          onClose={() => { setShowEmailHelp(false); setSelectedEmail(null); }}
          onTaskCreated={loadUserTasks}
          onAskQuestion={(q) => { setChatInput(q); setShowEmailHelp(false); }}
        />
      )}
      {showMeetingHelp && (
        <MeetingHelpModal
          onClose={() => setShowMeetingHelp(false)}
          onAskQuestion={(q) => { setShowMeetingHelp(false); sendMessage(q); }}
        />
      )}
      {showCalendarHelp && (
        <CalendarHelpModal
          onClose={() => setShowCalendarHelp(false)}
          onAskQuestion={(q) => { setShowCalendarHelp(false); sendMessage(q); }}
        />
      )}
      {showEventModal && (
        <CreateEventModal
          onClose={() => setShowEventModal(false)}
          onSubmit={handleCreateEvent}
          eventForm={eventForm}
          setEventForm={setEventForm}
        />
      )}
      {showEventEditModal && editingEvent && (
        <EditEventModal
          event={editingEvent}
          onClose={() => { setShowEventEditModal(false); setEditingEvent(null); }}
          onSubmit={handleUpdateEvent}
        />
      )}
      {showTaskModal && (
        <CreateTaskModal onClose={() => setShowTaskModal(false)} onSubmit={loadUserTasks} user={user} />
      )}
      {showTaskEditModal && editingTask && (
        <EditTaskModal
          task={editingTask}
          onClose={() => { setShowTaskEditModal(false); setEditingTask(null); }}
          onSubmit={(id, data) => taskAPI.updateTask(id, data).then(() => { setShowTaskEditModal(false); loadUserTasks(); })}
          user={user}
        />
      )}
    </div>
  );
}
