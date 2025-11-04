"use client";

import { useEffect, useMemo, useState } from 'react';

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

type DealsResponse = {
  deals: DealItem[];
  generatedAt: string;
  sources: string[];
};

export default function DealsList() {
  const [data, setData] = useState<DealsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const fetchDeals = async () => {
      try {
        const res = await fetch('/api/deals', { signal: controller.signal, cache: 'no-store' });
        const json = (await res.json()) as DealsResponse;
        setData(json);
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    fetchDeals();
    return () => controller.abort();
  }, []);

  const filtered = useMemo(() => {
    if (!data) return [] as DealItem[];
    if (!query.trim()) return data.deals;
    const q = query.toLowerCase();
    return data.deals.filter(d =>
      d.title.toLowerCase().includes(q) || (d.summary || '').toLowerCase().includes(q)
    );
  }, [data, query]);

  if (loading) return <div className="loading">Finding today\'s best discounts?</div>;
  if (!data) return <div className="error">Unable to load deals. Please refresh.</div>;

  return (
    <div className="deals-root">
      <div className="toolbar">
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search deals (e.g., SSD, TV, Nintendo)"
          className="search"
          aria-label="Search deals"
        />
        <div className="meta">
          <span>Sources: {data.sources.length}</span>
          <span>Updated: {new Date(data.generatedAt).toLocaleTimeString()}</span>
        </div>
      </div>
      <ul className="deals-grid">
        {filtered.map(d => (
          <li key={d.id} className="deal-card">
            <a href={d.link} target="_blank" rel="noopener noreferrer" className="deal-title">
              {d.title}
            </a>
            <div className="deal-meta">
              <span className="badge">{d.source}</span>
              {d.publishedAt ? (
                <span title={d.publishedAt}>{new Date(d.publishedAt).toLocaleString()}</span>
              ) : null}
            </div>
            <div className="deal-pricing">
              {typeof d.discountPercent === 'number' ? (
                <span className="discount">{Math.round(d.discountPercent)}% off</span>
              ) : null}
              {typeof d.priceNow === 'number' ? (
                <span className="price-now">${d.priceNow.toFixed(2)}</span>
              ) : null}
              {typeof d.priceWas === 'number' ? (
                <span className="price-was">${d.priceWas.toFixed(2)}</span>
              ) : null}
            </div>
            {d.summary ? <p className="deal-summary">{d.summary}</p> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
