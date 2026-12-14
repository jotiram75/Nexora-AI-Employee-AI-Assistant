import React from 'react';
import { Sparkles, MessageCircle, ChevronRight } from 'lucide-react';

const SuggestionsPanel = ({ suggestions, onSelectSuggestion, ragHealth }) => {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-purple-50 rounded-lg">
            <Sparkles className="w-4 h-4 text-purple-600" />
          </div>
          <h3 className="font-semibold text-base text-slate-800">Suggested Questions</h3>
        </div>
        {ragHealth && (
          <div className={`text-xs px-2 py-1 rounded ${
            ragHealth.status === 'healthy'
              ? 'bg-emerald-50 text-emerald-600'
              : ragHealth.status === 'degraded'
                ? 'bg-amber-50 text-amber-600'
                : 'bg-red-50 text-red-600'
          }`}>
            {ragHealth.status === 'healthy' ? '✓ Connected' : '⚠️ Limited'}
          </div>
        )}
      </div>

      <div className="space-y-2">
        {suggestions.length === 0 ? (
          <div className="text-center py-4">
            <p className="text-slate-500 text-sm">Connect Google for personalized suggestions</p>
          </div>
        ) : (
          suggestions.slice(0, 5).map((suggestion, index) => (
            <button
              key={index}
              onClick={() => onSelectSuggestion(suggestion)}
              className="w-full text-left p-3 bg-slate-50 hover:bg-purple-50 border border-slate-200 hover:border-purple-300 rounded-lg transition-all group"
            >
              <div className="flex items-start gap-2">
                <div className="p-1 bg-purple-100 rounded mt-0.5 group-hover:bg-purple-200 transition-colors">
                  <MessageCircle className="w-3 h-3 text-purple-600" />
                </div>
                <span className="text-sm text-slate-700 group-hover:text-purple-800 flex-1">
                  {suggestion}
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-purple-500 transition-colors" />
              </div>
            </button>
          ))
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-slate-200">
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onSelectSuggestion("What are my upcoming meetings?")}
            className="p-2 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded text-xs text-blue-700 transition-colors"
          >
            📅 Meetings
          </button>
          <button
            onClick={() => onSelectSuggestion("Show me urgent emails")}
            className="p-2 bg-red-50 hover:bg-red-100 border border-red-200 rounded text-xs text-red-700 transition-colors"
          >
            📧 Emails
          </button>
          <button
            onClick={() => onSelectSuggestion("What should I work on today?")}
            className="p-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded text-xs text-emerald-700 transition-colors"
          >
            🎯 Priorities
          </button>
          <button
            onClick={() => onSelectSuggestion("Help me write an email")}
            className="p-2 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded text-xs text-amber-700 transition-colors"
          >
            ✍️ Writing
          </button>
        </div>
      </div>
    </div>
  );
};

export default SuggestionsPanel;