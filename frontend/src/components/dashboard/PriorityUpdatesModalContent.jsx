import React from 'react';
import { 
  AlertCircle, 
  Video, 
  Calendar, 
  FileText, 
  Mail, 
  Check, 
  Clock, 
  MessageCircle, 
  AlertTriangle,
  Sparkles 
} from 'lucide-react';

const PriorityUpdatesModalContent = ({
  digest,
  user,
  userTasks,
  setActiveModal,
  setShowMeetingHelp,
  setShowEventModal,
  setShowCalendarHelp,
  setShowTaskModal,
  setShowEventEditModal,
  setEditingEvent,
  handleDeleteEvent,
  setSelectedEmail,
  setShowEmailHelp,
  setShowGmailHelp,
  setGoogleConnected,
  setDigest,
  loadDashboardData,
  handleCompleteTask,
  handleDeleteTask
}) => {
  if (!digest) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-3 bg-indigo-50 rounded-lg">
          <AlertCircle className="w-6 h-6 text-indigo-600" />
        </div>
        <div className="flex-1">
          <h2 className="text-2xl font-bold text-slate-800">Priority Updates</h2>
          <p className="text-slate-600">All your important meetings and emails in one place</p>
        </div>
        <div className="text-emerald-600 bg-emerald-50 px-3 py-1 rounded-lg font-medium">
          <Check className="w-4 h-4 inline mr-1" />
          Google Connected
        </div>
      </div>

      {digest.mentorGeneralAdvice && (
        <div className="mb-6 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl">
          <div className="flex items-center gap-2 mb-1">
            <AlertCircle className="w-4 h-4 text-blue-600" />
            <h3 className="font-semibold text-blue-800">Daily Advice</h3>
          </div>
          <p className="text-blue-700">{digest.mentorGeneralAdvice}</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-6 mb-8">
        <div className="space-y-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Video className="w-5 h-5 text-blue-600" />
              <h3 className="text-lg font-bold text-slate-800">Upcoming Meetings</h3>
              <span className="bg-blue-100 text-blue-700 text-xs font-medium px-2 py-1 rounded">
                {digest.meetings?.length || 0}
              </span>
            </div>
            <button
              onClick={() => {
                setActiveModal(null);
                setShowMeetingHelp(true);
              }}
              className="px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-medium rounded-lg transition-colors flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              Ask AI about Google Meet
            </button>
          </div>

          {digest.meetings && digest.meetings.length > 0 ? (
            digest.meetings.map((meeting, index) => (
              <div key={index} className={`border rounded-xl p-4 ${meeting.startingSoon ? 'border-orange-300 bg-orange-50' : 'border-slate-200 bg-slate-50'}`}>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1">
                    <h4 className="font-bold text-base text-slate-800 mb-1">{meeting.title}</h4>
                    <div className="flex items-center gap-2 text-sm text-slate-600 mb-2">
                      <Clock className="w-4 h-4" />
                      <span>{meeting.time}</span>
                      {meeting.startingSoon && (
                        <span className="bg-orange-100 text-orange-700 text-xs px-2 py-0.5 rounded">Starting soon</span>
                      )}
                    </div>
                    <p className="text-sm text-slate-500 mb-3">{meeting.description}</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  {meeting.meetLink && (
                    <a
                      href={meeting.meetLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg text-center transition-colors flex items-center justify-center gap-2"
                    >
                      <Video className="w-4 h-4" />
                      Join Meeting
                    </a>
                  )}
                  {meeting.calendarLink && (
                    <a
                      href={meeting.calendarLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 font-medium rounded-lg transition-colors flex items-center justify-center gap-2">
                      <Calendar className="w-4 h-4" />
                      Calendar
                    </a>
                  )}
                </div>
                <div className="mt-3 p-2 bg-white/50 rounded">
                  <p className="text-sm text-blue-600">{meeting.mentorTip}</p>
                </div>
              </div>
            ))
          ) : (
            <div className="border border-slate-200 rounded-xl p-6 text-center">
              <Calendar className="w-12 h-12 text-slate-400 mx-auto mb-3" />
              <h4 className="font-semibold text-slate-700 mb-1">No upcoming meetings</h4>
              <p className="text-sm text-slate-500">You're all caught up for now!</p>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-purple-600" />
              <h3 className="text-lg font-bold text-slate-800">Calendar Events</h3>
              <span className="bg-purple-100 text-purple-700 text-xs font-medium px-2 py-1 rounded">
                {digest.events?.length || 0}
              </span>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setActiveModal(null);
                  setShowEventModal(true);
                }}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-medium rounded-lg transition-colors flex items-center gap-2"
              >
                + Create Event
              </button>
              <button
                onClick={() => {
                  setActiveModal(null);
                  setShowCalendarHelp(true);
                }}
                className="px-4 py-2 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-medium rounded-lg transition-colors flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                Ask AI
              </button>
            </div>
          </div>

          {digest.events && digest.events.length > 0 ? (
            digest.events.map((event, index) => (
              <div key={index} className="border border-purple-200 bg-purple-50 rounded-xl p-4">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1">
                    <h4 className="font-bold text-base text-slate-800 mb-1">{event.title}</h4>
                    <div className="flex items-center gap-2 text-sm text-slate-600 mb-2">
                      <Clock className="w-4 h-4" />
                      <span>
                        {event.isAllDay 
                          ? `${event.startTime} (All Day)` 
                          : `${event.startTime} - ${event.endTime}`}
                      </span>
                      {event.isAllDay && (
                        <span className="bg-purple-100 text-purple-700 text-xs px-2 py-0.5 rounded">All Day</span>
                      )}
                    </div>
                    {event.location && event.location !== "No location specified" && (
                      <p className="text-sm text-slate-500 mb-2">📍 {event.location}</p>
                    )}
                    {event.description && (
                      <p className="text-sm text-slate-500 mb-3">{event.description}</p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setActiveModal(null);
                      setEditingEvent(event);
                      setShowEventEditModal(true);
                    }}
                    className="px-4 py-2 bg-blue-50 hover:bg-blue-100 border border-blue-300 text-blue-700 font-medium rounded-lg transition-colors"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDeleteEvent(event.eventId)}
                    className="flex-1 px-4 py-2 border border-red-300 hover:bg-red-50 text-red-600 font-medium rounded-lg transition-colors"
                  >
                    Delete Event
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="border border-slate-200 rounded-xl p-6 text-center">
              <Calendar className="w-12 h-12 text-slate-400 mx-auto mb-3" />
              <h4 className="font-semibold text-slate-700 mb-1">No events yet</h4>
              <p className="text-sm text-slate-500">Create your first event!</p>
              <button
                onClick={() => {
                  setActiveModal(null);
                  setShowEventModal(true);
                }}
                className="mt-3 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-medium rounded-lg transition-colors"
              >
                Create Event
              </button>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Mail className="w-5 h-5 text-indigo-600" />
              <h3 className="text-lg font-bold text-slate-800">Important Emails</h3>
              <span className="bg-indigo-100 text-indigo-700 text-xs font-medium px-2 py-1 rounded">
                {digest.emails?.length || 0}
              </span>
            </div>
            <button
              onClick={() => {
                setActiveModal(null);
                setShowGmailHelp(true);
              }}
              className="px-4 py-2 bg-gradient-to-r from-red-600 to-pink-600 hover:from-red-700 hover:to-pink-700 text-white font-medium rounded-lg transition-colors flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              Ask AI about Gmail
            </button>
          </div>

          {digest.emails && digest.emails.length > 0 ? (
            digest.emails.map((email, index) => (
              <div key={index} className={`border rounded-xl p-4 ${email.isUrgent ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-slate-50'}`}>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1">
                    <h4 className="font-bold text-base text-slate-800 mb-1 line-clamp-2">{email.subject}</h4>
                    <div className="flex items-center gap-2 text-sm text-slate-600 mb-1">
                      <span className="font-medium">From:</span>
                      <span className="truncate">{email.sender}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-slate-500 mb-3">
                      <span>{email.date}</span>
                      {email.isUrgent && (
                        <span className="bg-red-100 text-red-700 text-xs px-2 py-0.5 rounded flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          Urgent
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <a
                    href={email.viewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg text-center transition-colors flex items-center justify-center gap-2"
                  >
                    <Mail className="w-4 h-4" />
                    Read Email
                  </a>
                  <a
                    href={email.replyLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 px-4 py-2 border border-indigo-600 hover:bg-indigo-50 text-indigo-700 font-medium rounded-lg text-center transition-colors flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Reply
                  </a>
                  <button
                    onClick={() => {
                      setSelectedEmail({
                        ...email,
                        userId: user.id
                      });
                      setShowEmailHelp(true);
                      setActiveModal(null);
                    }}
                    className="px-4 py-2 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    AI Help
                  </button>
                </div>
                <div className="mt-3 p-2 bg-white/50 rounded">
                  <p className="text-sm text-indigo-600">{email.mentorTip}</p>
                </div>
              </div>
            ))
          ) : (
            <div className="border border-slate-200 rounded-xl p-6 text-center">
              <Mail className="w-12 h-12 text-slate-400 mx-auto mb-3" />
              <h4 className="font-semibold text-slate-700 mb-1">No important emails</h4>
              <p className="text-sm text-slate-500">Your inbox looks good!</p>
            </div>
          )}
        </div>
      </div>

      {/* Tasks Section in Expanded View */}
      <div className="mt-6 border-t border-slate-200 pt-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-600" />
            <h3 className="text-lg font-bold text-slate-800">My Tasks</h3>
            <span className="bg-emerald-100 text-emerald-700 text-xs font-medium px-2 py-1 rounded">
              {userTasks.length}
            </span>
          </div>
          <button
            onClick={() => {
              setActiveModal(null);
              setShowTaskModal(true);
            }}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg transition-colors flex items-center gap-2"
          >
            + Create Task
          </button>
        </div>

        {userTasks.length === 0 ? (
          <div className="border border-slate-200 rounded-xl p-8 text-center">
            <FileText className="w-12 h-12 text-slate-400 mx-auto mb-3" />
            <h4 className="font-semibold text-slate-700 mb-1">No tasks yet</h4>
            <p className="text-sm text-slate-500 mb-4">Create a task or extract them from emails!</p>
            <button
              onClick={() => {
                setActiveModal(null);
                setShowTaskModal(true);
              }}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg transition-colors"
            >
              Create Your First Task
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            {userTasks.map((task) => (
              <div key={task.id} className={`border rounded-xl p-4 ${
                task.priority === 'HIGH' ? 'border-red-300 bg-red-50' :
                  task.priority === 'MEDIUM' ? 'border-amber-300 bg-amber-50' :
                    'border-slate-200 bg-slate-50'
              }`}>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1">
                    <h4 className="font-bold text-base text-slate-800 mb-1">{task.title}</h4>
                    {task.description && (
                      <p className="text-sm text-slate-600 mb-2">{task.description}</p>
                    )}
                    <div className="flex items-center gap-3 text-sm text-slate-500 mb-2">
                      {task.dueDate && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-4 h-4" />
                          {new Date(task.dueDate).toLocaleDateString()}
                        </span>
                      )}
                      <span className={`px-2 py-0.5 rounded text-xs ${
                        task.priority === 'HIGH' ? 'bg-red-100 text-red-700' :
                          task.priority === 'MEDIUM' ? 'bg-amber-100 text-amber-700' :
                            'bg-slate-100 text-slate-700'
                      }`}>
                        {task.priority}
                      </span>
                    </div>
                    {task.sourceEmailSubject && (
                      <p className="text-xs text-slate-500 italic">
                        From: {task.sourceEmailSubject}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleCompleteTask(task.id)}
                    className="flex-1 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg text-center transition-colors flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    Complete
                  </button>
                  <button
                    onClick={() => handleDeleteTask(task.id)}
                    className="px-4 py-2 border border-red-300 hover:bg-red-50 text-red-600 font-medium rounded-lg transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="pt-6 border-t border-slate-200 flex justify-center">
        <button
          onClick={() => {
            if (window.confirm('Disconnect Google account? You will lose access to priority updates.')) {
              setGoogleConnected(false);
              setDigest(null);
              setActiveModal(null);
            }
          }}
          className="px-6 py-2 border border-red-300 hover:bg-red-50 text-red-600 font-medium rounded-lg transition-colors"
        >
          Disconnect Google Account
        </button>
      </div>
    </div>
  );
};

export default PriorityUpdatesModalContent;