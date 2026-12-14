import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  Sparkles,
  Mic,
  MicOff,
  ChevronDown,
  ChevronRight,
  Check,
  X,
  RotateCcw,
  ExternalLink,
  Square,
  Copy,
  RefreshCw,
  Plus,
  Trash2,
  Mail,
  Calendar,
  CheckSquare,
  Zap,
  ArrowUp,
} from 'lucide-react';
import { SLASH_COMMANDS } from '../common/constants';

const RISK_STYLES = {
  READ: 'text-info-fg bg-info-fg/15 border-info-fg/30',
  WRITE: 'text-success-fg bg-success-solid/15 border-success-fg/30',
  SENSITIVE: 'text-warning-fg bg-warning-line/15 border-warning-line/40',
  BLOCKED: 'text-danger-fg bg-danger-solid/15 border-danger-fg/30',
};

const STARTER_CARDS = [
  {
    icon: Mail,
    title: 'Inbox Triage',
    desc: 'Summarize unread & urgent emails from today',
    prompt: 'Summarize my unread emails from today and list anything urgent.',
  },
  {
    icon: Calendar,
    title: 'Plan My Day',
    desc: 'Check meetings, free slots, and priorities',
    prompt: "What's on my plate today?",
  },
  {
    icon: CheckSquare,
    title: 'Create a Task',
    desc: 'Add an action item to your task list',
    prompt: 'Create a high-priority task to review Q3 roadmap.',
  },
  {
    icon: Zap,
    title: 'Cross-Tool Search',
    desc: 'Search across Drive, Slack, Jira & docs',
    prompt: 'Search across my workspace for recent project updates.',
  },
];

const ChatSection = ({
  chatMessages = [],
  chatInput,
  setChatInput,
  sendMessage,
  stopStreaming,
  sendingMessage,
  suggestions = [],
  agentSteps = [],
  pendingConfirmation = null,
  onApproveStep,
  onRejectStep,
  onUndoStep,
  undoableStep = null,
  sessions = [],
  activeSessionId,
  onSelectSession,
  onNewChat,
  onDeleteSession,
  isOffline = false,
}) => {
  const [stepsExpanded, setStepsExpanded] = useState(true);
  const [listening, setListening] = useState(false);
  const [showRawJson, setShowRawJson] = useState(false);
  const [formArgs, setFormArgs] = useState({});
  const [rawJson, setRawJson] = useState('');
  const [undoRemaining, setUndoRemaining] = useState(0);
  const [copiedId, setCopiedId] = useState(null);
  const endRef = useRef(null);
  const textareaRef = useRef(null);

  const supportsSpeech =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, agentSteps, pendingConfirmation]);

  useEffect(() => {
    if (pendingConfirmation?.arguments) {
      setFormArgs({ ...pendingConfirmation.arguments });
      setRawJson(JSON.stringify(pendingConfirmation.arguments, null, 2));
      setShowRawJson(false);
    }
  }, [pendingConfirmation]);

  useEffect(() => {
    if (!undoableStep?.undoExpiresAt) {
      setUndoRemaining(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(0, Math.ceil((new Date(undoableStep.undoExpiresAt).getTime() - Date.now()) / 1000));
      setUndoRemaining(diff);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [undoableStep]);

  const showSlashPalette = chatInput.startsWith('/');
  const filteredCommands = SLASH_COMMANDS.filter((c) =>
    c.cmd.startsWith(chatInput.split(' ')[0].toLowerCase())
  );

  const toggleVoice = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    if (listening) {
      setListening(false);
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setChatInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    recognition.start();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!sendingMessage && chatInput.trim() && !isOffline) {
        sendMessage();
      }
    }
  };

  const handleApproveClick = () => {
    if (!onApproveStep || !pendingConfirmation) return;
    if (showRawJson) {
      try {
        onApproveStep(pendingConfirmation.step_id, JSON.parse(rawJson));
      } catch {
        alert('Invalid JSON in edited parameters.');
      }
    } else {
      onApproveStep(pendingConfirmation.step_id, formArgs);
    }
  };

  const handleCopy = (id, text) => {
    navigator.clipboard?.writeText(text || '');
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 glass-panel sm:rounded-2xl overflow-hidden">
      {/* Slim Top Toolbar */}
      <div className="px-4 py-2.5 border-b border-line/70 flex items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="p-1.5 rounded-lg bg-ai/15 text-ai">
            <Sparkles className="w-3.5 h-3.5" />
          </span>
          <select
            aria-label="Select chat session"
            value={activeSessionId || ''}
            onChange={(e) => onSelectSession && onSelectSession(e.target.value)}
            className="bg-input/80 border border-line rounded-full px-3 py-1 text-xs text-fg max-w-[180px] sm:max-w-[240px]"
          >
            <option value="">Current conversation</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                Session {new Date(s.started_at).toLocaleDateString()} ({s.status})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onNewChat}
            className="px-3 py-1.5 rounded-full glass-card text-xs text-fg flex items-center gap-1 min-h-[32px]"
          >
            <Plus className="w-3.5 h-3.5" /> New chat
          </button>
          {activeSessionId && onDeleteSession && (
            <button
              type="button"
              aria-label="Clear session"
              onClick={() => onDeleteSession(activeSessionId)}
              className="p-1.5 rounded-full glass-card text-fg-muted hover:text-danger-fg min-h-[32px] min-w-[32px] flex items-center justify-center"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Messages Feed */}
      <div
        aria-live="polite"
        className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-6 max-w-[780px] w-full mx-auto"
      >
        {chatMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-6 space-y-6">
            <div className="space-y-2">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-primary-gradient text-white flex items-center justify-center shadow-lg">
                <Sparkles className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold tracking-tight text-fg">What can we get done?</h2>
              <p className="text-xs text-fg-muted max-w-md mx-auto">
                Operate Gmail, Calendar, Drive, Slack, Jira, and your learning tools with human-in-the-loop safety.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-xl text-left">
              {STARTER_CARDS.map((card, i) => {
                const Icon = card.icon;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => sendMessage(card.prompt)}
                    className="glass-card rounded-2xl p-3.5 flex items-start gap-3 hover:-translate-y-0.5 transition-all"
                  >
                    <span className="p-2 rounded-xl bg-primary-from/15 text-link flex-shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-fg">{card.title}</p>
                      <p className="text-[11px] text-fg-muted mt-0.5 line-clamp-2">{card.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          chatMessages.map((msg) => (
            <div key={msg.id} className="space-y-4">
              {/* User Pill Bubble */}
              <div className="flex justify-end">
                <div className="bg-primary-gradient text-white rounded-2xl rounded-br-sm px-4 py-2.5 max-w-[82%] text-sm leading-relaxed">
                  {msg.userMessage}
                </div>
              </div>

              {/* Assistant Editorial Message */}
              {msg.botResponse && (
                <div className="group flex items-start gap-3">
                  <div className="w-7 h-7 rounded-xl bg-ai/15 border border-ai/30 text-ai flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Sparkles className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="text-sm text-fg prose prose-sm max-w-none dark:prose-invert prose-a:text-link prose-pre:bg-input prose-pre:border prose-pre:border-line prose-pre:rounded-xl">
                      <ReactMarkdown>{msg.botResponse}</ReactMarkdown>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-fg-muted">
                      {msg.pointsEarned > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-success-solid/15 text-success-fg font-medium">
                          +{msg.pointsEarned} XP
                        </span>
                      )}
                      <div className="flex items-center gap-2 opacity-80 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          aria-label="Copy response"
                          onClick={() => handleCopy(msg.id, msg.botResponse)}
                          className="hover:text-fg flex items-center gap-1"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          aria-label="Regenerate response"
                          onClick={() => sendMessage(msg.userMessage)}
                          className="hover:text-fg flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Retry</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))
        )}

        {/* Thinking Pulse */}
        {sendingMessage && (
          <div className="flex items-center gap-2.5 text-xs text-fg-muted pl-10">
            <span className="w-2 h-2 rounded-full bg-ai animate-ping" />
            <span>Working on it...</span>
          </div>
        )}

        {/* Collapsible Agent Steps */}
        {agentSteps.length > 0 && (
          <div className="glass-card rounded-2xl p-3">
            <button
              type="button"
              onClick={() => setStepsExpanded(!stepsExpanded)}
              className="flex items-center justify-between w-full text-xs font-semibold text-fg"
            >
              <span className="flex items-center gap-1.5">
                {stepsExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                Tool Activity ({agentSteps.length})
              </span>
            </button>
            {stepsExpanded && (
              <div className="mt-2.5 space-y-2">
                {agentSteps.map((st, idx) => {
                  const risk = st.risk || (st.ok === false ? 'BLOCKED' : 'READ');
                  return (
                    <div key={idx} className="bg-surface/80 border border-line rounded-xl p-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-link">{st.tool}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] border ${RISK_STYLES[risk] || RISK_STYLES.READ}`}>
                            {risk}
                          </span>
                        </div>
                        {st.undoable && st.step_id && onUndoStep && (
                          <button
                            type="button"
                            onClick={() => onUndoStep(st.step_id)}
                            className="text-warning-fg hover:underline flex items-center gap-1 text-[11px]"
                          >
                            <RotateCcw className="w-3 h-3" /> Undo
                          </button>
                        )}
                      </div>
                      <p className="text-fg-muted">{st.summary}</p>
                      {st.links && st.links.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {st.links.map((lk, i) => (
                            <a
                              key={i}
                              href={lk.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-link hover:underline inline-flex items-center gap-1 text-[11px]"
                            >
                              {lk.label} <ExternalLink className="w-3 h-3" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Confirmation Card */}
        {pendingConfirmation && (
          <div
            role="dialog"
            aria-label="Confirmation required"
            className="fixed sm:static inset-x-0 bottom-0 z-40 sm:z-auto border-2 border-warning-line bg-raised rounded-t-2xl sm:rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-warning-fg">
                Approval Required • {pendingConfirmation.tool}
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-warning-line/20 text-warning-fg border border-warning-line/40 font-semibold">
                SENSITIVE
              </span>
            </div>
            <p className="text-sm text-fg">{pendingConfirmation.prompt}</p>

            {!showRawJson ? (
              <div className="space-y-2">
                {Object.entries(formArgs).map(([key, val]) => (
                  <div key={key}>
                    <label className="block text-[11px] font-medium text-fg-muted mb-1">{key}</label>
                    <input
                      type="text"
                      value={Array.isArray(val) ? val.join(', ') : String(val ?? '')}
                      onChange={(e) =>
                        setFormArgs((prev) => ({
                          ...prev,
                          [key]: Array.isArray(val) ? e.target.value.split(',').map((s) => s.trim()) : e.target.value,
                        }))
                      }
                      className="w-full min-h-[38px] bg-input border border-line rounded-xl px-3 text-xs text-fg"
                    />
                  </div>
                ))}
              </div>
            ) : (
              <textarea
                value={rawJson}
                onChange={(e) => setRawJson(e.target.value)}
                rows={4}
                className="w-full font-mono text-xs bg-input border border-line rounded-xl p-2.5 text-fg"
              />
            )}

            <button
              type="button"
              onClick={() => setShowRawJson(!showRawJson)}
              className="text-xs text-link hover:underline"
            >
              {showRawJson ? 'Switch to form fields' : 'Edit parameters (JSON)'}
            </button>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={handleApproveClick}
                className="flex-1 min-h-[44px] bg-primary-gradient text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" /> Approve &amp; run
              </button>
              <button
                type="button"
                onClick={() => onRejectStep && onRejectStep(pendingConfirmation.step_id)}
                className="flex-1 min-h-[44px] bg-danger-solid text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <X className="w-4 h-4" /> Reject
              </button>
            </div>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* 30s Undo Toast */}
      {undoableStep && undoRemaining > 0 && (
        <div className="mx-4 sm:mx-6 mb-2 px-3.5 py-2 rounded-full glass-card border-warning-line/50 flex items-center justify-between text-xs max-w-[780px] sm:self-center w-auto sm:w-full">
          <span className="text-fg">Completed {undoableStep.tool}</span>
          <button
            type="button"
            onClick={() => onUndoStep && onUndoStep(undoableStep.step_id)}
            className="text-warning-fg font-semibold hover:underline flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Undo ({undoRemaining}s)
          </button>
        </div>
      )}

      {/* Suggestion Chips */}
      {suggestions.length > 0 && !chatInput && chatMessages.length > 0 && (
        <div className="px-4 sm:px-6 pb-2 flex gap-1.5 overflow-x-auto max-w-[780px] w-full mx-auto">
          {suggestions.slice(0, 3).map((s, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setChatInput(s)}
              className="px-3 py-1 rounded-full glass-card text-xs text-fg-muted hover:text-fg whitespace-nowrap flex-shrink-0"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {/* Floating Glass Composer */}
      <div className="px-3 sm:px-6 pb-4 pt-2 flex-shrink-0">
        <div className="relative max-w-[780px] w-full mx-auto bg-input/95 border border-line focus-within:border-link rounded-2xl p-1.5 shadow-xl flex items-end gap-1.5 transition-colors">
          {showSlashPalette && filteredCommands.length > 0 && (
            <div className="absolute bottom-full left-0 mb-2 w-full bg-raised border border-line rounded-2xl shadow-2xl z-30 overflow-hidden">
              {filteredCommands.map((c) => (
                <button
                  key={c.cmd}
                  type="button"
                  onClick={() => {
                    setChatInput(`${c.cmd} `);
                    textareaRef.current?.focus();
                  }}
                  className="w-full text-left px-4 py-2.5 text-xs hover:bg-surface flex items-center justify-between border-b border-line last:border-0"
                >
                  <span className="font-mono font-semibold text-link">{c.cmd}</span>
                  <span className="text-fg-muted">{c.desc}</span>
                </button>
              ))}
            </div>
          )}

          <textarea
            ref={textareaRef}
            rows={1}
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isOffline}
            placeholder={isOffline ? 'Offline — reconnect to send' : 'Message Nexora AI or type / for tools...'}
            className="flex-1 min-h-[40px] max-h-32 resize-none bg-transparent px-3 py-2 text-sm text-fg placeholder:text-fg-placeholder focus:outline-none"
          />

          {supportsSpeech && (
            <button
              type="button"
              aria-label={listening ? 'Stop voice input' : 'Start voice input'}
              onClick={toggleVoice}
              className={`min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center transition-colors ${
                listening ? 'bg-danger-solid/15 text-danger-fg' : 'text-fg-muted hover:text-fg hover:bg-raised'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          )}

          {sendingMessage ? (
            <button
              type="button"
              aria-label="Stop"
              onClick={stopStreaming}
              className="min-h-[38px] px-3.5 rounded-xl bg-danger-solid text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Square className="w-3.5 h-3.5" /> Stop
            </button>
          ) : (
            <button
              type="button"
              aria-label="Send"
              onClick={() => sendMessage()}
              disabled={isOffline || !chatInput.trim()}
              className="min-h-[38px] min-w-[38px] px-3 rounded-xl bg-primary-gradient text-white text-xs font-semibold flex items-center justify-center disabled:opacity-40"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChatSection;
