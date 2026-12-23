export type FeedCategory =
  | 'AI & Models'
  | 'Infrastructure'
  | 'Developer Tooling'
  | 'Security'
  | 'Hardware'
  | 'Cloud & Web'
  | 'World Tech'
  | 'Science';

export const FEED_CATEGORIES: readonly ('All' | FeedCategory)[] = [
  'All',
  'World Tech',
  'AI & Models',
  'Infrastructure',
  'Developer Tooling',
  'Security',
  'Hardware',
  'Cloud & Web',
  'Science',
] as const;

/** Strictly allow only http/https external links to prevent unsafe URL schemes. */
export function sanitizeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
};

/** Decode basic HTML entities safely without touching DOM or executing scripts. */
export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&([a-zA-Z]+);/g, (match, name: string) => {
      const mapped = NAMED_ENTITIES[name.toLowerCase()];
      return mapped ?? match;
    });
}

/** Strip HTML/CDATA tags and collapse whitespace into clean plain text. */
export function stripHtmlToText(raw: string | null | undefined, maxLen = 460): string {
  if (!raw || typeof raw !== 'string') return '';
  const withoutCdata = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  const withoutScripts = withoutCdata
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const withoutTags = withoutScripts.replace(/<[^>]+>/g, ' ');
  const decoded = decodeHtmlEntities(withoutTags);
  const collapsed = decoded.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= maxLen) return collapsed;
  const sliced = collapsed.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

/** Classify any global tech headline + summary into one crisp category. */
export function classifyTechCategory(title: string, summary = ''): FeedCategory {
  const text = `${title} ${summary}`.toLowerCase();
  if (/\b(cve|vulnerability|breach|ransomware|hack|zero-day|security|cyber|malware|encryption|passkey|sandbox|nitro|attestation|auth)\b/.test(text)) {
    return 'Security';
  }
  if (/\b(llm|ai |artificial intelligence|openai|anthropic|gemini|deepmind|model|gpu|npu|inference|neural|agent|claude|gpt|mistral|llama|diffusion|transformer)\b/.test(text)) {
    return 'AI & Models';
  }
  if (/\b(chip|semiconductor|nvidia|amd|intel|apple silicon|iphone|pixel|robot|robotics|battery|drone|hardware|laptop|wearable|vr|xr|vision pro|quantum)\b/.test(text)) {
    return 'Hardware';
  }
  if (/\b(rocket|spacex|nasa|fusion|biotech|gene|science|climate|physics|medicine|satellite|telescope|solar|material)\b/.test(text)) {
    return 'Science';
  }
  if (/\b(kubernetes|docker|container|oci|terraform|database|postgres|linux|kernel|server|datacenter|redis|kafka|distributed|infrastructure|microvm)\b/.test(text)) {
    return 'Infrastructure';
  }
  if (/\b(rust|typescript|javascript|python|vite|compiler|bundler|editor|ide|cli|sdk|git|github|open source|developer|framework|api|library|programming)\b/.test(text)) {
    return 'Developer Tooling';
  }
  if (/\b(browser|chrome|safari|firefox|css|html|wasm|web|aws|gcp|azure|cloud|cloudflare|edge|cdn|saas)\b/.test(text)) {
    return 'Cloud & Web';
  }
  return 'World Tech';
}

export function extractDomainLabel(urlString: string, fallback: string): string {
  try {
    const hostname = new URL(urlString).hostname.replace(/^www\./i, '');
    return hostname || fallback;
  } catch {
    return fallback;
  }
}

export function formatRelativeOrDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const now = Date.now();
  const diffMin = Math.round((now - date.getTime()) / 60000);
  if (diffMin >= 0 && diffMin < 60) {
    return diffMin <= 1 ? 'Just now' : `${diffMin}m ago`;
  }
  const diffHr = Math.round(diffMin / 60);
  if (diffHr >= 1 && diffHr < 24) {
    return `${diffHr}h ago`;
  }
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export interface RssParsedItem {
  title: string;
  link: string;
  description: string;
  pubDate: string;
}

function matchTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? m[1] : '';
}

/** Lightweight, zero-dependency RSS 2.0 + Atom XML parser using plain regex extraction. */
export function parseFeedXml(xml: string, maxItems = 18): RssParsedItem[] {
  const results: RssParsedItem[] = [];
  if (!xml || typeof xml !== 'string') return results;

  // RSS <item> blocks
  const rssItems = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) ?? [];
  for (const block of rssItems) {
    if (results.length >= maxItems) break;
    const title = stripHtmlToText(matchTag(block, 'title'), 180);
    const linkRaw = stripHtmlToText(matchTag(block, 'link'), 600);
    const link = sanitizeExternalUrl(linkRaw);
    const description = stripHtmlToText(
      matchTag(block, 'content:encoded') || matchTag(block, 'description'),
      540
    );
    const pubDate = stripHtmlToText(
      matchTag(block, 'pubDate') || matchTag(block, 'dc:date'),
      80
    );
    if (title && link) {
      results.push({ title, link, description, pubDate });
    }
  }

  if (results.length > 0) return results;

  // Atom <entry> blocks (e.g., The Verge)
  const atomEntries = xml.match(/<entry(?:\s[^>]*)?>[\s\S]*?<\/entry>/gi) ?? [];
  for (const block of atomEntries) {
    if (results.length >= maxItems) break;
    const title = stripHtmlToText(matchTag(block, 'title'), 180);
    const hrefMatch =
      block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i) ??
      block.match(/<link[^>]*href=["']([^"']+)["']/i);
    const link = sanitizeExternalUrl(hrefMatch ? decodeHtmlEntities(hrefMatch[1]) : '');
    const description = stripHtmlToText(
      matchTag(block, 'summary') || matchTag(block, 'content'),
      540
    );
    const pubDate = stripHtmlToText(
      matchTag(block, 'published') || matchTag(block, 'updated'),
      80
    );
    if (title && link) {
      results.push({ title, link, description, pubDate });
    }
  }

  return results;
}

export function normalizeUrlKey(raw: string): string {
  try {
    const u = new URL(raw);
    return `${u.hostname.replace(/^www\./, '').toLowerCase()}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return raw.toLowerCase().trim();
  }
}

export function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 72);
}

/** Generate a stable URL-safe ID from a source label + URL. */
export function stableArticleId(source: string, url: string): string {
  const slug = `${source}-${normalizeUrlKey(url)}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
  let hash = 0;
  for (let i = 0; i < url.length; i++) {
    hash = (hash * 31 + url.charCodeAt(i)) >>> 0;
  }
  return `${slug}-${hash.toString(36)}`;
}
