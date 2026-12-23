import type { AppPage } from './Navbar';

interface FooterProps {
  onNavigate: (page: AppPage) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="relative z-10 bg-[#080424] text-white border-t border-white/10">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-8 px-6 py-14 md:flex-row md:items-end md:justify-between md:px-10 md:py-16">
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => onNavigate('innovations')}
            className="font-display text-[32px] font-normal tracking-[-0.04em] text-white cursor-pointer hover:opacity-85 transition-opacity"
          >
            meridian
          </button>
          <p className="max-w-sm text-[14px] leading-relaxed text-white/60">
            Personal technology intelligence — curated from verified releases and
            organized into a focused weekly study schedule.
          </p>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap items-center gap-6 sm:gap-8 text-[14px]">
          <button
            type="button"
            onClick={() => onNavigate('innovations')}
            className="text-white/75 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Innovations
          </button>
          <button
            type="button"
            onClick={() => onNavigate('saved')}
            className="text-white/75 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Saved
          </button>
          <button
            type="button"
            onClick={() => onNavigate('study-plan')}
            className="text-white/75 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Study Plan
          </button>
          <button
            type="button"
            onClick={() => onNavigate('login')}
            className="text-white/75 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Account
          </button>
        </nav>
      </div>
    </footer>
  );
}
