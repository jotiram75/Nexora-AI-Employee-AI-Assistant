import React from 'react';
import { Mail, X, MessageSquare, MessageCircle, ChevronRight } from 'lucide-react';
import { GMAIL_HELP_QUESTIONS } from '../common/constants';

const GmailHelpModal = ({ onClose, onAskQuestion }) => {
  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-6" onClick={onClose}>
      <div className="w-full max-w-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="bg-white border border-slate-200 rounded-2xl p-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-gradient-to-br from-red-500 to-pink-600 rounded-lg">
                <Mail className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-slate-800">Gmail Help</h2>
                <p className="text-slate-600">Common questions about using Gmail</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <X className="w-5 h-5 text-slate-600" />
            </button>
          </div>

          <div className="bg-gradient-to-b from-red-50 to-white border border-red-200 rounded-xl p-6">
            <div className="flex items-center gap-2 mb-4">
              <MessageSquare className="w-5 h-5 text-red-600" />
              <h3 className="text-lg font-bold text-red-800">Click any question to ask AI</h3>
            </div>

            <div className="space-y-2 max-h-96 overflow-y-auto">
              {GMAIL_HELP_QUESTIONS.map((question, index) => (
                <button
                  key={index}
                  onClick={() => {
                    onAskQuestion(question);
                    onClose();
                  }}
                  className="w-full text-left p-4 bg-white hover:bg-red-50 border border-red-100 hover:border-red-300 rounded-lg transition-all group"
                >
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-red-100 rounded-lg mt-0.5 group-hover:bg-red-200 transition-colors flex-shrink-0">
                      <MessageCircle className="w-4 h-4 text-red-600" />
                    </div>
                    <span className="text-sm text-slate-700 group-hover:text-red-800 flex-1 leading-relaxed">
                      {question}
                    </span>
                    <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-red-500 transition-colors flex-shrink-0 mt-0.5" />
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 p-4 bg-slate-50 rounded-lg border border-slate-200">
            <p className="text-sm text-slate-600 text-center">
              💡 <strong>Tip:</strong> These questions will be sent to our AI assistant, which has access to 
              TECHNOBA CORPORATION's guides and Gmail documentation.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GmailHelpModal;