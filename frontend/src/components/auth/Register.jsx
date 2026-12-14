import React, { useEffect, useState } from 'react';
import { Check, Eye, EyeOff, Loader2, AlertTriangle } from 'lucide-react';
import { authAPI, departmentsAPI } from '../../services/api';

const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;

const Register = ({
  registerForm,
  setRegisterForm,
  handleRegister,
  loading,
  error,
  fieldErrors = {},
  setIsRegistering,
  resetForms,
}) => {
  const [step, setStep] = useState(1);
  const [departments, setDepartments] = useState([]);
  const [usernameStatus, setUsernameStatus] = useState(null); // null | 'checking' | 'available' | 'taken' | 'invalid'
  const [showPassword, setShowPassword] = useState(false);
  const [consent, setConsent] = useState(false);

  useEffect(() => {
    departmentsAPI
      .list()
      .then((list) => setDepartments(Array.isArray(list) ? list : []))
      .catch(() =>
        setDepartments([
          { id: 1, name: 'Engineering' },
          { id: 2, name: 'Product' },
          { id: 3, name: 'Design' },
          { id: 4, name: 'Sales' },
          { id: 5, name: 'Marketing' },
          { id: 6, name: 'Human Resources' },
          { id: 7, name: 'Finance' },
          { id: 8, name: 'Operations' },
        ])
      );
  }, []);

  useEffect(() => {
    const u = (registerForm.username || '').trim();
    if (!u) {
      setUsernameStatus(null);
      return;
    }
    if (!USERNAME_RE.test(u)) {
      setUsernameStatus('invalid');
      return;
    }
    setUsernameStatus('checking');
    const timer = setTimeout(async () => {
      try {
        const res = await authAPI.checkUsernameAvailable(u);
        setUsernameStatus(res?.available ? 'available' : 'taken');
      } catch {
        setUsernameStatus(null);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [registerForm.username]);

  const pw = registerForm.password || '';
  const hasLen = pw.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(pw);
  const hasDigit = /[0-9]/.test(pw);
  const pwScore = [hasLen, hasLetter, hasDigit, pw.length >= 12].filter(Boolean).length;
  const pwMatch = pw.length > 0 && pw === (registerForm.confirmPassword || '');

  const onSubmit = (e) => {
    e.preventDefault();
    if (!consent) return;
    handleRegister();
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && (
        <div role="alert" className="p-3 rounded-control bg-danger-solid/15 border border-danger-fg/40 text-xs text-danger-fg flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Mobile step indicator */}
      <div className="flex lg:hidden items-center justify-between text-xs text-fg-muted mb-1">
        <span>Step {step} of 2: {step === 1 ? 'Account' : 'Security'}</span>
        <div className="flex gap-1.5">
          <span className={`w-6 h-1.5 rounded-full ${step === 1 ? 'bg-primary-from' : 'bg-line'}`} />
          <span className={`w-6 h-1.5 rounded-full ${step === 2 ? 'bg-primary-from' : 'bg-line'}`} />
        </div>
      </div>

      {/* Step 1: Account (always shown on lg+, or step===1 on mobile) */}
      <div className={`space-y-3 ${step === 1 ? 'block' : 'hidden lg:block'}`}>
        <div>
          <label htmlFor="reg-fullname" className="block text-sm font-medium text-fg-muted mb-1">
            Full Name <span className="text-danger-fg">*</span>
          </label>
          <input
            id="reg-fullname"
            type="text"
            autoComplete="name"
            value={registerForm.fullName}
            onChange={(e) => setRegisterForm({ ...registerForm, fullName: e.target.value })}
            className="w-full min-h-[48px] bg-input border border-line rounded-control px-4 text-sm text-fg placeholder:text-fg-placeholder"
            placeholder="Jotiram Shinde"
            required
          />
          {fieldErrors.fullName && <p className="text-xs text-danger-fg mt-1">{fieldErrors.fullName}</p>}
        </div>

        <div>
          <label htmlFor="reg-email" className="block text-sm font-medium text-fg-muted mb-1">
            Email <span className="text-danger-fg">*</span>
          </label>
          <input
            id="reg-email"
            type="email"
            autoComplete="email"
            value={registerForm.email}
            onChange={(e) => setRegisterForm({ ...registerForm, email: e.target.value })}
            className="w-full min-h-[48px] bg-input border border-line rounded-control px-4 text-sm text-fg placeholder:text-fg-placeholder"
            placeholder="you@company.com"
            required
          />
          {fieldErrors.email && <p className="text-xs text-danger-fg mt-1">{fieldErrors.email}</p>}
        </div>

        <div>
          <label htmlFor="reg-username" className="block text-sm font-medium text-fg-muted mb-1">
            Username <span className="text-danger-fg">*</span>
          </label>
          <input
            id="reg-username"
            type="text"
            autoComplete="username"
            value={registerForm.username}
            onChange={(e) => setRegisterForm({ ...registerForm, username: e.target.value })}
            className="w-full min-h-[48px] bg-input border border-line rounded-control px-4 text-sm text-fg placeholder:text-fg-placeholder"
            placeholder="3-32 chars (letters, digits, ., _, -)"
            required
          />
          {usernameStatus === 'available' && <p className="text-xs text-success-fg mt-1">Username is available</p>}
          {usernameStatus === 'taken' && <p className="text-xs text-danger-fg mt-1">Username is already taken</p>}
          {usernameStatus === 'invalid' && <p className="text-xs text-warning-fg mt-1">Use 3-32 letters, digits, ., _, or -</p>}
          {fieldErrors.username && <p className="text-xs text-danger-fg mt-1">{fieldErrors.username}</p>}
        </div>

        <button
          type="button"
          onClick={() => setStep(2)}
          className="w-full lg:hidden min-h-[48px] bg-primary-gradient text-white font-semibold rounded-control text-sm"
        >
          Next: Security
        </button>
      </div>

      {/* Step 2: Security & Department */}
      <div className={`space-y-3 ${step === 2 ? 'block' : 'hidden lg:block'}`}>
        <div>
          <label htmlFor="reg-dept" className="block text-sm font-medium text-fg-muted mb-1">
            Department <span className="text-danger-fg">*</span>
          </label>
          <select
            id="reg-dept"
            value={registerForm.department}
            onChange={(e) => setRegisterForm({ ...registerForm, department: e.target.value })}
            className="w-full min-h-[48px] bg-input border border-line rounded-control px-4 text-sm text-fg"
            required
          >
            <option value="">Select department</option>
            {departments.map((d) => (
              <option key={d.id || d.name} value={d.name}>{d.name}</option>
            ))}
          </select>
          {fieldErrors.department && <p className="text-xs text-danger-fg mt-1">{fieldErrors.department}</p>}
        </div>

        <div>
          <label htmlFor="reg-password" className="block text-sm font-medium text-fg-muted mb-1">
            Password <span className="text-danger-fg">*</span>
          </label>
          <div className="relative">
            <input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={registerForm.password}
              onChange={(e) => setRegisterForm({ ...registerForm, password: e.target.value })}
              className="w-full min-h-[48px] bg-input border border-line rounded-control pl-4 pr-11 text-sm text-fg placeholder:text-fg-placeholder"
              placeholder="At least 8 chars, letter + number"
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
          {/* Strength meter & checklist */}
          <div className="mt-1.5 space-y-1">
            <div className="grid grid-cols-4 gap-1">
              {[1, 2, 3, 4].map((lvl) => (
                <div
                  key={lvl}
                  className={`h-1 rounded-full ${
                    pwScore >= lvl ? (pwScore >= 3 ? 'bg-success-solid' : 'bg-warning-line') : 'bg-line'
                  }`}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-fg-muted">
              <span className={hasLen ? 'text-success-fg' : ''}>{hasLen ? '✓' : '•'} 8+ chars</span>
              <span className={hasLetter ? 'text-success-fg' : ''}>{hasLetter ? '✓' : '•'} Letter</span>
              <span className={hasDigit ? 'text-success-fg' : ''}>{hasDigit ? '✓' : '•'} Number</span>
            </div>
          </div>
          {fieldErrors.password && <p className="text-xs text-danger-fg mt-1">{fieldErrors.password}</p>}
        </div>

        <div>
          <label htmlFor="reg-confirm" className="block text-sm font-medium text-fg-muted mb-1">
            Confirm Password <span className="text-danger-fg">*</span>
          </label>
          <div className="relative">
            <input
              id="reg-confirm"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={registerForm.confirmPassword}
              onChange={(e) => setRegisterForm({ ...registerForm, confirmPassword: e.target.value })}
              className="w-full min-h-[48px] bg-input border border-line rounded-control pl-4 pr-10 text-sm text-fg placeholder:text-fg-placeholder"
              placeholder="Re-enter password"
              required
            />
            {pwMatch && <Check className="w-4 h-4 text-success-fg absolute right-3 top-1/2 -translate-y-1/2" />}
          </div>
        </div>

        <label className="inline-flex items-start gap-2 text-xs text-fg-muted cursor-pointer">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 rounded border-line bg-input text-primary-from"
          />
          <span>I agree to the workplace AI acceptable use policy and data privacy terms.</span>
        </label>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setStep(1)}
            className="lg:hidden min-h-[48px] px-4 border border-line rounded-control text-sm text-fg-muted"
          >
            Back
          </button>
          <button
            type="submit"
            disabled={loading || !consent}
            className="flex-1 min-h-[48px] bg-primary-gradient text-white font-semibold rounded-control text-sm flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{loading ? 'Creating account...' : 'Create Account'}</span>
          </button>
        </div>
      </div>

      <p className="text-center text-fg-muted text-xs pt-1">
        Already have an account?{' '}
        <button
          type="button"
          onClick={() => {
            setIsRegistering(false);
            if (resetForms) resetForms();
          }}
          className="text-link hover:underline font-medium"
        >
          Sign in here
        </button>
      </p>
    </form>
  );
};

export default Register;
