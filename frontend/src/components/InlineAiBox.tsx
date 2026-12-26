import React from 'react';
import { ExternalLink, Sparkles, X } from 'lucide-react';
import { ExplainRangeResponse } from '../api';

interface Props {
  result: ExplainRangeResponse | null;
  loading: boolean;
  error?: string | null;
  onClose: () => void;
}

export const InlineAiBox: React.FC<Props> = ({ result, loading, error, onClose }) => {
  if (!loading && !result && !error) return null;

  return (
    <div className="rounded-[10px] border border-accent/30 bg-bg/90 p-3.5 space-y-2.5 text-[12px]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-mono text-[11px]">
          <Sparkles className="h-3.5 w-3.5 text-accent" />
          <span className="text-ink2">
            {loading
              ? 'Analyzing selected window...'
              : result?.source === 'gemini'
                ? `Gemini (${result.model}) · ${result.range.start} → ${result.range.end}`
                : `Verified CSV fallback · ${result?.range.start ?? ''} → ${result?.range.end ?? ''}`}
          </span>
        </div>
        <button
          onClick={onClose}
          aria-label="Close AI explanation"
          className="text-ink3 hover:text-ink p-0.5 rounded hover:bg-raised"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {loading && (
        <div className="h-10 rounded-[6px] bg-card animate-pulse" />
      )}

      {error && (
        <p className="text-neg">{error}</p>
      )}

      {!loading && result && (
        <>
          <p className="text-[13px] text-ink leading-relaxed">{result.answer}</p>

          {result.metrics.length > 0 && (
            <div className="flex flex-wrap gap-2 font-mono text-[11px] tabular">
              {result.metrics.map((m) => (
                <span key={m.label} className="px-2 py-1 rounded-[5px] bg-panel border hairline text-ink2">
                  <span className="text-ink3">{m.label}: </span>{m.value}
                </span>
              ))}
            </div>
          )}

          {result.citations.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {result.citations.slice(0, 5).map((c) => (
                <a
                  key={c.url}
                  href={c.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline"
                >
                  {c.title}
                  <ExternalLink className="h-3 w-3" />
                </a>
              ))}
            </div>
          )}

          {result.note && (
            <p className="text-[11px] text-ink3 border-t hairline pt-2">{result.note}</p>
          )}
        </>
      )}
    </div>
  );
};
