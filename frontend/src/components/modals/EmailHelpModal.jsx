import React, { useState, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import {
    Sparkles,
    X,
    MessageSquare,
    Target,
    FileText,
    Calendar,
    Clock,
    MessageCircle,
    ChevronRight,
    Send,
    Check
} from 'lucide-react';
import { chatAPI, taskAPI, googleAPI } from '../../services/api';

const EmailHelpModal = ({ email, onClose, onAskQuestion }) => {
    const [helpData, setHelpData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [customQuestion, setCustomQuestion] = useState('');

    const getEmailHelp = async () => {
        if (!email || loading) return;

        setLoading(true);
        try {
            const data = await chatAPI.getEmailHelp({
                userId: email.userId,
                emailContent: email.content || email.subject,
                emailSubject: email.subject,
                sender: email.sender,
                isUrgent: email.isUrgent || false
            });
            setHelpData(data);
        } catch (error) {
            console.error('Error getting email help:', error);
            alert('Failed to get AI analysis: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleAddTask = async (task) => {
        try {
            await taskAPI.createTask({
                userId: email.userId,
                title: task.title,
                description: task.description,
                dueDate: task.dueDate !== 'No deadline' ? task.dueDate : null,
                priority: task.priority,
                sourceEmailSubject: email.subject
            });

            alert('✅ Task added to your task list!');

            // Optionally reload tasks in parent component
            if (window.loadUserTasks) {
                window.loadUserTasks();
            }
        } catch (error) {
            console.error('Error adding task:', error);
            alert('Failed to add task: ' + error.message);
        }
    };

    const handleAddEvent = async (event) => {
        if (!email.userId) return;

        try {
            // Parse the start and end times
            let startTime = null;
            let endTime = null;

            if (event.startTime && event.startTime !== 'No start time') {
                try {
                    // Try to parse the date string
                    startTime = new Date(event.startTime).toISOString();
                } catch (e) {
                    console.warn('Could not parse start time:', event.startTime);
                }
            }

            if (event.endTime && event.endTime !== 'No end time') {
                try {
                    endTime = new Date(event.endTime).toISOString();
                } catch (e) {
                    console.warn('Could not parse end time:', event.endTime);
                }
            }

            // If we don't have valid times, use defaults (1 hour from now)
            if (!startTime) {
                const now = new Date();
                startTime = now.toISOString();
                const oneHourLater = new Date(now.getTime() + 60 * 60 * 1000);
                endTime = oneHourLater.toISOString();
            } else if (!endTime) {
                // If we have start but no end, make end 1 hour after start
                const start = new Date(startTime);
                const oneHourLater = new Date(start.getTime() + 60 * 60 * 1000);
                endTime = oneHourLater.toISOString();
            }

            await googleAPI.createEvent({
                userId: email.userId,
                title: event.title,
                description: event.description,
                startTime: startTime,
                endTime: endTime,
                location: event.location !== 'No location' ? event.location : '',
                isAllDay: false
            });

            alert('✅ Event added to your calendar!');
        } catch (error) {
            console.error('Error adding event:', error);
            alert('Failed to add event: ' + error.message);
        }
    };

    const handleAskQuestion = (question) => {
        if (onAskQuestion && question) {
            onAskQuestion(question);
            onClose();
        }
    };

    // Initialize help data when modal opens
    useEffect(() => {
        getEmailHelp();
    }, []);

    return (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-6">
            <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
                <div className="bg-white border border-slate-200 rounded-2xl p-8">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <div className="p-3 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-lg">
                                <Sparkles className="w-6 h-6 text-white" />
                            </div>
                            <div>
                                <h2 className="text-2xl font-bold text-slate-800">AI Email Assistant</h2>
                                <p className="text-slate-600">Analysis for: {email.subject}</p>
                            </div>
                        </div>
                        <button
                            onClick={onClose}
                            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                            <X className="w-5 h-5 text-slate-600" />
                        </button>
                    </div>

                    <div className="grid grid-cols-3 gap-6 mb-8">
                        <div className="col-span-2 space-y-6">
                            {/* Summary Section */}
                            <div className="bg-blue-50 border border-blue-200 rounded-xl p-6">
                                <div className="flex items-center gap-2 mb-4">
                                    <MessageSquare className="w-5 h-5 text-blue-600" />
                                    <h3 className="text-lg font-bold text-blue-800">Email Summary</h3>
                                </div>
                                {loading ? (
                                    <div className="animate-pulse space-y-2">
                                        <div className="h-4 bg-blue-200 rounded"></div>
                                        <div className="h-4 bg-blue-200 rounded w-5/6"></div>
                                        <div className="h-4 bg-blue-200 rounded w-4/6"></div>
                                    </div>
                                ) : helpData ? (
                                    <div className="prose prose-blue max-w-none">
                                        <ReactMarkdown>{helpData.summary}</ReactMarkdown>
                                    </div>
                                ) : (
                                    <p className="text-blue-700">Could not generate summary</p>
                                )}
                            </div>

                            {/* Action Plan */}
                            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6">
                                <div className="flex items-center gap-2 mb-4">
                                    <Target className="w-5 h-5 text-emerald-600" />
                                    <h3 className="text-lg font-bold text-emerald-800">Recommended Actions</h3>
                                </div>
                                {loading ? (
                                    <div className="animate-pulse space-y-3">
                                        <div className="h-3 bg-emerald-200 rounded"></div>
                                        <div className="h-3 bg-emerald-200 rounded w-11/12"></div>
                                        <div className="h-3 bg-emerald-200 rounded w-10/12"></div>
                                    </div>
                                ) : helpData && helpData.actionPlan ? (
                                    <div className="space-y-2">
                                        {helpData.actionPlan.split('•').map((action, idx) => (
                                            action.trim() && (
                                                <div key={idx} className="flex items-start gap-2">
                                                    <ChevronRight className="w-4 h-4 text-emerald-500 mt-1 flex-shrink-0" />
                                                    <span className="text-emerald-700">{action.trim()}</span>
                                                </div>
                                            )
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-emerald-700">No action plan available</p>
                                )}
                            </div>

                            {helpData && helpData.extractedTasks && helpData.extractedTasks.length > 0 && (
                                <div className="bg-amber-50 border border-amber-200 rounded-xl p-6">
                                    <div className="flex items-center gap-2 mb-4">
                                        <FileText className="w-5 h-5 text-amber-600" />
                                        <h3 className="text-lg font-bold text-amber-800">Extracted Tasks</h3>
                                        <span className="bg-amber-100 text-amber-700 text-xs font-medium px-2 py-1 rounded">
                      {helpData.extractedTasks.length}
                    </span>
                                    </div>
                                    <div className="space-y-3">
                                        {helpData.extractedTasks.map((task, idx) => (
                                            <div key={idx} className={`bg-white/80 border rounded-lg p-4 ${
                                                task.priority === 'HIGH' ? 'border-red-300' :
                                                    task.priority === 'MEDIUM' ? 'border-amber-300' :
                                                        'border-slate-300'
                                            }`}>
                                                <div className="flex items-start justify-between mb-2">
                                                    <div className="flex-1">
                                                        <h4 className="font-semibold text-sm text-slate-800 mb-1">{task.title}</h4>
                                                        <p className="text-xs text-slate-600 mb-2">{task.description}</p>
                                                        <div className="flex items-center gap-3 text-xs text-slate-500">
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                  {task.dueDate}
                              </span>
                                                            <span className={`px-2 py-0.5 rounded ${
                                                                task.priority === 'HIGH' ? 'bg-red-100 text-red-700' :
                                                                    task.priority === 'MEDIUM' ? 'bg-amber-100 text-amber-700' :
                                                                        'bg-slate-100 text-slate-700'
                                                            }`}>
                                {task.priority}
                              </span>
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="flex gap-2">
                                                    <button
                                                        onClick={() => {
                                                            handleAddTask(task);
                                                        }}
                                                        className="flex-1 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded transition-colors flex items-center justify-center gap-1"
                                                    >
                                                        <Check className="w-3 h-3" />
                                                        Add to My Tasks
                                                    </button>
                                                    <button
                                                        onClick={() => {
                                                            // Remove from pending list (just visual feedback)
                                                            const updatedTasks = helpData.extractedTasks.filter((_, i) => i !== idx);
                                                            setHelpData({ ...helpData, extractedTasks: updatedTasks });
                                                        }}
                                                        className="px-3 py-2 border border-slate-300 hover:bg-slate-100 text-slate-600 text-xs font-medium rounded transition-colors"
                                                    >
                                                        Dismiss
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="mt-4 p-3 bg-white/50 rounded border border-amber-200">
                                        <p className="text-xs text-amber-700">
                                            💡 <strong>Tip:</strong> Click "Add to My Tasks" to save these tasks to your task list,
                                            or "Dismiss" if they're not relevant.
                                        </p>
                                    </div>
                                </div>
                            )}

                            {/* Extracted Events Section - ADD THIS AFTER TASKS */}
                            {helpData && helpData.extractedEvents && helpData.extractedEvents.length > 0 && (
                                <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-6">
                                    <div className="flex items-center gap-2 mb-4">
                                        <Calendar className="w-5 h-5 text-indigo-600" />
                                        <h3 className="text-lg font-bold text-indigo-800">Extracted Events</h3>
                                        <span className="bg-indigo-100 text-indigo-700 text-xs font-medium px-2 py-1 rounded">
                      {helpData.extractedEvents.length}
                    </span>
                                    </div>
                                    <div className="space-y-3">
                                        {helpData.extractedEvents.map((event, idx) => (
                                            <div key={idx} className="bg-white/80 border border-indigo-300 rounded-lg p-4">
                                                <div className="flex items-start justify-between mb-2">
                                                    <div className="flex-1">
                                                        <h4 className="font-semibold text-sm text-slate-800 mb-1">{event.title}</h4>
                                                        <p className="text-xs text-slate-600 mb-2">{event.description}</p>
                                                        <div className="space-y-1 text-xs text-slate-500">
                                                            <div className="flex items-center gap-1">
                                                                <Clock className="w-3 h-3" />
                                                                <span>Start: {event.startTime}</span>
                                                            </div>
                                                            <div className="flex items-center gap-1">
                                                                <Clock className="w-3 h-3" />
                                                                <span>End: {event.endTime}</span>
                                                            </div>
                                                            {event.location && event.location !== 'No location' && (
                                                                <div className="flex items-center gap-1">
                                                                    <span>📍 {event.location}</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="flex gap-2">
                                                    <button
                                                        onClick={() => {
                                                            handleAddEvent(event);
                                                        }}
                                                        className="flex-1 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded transition-colors flex items-center justify-center gap-1"
                                                    >
                                                        <Calendar className="w-3 h-3" />
                                                        Add to My Events
                                                    </button>
                                                    <button
                                                        onClick={() => {
                                                            const updatedEvents = helpData.extractedEvents.filter((_, i) => i !== idx);
                                                            setHelpData({ ...helpData, extractedEvents: updatedEvents });
                                                        }}
                                                        className="px-3 py-2 border border-slate-300 hover:bg-slate-100 text-slate-600 text-xs font-medium rounded transition-colors"
                                                    >
                                                        Dismiss
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="mt-4 p-3 bg-white/50 rounded border border-indigo-200">
                                        <p className="text-xs text-indigo-700">
                                            💡 <strong>Tip:</strong> Click "Add to My Events" to save these events to your calendar,
                                            or "Dismiss" if they're not relevant.
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Questions Panel */}
                        <div className="space-y-6">
                            <div className="bg-gradient-to-b from-indigo-50 to-white border border-indigo-200 rounded-xl p-6">
                                <div className="flex items-center gap-2 mb-4">
                                    <MessageSquare className="w-5 h-5 text-indigo-600" />
                                    <h3 className="text-lg font-bold text-indigo-800">Ask About This</h3>
                                </div>

                                {loading ? (
                                    <div className="space-y-3">
                                        <div className="h-10 bg-indigo-100 rounded animate-pulse"></div>
                                        <div className="h-10 bg-indigo-100 rounded animate-pulse"></div>
                                        <div className="h-10 bg-indigo-100 rounded animate-pulse"></div>
                                    </div>
                                ) : helpData && helpData.suggestedQuestions && helpData.suggestedQuestions.length > 0 ? (
                                    <div className="space-y-3">
                                        {helpData.suggestedQuestions.map((question, idx) => {
                                            // Check if this looks like a real question (not an action item)
                                            const isRealQuestion = question.trim().endsWith('?') &&
                                                !question.toLowerCase().includes('review ') &&
                                                !question.toLowerCase().includes('confirm ') &&
                                                !question.toLowerCase().includes('prepare ');

                                            if (!isRealQuestion) return null;

                                            return (
                                                <button
                                                    key={idx}
                                                    onClick={() => handleAskQuestion(question)}
                                                    className="w-full text-left p-3 bg-white hover:bg-indigo-50 border border-indigo-100 rounded-lg transition-colors group"
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <div className="p-1 bg-indigo-100 rounded">
                                                            <MessageSquare className="w-3 h-3 text-indigo-600" />
                                                        </div>
                                                        <span className="text-sm text-slate-700 group-hover:text-indigo-700">
                              {question}
                            </span>
                                                    </div>
                                                </button>
                                            );
                                        })}

                                        {/* Show message if no valid questions were found */}
                                        {helpData.suggestedQuestions.filter(q =>
                                            q.trim().endsWith('?') &&
                                            !q.toLowerCase().includes('review ') &&
                                            !q.toLowerCase().includes('confirm ') &&
                                            !q.toLowerCase().includes('prepare ')
                                        ).length === 0 && (
                                            <div className="space-y-3">
                                                <button
                                                    onClick={() => handleAskQuestion("What company policies at TECHNOBA CORPORATION apply to this email?")}
                                                    className="w-full text-left p-3 bg-white hover:bg-indigo-50 border border-indigo-100 rounded-lg transition-colors group"
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <div className="p-1 bg-indigo-100 rounded">
                                                            <MessageSquare className="w-3 h-3 text-indigo-600" />
                                                        </div>
                                                        <span className="text-sm text-slate-700 group-hover:text-indigo-700">
                              What company policies at TECHNOBA CORPORATION apply to this email?
                            </span>
                                                    </div>
                                                </button>
                                                <button
                                                    onClick={() => handleAskQuestion("What technical skills are needed to handle this email effectively?")}
                                                    className="w-full text-left p-3 bg-white hover:bg-indigo-50 border border-indigo-100 rounded-lg transition-colors group"
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <div className="p-1 bg-indigo-100 rounded">
                                                            <MessageSquare className="w-3 h-3 text-indigo-600" />
                                                        </div>
                                                        <span className="text-sm text-slate-700 group-hover:text-indigo-700">
                              What technical skills are needed to handle this email effectively?
                            </span>
                                                    </div>
                                                </button>
                                                <button
                                                    onClick={() => handleAskQuestion("How should I prioritize this email compared to other tasks?")}
                                                    className="w-full text-left p-3 bg-white hover:bg-indigo-50 border border-indigo-100 rounded-lg transition-colors group"
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <div className="p-1 bg-indigo-100 rounded">
                                                            <MessageSquare className="w-3 h-3 text-indigo-600" />
                                                        </div>
                                                        <span className="text-sm text-slate-700 group-hover:text-indigo-700">
                              How should I prioritize this email compared to other tasks?
                            </span>
                                                    </div>
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        <button
                                            onClick={() => handleAskQuestion("What company policies at TECHNOBA CORPORATION apply to this email?")}
                                            className="w-full text-left p-3 bg-white hover:bg-indigo-50 border border-indigo-100 rounded-lg transition-colors group"
                                        >
                                            <div className="flex items-center gap-2">
                                                <div className="p-1 bg-indigo-100 rounded">
                                                    <MessageSquare className="w-3 h-3 text-indigo-600" />
                                                </div>
                                                <span className="text-sm text-slate-700 group-hover:text-indigo-700">
                          What company policies at TECHNOBA CORPORATION apply to this email?
                        </span>
                                            </div>
                                        </button>
                                        <button
                                            onClick={() => handleAskQuestion("What technical skills are needed to handle this email effectively?")}
                                            className="w-full text-left p-3 bg-white hover:bg-indigo-50 border border-indigo-100 rounded-lg transition-colors group"
                                        >
                                            <div className="flex items-center gap-2">
                                                <div className="p-1 bg-indigo-100 rounded">
                                                    <MessageSquare className="w-3 h-3 text-indigo-600" />
                                                </div>
                                                <span className="text-sm text-slate-700 group-hover:text-indigo-700">
                          What technical skills are needed to handle this email effectively?
                        </span>
                                            </div>
                                        </button>
                                        <button
                                            onClick={() => handleAskQuestion("Who should I contact for clarification about this?")}
                                            className="w-full text-left p-3 bg-white hover:bg-indigo-50 border border-indigo-100 rounded-lg transition-colors group"
                                        >
                                            <div className="flex items-center gap-2">
                                                <div className="p-1 bg-indigo-100 rounded">
                                                    <MessageSquare className="w-3 h-3 text-indigo-600" />
                                                </div>
                                                <span className="text-sm text-slate-700 group-hover:text-indigo-700">
                          Who should I contact for clarification about this?
                        </span>
                                            </div>
                                        </button>
                                    </div>
                                )}

                                {/* Custom Question Input */}
                                <div className="mt-6 pt-4 border-t border-indigo-100">
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            value={customQuestion}
                                            onChange={(e) => setCustomQuestion(e.target.value)}
                                            placeholder="Ask your own question..."
                                            className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                            onKeyPress={(e) => {
                                                if (e.key === 'Enter' && customQuestion.trim()) {
                                                    handleAskQuestion(customQuestion);
                                                }
                                            }}
                                        />
                                        <button
                                            onClick={() => customQuestion.trim() && handleAskQuestion(customQuestion)}
                                            disabled={!customQuestion.trim()}
                                            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-400 rounded-lg text-white font-medium transition-colors flex items-center gap-2"
                                        >
                                            <Send className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default EmailHelpModal;