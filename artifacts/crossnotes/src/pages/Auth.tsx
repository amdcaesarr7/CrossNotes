import { useEffect, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { LogIn } from 'lucide-react';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import AppHeader from '@/components/AppHeader';
import BottomNav from '@/components/BottomNav';
import '../crossnotes.css';

/** Only allow in-app paths, so ?next= cannot send people to another site. */
function safeNext(): string {
  const next = new URLSearchParams(window.location.search).get('next') || '/';
  return next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/';
}

export default function Auth() {
  const { isDark } = useTheme();
  const { user, loading, isFirebaseReady, signInWithGoogle } = useAuth();
  const [, navigate] = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user) navigate(safeNext(), { replace: true });
  }, [user, navigate]);

  async function handleSignIn() {
    setBusy(true);
    setError('');
    try {
      await signInWithGoogle();
    } catch {
      setError('Sign-in did not complete. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`cn-body ${isDark ? 'dark-mode' : ''}`}>
      <AppHeader backHref="/" backLabel="Home" />
      <main className="page-content" style={{ maxWidth: 480 }}>
        <div className="clay-card p-6 flex flex-col items-center gap-4 text-center">
          <LogIn size={36} style={{ color: 'var(--primary)' }} aria-hidden="true" />
          <div>
            <h1 className="font-display font-black text-xl" style={{ color: 'var(--text)' }}>Sign in to continue</h1>
            <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
              This page is for signed-in learners. Sign in with Google and you will go straight back.
            </p>
          </div>
          {loading ? (
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Checking your account...</p>
          ) : !isFirebaseReady ? (
            <p className="text-sm text-red-600" role="alert">Sign-in is not available right now.</p>
          ) : (
            <button className="clay-btn" type="button" onClick={() => void handleSignIn()} disabled={busy}>
              {busy ? 'Opening Google...' : 'Sign in with Google'}
            </button>
          )}
          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
          <Link href="/" className="text-sm underline" style={{ color: 'var(--text-muted)' }}>Not now</Link>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
