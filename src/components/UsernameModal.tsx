import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { AtSign, Check } from 'lucide-react';
import { CEMIAR_EASE } from './MotionPrimitives';

interface UsernameModalProps {
  userEmail: string;
  initialValue?: string;
  onSubmit: (username: string) => Promise<{ error: string | null }>;
  onComplete: () => void;
}

const USERNAME_CLIENT_RE = /^[a-zA-Z0-9_-]{3,24}$/;

export function UsernameModal({
  userEmail,
  initialValue = '',
  onSubmit,
  onComplete,
}: UsernameModalProps) {
  const [username, setUsername] = useState(initialValue);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = username.trim();
    if (!USERNAME_CLIENT_RE.test(trimmed)) {
      setErrorMsg(
        'Use 3–24 characters with only letters, numbers, underscores, or hyphens.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await onSubmit(trimmed);
      if (res.error) {
        setErrorMsg(res.error);
      } else {
        onComplete();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#080424]/85 px-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="username-setup-title"
    >
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.34, ease: CEMIAR_EASE }}
        className="w-full max-w-[440px] rounded-[6px] border border-white/25 bg-gradient-to-br from-[#5d4cf0] to-[#4332cf] p-7 md:p-8 text-white shadow-[0_32px_80px_-20px_rgba(67,50,207,0.8)]"
      >
        <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-white/75">
          Welcome · {userEmail}
        </p>
        <h2
          id="username-setup-title"
          className="mt-2 font-display text-[28px] font-normal leading-[1.12] tracking-[-0.02em]"
        >
          Choose your username
        </h2>
        <p className="mt-2.5 text-[14px] leading-[1.55] text-white/85">
          Pick a short display name to represent your account across Meridian. You can
          change it anytime from your Account page.
        </p>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-[3px] border border-rose-200/50 bg-[#2a1554] px-3.5 py-2.5 text-[13px] text-rose-100"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={(e) => void handleSave(e)} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="setup-username-input"
              className="block text-[13px] font-medium text-white/90"
            >
              Username
            </label>
            <div className="relative mt-1.5">
              <AtSign className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/65" />
              <input
                id="setup-username-input"
                type="text"
                autoFocus
                required
                minLength={3}
                maxLength={24}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. agasthya_dev"
                className="w-full rounded-[3px] border border-white/30 bg-[#3b2cb8] pl-10 pr-4 py-2.5 text-[14px] text-white placeholder:text-white/55 focus:border-white focus:outline-none transition-colors"
              />
            </div>
            <p className="mt-1.5 text-[12px] text-white/70">
              3–24 characters · letters, numbers, underscores, or hyphens
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-[2px] bg-white px-5 py-3 text-[14px] font-medium text-[#110c34] hover:bg-[#f0efff] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Check className="h-4 w-4" />
            {submitting ? 'Saving username…' : 'Save username & continue'}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
