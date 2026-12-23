import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Trash2,
} from 'lucide-react';
import { DAYS_OF_WEEK, type DayOfWeek, type Innovation } from '../data/innovations';
import { sanitizeExternalUrl } from '../utils/newsFeed';
import {
  computeStudySummary,
  formatHours,
  type HydratedStudyItem,
} from '../utils/studyPlan';
import { GeometricEmblem } from './GeometricEmblem';
import { ScrollStage3D } from './ScrollStage3D';
import { CEMIAR_EASE, InteractiveModuleCard } from './MotionPrimitives';

interface StudyPlanPageProps {
  items: HydratedStudyItem[];
  onExplore: (innovation: Innovation) => void;
  onChangeDay: (innovationId: string, day: DayOfWeek) => void;
  onToggleComplete: (innovationId: string) => void;
  onRemove: (innovationId: string) => void;
  onBrowseInnovations: () => void;
}

export function StudyPlanPage({
  items,
  onExplore,
  onChangeDay,
  onToggleComplete,
  onRemove,
  onBrowseInnovations,
}: StudyPlanPageProps) {
  const [selectedDay, setSelectedDay] = useState<'All' | DayOfWeek>('All');
  const summary = computeStudySummary(items);

  // Order scheduled topics Mon -> Sun, then by completion status
  const orderedItems = useMemo(() => {
    const dayOrder = new Map<DayOfWeek, number>(
      DAYS_OF_WEEK.map((day, idx) => [day, idx])
    );
    const list =
      selectedDay === 'All'
        ? items
        : items.filter((item) => item.entry.assignedDay === selectedDay);
    return [...list].sort((a, b) => {
      const da = dayOrder.get(a.entry.assignedDay) ?? 0;
      const db = dayOrder.get(b.entry.assignedDay) ?? 0;
      if (da !== db) return da - db;
      return Number(a.entry.completed) - Number(b.entry.completed);
    });
  }, [items, selectedDay]);

  const activeDays = useMemo(() => {
    const set = new Set<DayOfWeek>(items.map((item) => item.entry.assignedDay));
    return DAYS_OF_WEEK.filter((day) => set.has(day));
  }, [items]);

  const dayTabs: ('All' | DayOfWeek)[] = ['All', ...activeDays];

  return (
    <div className="relative bg-[#080424]">
      {/* Single continuous fixed 3D world moving seamlessly behind the Study Plan */}
      <ScrollStage3D page="study-plan" />

      {/* 1. HERO — consistent CEMIAR opening matching Innovations */}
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
              className="text-[13px] font-medium text-white/75 whitespace-nowrap"
            >
              Weekly Study Plan{' '}
              <span aria-hidden="true" className="mx-1.5 text-white/40">
                ·
              </span>{' '}
              New Tech Only
            </motion.p>

            <motion.h1
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.72, delay: 0.12, ease: CEMIAR_EASE }}
              className="mt-5 font-display text-[clamp(2.65rem,5vw,4.5rem)] font-normal leading-[1.04] tracking-[-0.03em] text-white"
            >
              Learn what comes next.
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.68, delay: 0.22, ease: CEMIAR_EASE }}
              className="mt-6 max-w-[500px] text-[16px] md:text-[17px] leading-[1.6] text-white/80"
            >
              A focused single-page queue of newly discovered technologies worth
              studying. Click any card for full context, what to explore, and the
              original source link.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.64, delay: 0.32, ease: CEMIAR_EASE }}
              className="pointer-events-auto mt-8 inline-block"
            >
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={onBrowseInnovations}
                className="inline-flex items-center gap-2 rounded-[2px] border border-white/40 bg-transparent px-6 py-3 text-[15px] font-medium text-white hover:border-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Daily Feed
              </motion.button>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.72, delay: 0.38, ease: CEMIAR_EASE }}
            className="pointer-events-auto mt-10 md:mt-0 grid grid-cols-3 gap-4 sm:gap-6 border border-white/30 bg-[rgba(22,16,74,0.68)] px-5 py-4 sm:px-7 sm:py-5 text-white rounded-[2px] sm:min-w-[300px]"
          >
            <div>
              <span className="block text-[12px] text-white/70">Scheduled</span>
              <span className="mt-1 block font-display text-[26px] sm:text-[28px] font-normal leading-none tabular-nums">
                {summary.totalItems}
              </span>
            </div>
            <div>
              <span className="block text-[12px] text-white/70">Completed</span>
              <span className="mt-1 block font-display text-[26px] sm:text-[28px] font-normal leading-none tabular-nums">
                {summary.completedItems}
              </span>
            </div>
            <div>
              <span className="block text-[12px] text-white/70">Total time</span>
              <span className="mt-1 block font-display text-[26px] sm:text-[28px] font-normal leading-none tabular-nums whitespace-nowrap">
                {formatHours(summary.totalHours)}
              </span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. SINGLE UNIFIED STUDY QUEUE — matching dark midnight-black Daily Tech Feed */}
      <section
        id="study-plan-grid"
        data-stage-act="stream"
        className="relative z-10 min-h-[70vh] border-t border-white/10"
        style={{
          background:
            'linear-gradient(180deg, rgba(8,4,36,0.34) 0%, rgba(8,4,36,0.12) 48%, rgba(8,4,36,0.28) 100%)',
        }}
      >
        <div className="mx-auto max-w-[1400px] px-6 py-12 md:px-14 md:py-16">
          {items.length === 0 ? (
            <div className="rounded-[6px] border border-white/12 bg-[#120d36]/85 px-8 py-20 text-center">
              <h2 className="font-display text-[30px] md:text-[36px] font-normal tracking-[-0.03em] text-white">
                Your study plan is empty.
              </h2>
              <p className="mx-auto mt-3 max-w-[500px] text-[15px] leading-[1.6] text-white/68">
                No generic courses are added automatically. Pick a few new
                technologies or breakthroughs from the Daily Tech Feed to build
                your focused queue.
              </p>
              <button
                type="button"
                onClick={onBrowseInnovations}
                className="mt-8 inline-flex items-center justify-center rounded-[2px] bg-[#6e63ff] px-7 py-3 text-[15px] font-medium text-white hover:bg-[#7f75ff] transition-colors cursor-pointer"
              >
                Explore Daily Tech Feed
              </button>
            </div>
          ) : (
            <>
              {/* Unified header bar */}
              <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between pb-7 border-b border-white/12">
                <div>
                  <h2 className="font-display text-[clamp(2rem,3.4vw,2.85rem)] font-normal leading-[1.08] tracking-[-0.03em] text-white">
                    Study Queue
                  </h2>
                  <p className="mt-2 text-[14px] md:text-[15px] text-white/65 tabular-nums">
                    {orderedItems.length} {orderedItems.length === 1 ? 'topic' : 'topics'}
                    {' · '}
                    {formatHours(summary.remainingHours)} remaining
                    {' · '}Synced with Daily Tech Feed
                  </p>
                </div>

                {/* Clean day filter tabs */}
                <div
                  className="flex flex-wrap items-center gap-1.5"
                  role="tablist"
                  aria-label="Filter study plan by day"
                >
                  {dayTabs.map((day) => {
                    const active = selectedDay === day;
                    return (
                      <button
                        key={day}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSelectedDay(day)}
                        className={`relative rounded-[2px] px-3.5 py-2 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'text-white'
                            : 'bg-[#120d36]/75 border border-white/12 text-white/75 hover:border-[#6e63ff]/60 hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="study-day-filter-bg"
                            transition={{ duration: 0.28, ease: CEMIAR_EASE }}
                            className="absolute inset-0 rounded-[2px] bg-[#5745e6]"
                            aria-hidden="true"
                          />
                        )}
                        <span className="relative z-10">
                          {day === 'All' ? 'All Days' : day}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Single unified 3-column grid of topics to study */}
              <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {orderedItems.map(({ entry, innovation }, idx) => {
                  const isLeadCard =
                    idx === 0 && !entry.completed && selectedDay === 'All';
                  const safeUrl = sanitizeExternalUrl(innovation.sourceUrl);

                  return (
                    <InteractiveModuleCard
                      key={innovation.id}
                      tone={isLeadCard ? 'violet-solid' : 'frosted-dark'}
                      delay={Math.min(0.24, idx * 0.05)}
                      className={`rounded-[6px] p-6 md:p-7 min-h-[276px] cursor-pointer transition-all hover:shadow-[0_20px_48px_-24px_rgba(87,69,230,0.45)] ${
                        isLeadCard
                          ? 'bg-gradient-to-br from-[#5d4cf0]/92 to-[#4332cf]/92 backdrop-blur-md text-white border border-white/20'
                          : 'border border-white/16 bg-[#0d0830]/64 backdrop-blur-md text-white hover:border-white/30 hover:bg-[#140e42]/76'
                      } ${entry.completed ? 'opacity-65' : 'opacity-100'}`}
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => onExplore(innovation)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onExplore(innovation);
                          }
                        }}
                        className="flex h-full flex-col justify-between gap-6 focus:outline-none"
                      >
                        <div>
                          {/* Top row: emblem, category, day selector */}
                          <div className="flex items-start justify-between gap-3">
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
                                {innovation.category}
                                <span
                                  aria-hidden="true"
                                  className={`mx-1.5 ${
                                    isLeadCard ? 'text-white/40' : 'text-white/25'
                                  }`}
                                >
                                  ·
                                </span>
                                <span
                                  className={`tabular-nums ${
                                    isLeadCard ? 'text-white/80' : 'text-white/62'
                                  }`}
                                >
                                  {formatHours(innovation.estimatedHours)}
                                </span>
                              </div>
                            </div>

                            <div
                              className="shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <label className="sr-only" htmlFor={`day-${innovation.id}`}>
                                Study day for {innovation.name}
                              </label>
                              <select
                                id={`day-${innovation.id}`}
                                value={entry.assignedDay}
                                onChange={(e) =>
                                  onChangeDay(innovation.id, e.target.value as DayOfWeek)
                                }
                                className={`rounded-[2px] border px-2 py-1 text-[11px] font-medium cursor-pointer focus:outline-none ${
                                  isLeadCard
                                    ? 'border-white/30 bg-[#4636d4] text-white'
                                    : 'border-white/18 bg-[#171147] text-white'
                                }`}
                              >
                                {DAYS_OF_WEEK.map((d) => (
                                  <option key={d} value={d} className="bg-[#0e0930] text-white">
                                    {d.slice(0, 3)}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          {/* Technology headline */}
                          <h3
                            className={`mt-5 font-display text-[20px] md:text-[21px] font-normal leading-[1.24] tracking-[-0.02em] line-clamp-2 text-white ${
                              entry.completed ? 'line-through decoration-current/50' : ''
                            }`}
                          >
                            {innovation.name}
                          </h3>

                          {/* Why learn it concise summary */}
                          <p
                            className={`mt-3 text-[14px] leading-[1.58] line-clamp-3 ${
                              isLeadCard ? 'text-white/88' : 'text-white/68'
                            }`}
                          >
                            {innovation.whyLearnIt}
                          </p>
                        </div>

                        {/* Card footer: Read brief, direct original link, Done toggle, Remove */}
                        <div
                          className={`flex items-center justify-between gap-2 pt-4 border-t ${
                            isLeadCard ? 'border-white/20' : 'border-white/10'
                          }`}
                        >
                          <span
                            className={`inline-flex items-center gap-1 text-[13px] font-medium transition-colors ${
                              isLeadCard
                                ? 'text-white'
                                : 'text-white/90 group-hover:text-[#a59bff]'
                            }`}
                          >
                            Read brief
                            <ChevronRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                          </span>

                          <div
                            className="flex items-center gap-1.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={`Open original source on ${innovation.sourceDomain ?? innovation.sourceLabel}`}
                                aria-label={`Open original source for ${innovation.name}`}
                                className={`inline-flex h-8 w-8 items-center justify-center rounded-[2px] border transition-colors ${
                                  isLeadCard
                                    ? 'border-white/30 text-white hover:bg-white/15'
                                    : 'border-white/18 text-white/70 hover:border-[#7b70ff] hover:text-white'
                                }`}
                              >
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </a>
                            )}

                            <button
                              type="button"
                              onClick={() => onToggleComplete(innovation.id)}
                              aria-label={
                                entry.completed
                                  ? `Mark ${innovation.name} incomplete`
                                  : `Mark ${innovation.name} complete`
                              }
                              className={`inline-flex h-8 items-center gap-1 rounded-[2px] px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                                entry.completed
                                  ? 'bg-[#5745e6]/30 text-[#d0caff] hover:bg-[#5745e6]/45'
                                  : isLeadCard
                                  ? 'bg-white text-[#110c34] hover:bg-[#f0efff]'
                                  : 'border border-white/18 text-white/85 hover:border-[#7b70ff] hover:text-white'
                              }`}
                            >
                              <Check className="h-3.5 w-3.5" />
                              {entry.completed ? 'Done' : 'Mark'}
                            </button>

                            <button
                              type="button"
                              onClick={() => onRemove(innovation.id)}
                              aria-label={`Remove ${innovation.name} from study plan`}
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-[2px] transition-colors cursor-pointer ${
                                isLeadCard
                                  ? 'text-white/75 hover:bg-white/15 hover:text-white'
                                  : 'text-white/50 hover:bg-white/10 hover:text-[#ff857d]'
                              }`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </InteractiveModuleCard>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
