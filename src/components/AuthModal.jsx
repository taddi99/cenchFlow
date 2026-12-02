import React, { useState } from 'react';
import { Lock, Mail, User, X } from 'lucide-react';

const fieldClass = 'mt-1 w-full rounded-lg border border-slate-700 bg-[#1F2937] py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';

export function AuthModal({
  isOpen,
  onClose,
  onAuthenticate,
  onResetPassword,
  onUpdatePassword,
  isPasswordRecovery,
  isSubmitting,
  authError,
}) {
  const [isSignUp, setIsSignUp] = useState(false);
  const [isResetMode, setIsResetMode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage('');
    if (isPasswordRecovery) {
      const result = await onUpdatePassword(password);
      if (result?.error) setMessage(result.error);
      return;
    }
    if (isResetMode) {
      const result = await onResetPassword(email);
      if (result?.error) setMessage(result.error);
      else setMessage('If an account exists for that email, a password reset link has been sent.');
      return;
    }

    const result = await onAuthenticate({ email, password, name, isSignUp });
    if (result?.message) setMessage(result.message);
    if (result?.error) setMessage(result.error);
    if (!result?.error && !result?.message) onClose();
  };

  const heading = isPasswordRecovery ? 'Choose a new password' : isResetMode ? 'Reset your password' : isSignUp ? 'Create your account' : 'Welcome back';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-labelledby="auth-title" className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#111827] p-7 shadow-2xl">
        <div className="mb-6 flex items-start justify-between">
          <div>
            <p className="text-sm font-bold tracking-wide text-brand-400">CenchFlow</p>
            <h1 id="auth-title" className="mt-2 text-xl font-bold text-white">{heading}</h1>
            <p className="mt-1 text-sm text-slate-400">
              {isPasswordRecovery
                ? 'Choose a new password for your account.'
                : isResetMode
                  ? 'We’ll email you a secure password reset link.'
                  : 'Your financial workspace, securely synced.'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close sign-in dialog" className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSignUp && !isResetMode && !isPasswordRecovery && (
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Full name
              <span className="relative block">
                <User className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                <input required autoComplete="name" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="Jane Doe" className={fieldClass} />
              </span>
            </label>
          )}
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
            Email address
            <span className="relative block">
              <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
              <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className={fieldClass} />
            </span>
          </label>
          {(!isResetMode || isPasswordRecovery) && (
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              {isPasswordRecovery ? 'New password' : 'Password'}
              <span className="relative block">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                <input required minLength={8} type="password" autoComplete={isSignUp || isPasswordRecovery ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" className={fieldClass} />
              </span>
            </label>
          )}

          {(authError || message) && (
            <p role={authError || message.includes('error') ? 'alert' : 'status'} className={`text-sm ${authError ? 'text-red-300' : 'text-slate-300'}`}>
              {authError || message}
            </p>
          )}

          <button disabled={isSubmitting} type="submit" className="w-full rounded-lg bg-brand-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-500 disabled:cursor-not-allowed disabled:opacity-60">
            {isSubmitting ? 'Please wait…' : isPasswordRecovery ? 'Update password' : isResetMode ? 'Send reset link' : isSignUp ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <div className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs">
          {!isPasswordRecovery && !isResetMode && !isSignUp && (
            <button type="button" onClick={() => { setIsResetMode(true); setMessage(''); }} className="text-slate-400 hover:text-brand-300">
              Forgot password?
            </button>
          )}
          {!isPasswordRecovery && <button
            type="button"
            onClick={() => {
              if (isResetMode) {
                setIsResetMode(false);
                setIsSignUp(false);
              } else {
                setIsSignUp((current) => !current);
              }
              setMessage('');
            }}
            className="text-slate-400 hover:text-brand-300"
          >
            {isResetMode ? 'Back to sign in' : isSignUp ? 'Already have an account? Sign in' : 'Need an account? Sign up'}
          </button>}
        </div>
      </section>
    </div>
  );
}
