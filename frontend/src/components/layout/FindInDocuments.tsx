import React, { useState } from 'react';
import { Search, FileText, Loader2 } from 'lucide-react';
import { SourceEvidence } from '../../types';
import { highlightParts, queryTerms } from '../../lib/chatTools';

interface SearchHit {
  score: number;
  matched_terms: string[];
  exact_phrase: boolean;
  snippet: string;
  source: SourceEvidence;
}

interface FindInDocumentsProps {
  hasDocuments: boolean;
  onSource: (source: SourceEvidence) => void;
}

/** Literal keyword search across every indexed passage — no model call, so it is instant and exact. */
export const FindInDocuments: React.FC<FindInDocumentsProps> = ({ hasDocuments, onSource }) => {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState('');

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&limit=30`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Search failed. Please retry.');
      setHits(data.results);
      setSearched(q);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
      setHits(null);
    } finally {
      setBusy(false);
    }
  };

  const terms = queryTerms(searched).concat(searched.toLowerCase().match(/\d+/g) ?? []);

  return (
    <main className="min-w-0 flex-1 overflow-y-auto bg-[#F8FAFC] p-5 lg:p-8">
      <div className="max-w-3xl mx-auto space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Find in documents</h2>
          <p className="text-xs text-slate-500 mt-1">
            Exact keyword search across every uploaded passage. Use it to locate a clause, a number or a term before
            asking a question. Passages containing the whole phrase come first.
          </p>
        </div>
        <form onSubmit={run} className="flex gap-2" role="search">
          <div className="flex-1 flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
            <Search className="w-4 h-4 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={200}
              disabled={!hasDocuments}
              placeholder={hasDocuments ? 'e.g. probation, 25 days, carry forward' : 'Upload documents first'}
              aria-label="Search text"
              className="flex-1 py-2.5 text-sm outline-none bg-transparent"
            />
          </div>
          <button
            disabled={busy || !query.trim() || !hasDocuments}
            className="px-4 rounded-xl bg-brand-600 text-white text-sm font-semibold disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
          </button>
        </form>
        {error && <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</p>}
        {hits && (
          <p className="text-xs text-slate-500">
            {hits.length ? `${hits.length} passage${hits.length === 1 ? '' : 's'} for “${searched}”` : `No passage contains “${searched}”.`}
          </p>
        )}
        <ul className="space-y-2.5">
          {hits?.map((hit) => (
            <li key={hit.source.chunk_id}>
              <button
                onClick={() => onSource(hit.source)}
                className="w-full text-left bg-white border border-slate-200 rounded-xl p-3.5 shadow-subtle hover:border-brand-300 hover:shadow-card transition-all"
              >
                <div className="flex items-center gap-2 text-xs mb-1.5 min-w-0">
                  <FileText className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                  <span className="font-semibold text-slate-800 truncate">{hit.source.filename}</span>
                  <span className="text-slate-500 shrink-0">p. {hit.source.page}</span>
                  {hit.source.section && <span className="text-slate-400 truncate">· {hit.source.section}</span>}
                  <span className="flex-1" />
                  {hit.exact_phrase && (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5 shrink-0">
                      exact phrase
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {highlightParts(hit.snippet, terms).map((p, i) =>
                    p.hit ? <mark key={i} className="bg-amber-100 rounded-sm px-0.5">{p.text}</mark> : <React.Fragment key={i}>{p.text}</React.Fragment>,
                  )}
                </p>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
};
