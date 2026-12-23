import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import Lenis from 'lenis';
import { INNOVATIONS, type DayOfWeek, type Innovation } from './data/innovations';
import {
  STUDY_PLAN_STORAGE_KEY,
  addInnovationToStudyPlan,
  hydrateStudyPlan,
  loadStudyPlanFromStorage,
  removeInnovationFromStudyPlan,
  toggleStudyEntryCompleted,
  updateStudyEntryDay,
  type StudyPlanEntry,
} from './utils/studyPlan';
import { Navbar, type AppPage } from './components/Navbar';
import { InnovationsPage } from './components/InnovationsPage';
import { StudyPlanPage } from './components/StudyPlanPage';
import { InnovationDrawer } from './components/InnovationDrawer';
import { Footer } from './components/Footer';

const CLIENT_REFRESH_INTERVAL_MS = 15 * 60 * 1000; // Poll backend cache every 15 minutes for 24/7 freshness

interface NewsApiResponse {
  items: Innovation[];
  lastUpdatedIso: string;
  liveSourceCount: number;
  sources: string[];
}

export default function App() {
  const [activePage, setActivePage] = useState<AppPage>('innovations');
  const [exploredInnovation, setExploredInnovation] = useState<Innovation | null>(null);
  const lenisRef = useRef<Lenis | null>(null);

  const [feedItems, setFeedItems] = useState<Innovation[]>(INNOVATIONS);
  const [lastUpdatedIso, setLastUpdatedIso] = useState<string>(() => new Date().toISOString());
  const [liveSourceCount, setLiveSourceCount] = useState<number>(0);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const [studyEntries, setStudyEntries] = useState<StudyPlanEntry[]>(() => {
    try {
      return loadStudyPlanFromStorage(
        window.localStorage.getItem(STUDY_PLAN_STORAGE_KEY),
        INNOVATIONS
      );
    } catch {
      return loadStudyPlanFromStorage(null, INNOVATIONS);
    }
  });

  const fetchLiveFeed = useCallback(async (forceRefresh = false) => {
    setIsRefreshing(true);
    try {
      const endpoint = forceRefresh ? '/api/news?refresh=1' : '/api/news';
      const response = await fetch(endpoint, { cache: 'no-store' });
      if (!response.ok) return;
      const data = (await response.json()) as Partial<NewsApiResponse>;
      if (Array.isArray(data.items) && data.items.length > 0) {
        setFeedItems(data.items);
      }
      if (typeof data.lastUpdatedIso === 'string') {
        setLastUpdatedIso(data.lastUpdatedIso);
      }
      if (typeof data.liveSourceCount === 'number') {
        setLiveSourceCount(data.liveSourceCount);
      }
    } catch {
      // Keep curated + previously cached items visible if offline
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchLiveFeed(false);
    const intervalId = window.setInterval(() => {
      void fetchLiveFeed(false);
    }, CLIENT_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [fetchLiveFeed]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STUDY_PLAN_STORAGE_KEY, JSON.stringify(studyEntries));
    } catch {
      // Ignore storage quota or private-mode failures
    }
  }, [studyEntries]);

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const lenis = new Lenis({
      lerp: 0.085,
      smoothWheel: true,
      wheelMultiplier: 0.92,
      touchMultiplier: 1.35,
      syncTouch: false,
    });
    lenisRef.current = lenis;

    let rafId = 0;
    const onRaf = (time: number) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(onRaf);
    };
    rafId = window.requestAnimationFrame(onRaf);

    return () => {
      window.cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!exploredInnovation) {
      lenisRef.current?.start();
    } else {
      lenisRef.current?.stop();
    }
  }, [exploredInnovation]);

  const hydratedStudyItems = useMemo(
    () => hydrateStudyPlan(studyEntries, feedItems),
    [studyEntries, feedItems]
  );

  const studyPlanIds = useMemo(
    () => new Set(studyEntries.map((entry) => entry.innovationId)),
    [studyEntries]
  );

  const handleNavigate = (page: AppPage) => {
    setActivePage(page);
    setExploredInnovation(null);
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { duration: 0.85 });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleScrollToElement = (elementId: string) => {
    const el = document.getElementById(elementId);
    if (!el) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(el, { duration: 1.15, offset: -20 });
    } else {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleAddToStudyPlan = (id: string) => {
    setStudyEntries((prev) => addInnovationToStudyPlan(prev, id, feedItems));
  };

  const handleRemoveFromStudyPlan = (id: string) => {
    setStudyEntries((prev) => removeInnovationFromStudyPlan(prev, id));
  };

  const handleChangeDay = (id: string, day: DayOfWeek) => {
    setStudyEntries((prev) => updateStudyEntryDay(prev, id, day));
  };

  const handleToggleComplete = (id: string) => {
    setStudyEntries((prev) => toggleStudyEntryCompleted(prev, id));
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-[#080424]">
        <Navbar
          activePage={activePage}
          studyCount={studyEntries.length}
          onNavigate={handleNavigate}
        />

        <main className="flex-1">
          <AnimatePresence mode="wait">
            {activePage === 'innovations' ? (
              <motion.div
                key="page-innovations"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22 }}
              >
                <InnovationsPage
                  innovations={feedItems}
                  studyPlanIds={studyPlanIds}
                  lastUpdatedIso={lastUpdatedIso}
                  liveSourceCount={liveSourceCount}
                  isRefreshing={isRefreshing}
                  onRefresh={() => void fetchLiveFeed(true)}
                  onExplore={setExploredInnovation}
                  onAddToStudyPlan={handleAddToStudyPlan}
                  onGoToStudyPlan={() => handleNavigate('study-plan')}
                  onScrollToStream={() => handleScrollToElement('innovation-stream')}
                />
              </motion.div>
            ) : (
              <motion.div
                key="page-study-plan"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22 }}
              >
                <StudyPlanPage
                  items={hydratedStudyItems}
                  onExplore={setExploredInnovation}
                  onChangeDay={handleChangeDay}
                  onToggleComplete={handleToggleComplete}
                  onRemove={handleRemoveFromStudyPlan}
                  onBrowseInnovations={() => handleNavigate('innovations')}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        <Footer onNavigate={handleNavigate} />

        <InnovationDrawer
          innovation={exploredInnovation}
          inStudyPlan={exploredInnovation ? studyPlanIds.has(exploredInnovation.id) : false}
          onClose={() => setExploredInnovation(null)}
          onAddToStudyPlan={handleAddToStudyPlan}
          onGoToStudyPlan={() => handleNavigate('study-plan')}
        />
      </div>
    </MotionConfig>
  );
}
