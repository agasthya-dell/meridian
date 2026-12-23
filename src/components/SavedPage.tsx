import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowUpRight,
  BookmarkCheck,
  Check,
  ChevronRight,
  LogIn,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  INNOVATION_CATEGORIES,
  type Innovation,
  type InnovationCategory,
} from '../data/innovations';
import { formatRelativeOrDate, sanitizeExternalUrl } from '../utils/newsFeed';
import { GeometricEmblem } from './GeometricEmblem';
import { ScrollStage3D } from './ScrollStage3D';
import { CEMIAR_EASE, InteractiveModuleCard } from './MotionPrimitives';

interface SavedPageProps {
  savedArticles: Innovation[];
  studyPlanIds: Set<string>;
  isSignedIn: boolean;
  userEmail: string | null;
  onExplore: (innovation: Innovation) => void;
  onToggleSave: (innovation: Innovation) => void;
  onAddToStudyPlan: (id: string) => void;
  onGoToStudyPlan: () => void;
  onBrowseInnovations: () => void;
  onOpenLogin: () => void;
}

export function SavedPage({
  savedArticles,
  studyPlanIds,
  isSignedIn,
  userEmail,
  onExplore,
  onToggleSave,
  onAddToStudyPlan,
  onGoToStudyPlan,
  onBrowseInnovations,
  onOpenLogin,
}: SavedPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | InnovationCategory>('All');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return savedArticles.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.shortDescription.toLowerCase().includes(q) ||
        item.sourceLabel.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [savedArticles, selectedCategory, query]);

  const savedCategories = useMemo(() => {
    const present = new Set(savedArticles.map((a) => a.category));
    return INNOVATION_CATEGORIES.filter((cat) => cat === 'All' || present.has(cat));
  }, [savedArticles]);

  const inPlanCount = useMemo(
    () => savedArticles.filter((item) => studyPlanIds.has(item.id)).length,
    [savedArticles, studyPlanIds]
  );

  return (
    <div className="relative bg-[#080424]">
      <ScrollStage3D page="innovations" />

      {/* Hero */}
      <section
        data-stage-act="hero"
        className="pointer-events-none relative z-10 overflow-hidden px-4 pt-24 pb-8 md:px-6 md:pt-28 md:pb-12"
        style={{
          background:
            'linear-gradient(90deg, rgba(8,4,36,0.68) 0%, rgba(8,4,36,0.22) 48%, rgba(8,4,36,0.0) 76%)',
        }}
      >
        <div className="pointer-events-none relative z-10 mx-auto max-w-[1400px] border border-white/15 px-6 py-12 md:flex md:items-end md:justify-between md:px-14 md:py-16">
          <div className="max-w-[620px]">
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.58, delay: 0.04, ease: CEMIAR_EASE }}
              className="text-[13px] font-medium text-white/75"
            >
              Personal Library{' '}
              <span aria-hidden="true" className="mx-1.5 text-white/40">
                ·
              </span>{' '}
              {isSignedIn ? userEmail ?? 'Synced Account' : 'Saved on this browser'}
            </motion.p>

            <motion.h1
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.72, delay: 0.12, ease: CEMIAR_EASE }}
              className="mt-5 font-display text-[clamp(2.65rem,5vw,4.5rem)] font-normal leading-[1.04] tracking-[-0.03em] text-white"
            >
              Saved for later.
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.68, delay: 0.22, ease: CEMIAR_EASE }}
              className="mt-6 max-w-[500px] text-[16px] md:text-[17px] leading-[1.6] text-white/80"
            >
              Every story and innovation you bookmarked stays organized here. Move
              any item straight into your weekly Study Plan whenever you are ready
              to learn it.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.64, delay: 0.32, ease: CEMIAR_EASE }}
              className="pointer-events-auto mt-8 flex flex-wrap items-center gap-3"
            >
              <button
                type="button"
                onClick={onBrowseInnovations}
                className="inline-flex items-center gap-2 rounded-[2px] border border-white/40 bg-transparent px-6 py-3 text-[15px] font-medium text-white hover:border-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Daily Feed
              </button>
              {!isSignedIn && (
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-flex items-center gap-2 rounded-[2px] bg-[#6e63ff] px-6 py-3 text-[15px] font-medium text-white hover:bg-[#7f75ff] transition-colors cursor-pointer"
                >
                  <LogIn className="h-4 w-4" />
                  Sign in to sync
                </button>
              )}
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.72, delay: 0.38, ease: CEMIAR_EASE }}
            className="pointer-events-auto mt-10 md:mt-0 grid grid-cols-2 gap-6 border border-white/30 bg-[rgba(22,16,74,0.68)] px-6 py-5 text-white rounded-[2px] min-w-[260px]"
          >
            <div>
              <span className="block text-[12px] text-white/70">Saved items</span>
              <span className="mt-1 block font-display text-[28px] font-normal leading-none tabular-nums">
                {savedArticles.length}
              </span>
            </div>
            <div>
              <span className="block text-[12px] text-white/70">In Study Plan</span>
              <span className="mt-1 block font-display text-[28px] font-normal leading-none tabular-nums">
                {inPlanCount}
              </span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Main saved cards grid */}
      <section
        id="saved-articles-grid"
        data-stage-act="stream"
        className="relative z-10 min-h-[70vh] border-t border-white/10"
        style={{
          background:
            'linear-gradient(180deg, rgba(8,4,36,0.34) 0%, rgba(8,4,36,0.12) 48%, rgba(8,4,36,0.28) 100%)',
        }}
      >
        <div className="mx-auto max-w-[1400px] px-6 py-12 md:px-14 md:py-16">
          {savedArticles.length === 0 ? (
            <div className="rounded-[6px] border border-white/20 bg-gradient-to-br from-[#5d4cf0] to-[#4332cf] px-8 py-20 text-center text-white">
              <h2 className="font-display text-[30px] md:text-[36px] font-normal tracking-[-0.03em]">
                No saved innovations yet.
              </h2>
              <p className="mx-auto mt-3 max-w-[480px] text-[15px] leading-[1.6] text-white/88">
                {isSignedIn
                  ? 'Bookmark any news story or release on the Innovations page to save it directly to your account.'
                  : 'Bookmark stories from the Daily Tech Feed to read later, or sign in to keep your saved library synced across devices.'}
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onBrowseInnovations}
                  className="inline-flex items-center justify-center rounded-[2px] bg-white px-7 py-3 text-[15px] font-medium text-[#110c34] hover:bg-[#f0efff] transition-colors cursor-pointer"
                >
                  Browse Daily Tech Feed
                </button>
                {!isSignedIn && (
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="inline-flex items-center justify-center rounded-[2px] border border-white/40 bg-white/10 px-7 py-3 text-[15px] font-medium text-white hover:bg-white/20 transition-colors cursor-pointer"
                  >
                    Sign In
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between pb-6 border-b border-white/12">
                <div>
                  <h2 className="font-display text-[clamp(2rem,3.4vw,2.85rem)] font-normal leading-[1.08] tracking-[-0.03em] text-white">
                    Bookmarked Innovations
                  </h2>
                  <p className="mt-2 text-[14px] md:text-[15px] text-white/65 tabular-nums">
                    {filtered.length} {filtered.length === 1 ? 'item' : 'items'}
                    {' · '}
                    {isSignedIn ? 'Synced to your account' : 'Local browser copy'}
                  </p>
                </div>

                <div className="relative w-full sm:w-[270px]">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search saved items…"
                    aria-label="Search saved innovations"
                    className="w-full rounded-[3px] border border-white/20 bg-[#0d0830]/72 backdrop-blur-md pl-10 pr-9 py-2.5 text-[14px] text-white placeholder:text-white/50 focus:border-[#8a7eff] focus:outline-none transition-colors"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear saved search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-white/50 hover:text-white cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {savedCategories.length > 2 && (
                <div
                  className="mt-5 flex flex-wrap items-center gap-1.5"
                  role="tablist"
                  aria-label="Filter saved items by category"
                >
                  {savedCategories.map((category) => {
                    const active = selectedCategory === category;
                    return (
                      <button
                        key={category}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSelectedCategory(category)}
                        className={`relative rounded-[2px] px-3.5 py-2 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'text-white'
                            : 'bg-[#120d36]/75 border border-white/12 text-white/75 hover:border-[#6e63ff]/60 hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="saved-category-bg"
                            transition={{ duration: 0.28, ease: CEMIAR_EASE }}
                            className="absolute inset-0 rounded-[2px] bg-[#5745e6]"
                            aria-hidden="true"
                          />
                        )}
                        <span className="relative z-10">{category}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {filtered.length === 0 ? (
                <div className="mt-12 rounded-[6px] border border-white/20 bg-gradient-to-br from-[#5d4cf0] to-[#4332cf] px-8 py-14 text-center text-white">
                  <p className="font-display text-[22px] font-normal">
                    No saved items match your search.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setSelectedCategory('All');
                    }}
                    className="mt-5 rounded-[2px] bg-white px-5 py-2.5 text-[14px] font-medium text-[#110c34] hover:bg-[#f0efff] transition-colors cursor-pointer"
                  >
                    Clear filter
                  </button>
                </div>
              ) : (
                <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {filtered.map((item, idx) => {
                    const inPlan = studyPlanIds.has(item.id);
                    const safeUrl = sanitizeExternalUrl(item.sourceUrl);
                    const dateLabel = formatRelativeOrDate(item.releaseIso);

                    return (
                      <InteractiveModuleCard
                        key={item.id}
                        tone="violet-solid"
                        delay={Math.min(0.24, (idx % 6) * 0.04)}
                        className="rounded-[6px] border border-white/20 bg-gradient-to-br from-[#5d4cf0] to-[#4332cf] p-6 md:p-7 min-h-[268px] text-white cursor-pointer transition-shadow hover:shadow-[0_22px_50px_-20px_rgba(93,76,240,0.55)]"
                      >
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => onExplore(item)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onExplore(item);
                            }
                          }}
                          className="flex h-full flex-col justify-between gap-6 focus:outline-none"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex items-center gap-3 min-w-0">
                                <GeometricEmblem variant="violet-cube" size={30} />
                                <div className="min-w-0 truncate text-[12px] font-medium text-white/85">
                                  {item.category}
                                  <span aria-hidden="true" className="mx-1.5 text-white/40">
                                    ·
                                  </span>
                                  <span className="text-white/80">{item.sourceLabel}</span>
                                </div>
                              </div>
                              <span className="text-[12px] whitespace-nowrap shrink-0 tabular-nums text-white/75">
                                {dateLabel}
                              </span>
                            </div>

                            <h3 className="mt-5 font-display text-[20px] md:text-[21px] font-normal leading-[1.24] tracking-[-0.02em] line-clamp-3 text-white">
                              {item.name}
                            </h3>

                            <p className="mt-3 text-[14px] leading-[1.58] line-clamp-3 text-white/88">
                              {item.shortDescription}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-4 border-t border-white/20">
                            <span className="inline-flex items-center gap-1 text-[13px] font-medium text-white transition-opacity group-hover:opacity-90">
                              Read context
                              <ChevronRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                            </span>

                            <div
                              className="flex items-center gap-1.5 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => onToggleSave(item)}
                                title="Remove from saved"
                                aria-label={`Remove ${item.name} from saved`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] border border-white/50 bg-white/25 text-white hover:bg-white/35 transition-colors cursor-pointer"
                              >
                                <BookmarkCheck className="h-3.5 w-3.5" />
                              </button>

                              {safeUrl && (
                                <a
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={`Open original article on ${
                                    item.sourceDomain ?? item.sourceLabel
                                  }`}
                                  aria-label={`Open original article: ${item.name}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] border border-white/30 text-white hover:bg-white/15 transition-colors"
                                >
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                </a>
                              )}

                              {inPlan ? (
                                <button
                                  type="button"
                                  onClick={onGoToStudyPlan}
                                  className="inline-flex h-8 items-center gap-1 rounded-[2px] bg-white/20 px-2.5 text-[12px] font-medium text-white hover:bg-white/30 transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  In Plan
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onAddToStudyPlan(item.id)}
                                  className="inline-flex h-8 items-center gap-1 rounded-[2px] bg-white px-2.5 text-[12px] font-medium text-[#110c34] hover:bg-[#f0efff] transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  Plan
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </InteractiveModuleCard>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
