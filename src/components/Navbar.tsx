import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CEMIAR_EASE } from './MotionPrimitives';

export type AppPage = 'innovations' | 'study-plan';

interface NavbarProps {
  activePage: AppPage;
  studyCount: number;
  onNavigate: (page: AppPage) => void;
}

export function Navbar({ activePage, studyCount, onNavigate }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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
        className={`mx-auto flex h-[64px] max-w-[1400px] items-center justify-between gap-4 md:gap-6 md:h-[72px] transition-colors duration-300 ${
          scrolled
            ? 'px-2 md:px-8'
            : 'glass-nav border border-white/25 px-5 md:px-8'
        }`}
      >
        {/* Zone 1: Single lowercase geometric wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('innovations')}
          className="font-display text-[24px] font-medium tracking-[-0.04em] text-white whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
          aria-label="meridian home"
        >
          meridian
        </button>

        {/* Zone 2: Minimal two-option primary navigation with sliding layoutId underline */}
        <nav
          aria-label="Primary"
          className="flex items-center gap-6 md:gap-10 text-[14px] md:text-[15px]"
        >
          <button
            type="button"
            onClick={() => onNavigate('innovations')}
            aria-current={activePage === 'innovations' ? 'page' : undefined}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activePage === 'innovations'
                ? 'text-white font-medium'
                : 'text-white/75 hover:text-white'
            }`}
          >
            Innovations
            {activePage === 'innovations' && (
              <motion.span
                layoutId="primary-nav-underline"
                transition={{ duration: 0.34, ease: CEMIAR_EASE }}
                className="absolute inset-x-0 -bottom-0.5 h-[1.5px] bg-white"
                aria-hidden="true"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('study-plan')}
            aria-current={activePage === 'study-plan' ? 'page' : undefined}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activePage === 'study-plan'
                ? 'text-white font-medium'
                : 'text-white/75 hover:text-white'
            }`}
          >
            Study Plan{' '}
            <span className="ml-1 text-[12px] text-white/65 tabular-nums">
              ({studyCount})
            </span>
            {activePage === 'study-plan' && (
              <motion.span
                layoutId="primary-nav-underline"
                transition={{ duration: 0.34, ease: CEMIAR_EASE }}
                className="absolute inset-x-0 -bottom-0.5 h-[1.5px] bg-white"
                aria-hidden="true"
              />
            )}
          </button>
        </nav>

        {/* Zone 3: Single sharp-cornered action matching active context */}
        <motion.button
          type="button"
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.98 }}
          onClick={() =>
            onNavigate(activePage === 'innovations' ? 'study-plan' : 'innovations')
          }
          className="hidden sm:inline-flex items-center justify-center rounded-[2px] border border-white/25 bg-[#5347e8] px-5 py-2.5 text-[14px] font-medium text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-[#6659ff]"
        >
          {activePage === 'innovations' ? 'Open Study Plan' : 'Browse Stream'}
        </motion.button>
      </div>
    </motion.header>
  );
}
