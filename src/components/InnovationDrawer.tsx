import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Check, Globe, Plus, X } from 'lucide-react';
import type { Innovation } from '../data/innovations';
import { formatRelativeOrDate, sanitizeExternalUrl } from '../utils/newsFeed';
import { formatHours } from '../utils/studyPlan';
import { GeometricEmblem } from './GeometricEmblem';

interface InnovationDrawerProps {
  innovation: Innovation | null;
  inStudyPlan: boolean;
  onClose: () => void;
  onAddToStudyPlan: (id: string) => void;
  onGoToStudyPlan: () => void;
}

export function InnovationDrawer({
  innovation,
  inStudyPlan,
  onClose,
  onAddToStudyPlan,
  onGoToStudyPlan,
}: InnovationDrawerProps) {
  useEffect(() => {
    if (!innovation) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [innovation, onClose]);

  const safeSourceUrl = innovation ? sanitizeExternalUrl(innovation.sourceUrl) : null;
  const isNews = innovation?.kind === 'news';

  return (
    <AnimatePresence>
      {innovation && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-innovation-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#080424]/70 backdrop-blur-sm"
          />

          {/* Slide-over context panel */}
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex h-full w-full max-w-[600px] flex-col bg-[#f8f8fb] text-[#110c34] shadow-2xl overflow-y-auto"
            data-lenis-prevent
          >
            {/* Dark CEMIAR top header */}
            <div className="bg-[#0e0738] px-7 py-7 text-white md:px-10 md:py-9">
              <div className="flex items-start justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2 text-[13px] text-white/75">
                  <span>{innovation.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{innovation.sourceLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {formatRelativeOrDate(innovation.releaseIso)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close context drawer"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] border border-white/20 text-white/80 hover:border-white/50 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-6 flex items-start gap-4">
                <div className="mt-1 shrink-0">
                  <GeometricEmblem variant="violet-cube" size={40} />
                </div>
                <h2
                  id="drawer-innovation-title"
                  className="font-display text-[26px] md:text-[32px] font-normal leading-[1.12] tracking-[-0.025em] text-white"
                >
                  {innovation.name}
                </h2>
              </div>

              {/* Direct prominent redirect button right in the header */}
              {safeSourceUrl && (
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <a
                    href={safeSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-[2px] bg-[#6e63ff] px-5 py-2.5 text-[14px] font-medium text-white hover:bg-[#7e74ff] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Globe className="h-4 w-4" />
                    Open Original Site
                    <ArrowUpRight className="h-4 w-4" />
                  </a>
                  <span className="text-[12px] text-white/60 truncate max-w-[260px]">
                    {innovation.sourceDomain ?? innovation.sourceLabel}
                  </span>
                </div>
              )}
            </div>

            {/* Full context & details */}
            <div className="flex-1 space-y-7 px-7 py-8 md:px-10 md:py-10">
              <section>
                <h3 className="font-display text-[13px] font-semibold tracking-[0.02em] text-[#5745e6]">
                  {isNews ? 'Story context' : 'Overview & context'}
                </h3>
                <p className="mt-2.5 text-[15px] leading-[1.68] text-[#110c34]/88">
                  {innovation.fullContext || innovation.shortDescription}
                </p>
              </section>

              <div className="h-px bg-[#e4e3ee]" aria-hidden="true" />

              <section>
                <h3 className="font-display text-[13px] font-semibold tracking-[0.02em] text-[#5745e6]">
                  {isNews ? 'Source coverage' : 'Problem it solves'}
                </h3>
                <p className="mt-2.5 text-[15px] leading-[1.65] text-[#110c34]/82">
                  {innovation.problemItSolves}
                </p>
              </section>

              <div className="h-px bg-[#e4e3ee]" aria-hidden="true" />

              <section>
                <h3 className="font-display text-[13px] font-semibold tracking-[0.02em] text-[#5745e6]">
                  Why it matters
                </h3>
                <p className="mt-2.5 text-[15px] leading-[1.65] text-[#110c34]/82">
                  {innovation.whyItMatters}
                </p>
              </section>

              <div className="h-px bg-[#e4e3ee]" aria-hidden="true" />

              <section>
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="font-display text-[13px] font-semibold tracking-[0.02em] text-[#5745e6]">
                    What to explore
                  </h3>
                  <span className="text-[13px] text-[#110c34]/60 tabular-nums">
                    {formatHours(innovation.estimatedHours)} · {innovation.suggestedDay}
                  </span>
                </div>
                <ul className="mt-4 space-y-3">
                  {innovation.whatToExplore.map((point, index) => (
                    <li
                      key={point}
                      className="flex items-baseline gap-3.5 text-[15px] leading-[1.55] text-[#110c34]/85"
                    >
                      <span className="text-[12px] font-medium text-[#5745e6] tabular-nums shrink-0">
                        0{index + 1}
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <div className="h-px bg-[#e4e3ee]" aria-hidden="true" />

              <section>
                <h3 className="font-display text-[13px] font-semibold tracking-[0.02em] text-[#5745e6]">
                  Original source &amp; references
                </h3>
                <div className="mt-3 space-y-2.5">
                  {innovation.resources.map((resource) => {
                    const url = sanitizeExternalUrl(resource.url);
                    if (!url) return null;
                    return (
                      <a
                        key={url}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between border border-[#e0dfea] bg-white px-4 py-3 text-[14px] font-medium text-[#110c34] hover:border-[#5745e6] hover:text-[#5745e6] transition-colors rounded-[3px]"
                      >
                        <span className="truncate">{resource.label}</span>
                        <ArrowUpRight className="h-4 w-4 shrink-0 ml-3 opacity-70" />
                      </a>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Sticky bottom action bar */}
            <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-[#e4e3ee] bg-white px-7 py-5 md:px-10">
              {inStudyPlan ? (
                <>
                  <span className="inline-flex items-center gap-2 text-[14px] font-medium text-[#5745e6]">
                    <Check className="h-4 w-4" />
                    In Study Plan
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToStudyPlan();
                    }}
                    className="inline-flex items-center justify-center rounded-[2px] bg-[#110c34] px-6 py-2.5 text-[14px] font-medium text-white hover:bg-[#5745e6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Open Study Plan
                  </button>
                </>
              ) : (
                <>
                  {safeSourceUrl && (
                    <a
                      href={safeSourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#110c34]/80 hover:text-[#5745e6] transition-colors whitespace-nowrap shrink-0"
                    >
                      Read original
                      <ArrowUpRight className="h-4 w-4" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onAddToStudyPlan(innovation.id)}
                    className="inline-flex items-center justify-center gap-2 rounded-[2px] bg-[#5745e6] px-6 py-2.5 text-[14px] font-medium text-white hover:bg-[#4634d1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    Add to Study Plan
                  </button>
                </>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
