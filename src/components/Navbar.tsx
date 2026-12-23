import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { LogOut, User as UserIcon } from 'lucide-react';
import { CEMIAR_EASE } from './MotionPrimitives';

export type AppPage = 'innovations' | 'saved' | 'study-plan' | 'login';

interface NavbarProps {
  activePage: AppPage;
  savedCount: number;
  studyCount: number;
  displayName: string | null;
  isSignedIn: boolean;
  onNavigate: (page: AppPage) => void;
  onSignOut: () => void;
}

export function Navbar({
  activePage,
  savedCount,
  studyCount,
  displayName,
  isSignedIn,
  onNavigate,
  onSignOut,
}: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navItems: Array<{ page: AppPage; label: string; count?: number }> = [
    { page: 'innovations', label: 'Innovations' },
    { page: 'saved', label: 'Saved', count: savedCount },
    { page: 'study-plan', label: 'Study Plan', count: studyCount },
  ];

  const userInitial = displayName ? displayName.charAt(0).toUpperCase() : 'U';

  return (
    <motion.header
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: CEMIAR_EASE }}
      className={`fixed top-0 left-0 right-0 z-40 transition-colors duration-300 ${
        scrolled
          ? 'glass-nav-scrolled border-b border-white/15 px-4 md:px-6'
          : 'px-4 pt-4 md:px-6 md:pt-5'
      }`}
    >
      <div
        className={`mx-auto flex h-[64px] max-w-[1400px] items-center justify-between gap-3 md:gap-6 md:h-[72px] transition-colors duration-300 ${
          scrolled
            ? 'px-2 md:px-8'
            : 'glass-nav border border-white/25 px-4 md:px-8'
        }`}
      >
        {/* Zone 1: Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('innovations')}
          className="font-display text-[22px] md:text-[24px] font-medium tracking-[-0.04em] text-white whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
          aria-label="meridian home"
        >
          meridian
        </button>

        {/* Zone 2: Primary navigation with sliding underline */}
        <nav
          aria-label="Primary"
          className="flex items-center gap-3 sm:gap-6 md:gap-9 text-[13px] sm:text-[14px] md:text-[15px]"
        >
          {navItems.map((item) => {
            const active = activePage === item.page;
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => onNavigate(item.page)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active ? 'text-white font-medium' : 'text-white/75 hover:text-white'
                }`}
              >
                {item.label}
                {typeof item.count === 'number' && (
                  <span className="ml-1 text-[11px] sm:text-[12px] text-white/65 tabular-nums">
                    ({item.count})
                  </span>
                )}
                {active && (
                  <motion.span
                    layoutId="primary-nav-underline"
                    transition={{ duration: 0.34, ease: CEMIAR_EASE }}
                    className="absolute inset-x-0 -bottom-0.5 h-[1.5px] bg-white"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Username + Sign Out (replaces Sign In once authenticated) */}
        <div className="flex items-center gap-2 shrink-0">
          {isSignedIn ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate('login')}
                aria-label={`Account: ${displayName ?? 'User'}`}
                title={displayName ?? 'Account'}
                className="inline-flex items-center gap-2 rounded-[2px] border border-white/25 bg-white/10 px-2.5 py-2 text-[13px] font-medium text-white hover:bg-white/20 transition-colors cursor-pointer"
              >
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-[2px] bg-[#6e63ff] text-[11px] font-semibold text-white shrink-0">
                  {userInitial}
                </span>
                <span className="hidden md:inline max-w-[140px] truncate">
                  {displayName}
                </span>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign Out"
                className="inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-white/25 bg-[#5347e8] px-3.5 sm:px-5 py-2 sm:py-2.5 text-[13px] sm:text-[14px] font-medium text-white hover:bg-[#6659ff] transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </>
          ) : (
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onNavigate('login')}
              className="inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-white/25 bg-[#5347e8] px-3.5 sm:px-5 py-2 sm:py-2.5 text-[13px] sm:text-[14px] font-medium text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-[#6659ff]"
            >
              <UserIcon className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </motion.button>
          )}
        </div>
      </div>
    </motion.header>
  );
}
