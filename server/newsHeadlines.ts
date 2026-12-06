import type { Express } from 'express';

export type NewsSourceId = 'otv_odia' | 'otv_en' | 'sambad' | 'aajtak' | 'indianexpress';
export type NewsSourceGroup = 'odisha' | 'aajtak' | 'indianexpress';
export type NewsLanguage = 'or' | 'hi' | 'en';

export interface LiveHeadlineItem {
  id: string;
  title: string;
  link: string;
  sourceId: NewsSourceId;
  sourceGroup: NewsSourceGroup;
  sourceName: string;
  publishedAt: string; // ISO string
  lang: NewsLanguage;
}

export interface LiveHeadlinesPayload {
  fetchedAt: string;
  sourcesStatus: Record<NewsSourceGroup, 'live' | 'partial' | 'unavailable'>;
  headlines: LiveHeadlineItem[];
}

interface SourceFeedSpec {
  id: NewsSourceId;
  group: NewsSourceGroup;
  name: string;
  defaultLang: NewsLanguage;
  maxItems: number;
  urls: Array<{ url: string; format: 'rss' | 'rss2json' }>;
}

// Strictly allowlisted official news feeds (no user-supplied URLs)
const ALLOWLISTED_FEEDS: SourceFeedSpec[] = [
  {
    id: 'otv_odia',
    group: 'odisha',
    name: 'OTV (ଓଡ଼ିଆ)',
    defaultLang: 'or',
    maxItems: 3,
    urls: [
      { url: 'https://otvkhabar.in/feed', format: 'rss' },
    ],
  },
  {
    id: 'otv_en',
    group: 'odisha',
    name: 'OTV',
    defaultLang: 'en',
    maxItems: 3,
    urls: [
      { url: 'https://odishatv.in/feed', format: 'rss' },
      {
        url: 'https://news.google.com/rss/search?q=site:odishatv.in&hl=en-IN&gl=IN&ceid=IN:en',
        format: 'rss',
      },
    ],
  },
  {
    id: 'sambad',
    group: 'odisha',
    name: 'Sambad',
    defaultLang: 'en',
    maxItems: 4,
    urls: [
      {
        url: 'https://news.google.com/rss/search?q=site:sambad.in+OR+site:sambadenglish.com&hl=en-IN&gl=IN&ceid=IN:en',
        format: 'rss',
      },
      {
        url: 'https://news.google.com/rss/search?q=Sambad+Odisha&hl=en-IN&gl=IN&ceid=IN:en',
        format: 'rss',
      },
    ],
  },
  {
    id: 'aajtak',
    group: 'aajtak',
    name: 'Aaj Tak',
    defaultLang: 'hi',
    maxItems: 6,
    urls: [
      { url: 'https://www.aajtak.in/rssfeeds/?id=home', format: 'rss' },
      {
        url: 'https://news.google.com/rss/search?q=site:aajtak.in&hl=hi&gl=IN&ceid=IN:hi',
        format: 'rss',
      },
    ],
  },
  {
    id: 'indianexpress',
    group: 'indianexpress',
    name: 'The Indian Express',
    defaultLang: 'en',
    maxItems: 6,
    urls: [
      {
        url: 'https://api.rss2json.com/v1/api.json?rss_url=https%3A%2F%2Findianexpress.com%2Ffeed%2F',
        format: 'rss2json',
      },
      {
        url: 'https://news.google.com/rss/search?q=site:indianexpress.com+India&hl=en-IN&gl=IN&ceid=IN:en',
        format: 'rss',
      },
    ],
  },
];

const ODIA_REGEX = /[\u0B00-\u0B7F]/;
const HINDI_REGEX = /[\u0900-\u097F]/;

function detectHeadlineLang(text: string, fallback: NewsLanguage): NewsLanguage {
  if (ODIA_REGEX.test(text)) return 'or';
  if (HINDI_REGEX.test(text)) return 'hi';
  return fallback;
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanHeadlineTitle(raw: string): string {
  let cleaned = decodeHtmlEntities(raw);
  // Trim Google News trailing publisher suffix like " - Sambad English" or " - The Indian Express"
  cleaned = cleaned.replace(
    /\s[-–|]\s(?:Sambad English|Sambad|Odisha TV|OTV News|OTV|The Indian Express|Indian Express|Aaj Tak|AajTak)\s*$/i,
    ''
  );
  return cleaned.trim().slice(0, 220);
}

function sanitizeHttpUrl(raw: string): string | null {
  const trimmed = decodeHtmlEntities(raw).trim();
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

function normalizePubDate(raw?: string): string {
  if (!raw) return new Date().toISOString();
  const parsed = Date.parse(raw.trim());
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString();
  }
  return new Date().toISOString();
}

function extractXmlTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = block.match(re);
  return match ? match[1] : '';
}

function parseRssXml(xml: string, spec: SourceFeedSpec): LiveHeadlineItem[] {
  const items: LiveHeadlineItem[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  const seenTitles = new Set<string>();

  for (const block of itemMatches) {
    if (items.length >= spec.maxItems) break;
    const rawTitle = extractXmlTag(block, 'title');
    const rawLink = extractXmlTag(block, 'link') || extractXmlTag(block, 'guid');
    const rawPubDate =
      extractXmlTag(block, 'pubDate') ||
      extractXmlTag(block, 'dc:date') ||
      extractXmlTag(block, 'updated');

    const title = cleanHeadlineTitle(rawTitle);
    const link = sanitizeHttpUrl(rawLink);
    if (!title || title.length < 8 || !link) continue;

    const dedupeKey = title.toLowerCase();
    if (seenTitles.has(dedupeKey)) continue;
    seenTitles.add(dedupeKey);

    items.push({
      id: `${spec.id}-${items.length}-${Buffer.from(title.slice(0, 24)).toString('base64url').slice(0, 10)}`,
      title,
      link,
      sourceId: spec.id,
      sourceGroup: spec.group,
      sourceName: spec.name,
      publishedAt: normalizePubDate(rawPubDate),
      lang: detectHeadlineLang(title, spec.defaultLang),
    });
  }

  return items;
}

interface Rss2JsonResponse {
  status?: string;
  items?: Array<{
    title?: string;
    link?: string;
    pubDate?: string;
  }>;
}

function parseRss2Json(jsonText: string, spec: SourceFeedSpec): LiveHeadlineItem[] {
  let data: Rss2JsonResponse;
  try {
    data = JSON.parse(jsonText) as Rss2JsonResponse;
  } catch {
    return [];
  }
  if (data.status !== 'ok' || !Array.isArray(data.items)) return [];

  const items: LiveHeadlineItem[] = [];
  const seenTitles = new Set<string>();

  for (const entry of data.items) {
    if (items.length >= spec.maxItems) break;
    const title = cleanHeadlineTitle(entry.title || '');
    const link = sanitizeHttpUrl(entry.link || '');
    if (!title || title.length < 8 || !link) continue;

    const dedupeKey = title.toLowerCase();
    if (seenTitles.has(dedupeKey)) continue;
    seenTitles.add(dedupeKey);

    items.push({
      id: `${spec.id}-${items.length}-${Buffer.from(title.slice(0, 24)).toString('base64url').slice(0, 10)}`,
      title,
      link,
      sourceId: spec.id,
      sourceGroup: spec.group,
      sourceName: spec.name,
      publishedAt: normalizePubDate(entry.pubDate),
      lang: detectHeadlineLang(title, spec.defaultLang),
    });
  }

  return items;
}

const FETCH_TIMEOUT_MS = 7500;
const MAX_RESPONSE_BYTES = 1_500_000;

async function fetchTextWithTimeout(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'application/rss+xml, application/xml, application/json, text/xml, */*',
      },
    });
    if (!resp.ok) return null;
    const text = await resp.text();
    if (text.length > MAX_RESPONSE_BYTES) {
      return text.slice(0, MAX_RESPONSE_BYTES);
    }
    return text;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchSourceHeadlines(spec: SourceFeedSpec): Promise<LiveHeadlineItem[]> {
  for (const candidate of spec.urls) {
    const raw = await fetchTextWithTimeout(candidate.url);
    if (!raw) continue;
    const parsed =
      candidate.format === 'rss2json'
        ? parseRss2Json(raw, spec)
        : parseRssXml(raw, spec);
    if (parsed.length > 0) {
      return parsed;
    }
  }
  return [];
}

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MIN_MANUAL_REFRESH_INTERVAL_MS = 15 * 1000; // 15 seconds

let cachedPayload: LiveHeadlinesPayload | null = null;
let cachedAtMs = 0;
let inFlightFetch: Promise<LiveHeadlinesPayload> | null = null;

async function refreshAllHeadlines(): Promise<LiveHeadlinesPayload> {
  const results = await Promise.all(
    ALLOWLISTED_FEEDS.map(async (spec) => ({
      spec,
      items: await fetchSourceHeadlines(spec),
    }))
  );

  const combined: LiveHeadlineItem[] = [];
  const groupCounts: Record<NewsSourceGroup, number> = {
    odisha: 0,
    aajtak: 0,
    indianexpress: 0,
  };
  const groupSourcesOk: Record<NewsSourceGroup, number> = {
    odisha: 0,
    aajtak: 0,
    indianexpress: 0,
  };
  const groupSourcesTotal: Record<NewsSourceGroup, number> = {
    odisha: 0,
    aajtak: 0,
    indianexpress: 0,
  };

  for (const { spec, items } of results) {
    groupSourcesTotal[spec.group] += 1;
    if (items.length > 0) {
      groupSourcesOk[spec.group] += 1;
      groupCounts[spec.group] += items.length;
      combined.push(...items);
    }
  }

  // Sort newest first within the combined list while keeping source diversity
  combined.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

  const statusFor = (group: NewsSourceGroup): 'live' | 'partial' | 'unavailable' => {
    if (groupSourcesOk[group] === 0) return 'unavailable';
    if (groupSourcesOk[group] < groupSourcesTotal[group]) return 'partial';
    return 'live';
  };

  const payload: LiveHeadlinesPayload = {
    fetchedAt: new Date().toISOString(),
    sourcesStatus: {
      odisha: statusFor('odisha'),
      aajtak: statusFor('aajtak'),
      indianexpress: statusFor('indianexpress'),
    },
    headlines: combined,
  };

  // Only overwrite cache if we got at least some live headlines
  if (combined.length > 0 || !cachedPayload) {
    cachedPayload = payload;
    cachedAtMs = Date.now();
  }

  return cachedPayload;
}

export async function getLiveNewsHeadlines(forceRefresh = false): Promise<LiveHeadlinesPayload> {
  const now = Date.now();
  const age = now - cachedAtMs;

  if (cachedPayload) {
    if (!forceRefresh && age < CACHE_TTL_MS) {
      return cachedPayload;
    }
    if (forceRefresh && age < MIN_MANUAL_REFRESH_INTERVAL_MS) {
      return cachedPayload;
    }
  }

  if (!inFlightFetch) {
    inFlightFetch = refreshAllHeadlines().finally(() => {
      inFlightFetch = null;
    });
  }

  return inFlightFetch;
}

export function registerNewsHeadlineRoutes(app: Express): void {
  app.get('/api/routine/headlines', async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
      const payload = await getLiveNewsHeadlines(forceRefresh);
      res.setHeader('Cache-Control', 'no-store');
      res.json(payload);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to fetch live headlines right now.',
      });
    }
  });
}
