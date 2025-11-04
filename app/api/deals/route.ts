import { NextResponse } from 'next/server';
import Parser from 'rss-parser';

type InputItem = {
  title: string;
  link: string;
  pubDate?: string;
  contentSnippet?: string;
  content?: string;
};

type DealItem = {
  id: string;
  title: string;
  link: string;
  source: string;
  publishedAt?: string;
  priceNow?: number | null;
  priceWas?: number | null;
  discountPercent?: number | null;
  score: number;
  summary?: string;
};

const SOURCES: { name: string; url: string; weight: number }[] = [
  { name: 'Slickdeals Popular', url: 'https://slickdeals.net/newsearch.php?src=SearchBarV2&q=&pp=100&sort=rating&order=desc&rating=popular&forumid=9&rss=1', weight: 15 },
  { name: 'Slickdeals Frontpage', url: 'https://slickdeals.net/newsearch.php?pp=100&forumid=9&rating=popular&rss=1', weight: 12 },
  { name: 'HotUKDeals Hot', url: 'https://www.hotukdeals.com/rss?hot_only=1', weight: 12 },
  { name: 'r/deals', url: 'https://www.reddit.com/r/deals/.rss', weight: 6 },
  { name: 'r/buildapcsales', url: 'https://www.reddit.com/r/buildapcsales/.rss', weight: 7 },
  { name: 'r/GameDeals', url: 'https://www.reddit.com/r/GameDeals/.rss', weight: 6 },
  { name: 'Dealabs Hot', url: 'https://www.dealabs.com/rss/hot', weight: 10 },
  { name: 'TechBargains', url: 'https://www.techbargains.com/rss.xml', weight: 9 }
];

const parser = new Parser<InputItem, { link: string }>();

function parseMoney(value: string): number | null {
  const moneyMatch = value.match(/(?<!\w)[$??]\s?(\d{1,4}(?:[.,]\d{2})?)/);
  if (!moneyMatch) return null;
  const num = moneyMatch[1].replace(',', '.');
  const parsed = Number(num);
  return Number.isFinite(parsed) ? parsed : null;
}

function extractPricingAndDiscount(text: string): { now?: number | null; was?: number | null; percent?: number | null } {
  const lower = text.toLowerCase();
  const percentMatch = lower.match(/(\d{1,3})\s?%\s?(?:off|descuento|rabatt|r?duction)/);
  const wasNowMatch = lower.match(/was\s*([$??]\s?\d+[\d.,]*)[^\d%]{0,20}(?:now|for|at)\s*([$??]\s?\d+[\d.,]*)/);
  const saveMatch = lower.match(/save\s*([$??]\s?\d+[\d.,]*)/);

  let priceNow = parseMoney(text);
  let priceWas: number | null = null;
  let percent: number | null = null;

  if (wasNowMatch) {
    priceWas = parseMoney(wasNowMatch[0]);
    // try second value in was/now
    const secondMoney = wasNowMatch[0].match(/([$??]\s?\d+[\d.,]*)\D+([$??]\s?\d+[\d.,]*)/);
    if (secondMoney) {
      const pn = parseMoney(secondMoney[2]);
      if (pn) priceNow = pn;
    }
  }

  if (percentMatch) {
    const p = Number(percentMatch[1]);
    if (Number.isFinite(p)) percent = Math.min(95, p);
  }

  if (!percent && priceWas && priceNow && priceWas > priceNow) {
    percent = Math.round(((priceWas - priceNow) / priceWas) * 100);
  }

  if (!priceNow && saveMatch && priceWas) {
    const saveAmount = parseMoney(saveMatch[0]);
    if (saveAmount) {
      const pn = priceWas - saveAmount;
      if (pn > 0) priceNow = pn;
    }
  }

  return { now: priceNow ?? null, was: priceWas ?? null, percent: percent ?? null };
}

function scoreDeal(baseWeight: number, publishedAt?: string, title?: string, percent?: number | null): number {
  let score = baseWeight;
  const now = Date.now();
  if (publishedAt) {
    const ageHours = Math.max(0, (now - new Date(publishedAt).getTime()) / 36e5);
    score += Math.max(0, 48 - ageHours) * 0.8; // fresher is better
  }
  if (typeof percent === 'number') score += Math.min(60, percent);

  const t = (title || '').toLowerCase();
  const trends = ['ssd', 'nvme', 'tv', '4k', 'laptop', 'gpu', 'switch', 'nintendo', 'playstation', 'xbox', 'iphone', 'ipad', 'airpods', 'lego', 'coffee', 'monitor'];
  for (const kw of trends) {
    if (t.includes(kw)) {
      score += 6;
      break;
    }
  }
  if (/\bfront\s?page\b/.test(t)) score += 8;
  if (/\bclearance|doorbuster|bogo\b/.test(t)) score += 5;
  return score;
}

function normalizeId(source: string, link: string, title: string): string {
  return [source.toLowerCase(), link.replace(/[?#].*$/, ''), title.toLowerCase().replace(/\s+/g, ' ').slice(0, 120)].join('|');
}

async function fetchFeed(name: string, url: string) {
  try {
    const feed = await parser.parseURL(url);
    return { name, items: feed.items as InputItem[] };
  } catch (e) {
    return { name, items: [] as InputItem[] };
  }
}

export async function GET() {
  const results = await Promise.all(
    SOURCES.map(s => fetchFeed(s.name, s.url))
  );

  const deals: DealItem[] = [];
  for (const res of results) {
    const weight = SOURCES.find(s => s.name === res.name)?.weight ?? 5;
    for (const it of res.items) {
      const title = it.title || '';
      const link = it.link || '#';
      const publishedAt = it.pubDate;
      const summary = it.contentSnippet || it.content || '';
      const pricing = extractPricingAndDiscount(`${title} ${summary}`);
      const score = scoreDeal(weight, publishedAt, title, pricing.percent ?? null);
      deals.push({
        id: normalizeId(res.name, link, title),
        title,
        link,
        source: res.name,
        publishedAt,
        priceNow: typeof pricing.now === 'number' ? Number(pricing.now.toFixed(2)) : null,
        priceWas: typeof pricing.was === 'number' ? Number(pricing.was.toFixed(2)) : null,
        discountPercent: pricing.percent,
        score,
        summary
      });
    }
  }

  // dedupe by id and keep highest score
  const map = new Map<string, DealItem>();
  for (const d of deals) {
    const prev = map.get(d.id);
    if (!prev || d.score > prev.score) map.set(d.id, d);
  }

  const unique = Array.from(map.values())
    .filter(d => d.title && d.link && d.link.startsWith('http'))
    .sort((a, b) => b.score - a.score)
    .slice(0, 150);

  return new NextResponse(
    JSON.stringify({
      deals: unique,
      generatedAt: new Date().toISOString(),
      sources: SOURCES.map(s => s.name)
    }),
    {
      headers: {
        'content-type': 'application/json',
        'cache-control': 's-maxage=300, stale-while-revalidate=60'
      }
    }
  );
}
