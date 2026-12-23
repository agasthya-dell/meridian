import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  DAYS_OF_WEEK,
  INNOVATIONS,
  type DayOfWeek,
  type Innovation,
} from './src/data/innovations.ts';
import {
  classifyTechCategory,
  extractDomainLabel,
  getCountryOption,
  normalizeCountryCode,
  normalizeTitleKey,
  normalizeUrlKey,
  parseFeedXml,
  sanitizeExternalUrl,
  stableArticleId,
  stripHtmlToText,
  type CountryCode,
} from './src/utils/newsFeed.ts';
import { registerMongoAuthRoutes } from './server/authRoutes.ts';
import {
  closeMongoConnection,
  isMongoConfigured,
  isMongoReady,
} from './server/mongo.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;
const REFRESH_INTERVAL_MS = 30 * 60 * 1000; // Runs 24/7 and refreshes automatically every 30 minutes
const MANUAL_REFRESH_COOLDOWN_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 8500;
const MAX_ITEMS_PER_FEED = 16;
const MAX_ITEMS_PER_COUNTRY = 36;
const MAX_TOTAL_GLOBAL_ITEMS = 64;

interface FeedSourceConfig {
  id: string;
  label: string;
  kind: 'rss' | 'hn';
  url: string;
}

/**
 * Static allowlist of worldwide technology news & engineering publications.
 * Zero user-supplied URLs are ever fetched by the server.
 */
const GLOBAL_FEED_SOURCES: readonly FeedSourceConfig[] = [
  {
    id: 'hn',
    label: 'Hacker News',
    kind: 'hn',
    url: 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=24',
  },
  {
    id: 'techcrunch',
    label: 'TechCrunch',
    kind: 'rss',
    url: 'https://techcrunch.com/feed/',
  },
  {
    id: 'theverge',
    label: 'The Verge',
    kind: 'rss',
    url: 'https://www.theverge.com/rss/tech/index.xml',
  },
  {
    id: 'arstechnica',
    label: 'Ars Technica',
    kind: 'rss',
    url: 'https://feeds.arstechnica.com/arstechnica/technology-lab',
  },
  {
    id: 'mit-tr',
    label: 'MIT Technology Review',
    kind: 'rss',
    url: 'https://www.technologyreview.com/feed/',
  },
  {
    id: 'wired',
    label: 'WIRED',
    kind: 'rss',
    url: 'https://www.wired.com/feed/rss',
  },
];

const TECH_KEYWORD_RE =
  /\b(ai|llm|gpt|claude|gemini|openai|anthropic|deepmind|model|gpu|cpu|chip|semiconductor|nvidia|amd|intel|apple|google|microsoft|meta|amazon|aws|gcp|azure|cloud|kubernetes|docker|linux|kernel|windows|macos|android|ios|iphone|pixel|browser|chrome|firefox|safari|web|wasm|css|html|rust|python|typescript|javascript|node|react|vite|compiler|database|postgres|redis|sql|api|sdk|cli|git|github|open[- ]source|software|hardware|robot|robotics|drone|quantum|cyber|security|hack|breach|vulnerability|cve|encryption|passkey|privacy|startup|funding|tech|telecom|5g|6g|satellite|spacex|rocket|nasa|battery|ev|solar|fusion|biotech|network|server|data|datacenter|code|coding|programming|developer|engineer|agent|inference|compute|platform|app|protocol|dns|cdn|cloudflare|terraform|container|microvm|sandbox|algorithm|crypto|chipset|silicon|xr|vr|ar)\b/i;

const NON_TECH_NOISE_RE =
  /\b(is \$\d+ off|earbuds sale|best .*games of 202\d|cozy gaming|switch games|video game rom|warhammer animation|majora's mask|robert eggers|horrors? movie|box office|trailer review|spoiler|deal of the day|black friday|cyber monday|lowest price ever)\b/i;

function isTechRelevant(title: string): boolean {
  if (NON_TECH_NOISE_RE.test(title)) return false;
  return TECH_KEYWORD_RE.test(title);
}

function isCleanTechNews(title: string): boolean {
  return !NON_TECH_NOISE_RE.test(title);
}

interface CountryCache {
  items: Innovation[];
  lastUpdatedIso: string;
  nextRefreshIso: string;
  lastAttemptMs: number;
  liveSourceCount: number;
  sources: string[];
}

function dayForIndex(idx: number): DayOfWeek {
  return DAYS_OF_WEEK[idx % DAYS_OF_WEEK.length];
}

function safeIsoDate(raw: string | number | undefined): string {
  if (raw !== undefined && raw !== null && raw !== '') {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString();
    }
  }
  return new Date().toISOString();
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Today';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function cleanPublisherSuffix(title: string, publisher: string | undefined): string {
  if (!publisher) return title;
  for (const suffix of [` - ${publisher} news`, ` - ${publisher} News`, ` - ${publisher}`]) {
    if (title.endsWith(suffix) && title.length > suffix.length + 12) {
      return title.slice(0, -suffix.length).trim();
    }
  }
  return title;
}

function buildNewsItem(input: {
  sourceLabel: string;
  title: string;
  url: string;
  summary: string;
  publishedIso: string;
  index: number;
  countryCode: CountryCode;
  countryLabel: string;
}): Innovation | null {
  const cleanUrl = sanitizeExternalUrl(input.url);
  if (!cleanUrl) return null;
  const cleanTitle = stripHtmlToText(input.title, 175);
  if (cleanTitle.length < 8) return null;

  const domain = extractDomainLabel(cleanUrl, input.sourceLabel);
  const rawSummary = stripHtmlToText(input.summary, 420);
  // Google News RSS descriptions often repeat only the headline + source name
  const isRedundantSummary =
    !rawSummary ||
    rawSummary.length < 32 ||
    rawSummary.toLowerCase().startsWith(cleanTitle.toLowerCase().slice(0, 28));

  const cleanSummary = isRedundantSummary
    ? `Latest ${input.countryCode === 'GLOBAL' ? 'global' : input.countryLabel} technology coverage from ${input.sourceLabel}. Open the original article to read full context and reporting.`
    : rawSummary;

  const fullContext = isRedundantSummary
    ? `Published by ${input.sourceLabel} (${input.countryCode === 'GLOBAL' ? 'Worldwide' : input.countryLabel}) and indexed automatically by Meridian's daily 24/7 technology feed. Click Open Original Site above to read the complete article.`
    : stripHtmlToText(input.summary, 1200);

  const category = classifyTechCategory(cleanTitle, cleanSummary);

  return {
    id: stableArticleId(input.sourceLabel, cleanUrl),
    indexLabel: input.countryCode === 'GLOBAL' ? 'Global News' : input.countryLabel,
    kind: 'news',
    name: cleanTitle,
    category,
    releaseDate: formatShortDate(input.publishedIso),
    releaseIso: input.publishedIso,
    shortDescription:
      cleanSummary.length > 210 ? `${cleanSummary.slice(0, 206).trim()}…` : cleanSummary,
    fullContext,
    problemItSolves: `Tracked live from ${input.sourceLabel} (${input.countryCode === 'GLOBAL' ? 'Worldwide' : input.countryLabel}) to surface breaking technology shifts, launches, and policy news daily.`,
    whyItMatters: `Staying ahead of real-world ${category.toLowerCase()} news in ${input.countryCode === 'GLOBAL' ? 'global markets' : input.countryLabel} highlights emerging products, standards, and engineering priorities early.`,
    whyLearnIt: `Worth a focused read to stay current on the latest ${category.toLowerCase()} developments from ${input.sourceLabel}.`,
    whatToExplore: [
      `Read the full primary report directly via ${input.sourceLabel}`,
      `Review technical details, benchmarks, or market impacts cited in the piece`,
      `Save or schedule this topic into your Study Plan if relevant to your stack`,
    ],
    estimatedHours: 0.5,
    suggestedDay: dayForIndex(input.index),
    sourceLabel: input.sourceLabel,
    sourceDomain: domain,
    sourceUrl: cleanUrl,
    countryCode: input.countryCode,
    resources: [{ label: `Read on ${input.sourceLabel}`, url: cleanUrl }],
  };
}

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'MeridianTechFeed/1.0 (+https://meridian.local)',
        Accept:
          'application/json, application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9',
      },
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchSingleGlobalSource(source: FeedSourceConfig): Promise<Innovation[]> {
  const res = await fetchWithTimeout(source.url);
  if (!res.ok) {
    throw new Error(`${source.label} returned HTTP ${res.status}`);
  }

  if (source.kind === 'hn') {
    const data = (await res.json()) as {
      hits?: Array<{
        title?: string;
        url?: string;
        objectID?: string;
        created_at?: string;
        points?: number;
        num_comments?: number;
        story_text?: string;
      }>;
    };
    const hits = Array.isArray(data.hits) ? data.hits : [];
    const out: Innovation[] = [];
    for (let i = 0; i < hits.length && out.length < MAX_ITEMS_PER_FEED; i++) {
      const hit = hits[i];
      const targetUrl =
        sanitizeExternalUrl(hit.url) ??
        (hit.objectID
          ? `https://news.ycombinator.com/item?id=${encodeURIComponent(hit.objectID)}`
          : null);
      if (!targetUrl || !hit.title) continue;
      if (!isTechRelevant(hit.title)) continue;
      const metaSummary = hit.story_text
        ? stripHtmlToText(hit.story_text, 440)
        : `Trending on Hacker News with ${hit.points ?? 0} points and ${hit.num_comments ?? 0} comments. Open the original article on ${extractDomainLabel(targetUrl, 'the source site')}.`;
      const item = buildNewsItem({
        sourceLabel: source.label,
        title: hit.title,
        url: targetUrl,
        summary: metaSummary,
        publishedIso: safeIsoDate(hit.created_at),
        index: i,
        countryCode: 'GLOBAL',
        countryLabel: 'Worldwide',
      });
      if (item) out.push(item);
    }
    return out;
  }

  const xml = await res.text();
  const parsed = parseFeedXml(xml, MAX_ITEMS_PER_FEED);
  const out: Innovation[] = [];
  for (let i = 0; i < parsed.length; i++) {
    const entry = parsed[i];
    if (!isCleanTechNews(entry.title)) continue;
    const item = buildNewsItem({
      sourceLabel: entry.sourceName || source.label,
      title: entry.title,
      url: entry.link,
      summary: entry.description,
      publishedIso: safeIsoDate(entry.pubDate),
      index: i,
      countryCode: 'GLOBAL',
      countryLabel: 'Worldwide',
    });
    if (item) out.push(item);
  }
  return out;
}

/** Fetch live technology news strictly for an allowlisted country via Google News Technology RSS. */
async function fetchCountryGoogleNews(countryCode: CountryCode): Promise<{
  items: Innovation[];
  publishers: string[];
}> {
  const option = getCountryOption(countryCode);
  if (!option.hl || !option.gl || !option.ceid) {
    return { items: [], publishers: [] };
  }
  // Strictly construct URL from validated allowlist metadata — never raw user input
  const feedUrl = `https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=${encodeURIComponent(
    option.hl
  )}&gl=${encodeURIComponent(option.gl)}&ceid=${encodeURIComponent(option.ceid)}`;

  const res = await fetchWithTimeout(feedUrl);
  if (!res.ok) {
    throw new Error(`Regional feed (${countryCode}) returned HTTP ${res.status}`);
  }
  const xml = await res.text();
  const parsed = parseFeedXml(xml, MAX_ITEMS_PER_COUNTRY);
  const items: Innovation[] = [];
  const pubSet = new Set<string>();

  for (let i = 0; i < parsed.length; i++) {
    const entry = parsed[i];
    const publisher = entry.sourceName || `${option.label} Tech News`;
    const cleanHeadline = cleanPublisherSuffix(entry.title, entry.sourceName);
    if (!isCleanTechNews(cleanHeadline)) continue;
    const built = buildNewsItem({
      sourceLabel: publisher,
      title: cleanHeadline,
      url: entry.link,
      summary: entry.description,
      publishedIso: safeIsoDate(entry.pubDate),
      index: i,
      countryCode,
      countryLabel: option.label,
    });
    if (built) {
      items.push(built);
      pubSet.add(publisher);
    }
  }
  return { items, publishers: Array.from(pubSet).slice(0, 8) };
}

const countryCaches = new Map<CountryCode, CountryCache>();
const inflightByCountry = new Map<CountryCode, Promise<CountryCache>>();

function defaultGlobalCache(): CountryCache {
  return {
    items: [...INNOVATIONS],
    lastUpdatedIso: new Date().toISOString(),
    nextRefreshIso: new Date(Date.now() + REFRESH_INTERVAL_MS).toISOString(),
    lastAttemptMs: 0,
    liveSourceCount: 0,
    sources: ['Curated Releases'],
  };
}

function deduplicateAndSort(items: Innovation[], cap: number): Innovation[] {
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const out: Innovation[] = [];
  const sorted = [...items].sort(
    (a, b) => new Date(b.releaseIso).getTime() - new Date(a.releaseIso).getTime()
  );
  for (const item of sorted) {
    const uKey = normalizeUrlKey(item.sourceUrl);
    const tKey = normalizeTitleKey(item.name);
    if (seenUrls.has(uKey) || seenTitles.has(tKey)) continue;
    seenUrls.add(uKey);
    seenTitles.add(tKey);
    out.push(item);
    if (out.length >= cap) break;
  }
  return out;
}

async function refreshCountryCache(countryCode: CountryCode): Promise<CountryCache> {
  const existingInflight = inflightByCountry.get(countryCode);
  if (existingInflight) return existingInflight;

  const task = (async (): Promise<CountryCache> => {
    const now = Date.now();
    const prev = countryCaches.get(countryCode) ?? defaultGlobalCache();
    prev.lastAttemptMs = now;
    countryCaches.set(countryCode, prev);

    if (countryCode === 'GLOBAL') {
      const settled = await Promise.allSettled(
        GLOBAL_FEED_SOURCES.map((source) => fetchSingleGlobalSource(source))
      );
      const fetched: Innovation[] = [];
      const activeSources: string[] = [];

      settled.forEach((result, idx) => {
        if (result.status === 'fulfilled' && result.value.length > 0) {
          fetched.push(...result.value);
          activeSources.push(GLOBAL_FEED_SOURCES[idx].label);
        }
      });

      const livePart = deduplicateAndSort(
        fetched,
        MAX_TOTAL_GLOBAL_ITEMS - INNOVATIONS.length
      );
      const merged = deduplicateAndSort(
        [...livePart, ...INNOVATIONS],
        MAX_TOTAL_GLOBAL_ITEMS
      );

      const next: CountryCache = {
        items: merged,
        lastUpdatedIso: new Date(now).toISOString(),
        nextRefreshIso: new Date(now + REFRESH_INTERVAL_MS).toISOString(),
        lastAttemptMs: now,
        liveSourceCount: activeSources.length,
        sources:
          activeSources.length > 0
            ? [...activeSources, 'Curated Releases']
            : ['Curated Releases'],
      };
      countryCaches.set('GLOBAL', next);
      return next;
    }

    // Regional country technology feed
    try {
      const { items: regionalItems, publishers } = await fetchCountryGoogleNews(countryCode);
      const merged =
        regionalItems.length > 0
          ? deduplicateAndSort(regionalItems, MAX_ITEMS_PER_COUNTRY)
          : countryCaches.get('GLOBAL')?.items ?? [...INNOVATIONS];

      const next: CountryCache = {
        items: merged,
        lastUpdatedIso: new Date(now).toISOString(),
        nextRefreshIso: new Date(now + REFRESH_INTERVAL_MS).toISOString(),
        lastAttemptMs: now,
        liveSourceCount: publishers.length,
        sources: publishers.length > 0 ? publishers : ['Global Fallback'],
      };
      countryCaches.set(countryCode, next);
      return next;
    } catch {
      const fallback = countryCaches.get('GLOBAL') ?? defaultGlobalCache();
      const next: CountryCache = {
        items: fallback.items,
        lastUpdatedIso: new Date(now).toISOString(),
        nextRefreshIso: new Date(now + REFRESH_INTERVAL_MS).toISOString(),
        lastAttemptMs: now,
        liveSourceCount: fallback.liveSourceCount,
        sources: fallback.sources,
      };
      countryCaches.set(countryCode, next);
      return next;
    }
  })().finally(() => {
    inflightByCountry.delete(countryCode);
  });

  inflightByCountry.set(countryCode, task);
  return task;
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers (no X-Frame-Options so embedded preview iframe continues working)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '512kb' }));

  // MongoDB authentication & per-user Saved / Study Plan routes
  registerMongoAuthRoutes(app);

  // Seed GLOBAL cache immediately and auto-refresh all active countries every 30m 24/7
  void refreshCountryCache('GLOBAL');
  const refreshTimer = setInterval(() => {
    const activeCodes = Array.from(countryCaches.keys());
    const toRefresh = activeCodes.includes('GLOBAL')
      ? activeCodes
      : ['GLOBAL' as CountryCode, ...activeCodes];
    for (const code of toRefresh) {
      void refreshCountryCache(code);
    }
  }, REFRESH_INTERVAL_MS);
  refreshTimer.unref?.();

  // Live 24/7 country-aware tech news & innovations endpoint
  app.get('/api/news', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const countryCode = normalizeCountryCode(req.query.country);
    const forceRefresh = req.query.refresh === '1';

    try {
      let entry = countryCaches.get(countryCode);
      const isMissing = !entry || entry.lastAttemptMs === 0;
      const isStale = entry ? Date.now() - entry.lastAttemptMs > REFRESH_INTERVAL_MS : true;
      const canManualRefresh = entry
        ? Date.now() - entry.lastAttemptMs > MANUAL_REFRESH_COOLDOWN_MS
        : true;

      if (!entry || isMissing || isStale || (forceRefresh && canManualRefresh)) {
        entry = await refreshCountryCache(countryCode);
      }

      const resolvedEntry = entry;
      res.json({
        country: countryCode,
        countryLabel: getCountryOption(countryCode).label,
        items: resolvedEntry.items,
        lastUpdatedIso: resolvedEntry.lastUpdatedIso,
        nextRefreshIso: resolvedEntry.nextRefreshIso,
        liveSourceCount: resolvedEntry.liveSourceCount,
        sources: resolvedEntry.sources,
        refreshIntervalMinutes: Math.round(REFRESH_INTERVAL_MS / 60000),
      });
    } catch {
      const fallback = countryCaches.get('GLOBAL') ?? defaultGlobalCache();
      res.json({
        country: countryCode,
        countryLabel: getCountryOption(countryCode).label,
        items: fallback.items,
        lastUpdatedIso: fallback.lastUpdatedIso,
        nextRefreshIso: fallback.nextRefreshIso,
        liveSourceCount: fallback.liveSourceCount,
        sources: fallback.sources,
        refreshIntervalMinutes: Math.round(REFRESH_INTERVAL_MS / 60000),
      });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const global = countryCaches.get('GLOBAL');
    res.json({
      ok: true,
      mongoConfigured: isMongoConfigured(),
      mongoReady: isMongoReady(),
      uptimeSeconds: Math.round(process.uptime()),
      cachedCountries: Array.from(countryCaches.keys()),
      globalItemsCount: global?.items.length ?? 0,
      liveSourceCount: global?.liveSourceCount ?? 0,
      lastUpdatedIso: global?.lastUpdatedIso ?? null,
    });
  });

  // Return JSON 404 for unknown API paths instead of SPA HTML
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Global error handler: returns clean JSON without exposing stack traces or secrets
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (res.headersSent) {
        next(err);
        return;
      }
      const typed = err as { type?: string; status?: number };
      if (typed?.type === 'entity.parse.failed') {
        res.status(400).json({ error: 'Invalid JSON request body.' });
        return;
      }
      if (typed?.type === 'entity.too.large') {
        res.status(413).json({ error: 'Request payload is too large.' });
        return;
      }
      res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
    }
  );

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `meridian server listening on http://localhost:${PORT} (24/7 global + 15-country refresh every 30m)`
    );
  });

  // Tune HTTP keep-alive timeouts for reverse proxy / Cloud Run load balancers
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(refreshTimer);
    console.log(`Received ${signal}, shutting down meridian gracefully…`);
    server.close(() => {
      void closeMongoConnection().finally(() => {
        process.exit(0);
      });
    });
    const forceTimer = setTimeout(() => {
      process.exit(1);
    }, 8000);
    forceTimer.unref?.();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (reason) => {
  const name = reason instanceof Error ? reason.name : 'UnhandledRejection';
  console.error(`Recovered from unhandled rejection (${name})`);
});

process.on('uncaughtException', (err) => {
  console.error(`Unexpected server error (${err?.name || 'Error'})`);
});

startServer().catch((err) => {
  console.error('Failed to start meridian server:', err instanceof Error ? err.name : 'Error');
  process.exit(1);
});
