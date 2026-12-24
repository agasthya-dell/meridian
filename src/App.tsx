import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import Lenis from 'lenis';
import { X } from 'lucide-react';
import { INNOVATIONS, type DayOfWeek, type Innovation } from './data/innovations';
import { useAuth } from './context/AuthContext';
import {
  deleteSavedArticle,
  deleteStudyEntry,
  fetchUserCloudData,
  mergeGuestDataIntoMongo,
  upsertSavedArticle,
  upsertStudyEntry,
} from './lib/accountApi';
import type { CountryCode } from './utils/newsFeed';
import {
  SAVED_ARTICLES_STORAGE_KEY,
  loadSavedArticlesFromStorage,
  toggleSavedArticle,
} from './utils/savedArticles';
import {
  STUDY_PLAN_STORAGE_KEY,
  addInnovationToStudyPlan,
  createDefaultStudyPlan,
  hydrateStudyPlan,
  loadStudyPlanFromStorage,
  removeInnovationFromStudyPlan,
  toggleStudyEntryCompleted,
  updateStudyEntryDay,
  type StudyPlanEntry,
} from './utils/studyPlan';
import { Navbar, type AppPage } from './components/Navbar';
import { InnovationsPage } from './components/InnovationsPage';
import { SavedPage } from './components/SavedPage';
import { StudyPlanPage } from './components/StudyPlanPage';
import { LoginPage } from './components/LoginPage';
import { UsernameModal } from './components/UsernameModal';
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

function readGuestSavedArticles(): Innovation[] {
  try {
    return loadSavedArticlesFromStorage(
      window.localStorage.getItem(SAVED_ARTICLES_STORAGE_KEY)
    );
  } catch {
    return [];
  }
}

function readGuestStudyEntries(): StudyPlanEntry[] {
  try {
    return loadStudyPlanFromStorage(
      window.localStorage.getItem(STUDY_PLAN_STORAGE_KEY),
      INNOVATIONS
    );
  } catch {
    return createDefaultStudyPlan(INNOVATIONS);
  }
}

export default function App() {
  const { user, updateUsername, signOut, connectionError } = useAuth();
  const displayName = user ? user.username || user.name || user.email : null;
  const needsUsername = Boolean(user && !user.username);
  const [activePage, setActivePage] = useState<AppPage>(() =>
    connectionError || new URLSearchParams(window.location.search).has('authError')
      ? 'login'
      : 'innovations'
  );
  const [exploredInnovation, setExploredInnovation] = useState<Innovation | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const prevUserIdRef = useRef<string | null>(null);
  const feedAbortRef = useRef<AbortController | null>(null);

  const [selectedCountry, setSelectedCountry] = useState<CountryCode>('GLOBAL');
  const [feedItems, setFeedItems] = useState<Innovation[]>(INNOVATIONS);
  const [lastUpdatedIso, setLastUpdatedIso] = useState<string>(() => new Date().toISOString());
  const [liveSourceCount, setLiveSourceCount] = useState<number>(0);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const [savedArticles, setSavedArticles] = useState<Innovation[]>(readGuestSavedArticles);
  const [studyEntries, setStudyEntries] = useState<StudyPlanEntry[]>(readGuestStudyEntries);

  const fetchLiveFeed = useCallback(
    async (country: CountryCode, forceRefresh = false) => {
      feedAbortRef.current?.abort();
      const controller = new AbortController();
      feedAbortRef.current = controller;
      setIsRefreshing(true);
      try {
        const params = new URLSearchParams({ country });
        if (forceRefresh) params.set('refresh', '1');
        const response = await fetch(`/api/news?${params.toString()}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok || controller.signal.aborted) return;
        const data = (await response.json()) as Partial<NewsApiResponse>;
        if (controller.signal.aborted) return;
        if (Array.isArray(data.items) && data.items.length > 0) {
          setFeedItems(data.items);
        }
        if (typeof data.lastUpdatedIso === 'string') {
          setLastUpdatedIso(data.lastUpdatedIso);
        }
        if (typeof data.liveSourceCount === 'number') {
          setLiveSourceCount(data.liveSourceCount);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        // Keep current cached items visible if temporarily offline
      } finally {
        if (feedAbortRef.current === controller) {
          setIsRefreshing(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    void fetchLiveFeed(selectedCountry, false);
    const intervalId = window.setInterval(() => {
      void fetchLiveFeed(selectedCountry, false);
    }, CLIENT_REFRESH_INTERVAL_MS);
    return () => {
      window.clearInterval(intervalId);
      feedAbortRef.current?.abort();
    };
  }, [fetchLiveFeed, selectedCountry]);

  // Sync user's personal Saved & Study Plan records with MongoDB when signing in or signing out
  useEffect(() => {
    const userId = user?.id ?? null;
    const prevUserId = prevUserIdRef.current;
    prevUserIdRef.current = userId;

    if (!userId) {
      if (prevUserId) {
        setSavedArticles([]);
        setStudyEntries(createDefaultStudyPlan(INNOVATIONS));
        setSyncError(null);
      }
      return;
    }

    let active = true;
    setSyncError(null);

    const loadAccountData = async () => {
      try {
        const guestSavedRaw = window.localStorage.getItem(SAVED_ARTICLES_STORAGE_KEY);
        const guestSaved = loadSavedArticlesFromStorage(guestSavedRaw);
        const guestStudyRaw = window.localStorage.getItem(STUDY_PLAN_STORAGE_KEY);
        const guestStudy = guestStudyRaw
          ? loadStudyPlanFromStorage(guestStudyRaw, INNOVATIONS)
          : [];

        const data =
          guestSaved.length > 0 || guestStudy.length > 0
            ? await mergeGuestDataIntoMongo(guestSaved, guestStudy)
            : await fetchUserCloudData();

        if (!active) return;

        // Clear guest local copies after merging so a future account on this browser stays isolated
        if (guestSavedRaw !== null) {
          window.localStorage.removeItem(SAVED_ARTICLES_STORAGE_KEY);
        }
        if (guestStudyRaw !== null) {
          window.localStorage.removeItem(STUDY_PLAN_STORAGE_KEY);
        }

        setSavedArticles(data.savedArticles);
        setStudyEntries(data.studyEntries);
      } catch (err) {
        if (!active) return;
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Unable to sync your saved items from MongoDB.'
        );
      }
    };

    void loadAccountData();
    return () => {
      active = false;
    };
  }, [user]);

  // Persist to localStorage ONLY when browsing as a signed-out guest
  useEffect(() => {
    if (user) return;
    try {
      window.localStorage.setItem(STUDY_PLAN_STORAGE_KEY, JSON.stringify(studyEntries));
    } catch {
      // Ignore storage quota or private-mode failures
    }
  }, [studyEntries, user]);

  useEffect(() => {
    if (user) return;
    try {
      window.localStorage.setItem(SAVED_ARTICLES_STORAGE_KEY, JSON.stringify(savedArticles));
    } catch {
      // Ignore storage quota or private-mode failures
    }
  }, [savedArticles, user]);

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

  const handleSignOut = async () => {
    await signOut();
    try {
      window.localStorage.removeItem(SAVED_ARTICLES_STORAGE_KEY);
      window.localStorage.removeItem(STUDY_PLAN_STORAGE_KEY);
    } catch {
      // ignore
    }
    setSavedArticles([]);
    setStudyEntries(createDefaultStudyPlan(INNOVATIONS));
    setActivePage('innovations');
  };

  const handleToggleSave = (innovation: Innovation) => {
    const previous = savedArticles;
    const isCurrentlySaved = previous.some((item) => item.id === innovation.id);
    const next = toggleSavedArticle(previous, innovation);
    setSavedArticles(next);
    setSyncError(null);

    if (user) {
      const request = isCurrentlySaved
        ? deleteSavedArticle(innovation.id)
        : upsertSavedArticle(innovation);

      void request.catch((err) => {
        setSavedArticles(previous);
        setSyncError(
          err instanceof Error ? err.message : 'Could not update saved articles.'
        );
      });
    }
  };

  const handleAddToStudyPlan = (id: string) => {
    const previous = studyEntries;
    const next = addInnovationToStudyPlan(previous, id, combinedCatalog);
    if (next === previous) return;
    setStudyEntries(next);
    setSyncError(null);

    const addedEntry = next.find((entry) => entry.innovationId === id);
    if (user && addedEntry) {
      void upsertStudyEntry(addedEntry).catch((err) => {
        setStudyEntries(previous);
        setSyncError(
          err instanceof Error ? err.message : 'Could not add item to your study plan.'
        );
      });
    }
  };

  const handleRemoveFromStudyPlan = (id: string) => {
    const previous = studyEntries;
    const next = removeInnovationFromStudyPlan(previous, id);
    setStudyEntries(next);
    setSyncError(null);

    if (user) {
      void deleteStudyEntry(id).catch((err) => {
        setStudyEntries(previous);
        setSyncError(
          err instanceof Error ? err.message : 'Could not remove item from your study plan.'
        );
      });
    }
  };

  const handleChangeDay = (id: string, day: DayOfWeek) => {
    const previous = studyEntries;
    const next = updateStudyEntryDay(previous, id, day);
    setStudyEntries(next);
    setSyncError(null);

    const updatedEntry = next.find((entry) => entry.innovationId === id);
    if (user && updatedEntry) {
      void upsertStudyEntry(updatedEntry).catch((err) => {
        setStudyEntries(previous);
        setSyncError(
          err instanceof Error ? err.message : 'Could not update study day.'
        );
      });
    }
  };

  const handleToggleComplete = (id: string) => {
    const previous = studyEntries;
    const next = toggleStudyEntryCompleted(previous, id);
    setStudyEntries(next);
    setSyncError(null);

    const updatedEntry = next.find((entry) => entry.innovationId === id);
    if (user && updatedEntry) {
      void upsertStudyEntry(updatedEntry).catch((err) => {
        setStudyEntries(previous);
        setSyncError(
          err instanceof Error ? err.message : 'Could not update completion status.'
        );
      });
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-[#080424]">
        <Navbar
          activePage={activePage}
          savedCount={savedArticles.length}
          studyCount={studyEntries.length}
          displayName={displayName}
          isSignedIn={Boolean(user)}
          onNavigate={handleNavigate}
          onSignOut={() => void handleSignOut()}
        />

        {syncError && (
          <div
            role="alert"
            className="fixed top-[88px] left-1/2 z-50 w-[calc(100%-2rem)] max-w-[600px] -translate-x-1/2 flex items-center justify-between gap-3 rounded-[4px] border border-rose-300/40 bg-[#2a1554] px-4 py-3 text-[13px] text-rose-100 shadow-xl"
          >
            <span>{syncError}</span>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              aria-label="Dismiss error"
              className="p-1 text-rose-200 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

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
            ) : activePage === 'saved' ? (
              <motion.div
                key="page-saved"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22 }}
              >
                <SavedPage
                  savedArticles={savedArticles}
                  studyPlanIds={studyPlanIds}
                  isSignedIn={Boolean(user)}
                  userEmail={displayName}
                  onExplore={setExploredInnovation}
                  onToggleSave={handleToggleSave}
                  onAddToStudyPlan={handleAddToStudyPlan}
                  onGoToStudyPlan={() => handleNavigate('study-plan')}
                  onBrowseInnovations={() => handleNavigate('innovations')}
                  onOpenLogin={() => handleNavigate('login')}
                />
              </motion.div>
            ) : activePage === 'login' ? (
              <motion.div
                key="page-login"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22 }}
              >
                <LoginPage
                  savedCount={savedArticles.length}
                  studyCount={studyEntries.length}
                  onAuthenticated={() => handleNavigate('saved')}
                  onNavigateSaved={() => handleNavigate('saved')}
                  onNavigateStudyPlan={() => handleNavigate('study-plan')}
                  onNavigateInnovations={() => handleNavigate('innovations')}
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

        {needsUsername && user && (
          <UsernameModal
            userEmail={user.email}
            initialValue={user.name?.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || ''}
            onSubmit={updateUsername}
            onComplete={() => handleNavigate('saved')}
          />
        )}
      </div>
    </MotionConfig>
  );
}
