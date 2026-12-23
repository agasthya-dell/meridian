import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Bookmark, BookmarkCheck, Check, Globe, Plus, X } from 'lucide-react';
import type { Innovation } from '../data/innovations';
import { formatRelativeOrDate, sanitizeExternalUrl } from '../utils/newsFeed';
import { formatHours } from '../utils/studyPlan';
import { GeometricEmblem } from './GeometricEmblem';

interface InnovationDrawerProps {
  innovation: Innovation | null;
  inStudyPlan: boolean;
  isSaved: boolean;
  onToggleSave: (innovation: Innovation) => void;
  onClose: () => void;
  onAddToStudyPlan: (id: string) => void;
  onGoToStudyPlan: () => void;
}

export function InnovationDrawer({
  innovation,
  inStudyPlan,
  isSaved,
  onToggleSave,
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
            className="relative z-10 flex h-full w-full max-w-[600px] flex-col bg-[#0c072c] text-white shadow-2xl border-l border-white/12 overflow-y-auto"
            data-lenis-prevent
          >
            {/* Dark CEMIAR top header */}
            <div className="bg-[#080424] border-b border-white/10 px-7 py-7 text-white md:px-10 md:py-9">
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

              {/* Direct prominent redirect + Save for later actions */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                {safeSourceUrl && (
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
                )}
                <button
                  type="button"
                  onClick={() => onToggleSave(innovation)}
                  className={`inline-flex items-center gap-2 rounded-[2px] border px-4 py-2.5 text-[14px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSaved
                      ? 'border-white/60 bg-white/18 text-white hover:bg-white/25'
                      : 'border-white/30 bg-transparent text-white/90 hover:border-white/60 hover:bg-white/10'
                  }`}
                >
                  {isSaved ? (
                    <BookmarkCheck className="h-4 w-4" />
                  ) : (
                    <Bookmark className="h-4 w-4" />
                  )}
                  {isSaved ? 'Saved' : 'Save for later'}
                </button>
              </div>
            </div>

            {/* Full context & details */}
            <div className="flex-1 space-y-7 px-7 py-8 md:px-10 md:py-10">
              <section>
                <h3 className="font-display text-[13px] font-semibold tracking-[0.02em] text-[#a59bff]">
                  {isNews ? 'Story context' : 'Overview & context'}
                </h3>
                <p className="mt-2.5 text-[15px] leading-[1.68] text-white/86">
                  {innovation.fullContext || innovation.shortDescription}
                </p>
              </section>

              <div className="h-px bg-white/10" aria-hidden="true" />

              <section>
                <h3 className="font-display text-[13px] font-semibold tracking-[0.02em] text-[#a59bff]">
                  {isNews ? 'Source coverage' : 'Problem it solves'}
                </h3>
                <p className="mt-2.5 text-[15px] leading-[1.65] text-white/78">
                  {innovation.problemItSolves}
                </p>
              </section>

              <div className="h-px bg-white/10" aria-hidden="true" />

              <section>
                <h3 className="font-display text-[13px] font-semibold tracking-[0.02em] text-[#a59bff]">
                  Why it matters
                </h3>
                <p className="mt-2.5 text-[15px] leading-[1.65] text-white/78">
                  {innovation.whyItMatters}
                </p>
              </section>

              <div className="h-px bg-white/10" aria-hidden="true" />

              <section>
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="font-display text-[13px] font-semibold tracking-[0.02em] text-[#a59bff]">
                    What to explore
                  </h3>
                  <span className="text-[13px] text-white/55 tabular-nums">
                    {formatHours(innovation.estimatedHours)} · {innovation.suggestedDay}
                  </span>
                </div>
                <ul className="mt-4 space-y-3">
                  {innovation.whatToExplore.map((point, index) => (
                    <li
                      key={point}
                      className="flex items-baseline gap-3.5 text-[15px] leading-[1.55] text-white/82"
                    >
                      <span className="text-[12px] font-medium text-[#a59bff] tabular-nums shrink-0">
                        0{index + 1}
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <div className="h-px bg-white/10" aria-hidden="true" />

              <section>
                <h3 className="font-display text-[13px] font-semibold tracking-[0.02em] text-[#a59bff]">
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
                        className="flex items-center justify-between border border-white/15 bg-[#140e3f] px-4 py-3 text-[14px] font-medium text-white hover:border-[#7b70ff] hover:bg-[#1b1352] transition-colors rounded-[3px]"
                      >
                        <span className="truncate">{resource.label}</span>
                        <ArrowUpRight className="h-4 w-4 shrink-0 ml-3 opacity-75" />
                      </a>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Sticky bottom action bar */}
            <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-white/12 bg-[#080424] px-7 py-5 md:px-10">
              {inStudyPlan ? (
                <>
                  <span className="inline-flex items-center gap-2 text-[14px] font-medium text-[#a59bff]">
                    <Check className="h-4 w-4" />
                    In Study Plan
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToStudyPlan();
                    }}
                    className="inline-flex items-center justify-center rounded-[2px] bg-[#6e63ff] px-6 py-2.5 text-[14px] font-medium text-white hover:bg-[#7e74ff] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                      className="inline-flex items-center gap-1.5 text-[14px] font-medium text-white/78 hover:text-[#a59bff] transition-colors whitespace-nowrap shrink-0"
                    >
                      Read original
                      <ArrowUpRight className="h-4 w-4" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onAddToStudyPlan(innovation.id)}
                    className="inline-flex items-center justify-center gap-2 rounded-[2px] bg-[#6e63ff] px-6 py-2.5 text-[14px] font-medium text-white hover:bg-[#7e74ff] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
