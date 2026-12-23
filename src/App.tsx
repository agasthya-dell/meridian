import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import Lenis from 'lenis';
import { INNOVATIONS, type DayOfWeek, type Innovation } from './data/innovations';
import type { CountryCode } from './utils/newsFeed';
import {
  SAVED_ARTICLES_STORAGE_KEY,
  loadSavedArticlesFromStorage,
  toggleSavedArticle,
} from './utils/savedArticles';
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

const CLIENT_REFRESH_INTERVAL_MS = 15 * 60 * 1000; // Poll backend every 15 minutes for 24/7 daily updates

interface NewsApiResponse {
  country: CountryCode;
  items: Innovation[];
  lastUpdatedIso: string;
  liveSourceCount: number;
  sources: string[];
}

export default function App() {
  const [activePage, setActivePage] = useState<AppPage>('innovations');
  const [exploredInnovation, setExploredInnovation] = useState<Innovation | null>(null);
  const lenisRef = useRef<Lenis | null>(null);

  const [selectedCountry, setSelectedCountry] = useState<CountryCode>('GLOBAL');
  const [feedItems, setFeedItems] = useState<Innovation[]>(INNOVATIONS);
  const [lastUpdatedIso, setLastUpdatedIso] = useState<string>(() => new Date().toISOString());
  const [liveSourceCount, setLiveSourceCount] = useState<number>(0);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const [savedArticles, setSavedArticles] = useState<Innovation[]>(() => {
    try {
      return loadSavedArticlesFromStorage(
        window.localStorage.getItem(SAVED_ARTICLES_STORAGE_KEY)
      );
    } catch {
      return [];
    }
  });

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

  const fetchLiveFeed = useCallback(
    async (country: CountryCode, forceRefresh = false) => {
      setIsRefreshing(true);
      try {
        const params = new URLSearchParams({ country });
        if (forceRefresh) params.set('refresh', '1');
        const response = await fetch(`/api/news?${params.toString()}`, {
          cache: 'no-store',
        });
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
        // Keep current cached items visible if temporarily offline
      } finally {
        setIsRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchLiveFeed(selectedCountry, false);
    const intervalId = window.setInterval(() => {
      void fetchLiveFeed(selectedCountry, false);
    }, CLIENT_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [fetchLiveFeed, selectedCountry]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STUDY_PLAN_STORAGE_KEY, JSON.stringify(studyEntries));
    } catch {
      // Ignore storage quota or private-mode failures
    }
  }, [studyEntries]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_ARTICLES_STORAGE_KEY, JSON.stringify(savedArticles));
    } catch {
      // Ignore storage quota or private-mode failures
    }
  }, [savedArticles]);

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

  const combinedCatalog = useMemo(() => {
    const map = new Map<string, Innovation>();
    for (const item of feedItems) map.set(item.id, item);
    for (const item of savedArticles) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
    return Array.from(map.values());
  }, [feedItems, savedArticles]);

  const hydratedStudyItems = useMemo(
    () => hydrateStudyPlan(studyEntries, combinedCatalog),
    [studyEntries, combinedCatalog]
  );

  const studyPlanIds = useMemo(
    () => new Set(studyEntries.map((entry) => entry.innovationId)),
    [studyEntries]
  );

  const savedIds = useMemo(
    () => new Set(savedArticles.map((item) => item.id)),
    [savedArticles]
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

  const handleToggleSave = (innovation: Innovation) => {
    setSavedArticles((prev) => toggleSavedArticle(prev, innovation));
  };

  const handleAddToStudyPlan = (id: string) => {
    setStudyEntries((prev) => addInnovationToStudyPlan(prev, id, combinedCatalog));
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
                  savedArticles={savedArticles}
                  savedIds={savedIds}
                  studyPlanIds={studyPlanIds}
                  selectedCountry={selectedCountry}
                  lastUpdatedIso={lastUpdatedIso}
                  liveSourceCount={liveSourceCount}
                  isRefreshing={isRefreshing}
                  onCountryChange={setSelectedCountry}
                  onRefresh={() => void fetchLiveFeed(selectedCountry, true)}
                  onToggleSave={handleToggleSave}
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
          isSaved={exploredInnovation ? savedIds.has(exploredInnovation.id) : false}
          onToggleSave={handleToggleSave}
          onClose={() => setExploredInnovation(null)}
          onAddToStudyPlan={handleAddToStudyPlan}
          onGoToStudyPlan={() => handleNavigate('study-plan')}
        />
      </div>
    </MotionConfig>
  );
}
