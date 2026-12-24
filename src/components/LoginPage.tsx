import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  AtSign,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ScrollStage3D } from './ScrollStage3D';
import { CEMIAR_EASE } from './MotionPrimitives';

type AuthMode = 'login' | 'signup';

interface LoginPageProps {
  savedCount: number;
  studyCount: number;
  onAuthenticated: () => void;
  onNavigateSaved: () => void;
  onNavigateStudyPlan: () => void;
  onNavigateInnovations: () => void;
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function LoginPage({
  savedCount,
  studyCount,
  onAuthenticated,
  onNavigateSaved,
  onNavigateStudyPlan,
  onNavigateInnovations,
}: LoginPageProps) {
  const {
    user,
    authConfigured,
    googleConfigured,
    connectionError,
    loading,
    refreshAuth,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    updateUsername,
    signOut,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [newUsername, setNewUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<string | null>(null);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [savingUsername, setSavingUsername] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      const res =
        mode === 'login'
          ? await signInWithEmail(trimmedEmail, password)
          : await signUpWithEmail(trimmedEmail, password);
      if (res.error) {
        setErrorMsg(res.error);
      } else if (res.message) {
        setInfoMsg(res.message);
      } else {
        onAuthenticated();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg(null);
    setGoogleSubmitting(true);
    try {
      const res = await signInWithGoogle();
      if (res.error) {
        setErrorMsg(res.error);
      } else if (res.authenticated) {
        onAuthenticated();
      }
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#080424]">
      <ScrollStage3D page="study-plan" />

      <section
        data-stage-act="hero"
        className="relative z-10 min-h-screen px-4 pt-28 pb-16 md:px-8 md:pt-32 flex items-center"
        style={{
          background:
            'linear-gradient(180deg, rgba(8,4,36,0.44) 0%, rgba(8,4,36,0.16) 50%, rgba(8,4,36,0.34) 100%)',
        }}
      >
        <div className="mx-auto grid w-full max-w-[1160px] grid-cols-1 items-center gap-10 lg:grid-cols-12">
          {/* Left editorial intro */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.68, ease: CEMIAR_EASE }}
            className="lg:col-span-6 text-white"
          >
            <button
              type="button"
              onClick={onNavigateInnovations}
              className="inline-flex items-center gap-2 text-[13px] font-medium text-white/75 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Innovations
            </button>

            <h1 className="mt-6 font-display text-[clamp(2.5rem,4.6vw,4rem)] font-normal leading-[1.06] tracking-[-0.03em]">
              {user ? 'Your account is synced.' : 'Your feed, saved to you.'}
            </h1>

            <p className="mt-5 max-w-[460px] text-[16px] leading-[1.6] text-white/78">
              {user
                ? 'Every article you bookmark and every technology you move to your Study Plan is stored securely in your personal MongoDB account.'
                : 'Sign in with email or Google to keep your saved innovations and weekly study plan synced across every visit via MongoDB.'}
            </p>

            <div className="mt-8 flex flex-col gap-3 text-[14px] text-white/75">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-[#a59bff] shrink-0" />
                <span>Private per-account storage through the MongoDB-backed account service</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#a59bff] shrink-0" />
                <span>Saved stories move directly into your weekly Study Plan queue</span>
              </div>
            </div>
          </motion.div>

          {/* Right solid electric-violet account/auth card */}
          <motion.div
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.72, delay: 0.1, ease: CEMIAR_EASE }}
            className="lg:col-span-6"
          >
            <div className="rounded-[6px] border border-white/20 bg-gradient-to-br from-[#5d4cf0] to-[#4332cf] p-7 md:p-9 text-white shadow-[0_32px_70px_-24px_rgba(67,50,207,0.65)]">
              {user ? (
                <div className="space-y-6">
                  <div>
                    <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-white/75">
                      Signed in · MongoDB
                    </p>
                    <h2 className="mt-2 font-display text-[28px] font-normal tracking-[-0.02em] break-all">
                      {user.username || user.email}
                    </h2>
                    {user.username && (
                      <p className="mt-1 text-[13px] text-white/75 break-all">{user.email}</p>
                    )}
                  </div>

                  {/* Inline username update */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setUsernameError(null);
                      setUsernameStatus(null);
                      const trimmed = newUsername.trim();
                      if (!trimmed) return;
                      setSavingUsername(true);
                      void updateUsername(trimmed)
                        .then((res) => {
                          if (res.error) {
                            setUsernameError(res.error);
                          } else {
                            setUsernameStatus('Username updated.');
                            setNewUsername('');
                          }
                        })
                        .finally(() => setSavingUsername(false));
                    }}
                    className="space-y-2 border-t border-white/20 pt-5"
                  >
                    <label
                      htmlFor="account-username-input"
                      className="block text-[12px] font-medium text-white/85"
                    >
                      Change username
                    </label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <AtSign className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/60" />
                        <input
                          id="account-username-input"
                          type="text"
                          minLength={3}
                          maxLength={24}
                          value={newUsername}
                          onChange={(e) => setNewUsername(e.target.value)}
                          placeholder={user.username || 'new_username'}
                          className="w-full rounded-[3px] border border-white/30 bg-[#3b2cb8] pl-8 pr-3 py-2 text-[13px] text-white placeholder:text-white/55 focus:border-white focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={savingUsername || !newUsername.trim()}
                        className="inline-flex items-center gap-1 rounded-[2px] bg-white px-4 py-2 text-[13px] font-medium text-[#110c34] hover:bg-[#f0efff] disabled:opacity-60 cursor-pointer shrink-0"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Save
                      </button>
                    </div>
                    {usernameError && (
                      <p className="text-[12px] text-rose-100">{usernameError}</p>
                    )}
                    {usernameStatus && (
                      <p className="text-[12px] text-white/90">{usernameStatus}</p>
                    )}
                  </form>

                  <div className="grid grid-cols-2 gap-3 border-y border-white/20 py-5">
                    <div>
                      <span className="block text-[12px] text-white/75">Saved stories</span>
                      <span className="mt-1 block font-display text-[28px] leading-none tabular-nums">
                        {savedCount}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[12px] text-white/75">Study Plan</span>
                      <span className="mt-1 block font-display text-[28px] leading-none tabular-nums">
                        {studyCount}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={onNavigateSaved}
                      className="flex-1 min-w-[140px] rounded-[2px] bg-white px-5 py-3 text-[14px] font-medium text-[#110c34] hover:bg-[#f0efff] transition-colors cursor-pointer"
                    >
                      Open Saved
                    </button>
                    <button
                      type="button"
                      onClick={onNavigateStudyPlan}
                      className="flex-1 min-w-[140px] rounded-[2px] border border-white/35 bg-white/10 px-5 py-3 text-[14px] font-medium text-white hover:bg-white/20 transition-colors cursor-pointer"
                    >
                      Open Study Plan
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-[2px] border border-white/30 px-5 py-2.5 text-[14px] font-medium text-white/90 hover:bg-white/15 transition-colors cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              ) : (
                <div>
                  {/* Mode switcher: Sign In / Create Account */}
                  <div
                    className="grid grid-cols-2 rounded-[3px] bg-[#3b2cb8] p-1"
                    role="tablist"
                    aria-label="Account mode"
                  >
                    {(
                      [
                        { id: 'login', label: 'Sign In' },
                        { id: 'signup', label: 'Create Account' },
                      ] as const
                    ).map((tab) => {
                      const active = mode === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => {
                            setMode(tab.id);
                            setErrorMsg(null);
                            setInfoMsg(null);
                          }}
                          className={`relative rounded-[2px] py-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
                            active ? 'text-[#110c34]' : 'text-white/80 hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="auth-mode-bg"
                              transition={{ duration: 0.25, ease: CEMIAR_EASE }}
                              className="absolute inset-0 rounded-[2px] bg-white"
                              aria-hidden="true"
                            />
                          )}
                          <span className="relative z-10">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {!loading && connectionError && (
                    <div
                      role="alert"
                      className="mt-5 rounded-[3px] border border-rose-200/50 bg-[#2a1554] px-4 py-3 text-[13px] leading-relaxed text-rose-100"
                    >
                      <p>{connectionError}</p>
                      <button
                        type="button"
                        onClick={() => void refreshAuth()}
                        className="mt-2 inline-flex items-center rounded-[2px] border border-rose-200/40 px-3 py-1 text-[12px] font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        Retry connection
                      </button>
                    </div>
                  )}

                  {!loading && !authConfigured && !connectionError && (
                    <div className="mt-5 rounded-[3px] border border-white/30 bg-[#3a2ab6] px-4 py-3.5 text-[13px] leading-relaxed text-white/92">
                      <p className="font-medium text-white">MongoDB account service pending</p>
                      <p className="mt-1 text-white/82">
                        Set <span className="font-mono text-[12px]">MONGODB_URI</span> and{' '}
                        <span className="font-mono text-[12px]">SESSION_SECRET</span> on the server,
                        then restart or redeploy. MongoDB collections and indexes are created
                        automatically. For Google sign-in, also set{' '}
                        <span className="font-mono text-[12px]">GOOGLE_CLIENT_ID</span> and{' '}
                        <span className="font-mono text-[12px]">GOOGLE_CLIENT_SECRET</span>; use{' '}
                        <span className="font-mono text-[12px]">
                          http://localhost:3000/api/auth/google/callback
                        </span>{' '}
                        as Google&apos;s local authorized redirect URI.
                      </p>
                      <button
                        type="button"
                        onClick={() => void refreshAuth()}
                        className="mt-2.5 inline-flex items-center rounded-[2px] border border-white/35 px-3 py-1 text-[12px] font-medium text-white hover:bg-white/15 transition-colors cursor-pointer"
                      >
                        Retry connection
                      </button>
                    </div>
                  )}

                  {infoMsg && (
                    <div
                      role="status"
                      className="mt-5 rounded-[3px] border border-white/35 bg-[#3a2ab6] px-4 py-3 text-[13px] text-white"
                    >
                      {infoMsg}
                    </div>
                  )}

                  {errorMsg && (
                    <div
                      role="alert"
                      className="mt-5 rounded-[3px] border border-rose-200/50 bg-[#2a1554] px-4 py-3 text-[13px] text-rose-100"
                    >
                      {errorMsg}
                    </div>
                  )}

                  {/* Google OAuth button */}
                  <button
                    type="button"
                    onClick={() => void handleGoogle()}
                    disabled={!googleConfigured || loading || googleSubmitting || submitting}
                    className="mt-6 w-full inline-flex items-center justify-center gap-3 rounded-[2px] bg-white px-5 py-3 text-[14px] font-medium text-[#110c34] hover:bg-[#f0efff] disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <GoogleMark />
                    {googleSubmitting ? 'Connecting with Google…' : 'Continue with Google'}
                  </button>
                  {authConfigured && !googleConfigured && (
                    <p className="mt-2 text-[12px] leading-relaxed text-white/75">
                      Configure <span className="font-mono">GOOGLE_CLIENT_ID</span> and{' '}
                      <span className="font-mono">GOOGLE_CLIENT_SECRET</span> on the server. Google&apos;s
                      local redirect URI is{' '}
                      <span className="font-mono">http://localhost:3000/api/auth/google/callback</span>.
                    </p>
                  )}

                  <div className="my-5 flex items-center gap-3 text-[12px] text-white/70">
                    <span className="h-px flex-1 bg-white/25" aria-hidden="true" />
                    <span>or continue with email</span>
                    <span className="h-px flex-1 bg-white/25" aria-hidden="true" />
                  </div>

                  {/* Email & Password Form */}
                  <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                    <div>
                      <label
                        htmlFor="auth-email"
                        className="block text-[13px] font-medium text-white/90"
                      >
                        Email address
                      </label>
                      <div className="relative mt-1.5">
                        <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
                        <input
                          id="auth-email"
                          type="email"
                          autoComplete="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full rounded-[3px] border border-white/30 bg-[#3b2cb8] pl-10 pr-4 py-2.5 text-[14px] text-white placeholder:text-white/55 focus:border-white focus:outline-none transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="auth-password"
                        className="block text-[13px] font-medium text-white/90"
                      >
                        Password
                      </label>
                      <div className="relative mt-1.5">
                        <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
                        <input
                          id="auth-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                          required
                          minLength={8}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={mode === 'login' ? 'Enter your password' : 'Min. 8 characters'}
                          className="w-full rounded-[3px] border border-white/30 bg-[#3b2cb8] pl-10 pr-11 py-2.5 text-[14px] text-white placeholder:text-white/55 focus:border-white focus:outline-none transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-white/70 hover:text-white cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={!authConfigured || loading || submitting || googleSubmitting}
                      className="mt-2 w-full rounded-[2px] border border-white/35 bg-[#19105a] px-5 py-3 text-[15px] font-medium text-white hover:bg-[#110a44] disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      {submitting
                        ? mode === 'login'
                          ? 'Signing in…'
                          : 'Creating account…'
                        : mode === 'login'
                        ? 'Sign in'
                        : 'Create account'}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
