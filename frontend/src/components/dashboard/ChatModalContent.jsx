import React from 'react';
import ReactMarkdown from 'react-markdown';
import { MessageSquare } from 'lucide-react';

const ChatModalContent = ({ chatMessages, chatInput, setChatInput, sendMessage, sendingMessage, handleKeyPress }) => {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-3 bg-blue-50 rounded-lg">
          <MessageSquare className="w-6 h-6 text-blue-600" />
        </div>
        <h2 className="text-2xl font-bold text-slate-800">AI Chat History</h2>
      </div>
      <div className="space-y-4 mb-6 max-h-[60vh] overflow-y-auto pr-2">
        {chatMessages.length === 0 ? (
          <p className="text-slate-500 text-center py-8">No messages yet</p>
        ) : (
          chatMessages.map((msg) => (
            <div key={msg.id} className="space-y-3">
              <div className="flex justify-end">
                <div className="bg-blue-50 border border-blue-100 rounded-lg px-4 py-3 max-w-[80%]">
                  <p className="text-sm text-slate-800">{msg.userMessage}</p>
                </div>
              </div>
              {msg.botResponse && (
                <div className="flex justify-start">
                  <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 max-w-[80%]">
                    <div className="text-sm text-slate-700 prose prose-sm max-w-none">
                      <ReactMarkdown>{msg.botResponse}</ReactMarkdown>
                    </div>
                    {msg.pointsEarned > 0 && (
                      <p className="text-xs text-emerald-600 mt-2">+{msg.pointsEarned} points</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <div className="flex gap-3 pt-4 border-t border-slate-200">
        <input
          type="text"
          value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
          onKeyPress={handleKeyPress}
          placeholder="Ask anything..."
          disabled={sendingMessage}
          className="flex-1 bg-white border border-slate-300 rounded-lg px-4 py-3 text-slate-800 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-50"
        />
        <button
          onClick={sendMessage}
          disabled={sendingMessage}
          className="px-8 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 rounded-lg font-medium text-white transition-colors"
        >
          {sendingMessage ? 'Sending...' : 'Send'}
        </button>
      </div>
    </div>
  );
};

export default ChatModalContent;