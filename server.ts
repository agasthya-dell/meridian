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
  normalizeTitleKey,
  normalizeUrlKey,
  parseFeedXml,
  sanitizeExternalUrl,
  stableArticleId,
  stripHtmlToText,
} from './src/utils/newsFeed.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;
const REFRESH_INTERVAL_MS = 30 * 60 * 1000; // Auto-refresh 24/7 every 30 minutes
const MANUAL_REFRESH_COOLDOWN_MS = 60 * 1000; // Prevent upstream hammering on manual refresh
const FETCH_TIMEOUT_MS = 8000;
const MAX_ITEMS_PER_FEED = 16;
const MAX_TOTAL_ITEMS = 64;

interface FeedSourceConfig {
  id: string;
  label: string;
  kind: 'rss' | 'hn' | 'devto';
  url: string;
}

/**
 * Static allowlist of verified worldwide technology news & engineering publications.
 * No user-supplied URLs are ever fetched by the server.
 */
const GLOBAL_FEED_SOURCES: readonly FeedSourceConfig[] = [
  {
    id: 'hn',
    label: 'Hacker News',
    kind: 'hn',
    url: 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=20',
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
    url: 'https://www.theverge.com/rss/index.xml',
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

function isTechRelevant(title: string): boolean {
  return TECH_KEYWORD_RE.test(title);
}

interface NewsCache {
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

function estimateReadingHours(summaryLen: number): number {
  if (summaryLen > 340) return 0.5;
  return 0.5;
}

function buildNewsItem(input: {
  sourceLabel: string;
  title: string;
  url: string;
  summary: string;
  publishedIso: string;
  index: number;
}): Innovation | null {
  const cleanUrl = sanitizeExternalUrl(input.url);
  if (!cleanUrl) return null;
  const cleanTitle = stripHtmlToText(input.title, 170);
  if (cleanTitle.length < 8) return null;

  const cleanSummary =
    stripHtmlToText(input.summary, 420) ||
    `Reported by ${input.sourceLabel}. Open the original article for complete coverage, technical context, and primary reporting.`;
  const fullContext =
    stripHtmlToText(input.summary, 1200) ||
    `This story was published on ${input.sourceLabel} and indexed into the Meridian 24/7 global technology feed. Follow the original link below for the full article, sources, and updates.`;

  const category = classifyTechCategory(cleanTitle, cleanSummary);
  const domain = extractDomainLabel(cleanUrl, input.sourceLabel);

  return {
    id: stableArticleId(input.sourceLabel, cleanUrl),
    indexLabel: 'Global News',
    kind: 'news',
    name: cleanTitle,
    category,
    releaseDate: formatShortDate(input.publishedIso),
    releaseIso: input.publishedIso,
    shortDescription: cleanSummary.length > 210 ? `${cleanSummary.slice(0, 206).trim()}…` : cleanSummary,
    fullContext,
    problemItSolves: `Tracked live from ${input.sourceLabel} (${domain}) to surface emerging shifts, launches, and global engineering developments as they break.`,
    whyItMatters: `Keeping current on real-world ${category.toLowerCase()} news helps spot architectural trends, security changes, and new tools early.`,
    whyLearnIt: `Worth a quick focused read to stay informed on the latest ${category.toLowerCase()} developments from ${input.sourceLabel}.`,
    whatToExplore: [
      `Read the full primary report directly on ${domain}`,
      `Review technical details, benchmarks, or policy impacts cited in the piece`,
      `Decide whether this affects your current stack or upcoming roadmap`,
    ],
    estimatedHours: estimateReadingHours(cleanSummary.length),
    suggestedDay: dayForIndex(input.index),
    sourceLabel: input.sourceLabel,
    sourceDomain: domain,
    sourceUrl: cleanUrl,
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
        Accept: 'application/json, application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9',
      },
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchSingleSource(source: FeedSourceConfig): Promise<Innovation[]> {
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
        (hit.objectID ? `https://news.ycombinator.com/item?id=${encodeURIComponent(hit.objectID)}` : null);
      if (!targetUrl || !hit.title) continue;
      if (!isTechRelevant(hit.title)) continue;
      const metaSummary = hit.story_text
        ? stripHtmlToText(hit.story_text, 440)
        : `Trending on Hacker News with ${hit.points ?? 0} points and ${hit.num_comments ?? 0} comments. Click through to read the original article on ${extractDomainLabel(targetUrl, 'the source site')}.`;
      const item = buildNewsItem({
        sourceLabel: source.label,
        title: hit.title,
        url: targetUrl,
        summary: metaSummary,
        publishedIso: safeIsoDate(hit.created_at),
        index: i,
      });
      if (item) out.push(item);
    }
    return out;
  }

  if (source.kind === 'devto') {
    const data = (await res.json()) as Array<{
      title?: string;
      url?: string;
      description?: string;
      published_at?: string;
      positive_reactions_count?: number;
    }>;
    const rows = Array.isArray(data) ? data : [];
    const out: Innovation[] = [];
    for (let i = 0; i < rows.length && out.length < MAX_ITEMS_PER_FEED; i++) {
      const row = rows[i];
      if (!row.title || !row.url) continue;
      const item = buildNewsItem({
        sourceLabel: source.label,
        title: row.title,
        url: row.url,
        summary: row.description ?? '',
        publishedIso: safeIsoDate(row.published_at),
        index: i,
      });
      if (item) out.push(item);
    }
    return out;
  }

  // RSS / Atom XML
  const xml = await res.text();
  const parsed = parseFeedXml(xml, MAX_ITEMS_PER_FEED);
  const out: Innovation[] = [];
  for (let i = 0; i < parsed.length; i++) {
    const entry = parsed[i];
    const item = buildNewsItem({
      sourceLabel: source.label,
      title: entry.title,
      url: entry.link,
      summary: entry.description,
      publishedIso: safeIsoDate(entry.pubDate),
      index: i,
    });
    if (item) out.push(item);
  }
  return out;
}

const cache: NewsCache = {
  items: [...INNOVATIONS],
  lastUpdatedIso: new Date().toISOString(),
  nextRefreshIso: new Date(Date.now() + REFRESH_INTERVAL_MS).toISOString(),
  lastAttemptMs: 0,
  liveSourceCount: 0,
  sources: ['Curated Releases'],
};

let inflightRefresh: Promise<void> | null = null;

async function refreshGlobalFeed(): Promise<void> {
  if (inflightRefresh) return inflightRefresh;
  cache.lastAttemptMs = Date.now();

  inflightRefresh = (async () => {
    const settled = await Promise.allSettled(
      GLOBAL_FEED_SOURCES.map((source) => fetchSingleSource(source))
    );

    const fetched: Innovation[] = [];
    const activeSources: string[] = [];

    settled.forEach((result, idx) => {
      if (result.status === 'fulfilled' && result.value.length > 0) {
        fetched.push(...result.value);
        activeSources.push(GLOBAL_FEED_SOURCES[idx].label);
      }
    });

    // Combine live global news (newest first) with curated foundational releases, deduplicated
    const seenUrls = new Set<string>();
    const seenTitles = new Set<string>();
    const merged: Innovation[] = [];

    const sortNewestFirst = (a: Innovation, b: Innovation) =>
      new Date(b.releaseIso).getTime() - new Date(a.releaseIso).getTime();

    const orderedLive = [...fetched].sort(sortNewestFirst);
    for (const item of orderedLive) {
      const uKey = normalizeUrlKey(item.sourceUrl);
      const tKey = normalizeTitleKey(item.name);
      if (seenUrls.has(uKey) || seenTitles.has(tKey)) continue;
      seenUrls.add(uKey);
      seenTitles.add(tKey);
      merged.push(item);
      if (merged.length >= MAX_TOTAL_ITEMS - INNOVATIONS.length) break;
    }

    // Always include curated verified 2026 releases so deep technical breakthroughs stay accessible
    for (const curated of INNOVATIONS) {
      const uKey = normalizeUrlKey(curated.sourceUrl);
      const tKey = normalizeTitleKey(curated.name);
      if (seenUrls.has(uKey) || seenTitles.has(tKey)) continue;
      seenUrls.add(uKey);
      seenTitles.add(tKey);
      merged.push(curated);
    }

    merged.sort(sortNewestFirst);

    const now = Date.now();
    cache.items = merged;
    cache.lastUpdatedIso = new Date(now).toISOString();
    cache.nextRefreshIso = new Date(now + REFRESH_INTERVAL_MS).toISOString();
    cache.liveSourceCount = activeSources.length;
    cache.sources =
      activeSources.length > 0 ? [...activeSources, 'Curated Releases'] : ['Curated Releases'];
  })().finally(() => {
    inflightRefresh = null;
  });

  return inflightRefresh;
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');

  // Kick off initial fetch immediately and schedule continuous 24/7 daily auto-refresh
  void refreshGlobalFeed();
  const refreshTimer = setInterval(() => {
    void refreshGlobalFeed();
  }, REFRESH_INTERVAL_MS);
  refreshTimer.unref?.();

  // Live 24/7 global tech news & innovations API
  app.get('/api/news', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const forceRefresh = req.query.refresh === '1';
    const isStale = Date.now() - cache.lastAttemptMs > REFRESH_INTERVAL_MS;
    const canManualRefresh = Date.now() - cache.lastAttemptMs > MANUAL_REFRESH_COOLDOWN_MS;

    if (inflightRefresh && cache.liveSourceCount === 0) {
      await inflightRefresh;
    } else if (isStale || (forceRefresh && canManualRefresh)) {
      await refreshGlobalFeed();
    }

    res.json({
      items: cache.items,
      lastUpdatedIso: cache.lastUpdatedIso,
      nextRefreshIso: cache.nextRefreshIso,
      liveSourceCount: cache.liveSourceCount,
      sources: cache.sources,
      refreshIntervalMinutes: Math.round(REFRESH_INTERVAL_MS / 60000),
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      itemsCount: cache.items.length,
      liveSourceCount: cache.liveSourceCount,
      lastUpdatedIso: cache.lastUpdatedIso,
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`meridian server listening on http://localhost:${PORT} (24/7 feed refresh every 30m)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start meridian server:', err);
  process.exit(1);
});
