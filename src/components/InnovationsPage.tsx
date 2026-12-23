import { useMemo, useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronRight,
  Globe,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  INNOVATION_CATEGORIES,
  type Innovation,
  type InnovationCategory,
} from '../data/innovations';
import {
  COUNTRY_OPTIONS,
  SORT_OPTIONS,
  TIMEFRAME_OPTIONS,
  filterAndSortFeed,
  formatRelativeOrDate,
  getCountryOption,
  sanitizeExternalUrl,
  type CountryCode,
  type SortOption,
  type TimeframeFilter,
} from '../utils/newsFeed';
import { GeometricEmblem } from './GeometricEmblem';
import { ScrollStage3D } from './ScrollStage3D';
import { CEMIAR_EASE, InteractiveModuleCard } from './MotionPrimitives';

interface InnovationsPageProps {
  innovations: Innovation[];
  savedArticles: Innovation[];
  savedIds: Set<string>;
  studyPlanIds: Set<string>;
  selectedCountry: CountryCode;
  lastUpdatedIso: string;
  liveSourceCount: number;
  isRefreshing: boolean;
  onCountryChange: (country: CountryCode) => void;
  onRefresh: () => void;
  onToggleSave: (innovation: Innovation) => void;
  onExplore: (innovation: Innovation) => void;
  onAddToStudyPlan: (id: string) => void;
  onGoToStudyPlan: () => void;
  onScrollToStream?: () => void;
}

export function InnovationsPage({
  innovations,
  savedArticles,
  savedIds,
  studyPlanIds,
  selectedCountry,
  lastUpdatedIso,
  liveSourceCount,
  isRefreshing,
  onCountryChange,
  onRefresh,
  onToggleSave,
  onExplore,
  onAddToStudyPlan,
  onGoToStudyPlan,
  onScrollToStream,
}: InnovationsPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | InnovationCategory>('All');
  const [timeframe, setTimeframe] = useState<TimeframeFilter>('all');
  const [sort, setSort] = useState<SortOption>('newest');
  const [savedOnly, setSavedOnly] = useState(false);
  const [query, setQuery] = useState('');
  const heroRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroContentY = useTransform(heroProgress, [0, 1], ['0%', '16%']);
  const heroContentOpacity = useTransform(heroProgress, [0, 0.78], [1, 0]);

  const activeSourceList = savedOnly ? savedArticles : innovations;
  const filtered = useMemo(
    () =>
      filterAndSortFeed(activeSourceList, {
        category: selectedCategory,
        query,
        timeframe,
        sort,
      }),
    [activeSourceList, selectedCategory, query, timeframe, sort]
  );

  const featuredLatest = innovations[0];
  const updatedLabel = formatRelativeOrDate(lastUpdatedIso);
  const activeCountryLabel = getCountryOption(selectedCountry).label;

  const hasActiveFilters =
    selectedCategory !== 'All' || timeframe !== 'all' || sort !== 'newest' || Boolean(query.trim()) || savedOnly;

  const clearFilters = () => {
    setSelectedCategory('All');
    setTimeframe('all');
    setSort('newest');
    setQuery('');
    setSavedOnly(false);
  };

  const scrollToStream = () => {
    if (onScrollToStream) {
      onScrollToStream();
    } else {
      document.getElementById('innovation-stream')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="relative bg-[#080424]">
      {/* Single continuous fixed 3D scene moving smoothly behind the entire page */}
      <ScrollStage3D page="innovations" />

      {/* 1. HERO — CEMIAR opening experience */}
      <section
        ref={heroRef}
        data-stage-act="hero"
        className="pointer-events-none relative z-10 min-h-[90svh] w-full overflow-hidden px-4 pt-24 pb-6 md:px-6 md:pt-28 md:pb-8 flex flex-col"
        style={{
          background:
            'linear-gradient(90deg, rgba(8,4,36,0.68) 0%, rgba(8,4,36,0.20) 46%, rgba(8,4,36,0.0) 76%)',
        }}
      >
        <motion.div
          style={{ y: heroContentY, opacity: heroContentOpacity }}
          className="pointer-events-none relative z-10 mx-auto flex flex-1 w-full max-w-[1400px] flex-col justify-end border border-white/15 px-6 py-12 md:flex-row md:items-end md:justify-between md:px-14 md:py-16 will-change-transform"
        >
          <div className="max-w-[650px]">
            <motion.p
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.62, delay: 0.05, ease: CEMIAR_EASE }}
              className="text-[13px] font-medium tracking-[0.01em] text-white/75"
            >
              Global Tech &amp; Innovations{' '}
              <span aria-hidden="true" className="mx-1.5 text-white/40">
                ·
              </span>{' '}
              Updated Daily 24/7
            </motion.p>

            <motion.h1
              initial={{ opacity: 0, y: 34 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.78, delay: 0.14, ease: CEMIAR_EASE }}
              className="mt-5 font-display text-[clamp(2.75rem,5.2vw,4.75rem)] font-normal leading-[1.04] tracking-[-0.03em] text-white"
            >
              Intelligence for what&apos;s next.
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 26 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.72, delay: 0.25, ease: CEMIAR_EASE }}
              className="mt-6 max-w-[520px] text-[16px] md:text-[18px] leading-[1.58] text-white/80"
            >
              Live technology news and breakthrough innovations from around the
              world. Choose any country, save stories for later, or jump straight
              to the original source.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.68, delay: 0.36, ease: CEMIAR_EASE }}
              className="pointer-events-auto mt-9 flex flex-wrap items-center gap-3.5"
            >
              <motion.button
                type="button"
                whileHover={{ y: -2, transition: { duration: 0.18, ease: CEMIAR_EASE } }}
                whileTap={{ scale: 0.98 }}
                onClick={scrollToStream}
                className="inline-flex items-center justify-center rounded-[2px] bg-[#6e63ff] px-7 py-3 text-[15px] font-medium text-white transition-colors hover:bg-[#7f75ff] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Read Today&apos;s Feed
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ y: -2, transition: { duration: 0.18, ease: CEMIAR_EASE } }}
                whileTap={{ scale: 0.98 }}
                onClick={onGoToStudyPlan}
                className="inline-flex items-center justify-center rounded-[2px] border border-white/40 bg-transparent px-7 py-3 text-[15px] font-medium text-white transition-colors hover:border-white hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
              >
                View Study Plan
              </motion.button>
            </motion.div>
          </div>

          {featuredLatest && (
            <motion.button
              type="button"
              onClick={() => onExplore(featuredLatest)}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: [0, -6, 0] }}
              transition={{
                opacity: { duration: 0.72, delay: 0.42, ease: CEMIAR_EASE },
                y: {
                  duration: 6.5,
                  repeat: Infinity,
                  repeatType: 'mirror',
                  ease: 'easeInOut',
                  delay: 0.42,
                },
              }}
              whileHover={{ scale: 1.02, transition: { duration: 0.2, ease: CEMIAR_EASE } }}
              className="pointer-events-auto group mt-10 md:mt-0 md:mb-6 md:mr-8 max-w-[380px] text-left rounded-[2px] border border-white/35 bg-[rgba(24,18,78,0.64)] px-6 py-4 transition-colors hover:border-white/70 hover:bg-[rgba(34,26,102,0.78)] cursor-pointer"
            >
              <span className="block text-[12px] text-white/72 tabular-nums">
                {activeCountryLabel} · {featuredLatest.sourceLabel} ·{' '}
                {formatRelativeOrDate(featuredLatest.releaseIso)}
              </span>
              <span className="mt-1.5 flex items-center justify-between gap-4 font-display text-[18px] md:text-[20px] font-normal leading-[1.28] tracking-[-0.02em] text-white">
                <span className="line-clamp-2">{featuredLatest.name}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-white/75 transition-transform duration-200 group-hover:translate-x-1" />
              </span>
            </motion.button>
          )}
        </motion.div>
      </section>

      {/* 2. SINGLE UNIFIED PAGE — Dark midnight-black theme matching the hero page */}
      <section
        id="innovation-stream"
        data-stage-act="stream"
        className="relative z-10 scroll-mt-20 min-h-screen border-t border-white/10"
        style={{
          background:
            'linear-gradient(180deg, rgba(8,4,36,0.34) 0%, rgba(8,4,36,0.12) 48%, rgba(8,4,36,0.28) 100%)',
        }}
      >
        <div className="mx-auto max-w-[1400px] px-6 py-12 md:px-14 md:py-16">
          {/* Top header + search + Refresh */}
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between pb-6 border-b border-white/12">
            <div>
              <h2 className="font-display text-[clamp(2rem,3.4vw,3rem)] font-normal leading-[1.08] tracking-[-0.03em] text-white">
                {savedOnly ? 'Saved for Later' : 'Daily Tech Feed'}
              </h2>
              <p className="mt-2.5 text-[14px] md:text-[15px] text-white/65 tabular-nums">
                {savedOnly
                  ? `${filtered.length} saved ${filtered.length === 1 ? 'article' : 'articles'} ready to read anytime`
                  : `${filtered.length} ${filtered.length === 1 ? 'story' : 'stories'} · ${activeCountryLabel}${
                      liveSourceCount > 0 ? ` · ${liveSourceCount} sources` : ''
                    } · Synced ${updatedLabel} · Daily 24/7`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Search */}
              <div className="relative flex-1 min-w-[200px] sm:flex-none sm:w-[250px]">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search news, topics…"
                  aria-label="Search technology news and innovations"
                  className="w-full rounded-[3px] border border-white/20 bg-[#0d0830]/72 backdrop-blur-md pl-10 pr-9 py-2.5 text-[14px] text-white placeholder:text-white/50 focus:border-[#8a7eff] focus:outline-none transition-colors"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/50 hover:text-white p-1 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Saved for later toggle */}
              <button
                type="button"
                aria-pressed={savedOnly}
                onClick={() => setSavedOnly((prev) => !prev)}
                className={`inline-flex items-center gap-2 rounded-[3px] border px-4 py-2.5 text-[14px] font-medium backdrop-blur-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  savedOnly
                    ? 'border-[#6e63ff] bg-[#5745e6] text-white'
                    : 'border-white/20 bg-[#0d0830]/72 text-white/90 hover:border-[#8a7eff] hover:text-white'
                }`}
              >
                {savedOnly ? (
                  <BookmarkCheck className="h-4 w-4" />
                ) : (
                  <Bookmark className="h-4 w-4" />
                )}
                Saved
                <span className="tabular-nums opacity-80">({savedArticles.length})</span>
              </button>

              {/* Refresh */}
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                className="inline-flex items-center gap-2 rounded-[3px] border border-white/20 bg-[#0d0830]/72 backdrop-blur-md px-4 py-2.5 text-[14px] font-medium text-white/90 transition-colors hover:border-[#8a7eff] hover:text-white disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                {isRefreshing ? 'Syncing…' : 'Refresh'}
              </button>
            </div>
          </div>

          {/* Country dropdown + basic filters bar */}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {/* Country Dropdown */}
            <label className="inline-flex items-center gap-2 rounded-[3px] border border-white/20 bg-[#0d0830]/72 backdrop-blur-md px-3.5 py-2 text-[13px] font-medium text-white focus-within:border-[#8a7eff] transition-colors">
              <Globe className="h-4 w-4 text-[#a59bff] shrink-0" />
              <span className="text-white/60 sr-only sm:not-sr-only">Country</span>
              <select
                aria-label="Select country"
                value={selectedCountry}
                onChange={(e) => {
                  setSavedOnly(false);
                  onCountryChange(e.target.value as CountryCode);
                }}
                className="bg-transparent text-[13px] font-medium text-white focus:outline-none cursor-pointer pr-1"
              >
                {COUNTRY_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code} className="bg-[#0e0930] text-white">
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {/* Timeframe Dropdown */}
            <label className="inline-flex items-center gap-2 rounded-[3px] border border-white/20 bg-[#0d0830]/72 backdrop-blur-md px-3.5 py-2 text-[13px] font-medium text-white focus-within:border-[#8a7eff] transition-colors">
              <span className="text-white/60">Time</span>
              <select
                aria-label="Filter by timeframe"
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value as TimeframeFilter)}
                className="bg-transparent text-[13px] font-medium text-white focus:outline-none cursor-pointer pr-1"
              >
                {TIMEFRAME_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[#0e0930] text-white">
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {/* Sort Dropdown */}
            <label className="inline-flex items-center gap-2 rounded-[3px] border border-white/20 bg-[#0d0830]/72 backdrop-blur-md px-3.5 py-2 text-[13px] font-medium text-white focus-within:border-[#8a7eff] transition-colors">
              <span className="text-white/60">Sort</span>
              <select
                aria-label="Sort stories"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortOption)}
                className="bg-transparent text-[13px] font-medium text-white focus:outline-none cursor-pointer pr-1"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[#0e0930] text-white">
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-[13px] font-medium text-[#a59bff] hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                Reset filters
              </button>
            )}
          </div>

          {/* Sliding category tabs */}
          <div
            className="mt-4 flex flex-wrap items-center gap-1.5"
            role="tablist"
            aria-label="Filter feed by category"
          >
            {INNOVATION_CATEGORIES.map((category) => {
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
                      layoutId="category-filter-bg"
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

          {/* Single unified responsive card grid */}
          {filtered.length === 0 ? (
            <div className="mt-14 rounded-[6px] border border-white/12 bg-[#120d36]/85 px-8 py-16 text-center">
              <h3 className="font-display text-[24px] font-normal text-white">
                {savedOnly
                  ? 'No saved stories yet.'
                  : 'No stories match your current filters.'}
              </h3>
              <p className="mt-2 text-[15px] text-white/65">
                {savedOnly
                  ? 'Click the bookmark icon on any news story or innovation to save it here for later reading.'
                  : 'Try switching country, widening the timeframe, or resetting filters.'}
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-6 inline-flex items-center justify-center rounded-[2px] bg-[#6e63ff] px-6 py-2.5 text-[14px] font-medium text-white hover:bg-[#7f75ff] transition-colors cursor-pointer"
              >
                {savedOnly ? 'Browse All News' : 'Reset Filters'}
              </button>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((item, idx) => {
                const isLeadCard =
                  idx === 0 && !savedOnly && selectedCategory === 'All' && !query;
                const inPlan = studyPlanIds.has(item.id);
                const isSaved = savedIds.has(item.id);
                const safeUrl = sanitizeExternalUrl(item.sourceUrl);
                const dateLabel = formatRelativeOrDate(item.releaseIso);

                return (
                  <InteractiveModuleCard
                    key={item.id}
                    tone={isLeadCard ? 'violet-solid' : 'frosted-dark'}
                    delay={Math.min(0.24, (idx % 6) * 0.04)}
                    className={`rounded-[6px] p-6 md:p-7 min-h-[268px] cursor-pointer transition-all hover:shadow-[0_20px_48px_-24px_rgba(87,69,230,0.45)] ${
                      isLeadCard
                        ? 'bg-gradient-to-br from-[#5d4cf0]/92 to-[#4332cf]/92 backdrop-blur-md text-white border border-white/20'
                        : 'border border-white/16 bg-[#0d0830]/64 backdrop-blur-md text-white hover:border-white/30 hover:bg-[#140e42]/76'
                    }`}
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
                        {/* Card top row: emblem + metadata + date */}
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <GeometricEmblem
                              variant={isLeadCard ? 'violet-cube' : 'dark-torus'}
                              size={30}
                            />
                            <div
                              className={`min-w-0 truncate text-[12px] font-medium ${
                                isLeadCard ? 'text-white/85' : 'text-[#a59bff]'
                              }`}
                            >
                              {item.category}
                              <span
                                aria-hidden="true"
                                className={`mx-1.5 ${
                                  isLeadCard ? 'text-white/40' : 'text-white/25'
                                }`}
                              >
                                ·
                              </span>
                              <span
                                className={
                                  isLeadCard ? 'text-white/80' : 'text-white/62'
                                }
                              >
                                {item.sourceLabel}
                              </span>
                            </div>
                          </div>
                          <span
                            className={`text-[12px] whitespace-nowrap shrink-0 tabular-nums ${
                              isLeadCard ? 'text-white/75' : 'text-white/50'
                            }`}
                          >
                            {dateLabel}
                          </span>
                        </div>

                        {/* Headline */}
                        <h3 className="mt-5 font-display text-[20px] md:text-[21px] font-normal leading-[1.24] tracking-[-0.02em] line-clamp-3 text-white">
                          {item.name}
                        </h3>

                        {/* Short context */}
                        <p
                          className={`mt-3 text-[14px] leading-[1.58] line-clamp-3 ${
                            isLeadCard ? 'text-white/88' : 'text-white/68'
                          }`}
                        >
                          {item.shortDescription}
                        </p>
                      </div>

                      {/* Card footer: Read context, Save bookmark, direct link, Study Plan */}
                      <div
                        className={`flex items-center justify-between gap-2 pt-4 border-t ${
                          isLeadCard ? 'border-white/20' : 'border-white/10'
                        }`}
                      >
                        <span
                          className={`inline-flex items-center gap-1 text-[13px] font-medium ${
                            isLeadCard
                              ? 'text-white'
                              : 'text-white/90 group-hover:text-[#a59bff]'
                          } transition-colors`}
                        >
                          Read context
                          <ChevronRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                        </span>

                        <div
                          className="flex items-center gap-1.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {/* Save for later bookmark button */}
                          <button
                            type="button"
                            onClick={() => onToggleSave(item)}
                            aria-pressed={isSaved}
                            title={isSaved ? 'Remove from saved' : 'Save to read later'}
                            aria-label={
                              isSaved
                                ? `Remove ${item.name} from saved`
                                : `Save ${item.name} for later`
                            }
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-[2px] border transition-colors cursor-pointer ${
                              isSaved
                                ? isLeadCard
                                  ? 'border-white/50 bg-white/25 text-white'
                                  : 'border-[#6e63ff] bg-[#5745e6]/25 text-[#c8c2ff]'
                                : isLeadCard
                                ? 'border-white/30 text-white hover:bg-white/15'
                                : 'border-white/18 text-white/70 hover:border-[#7b70ff] hover:text-white'
                            }`}
                          >
                            {isSaved ? (
                              <BookmarkCheck className="h-3.5 w-3.5" />
                            ) : (
                              <Bookmark className="h-3.5 w-3.5" />
                            )}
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
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-[2px] border transition-colors ${
                                isLeadCard
                                  ? 'border-white/30 text-white hover:bg-white/15'
                                  : 'border-white/18 text-white/70 hover:border-[#7b70ff] hover:text-white'
                              }`}
                            >
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </a>
                          )}

                          {inPlan ? (
                            <button
                              type="button"
                              onClick={onGoToStudyPlan}
                              className={`inline-flex h-8 items-center gap-1 rounded-[2px] px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                                isLeadCard
                                  ? 'bg-white/20 text-white hover:bg-white/30'
                                  : 'bg-[#5745e6]/28 text-[#d0caff] hover:bg-[#5745e6]/40'
                              }`}
                            >
                              <Check className="h-3.5 w-3.5" />
                              In Plan
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onAddToStudyPlan(item.id)}
                              className={`inline-flex h-8 items-center gap-1 rounded-[2px] px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                                isLeadCard
                                  ? 'bg-white text-[#110c34] hover:bg-[#f0efff]'
                                  : 'border border-white/18 text-white/85 hover:border-[#7b70ff] hover:text-white'
                              }`}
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
        </div>
      </section>
    </div>
  );
}
