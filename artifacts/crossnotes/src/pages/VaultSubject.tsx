import { useVaultXp } from '@/hooks/useGameXp';
import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from 'react';
import { useParams, Link, Redirect } from 'wouter';
import { LockKeyhole } from 'lucide-react';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { checkVaultAccess, fetchSecurePdf, secureId, SecureVaultError } from '@/lib/secureVault';
import type { VaultEntry } from '@/types/vault';
import { useStaticSubject } from '@/hooks/useContent';
import { useVaultSubsections } from '@/hooks/useVault';
import { useHead, useBreadcrumb } from '@/hooks/useSeo';
import { GENERAL_SHELF, getSpecialShelf } from '@/data/vault/meta';
import AppHeader from '@/components/AppHeader';
import BottomNav from '@/components/BottomNav';
import VaultEntryRow from '@/components/VaultEntryRow';
import '../crossnotes.css';

const SESSION_KEY = 'cn-vault-session';
interface VaultSession { token: string; expiresAt: number }

function loadSession(): VaultSession | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null') as VaultSession | null;
    return saved && saved.expiresAt > Date.now() + 5000 ? saved : null;
  } catch {
    return null;
  }
}

function storeSession(session: VaultSession | null) {
  try {
    if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* private mode: the PIN is simply asked again */
  }
}

const SecurePdfViewer = lazy(() => import('@/components/SecurePdfViewer'));

export default function VaultSubject() {
  useVaultXp();
  const { isDark } = useTheme();
  const params = useParams<{ slug: string }>();
  const slug = params.slug || '';
  const isSecretShelf = slug === 'super-secret-stuffs-inside';
  const { user, loading: authLoading } = useAuth();
  // The server checks the PIN once and hands back a signed 10-minute session. Only that
  // session (never the PIN) is kept, in this tab's sessionStorage.
  const [session, setSessionState] = useState<VaultSession | null>(loadSession);
  const isUnlocked = session !== null;
  const setSession = useCallback((next: VaultSession | null) => {
    storeSession(next);
    setSessionState(next);
  }, []);
  useEffect(() => {
    if (!session) return;
    const timer = window.setTimeout(() => setSession(null), Math.max(0, session.expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [session, setSession]);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [checking, setChecking] = useState(false);
  const [opening, setOpening] = useState(false);
  const [busy, setBusy] = useState<{ label: string; pct: number | null } | null>(null);
  const [openError, setOpenError] = useState('');
  const [viewer, setViewer] = useState<{ title: string; data: Uint8Array } | null>(null);
  const closeViewer = useCallback(() => setViewer(null), []);

  const isGeneral = slug === 'general';
  const subject = useStaticSubject(slug);
  const meta = isGeneral ? GENERAL_SHELF : (getSpecialShelf(slug) ?? subject);
  const { subsections, loading } = useVaultSubsections(slug);

  if (!meta) {
    return (
      <div className={`cn-body ${isDark ? 'dark-mode' : ''}`}>
        <AppHeader backHref="/vault" backLabel="Vault" />
        <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 text-center pb-24">
          <p className="text-5xl">😵</p>
          <h2 className="font-display font-bold text-xl" style={{ color: 'var(--text)' }}>Not found</h2>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>There's no Vault shelf called "{slug}".</p>
          <Link href="/vault"><button className="clay-btn">← Back to Vault</button></Link>
        </div>
        <BottomNav />
      </div>
    );
  }

  useHead({
    title: `${meta.name} Resources — ${meta.description ?? 'Study Material'} | CrossNotes`,
    description: `Browse ${meta.name} study resources and materials in the CrossNotes Resource Vault. ${meta.description ?? ''}`,
    noIndex: isSecretShelf,
  });
  useBreadcrumb([
    { name: 'Home', url: '/' },
    { name: 'Vault', url: '/vault' },
    { name: meta.name, url: `/vault/${slug}` },
  ]);

  const colorKey = meta.color || 'gold';
  const totalEntries = subsections.reduce((n, s) => n + (s.entries?.length ?? 0), 0);

  async function handlePinSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || checking) return;
    setChecking(true);
    setBusy({ label: 'Verifying your sign-in and PIN...', pct: null });
    try {
      const token = await user.getIdToken();
      const result = await checkVaultAccess(token, pin);
      setSession({ token: result.session, expiresAt: result.expiresAt });
      setPin('');
      setPinError('');
    } catch (error) {
      setPin('');
      setPinError(error instanceof SecureVaultError ? error.message : 'The vault could not be reached. Try again.');
    } finally {
      setChecking(false);
      setBusy(null);
    }
  }

  async function openSecure(entry: VaultEntry) {
    if (!user || !session || opening) return;
    setOpening(true);
    setOpenError('');
    setBusy({ label: 'Preparing your file securely (decrypting and watermarking)...', pct: null });
    try {
      const token = await user.getIdToken();
      const data = await fetchSecurePdf(token, session.token, secureId(entry.sourceUrl), (done, total) =>
        setBusy({ label: `Downloading part ${done} of ${total}...`, pct: done / total }),
      );
      setBusy({ label: 'Opening the secure viewer...', pct: 1 });
      setViewer({ title: entry.title, data });
    } catch (error) {
      if (error instanceof SecureVaultError && (error.status === 401 || error.status === 403)) setSession(null);
      setOpenError(error instanceof SecureVaultError ? error.message : 'The file could not be opened. Try again.');
    } finally {
      setOpening(false);
      setBusy(null);
    }
  }

  if (isSecretShelf && !user) {
    if (authLoading) {
      return (
        <div className={`cn-body ${isDark ? 'dark-mode' : ''}`}>
          <p className="text-sm p-6 text-center" style={{ color: 'var(--text-muted)' }}>Checking your account...</p>
        </div>
      );
    }
    return <Redirect to={`/auth?next=${encodeURIComponent(`/vault/${slug}`)}`} replace />;
  }

  if (isSecretShelf && !isUnlocked) {
    return (
      <div className={`cn-body ${isDark ? 'dark-mode' : ''}`}>
        <AppHeader backHref="/vault" backLabel="Vault" />
        <main className="page-content" style={{ maxWidth: 680 }}>
          <form
            className="clay-card p-6 flex flex-col items-center gap-4 text-center"
            style={{ background: `var(--${colorKey}-bg)`, borderColor: `var(--${colorKey}-border)` }}
            onSubmit={handlePinSubmit}
          >
            <LockKeyhole size={36} style={{ color: 'var(--primary)' }} aria-hidden="true" />
            <div>
              <h1 className="font-display font-black text-xl" style={{ color: 'var(--text)' }}>Enter the four-digit PIN</h1>
              <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>Unlock this collection of extra study PDFs.</p>
            </div>
            {user && (
              <>
            <label className="sr-only" htmlFor="secret-vault-pin">Four-digit PIN</label>
            <input
              id="secret-vault-pin"
              className="w-40 rounded-xl border-2 px-4 py-3 text-center text-xl tracking-[0.5em]"
              style={{ background: 'var(--bg-card)', borderColor: 'var(--divider)', color: 'var(--text)' }}
              type="password"
              inputMode="numeric"
              autoComplete="off"
              pattern="[0-9]{4}"
              maxLength={4}
              value={pin}
              onChange={event => {
                setPin(event.target.value.replace(/\D/g, '').slice(0, 4));
                setPinError('');
              }}
              aria-invalid={!!pinError}
              aria-describedby={pinError ? 'secret-vault-pin-error' : undefined}
              required
            />
            {pinError && <p id="secret-vault-pin-error" className="text-sm text-red-600" role="alert">{pinError}</p>}
            <button className="clay-btn" type="submit" disabled={pin.length !== 4 || checking}>{checking ? 'Checking...' : 'Unlock'}</button>
              </>
            )}
            <p className="text-xs max-w-sm" style={{ color: 'var(--text-muted)' }}>
              These files open only inside the secure viewer. Sharing or leaking them can be traced to your account.
            </p>
          </form>
        </main>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className={`cn-body ${isDark ? 'dark-mode' : ''}`}>
      <AppHeader backHref="/vault" backLabel="Vault" />

      <main className="page-content">
        <div
          className="clay-card p-4 sm:p-5 flex items-center gap-3 sm:gap-4"
          style={{ background: `var(--${colorKey}-bg)`, borderColor: `var(--${colorKey}-border)` }}
        >
          <span className="text-4xl sm:text-5xl shrink-0">{meta.emoji}</span>
          <div className="flex-1 min-w-0">
            <h1 className="font-display font-black text-lg sm:text-xl leading-tight" style={{ color: 'var(--text)' }}>{meta.name}</h1>
            {meta.description && <p className="text-xs mt-0.5 line-clamp-2" style={{ color: 'var(--text-muted)' }}>{meta.description}</p>}
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <span className="badge badge-new">{totalEntries} {totalEntries === 1 ? 'item' : 'items'}</span>
            </div>
          </div>
        </div>

        {openError && <p className="text-sm text-red-600" role="alert">{openError}</p>}

        {loading ? (
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map(i => <div key={i} className="h-20 rounded-2xl animate-pulse" style={{ background: 'var(--bg-card-2)' }} />)}
          </div>
        ) : subsections.length === 0 ? (
          <div className="clay-card p-8 text-center" style={{ color: 'var(--text-muted)' }}>
            <p className="text-3xl mb-2">🗄️</p>
            <p className="font-bold">No Vault content here yet.</p>
          </div>
        ) : (
          // Only subsections with a title + at least one entry ever reach
          // here — empty subsecN slots ({}) are filtered out by
          // useVaultSubsections before this renders.
          subsections.map((sub, i) => (
            <section key={i}>
              <h2 className="section-header mb-3">{sub.emoji ? `${sub.emoji} ` : ''}{sub.title}</h2>
              <div className="flex flex-col gap-3">
                {sub.entries!.map(entry => (
                  <VaultEntryRow key={entry.id} entry={entry} slug={slug} onOpenSecure={openSecure} />
                ))}
              </div>
            </section>
          ))
        )}
      </main>

      {busy && (
        <div
          role="status"
          aria-live="polite"
          style={{ position: 'fixed', inset: 0, zIndex: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(15,15,20,0.6)' }}
        >
          <style>{'@keyframes cn-spin{to{transform:rotate(360deg)}}@keyframes cn-slide{0%{margin-left:-40%}100%{margin-left:100%}}'}</style>
          <div style={{ width: 'min(88vw, 340px)', padding: 20, borderRadius: 16, background: 'var(--surface, #fff)', color: 'var(--text, #111)', textAlign: 'center', boxShadow: '0 10px 40px rgba(0,0,0,0.3)' }}>
            <div style={{ width: 34, height: 34, margin: '0 auto 12px', border: '4px solid rgba(120,120,140,0.3)', borderTopColor: '#4f46e5', borderRadius: '50%', animation: 'cn-spin 0.8s linear infinite' }} />
            <p style={{ fontSize: 14, fontWeight: 600, margin: '0 0 12px' }}>{busy.label}</p>
            <div style={{ height: 6, borderRadius: 3, background: 'rgba(120,120,140,0.25)', overflow: 'hidden' }}>
              <div style={busy.pct === null ? { width: '40%', height: '100%', background: '#4f46e5', animation: 'cn-slide 1.1s ease-in-out infinite' } : { width: `${Math.round(busy.pct * 100)}%`, height: '100%', background: '#4f46e5', transition: 'width 0.2s' }} />
            </div>
          </div>
        </div>
      )}
      {viewer && user && (
        <Suspense fallback={null}>
          <SecurePdfViewer
            title={viewer.title}
            data={viewer.data}
            watermark={`${user.email ?? user.displayName ?? 'learner'}  ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`}
            onClose={closeViewer}
          />
        </Suspense>
      )}
      <BottomNav />
    </div>
  );
}
