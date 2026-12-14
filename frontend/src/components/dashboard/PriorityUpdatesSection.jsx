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
  Maximize2, 
  Sparkles 
} from 'lucide-react';

const PriorityUpdatesSection = ({
  googleConnected,
  digest,
  user,
  userTasks,
  handleConnectGoogle,
  connectingGoogle,
  setActiveModal,
  setShowMeetingHelp,
  setShowEventModal,
  setShowCalendarHelp,
  setEditingEvent,
  setShowEventEditModal,
  handleDeleteEvent,
  setShowTaskModal,
  setEditingTask,
  setShowTaskEditModal,
  handleCompleteTask,
  handleDeleteTask,
  setShowGmailHelp,
  setSelectedEmail,
  setShowEmailHelp,
  syncAppDataToRAG
}) => {
  if (!googleConnected || !digest) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm h-full flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-indigo-50 rounded-lg">
              <AlertCircle className="w-4 h-4 text-indigo-600" />
            </div>
            <h3 className="font-semibold text-base text-slate-800">Priority Updates</h3>
          </div>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-4 text-center">
          <div className="w-16 h-16 bg-indigo-50 rounded-full flex items-center justify-center mb-4">
            <Calendar className="w-8 h-8 text-indigo-600" />
          </div>
          <h4 className="font-semibold text-slate-800 mb-2">Connect Your Google Account</h4>
          <p className="text-sm text-slate-600 mb-4">
            See your important meetings and emails in one place
          </p>
          <button
            onClick={handleConnectGoogle}
            disabled={connectingGoogle}
            className="px-6 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-medium rounded-lg text-sm transition-all shadow-md shadow-indigo-600/25 disabled:opacity-50"
          >
            {connectingGoogle ? 'Connecting...' : 'Connect Google'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm h-full flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-indigo-50 rounded-lg">
            <AlertCircle className="w-4 h-4 text-indigo-600" />
          </div>
          <h3 className="font-semibold text-base text-slate-800">Priority Updates</h3>
        </div>
        <div className="flex items-center gap-2">
          <div className="text-xs text-emerald-600 bg-emerald-50 px-2 py-1 rounded">
            <Check className="w-3 h-3 inline mr-1" />
            Connected
          </div>
          <button
            onClick={async () => {
              console.log('🔄 Manual sync triggered');
              await syncAppDataToRAG();
              alert('Sync completed! Check console for details.');
            }}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg transition-colors"
          >
            🔄 Sync App Data Now
          </button>
          <button
            onClick={() => setActiveModal('priority-updates')}
            className="p-1.5 hover:bg-indigo-50 rounded-lg transition-colors"
            title="Expand"
          >
            <Maximize2 className="w-4 h-4 text-indigo-600" />
          </button>
        </div>
      </div>

      {digest.mentorGeneralAdvice && (
        <div className="mb-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
          <p className="text-xs text-blue-800">{digest.mentorGeneralAdvice}</p>
        </div>
      )}

      <div className="flex-1 overflow-y-auto space-y-3 pr-1">
        {digest.meetings && digest.meetings.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Video className="w-3 h-3 text-blue-600" />
                <h4 className="font-semibold text-sm text-slate-800">Upcoming Meetings</h4>
              </div>
              <button
                onClick={() => setShowMeetingHelp(true)}
                className="px-3 py-1 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-medium rounded transition-colors flex items-center gap-1"
                title="Get help with Google Meet"
              >
                <Sparkles className="w-3 h-3" />
                Ask AI
              </button>
            </div>
            {digest.meetings.slice(0, 2).map((meeting, index) => (
              <div key={index} className={`border rounded-lg p-3 ${meeting.startingSoon ? 'border-orange-300 bg-orange-50' : 'border-slate-200 bg-slate-50'}`}>
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <h5 className="font-semibold text-xs text-slate-800 mb-1 line-clamp-1">{meeting.title}</h5>
                    <div className="flex items-center gap-1 text-xs text-slate-600 mb-1">
                      <Clock className="w-3 h-3" />
                      {meeting.time}
                    </div>
                  </div>
                  {meeting.startingSoon && (
                    <span className="text-xs bg-orange-100 text-orange-700 px-2 py-0.5 rounded">Soon</span>
                  )}
                </div>
                <div className="flex gap-1">
                  {meeting.meetLink && (
                    <a
                      href={meeting.meetLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 px-2 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded text-center transition-colors"
                    >
                      Join Meeting
                    </a>
                  )}
                </div>
                <p className="text-xs text-blue-600 mt-1">{meeting.mentorTip}</p>
              </div>
            ))}
          </div>
        )}

        {digest.events && digest.events.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-3 h-3 text-purple-600" />
                <h4 className="font-semibold text-sm text-slate-800">My Events</h4>
              </div>
              <div className="flex gap-1">
                <button
                  onClick={() => setShowEventModal(true)}
                  className="px-2 py-1 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded text-xs text-purple-700 transition-colors"
                  title="Create new event"
                >
                  + New
                </button>
                <button
                  onClick={() => setShowCalendarHelp(true)}
                  className="px-2 py-1 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white text-xs font-medium rounded transition-colors flex items-center gap-1"
                  title="Get help with Calendar"
                >
                  <Sparkles className="w-3 h-3" />
                  Ask AI
                </button>
              </div>
            </div>
            {digest.events.slice(0, 2).map((event, index) => (
              <div key={index} className="border border-purple-200 bg-purple-50 rounded-lg p-3">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <h5 className="font-semibold text-xs text-slate-800 mb-1 line-clamp-1">{event.title}</h5>
                    <div className="flex items-center gap-1 text-xs text-slate-600 mb-1">
                      <Clock className="w-3 h-3" />
                      {event.isAllDay ? event.startTime : `${event.startTime} - ${event.endTime}`}
                    </div>
                    {event.location && event.location !== "No location specified" && (
                      <p className="text-xs text-slate-500 line-clamp-1">📍 {event.location}</p>
                    )}
                  </div>
                  {event.isAllDay && (
                    <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded">All Day</span>
                  )}
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => {
                      setEditingEvent(event);
                      setShowEventEditModal(true);
                    }}
                    className="px-2 py-1.5 bg-blue-50 hover:bg-blue-100 border border-blue-300 text-blue-700 text-xs font-medium rounded transition-colors"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDeleteEvent(event.eventId)}
                    className="flex-1 px-2 py-1.5 border border-red-300 hover:bg-red-50 text-red-600 text-xs font-medium rounded transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="w-3 h-3 text-emerald-600" />
              <h4 className="font-semibold text-sm text-slate-800">My Tasks</h4>
              <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded">
                {userTasks.length}
              </span>
            </div>
            <button
              onClick={() => setShowTaskModal(true)}
              className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded text-xs text-emerald-700 transition-colors"
              title="Create new task"
            >
              + New Task
            </button>
          </div>

          {userTasks.length === 0 ? (
            <div className="border border-slate-200 rounded-lg p-3 text-center">
              <FileText className="w-6 h-6 text-slate-400 mx-auto mb-2" />
              <p className="text-xs text-slate-500">No tasks yet. Create one or extract from emails!</p>
            </div>
          ) : (
            userTasks.slice(0, 3).map((task) => (
              <div key={task.id} className={`border rounded-lg p-3 ${
                task.priority === 'HIGH' ? 'border-red-300 bg-red-50' :
                  task.priority === 'MEDIUM' ? 'border-amber-300 bg-amber-50' :
                    'border-slate-200 bg-slate-50'
              }`}>
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <h5 className="font-semibold text-xs text-slate-800 mb-1 line-clamp-1">{task.title}</h5>
                    {task.description && (
                      <p className="text-xs text-slate-600 mb-1 line-clamp-2">{task.description}</p>
                    )}
                    {task.dueDate && (
                      <div className="flex items-center gap-1 text-xs text-slate-500">
                        <Clock className="w-3 h-3" />
                        Due: {new Date(task.dueDate).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded ${
                    task.priority === 'HIGH' ? 'bg-red-100 text-red-700' :
                      task.priority === 'MEDIUM' ? 'bg-amber-100 text-amber-700' :
                        'bg-slate-100 text-slate-700'
                  }`}>
                    {task.priority}
                  </span>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => {
                      setEditingTask(task);
                      setShowTaskEditModal(true);
                    }}
                    className="px-2 py-1.5 bg-blue-50 hover:bg-blue-100 border border-blue-300 text-blue-700 text-xs font-medium rounded transition-colors"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleCompleteTask(task.id)}
                    className="flex-1 px-2 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded text-center transition-colors flex items-center justify-center gap-1"
                  >
                    <Check className="w-3 h-3" />
                    Done
                  </button>
                  <button
                    onClick={() => handleDeleteTask(task.id)}
                    className="px-2 py-1.5 border border-red-300 hover:bg-red-50 text-red-600 text-xs font-medium rounded transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {digest.emails && digest.emails.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mail className="w-3 h-3 text-indigo-600" />
                <h4 className="font-semibold text-sm text-slate-800">Important Emails</h4>
              </div>
              <button
                onClick={() => setShowGmailHelp(true)}
                className="px-2 py-1 bg-gradient-to-r from-red-600 to-pink-600 hover:from-red-700 hover:to-pink-700 text-white text-xs font-medium rounded transition-colors flex items-center gap-1"
                title="Get help with Gmail"
              >
                <Sparkles className="w-3 h-3" />
                Ask AI
              </button>
            </div>
            {digest.emails.slice(0, 2).map((email, index) => (
              <div key={index} className={`border rounded-lg p-3 ${email.isUrgent ? 'border-red-200 bg-red-50' : 'border-slate-200 bg-slate-50'}`}>
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <h5 className="font-semibold text-xs text-slate-800 mb-1 line-clamp-1">{email.subject}</h5>
                    <p className="text-xs text-slate-600 mb-1 line-clamp-1">From: {email.sender}</p>
                  </div>
                  {email.isUrgent && (
                    <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded">Urgent</span>
                  )}
                </div>
                <div className="flex gap-1">
                  <a
                    href={email.viewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 px-2 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded text-center transition-colors"
                  >
                    Read Email
                  </a>
                  <a
                    href={email.replyLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 px-2 py-1.5 border border-indigo-600 hover:bg-indigo-50 text-indigo-700 text-xs font-medium rounded text-center transition-colors flex items-center justify-center gap-1"
                  >
                    <MessageCircle className="w-3 h-3" />
                    Reply
                  </a>
                  <button
                    onClick={() => {
                      setSelectedEmail({
                        ...email,
                        userId: user.id
                      });
                      setShowEmailHelp(true);
                    }}
                    className="px-4 py-1.5 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white text-xs font-medium rounded transition-colors flex items-center justify-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" />
                    AI Help
                  </button>
                </div>
                <p className="text-xs text-indigo-600 mt-1">{email.mentorTip}</p>
              </div>
            ))}
          </div>
        )}

        {(!digest.meetings || digest.meetings.length === 0) &&
          (!digest.emails || digest.emails.length === 0) && (
            <div className="flex flex-col items-center justify-center h-32 text-center">
              <Mail className="w-6 h-6 text-slate-400 mb-2" />
              <p className="text-sm text-slate-600">No priority updates</p>
              <p className="text-xs text-slate-500">Check back later for new meetings and emails</p>
            </div>
          )}
      </div>
    </div>
  );
};

export default PriorityUpdatesSection;