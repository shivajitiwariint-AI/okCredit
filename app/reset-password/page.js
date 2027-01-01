'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AuthShell, AuthHeader, AuthField, AuthAlert } from '../components/KhataDesign';
import { Icon } from '../components/AuthUI';

async function api(url, method = 'POST', body) {
  const r = await fetch(url, {
    method,
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || 'Request failed');
  return j;
}

export default function ResetPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState('request'); // 'request' | 'reset' | 'success'
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [token, setToken] = useState('');
  const [login, setLogin] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('token');
    if (t) {
      setToken(t);
      setStep('reset');
    }
  }, []);

  async function requestReset(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!login.trim()) {
      setError('Please enter your email or mobile number.');
      return;
    }
    setBusy(true);
    try {
      const j = await api('/api/auth', 'PUT', { action: 'forgot_password', login: login.trim() });
      setSuccess(j.message || 'Reset token generated. Check the server console for the reset link.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(e) {
    e.preventDefault();
    setError('');
    if (!newPassword || newPassword.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setBusy(true);
    try {
      await api('/api/auth', 'PUT', { action: 'reset_password', token, new_password: newPassword });
      setStep('success');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (step === 'success') {
    return (
      <AuthShell>
        <AuthHeader title="Digital Khata" subtitle="Password updated" icon="key" />
        <div className="auth-body auth-success-body">
          <div className="auth-success-icon">
            <Icon name="check" size={28} strokeWidth={2.5} />
          </div>
          <h2>Password reset successfully</h2>
          <p>Your password has been changed. You can now sign in with your new password.</p>
          <button className="auth-submit" type="button" onClick={() => router.push('/login')}>
            <Icon name="login" size={18} />
            Sign In
          </button>
        </div>
      </AuthShell>
    );
  }

  const isReset = step === 'reset';

  return (
    <AuthShell>
      <AuthHeader
        title={isReset ? 'Reset Password' : 'Forgot Password'}
        subtitle={isReset ? 'Choose a new password for your account' : 'Enter your registered email or mobile number. Your administrator can provide the reset link.'}
        icon="key"
      />
      <form className="auth-body" onSubmit={isReset ? resetPassword : requestReset} noValidate>
        {error && <AuthAlert>{error}</AuthAlert>}
        {success && <AuthAlert type="success">{success}</AuthAlert>}
        {isReset ? (
          <>
            <AuthField
              id="reset-password"
              label="New Password"
              icon="lock"
              type="password"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              minLength={8}
              autoFocus
              visible={showPassword}
              onToggle={() => setShowPassword(v => !v)}
            />
            <AuthField
              id="reset-confirm"
              label="Confirm New Password"
              icon="lock"
              type="password"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              minLength={8}
              visible={showConfirm}
              onToggle={() => setShowConfirm(v => !v)}
            />
          </>
        ) : (
          <AuthField
            id="reset-login"
            label="Email or Mobile"
            icon="mail"
            type="text"
            value={login}
            onChange={e => setLogin(e.target.value)}
            autoComplete="username"
            placeholder="you@example.com or 9876543210"
            autoFocus
          />
        )}
        <button className="auth-submit" type="submit" disabled={busy}>
          <Icon name={isReset ? 'lock' : 'key'} size={18} />
          {busy
            ? (isReset ? 'Resetting...' : 'Generating link...')
            : (isReset ? 'Reset Password' : 'Request Reset Link')}
        </button>
      </form>
      <div className="auth-footer">
        <p>
          {isReset ? 'Remembered your password? ' : 'Remember your password? '}
          <button type="button" className="auth-link" onClick={() => router.push('/login')}>
            {isReset ? 'Back to sign in' : 'Sign in'}
          </button>
        </p>
      </div>
    </AuthShell>
  );
}
