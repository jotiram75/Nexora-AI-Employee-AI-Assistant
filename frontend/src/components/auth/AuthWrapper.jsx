import React from 'react';
import { Sparkles, ShieldCheck, Mail, Trophy } from 'lucide-react';
import { APP_NAME, APP_TAGLINE } from '../common/constants';

const AuthWrapper = ({ isRegistering, setIsRegistering, resetForms, children }) => {
  return (
    <div className="min-h-[100dvh] bg-midnight-canvas text-fg flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
        {/* Desktop Brand Panel */}
        <div className="hidden lg:flex flex-col space-y-6 pr-6">
          <div className="inline-flex items-center gap-3">
            <div className="w-12 h-12 rounded-control bg-primary-gradient flex items-center justify-center">
              <Sparkles className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-fg">{APP_NAME}</h1>
              <p className="text-sm text-fg-muted">{APP_TAGLINE}</p>
            </div>
          </div>

          <h2 className="text-3xl font-bold leading-tight text-fg">
            Work across every connected tool from one safe chat.
          </h2>

          <ul className="space-y-4 text-sm text-fg-muted">
            <li className="flex items-center gap-3">
              <span className="p-2 rounded-control bg-surface border border-line text-info-fg">
                <Mail className="w-4 h-4" />
              </span>
              <span>Gmail, Calendar, Drive, Slack, Jira &amp; MCP tools</span>
            </li>
            <li className="flex items-center gap-3">
              <span className="p-2 rounded-control bg-surface border border-line text-warning-fg">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <span>Human-in-the-loop approval before sensitive actions</span>
            </li>
            <li className="flex items-center gap-3">
              <span className="p-2 rounded-control bg-surface border border-line text-gold">
                <Trophy className="w-4 h-4" />
              </span>
              <span>Earn XP, streaks, and personalized skill paths</span>
            </li>
          </ul>
        </div>

        {/* Form Card */}
        <div className="w-full max-w-[440px] mx-auto bg-surface border border-line rounded-card p-6 sm:p-8 shadow-2xl">
          <div className="text-center mb-6">
            <div className="inline-flex lg:hidden items-center justify-center w-12 h-12 rounded-control bg-primary-gradient mb-3">
              <Sparkles className="w-6 h-6 text-white" />
            </div>
            <h2 className="text-2xl font-bold text-fg">{APP_NAME}</h2>
            <p className="text-fg-muted text-sm mt-1">{APP_TAGLINE}</p>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-input border border-line rounded-control mb-6" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={!isRegistering}
              onClick={() => {
                setIsRegistering(false);
                if (resetForms) resetForms();
              }}
              className={`min-h-[40px] rounded-lg text-sm font-medium transition-colors ${
                !isRegistering ? 'bg-primary-gradient text-white' : 'text-fg-muted hover:text-fg'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isRegistering}
              onClick={() => {
                setIsRegistering(true);
                if (resetForms) resetForms();
              }}
              className={`min-h-[40px] rounded-lg text-sm font-medium transition-colors ${
                isRegistering ? 'bg-primary-gradient text-white' : 'text-fg-muted hover:text-fg'
              }`}
            >
              Create Account
            </button>
          </div>

          {children}
        </div>
      </div>
    </div>
  );
};

export default AuthWrapper;
