import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, AlertTriangle, Loader2 } from 'lucide-react';
import { authAPI } from '../../services/api';

const Login = ({
  loginForm,
  setLoginForm,
  handleLogin,
  handleGoogleSignIn,
  loading,
  error,
  retryAfterSec,
  authConfig,
  setIsRegistering,
  resetForms,
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotMsg, setForgotMsg] = useState('');
  const [countdown, setCountdown] = useState(0);
  const userInputRef = useRef(null);

  useEffect(() => {
    if (window.innerWidth >= 1024 && userInputRef.current) {
      userInputRef.current.focus();
    }
  }, []);

  useEffect(() => {
    if (retryAfterSec > 0) setCountdown(retryAfterSec);
  }, [retryAfterSec]);

  useEffect(() => {
    if (countdown <= 0) return;
    const id = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(id);
  }, [countdown]);

  const onSubmit = (e) => {
    e.preventDefault();
    if (!loading && countdown === 0) handleLogin();
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return;
    try {
      const res = await authAPI.forgotPassword(forgotEmail.trim());
      setForgotMsg(res?.message || 'If that email exists, a reset link has been sent.');
    } catch (err) {
      setForgotMsg(err.message);
    }
  };

  if (showForgot) {
    return (
      <form onSubmit={handleForgotSubmit} className="space-y-4">
        <h3 className="text-base font-semibold text-fg">Reset your password</h3>
        <p className="text-xs text-fg-muted">Enter your account email and we will send a one-time reset link.</p>
        {forgotMsg && (
          <div role="alert" className="p-3 rounded-control bg-success-solid/15 border border-success-fg/40 text-xs text-success-fg">
            {forgotMsg}
          </div>
        )}
        <div>
          <label htmlFor="forgot-email" className="block text-sm font-medium text-fg-muted mb-1.5">Email</label>
          <input
            id="forgot-email"
            type="email"
            autoComplete="email"
            value={forgotEmail}
            onChange={(e) => setForgotEmail(e.target.value)}
            placeholder="you@company.com"
            className="w-full min-h-[48px] bg-input border border-line rounded-control px-4 text-sm text-fg placeholder:text-fg-placeholder"
            required
          />
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => { setShowForgot(false); setForgotMsg(''); }}
            className="flex-1 min-h-[44px] border border-line rounded-control text-sm text-fg-muted hover:text-fg"
          >
            Back
          </button>
          <button
            type="submit"
            className="flex-1 min-h-[44px] bg-primary-gradient text-white font-semibold rounded-control text-sm"
          >
            Send reset link
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && (
        <div role="alert" className="p-3 rounded-control bg-danger-solid/15 border border-danger-fg/40 text-xs text-danger-fg flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>
            {error}
            {countdown > 0 ? ` Retry in ${countdown}s.` : ''}
          </span>
        </div>
      )}

      <div>
        <label htmlFor="login-username" className="block text-sm font-medium text-fg-muted mb-1.5">
          Username or email
        </label>
        <input
          ref={userInputRef}
          id="login-username"
          type="text"
          autoComplete="username"
          value={loginForm.username}
          onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value })}
          className="w-full min-h-[48px] bg-input border border-line rounded-control px-4 text-sm text-fg placeholder:text-fg-placeholder"
          placeholder="Enter username or email"
          required
        />
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label htmlFor="login-password" className="block text-sm font-medium text-fg-muted">
            Password
          </label>
          {authConfig?.passwordReset && (
            <button
              type="button"
              onClick={() => setShowForgot(true)}
              className="text-xs text-link hover:underline"
            >
              Forgot password?
            </button>
          )}
        </div>
        <div className="relative">
          <input
            id="login-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            value={loginForm.password}
            onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
            onKeyUp={(e) => setCapsLock(e.getModifierState && e.getModifierState('CapsLock'))}
            className="w-full min-h-[48px] bg-input border border-line rounded-control pl-4 pr-11 text-sm text-fg placeholder:text-fg-placeholder"
            placeholder="Enter password"
            required
          />
          <button
            type="button"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-fg-muted hover:text-fg"
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        {capsLock && (
          <p className="text-xs text-warning-fg mt-1">Caps Lock is on</p>
        )}
      </div>

      <label className="inline-flex items-center gap-2 text-xs text-fg-muted cursor-pointer min-h-[36px]">
        <input
          type="checkbox"
          checked={Boolean(loginForm.rememberMe)}
          onChange={(e) => setLoginForm({ ...loginForm, rememberMe: e.target.checked })}
          className="rounded border-line bg-input text-primary-from"
        />
        <span>Remember me for 30 days</span>
      </label>

      <button
        type="submit"
        disabled={loading || countdown > 0}
        className="w-full min-h-[48px] bg-primary-gradient text-white font-semibold rounded-control text-sm flex items-center justify-center gap-2 disabled:opacity-60 transition-opacity"
      >
        {loading && <Loader2 className="w-4 h-4 animate-spin" />}
        <span>{loading ? 'Signing in...' : countdown > 0 ? `Locked (${countdown}s)` : 'Sign In'}</span>
      </button>

      {authConfig?.googleSignIn && handleGoogleSignIn && (
        <>
          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-line" />
            <span className="px-3 text-xs text-fg-muted">or</span>
            <div className="flex-grow border-t border-line" />
          </div>
          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="w-full min-h-[48px] bg-raised border border-line hover:border-line-strong text-fg font-medium rounded-control text-sm flex items-center justify-center gap-2"
          >
            <span>Continue with Google</span>
          </button>
        </>
      )}

      <p className="text-center text-fg-muted text-xs pt-2">
        Don&apos;t have an account?{' '}
        <button
          type="button"
          onClick={() => {
            setIsRegistering(true);
            if (resetForms) resetForms();
          }}
          className="text-link hover:underline font-medium"
        >
          Register here
        </button>
      </p>
    </form>
  );
};

export default Login;
