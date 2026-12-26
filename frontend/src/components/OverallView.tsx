import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Minus, Plus, Sparkles } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  api,
  CorrelationsResponse,
  CrudeBasis,
  ExplainRangeResponse,
  Frequency,
  NormalizedSeriesResponse,
  QaSummaryResponse,
  ReturnType,
  RollingEvent,
  RollingResponse,
  SeriesMode,
  SummaryResponse,
} from '../api';
import { InlineAiBox } from './InlineAiBox';

const SERIES_COLORS: Record<string, string> = {
  brent_usd: '#2ea89c',
  usd_inr: '#e5534b',
  brent_inr: '#6ea8fe',
  nifty_50: '#e5a84b',
  nifty_500: '#b392f0',
};

const MODES: { value: SeriesMode; label: string }[] = [
  { value: 'minmax', label: '0–100' },
  { value: 'zscore', label: 'Z-score' },
  { value: 'index', label: 'Base 100' },
];

interface Props {
  summary: SummaryResponse | null;
  rolling: RollingResponse | null;
  qaSummary: QaSummaryResponse | null;
  crudeBasis: CrudeBasis;
  onCrudeBasisChange: (b: CrudeBasis) => void;
  rollingWindow: 60 | 180;
  onRollingWindowChange: (w: 60 | 180) => void;
  returnType: ReturnType;
  corr: CorrelationsResponse | null;
  series: NormalizedSeriesResponse | null;
  seriesLoading: boolean;
  seriesMode: SeriesMode;
  onSeriesModeChange: (m: SeriesMode) => void;
  start: string;
  end: string;
  freq: Frequency;
  onFreqChange: (fq: Frequency) => void;
}

function heatBg(val: number | null): { bg: string; fg: string } {
  if (val === null) return { bg: '#1a1a1e', fg: '#71717a' };
  const c = Math.max(-1, Math.min(1, val));
  if (c >= 0) {
    const t = Math.pow(c, 0.8);
    const r = Math.round(24 + (46 - 24) * t);
    const g = Math.round(24 + (168 - 24) * t);
    const b = Math.round(27 + (156 - 27) * t);
    return { bg: `rgb(${r},${g},${b})`, fg: t > 0.62 ? '#0a0a0b' : '#ececef' };
  }
  const t = Math.pow(Math.abs(c), 0.8);
  const r = Math.round(24 + (229 - 24) * t);
  const g = Math.round(24 + (83 - 24) * t);
  const b = Math.round(27 + (75 - 27) * t);
  return { bg: `rgb(${r},${g},${b})`, fg: t > 0.62 ? '#0a0a0b' : '#ececef' };
}

function fmtRaw(v: number, unit: string): string {
  if (unit === '$/bbl') return `$${v.toFixed(2)}`;
  if (unit === '₹/$') return `₹${v.toFixed(2)}`;
  if (unit === '₹/bbl') return `₹${v.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  return v.toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

function fmtR(v: number | null | undefined, d = 2): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return `${v >= 0 ? '+' : ''}${v.toFixed(d)}`;
}

function snapDate(points: { date: string }[], target: string): string | null {
  if (!points.length) return null;
  const match = points.find((p) => p.date >= target);
  return match ? match.date : points[points.length - 1].date;
}

export const OverallView: React.FC<Props> = ({
  summary,
  rolling,
  qaSummary,
  crudeBasis,
  onCrudeBasisChange,
  rollingWindow,
  onRollingWindowChange,
  returnType,
  corr,
  series,
  seriesLoading,
  seriesMode,
  onSeriesModeChange,
  start,
  end,
  freq,
  onFreqChange,
}) => {
  const [showLevels, setShowLevels] = useState(false);
  const [activeKeys, setActiveKeys] = useState<string[]>([
    'brent_usd',
    'usd_inr',
    'brent_inr',
    'nifty_50',
    'nifty_500',
  ]);
  const [selectedEvent, setSelectedEvent] = useState<RollingEvent | null>(null);
  const [showQa, setShowQa] = useState(false);

  // Drag-to-select on normalized line graph
  const [dragStart, setDragStart] = useState<string | null>(null);
  const [dragEnd, setDragEnd] = useState<string | null>(null);
  const [selRange, setSelRange] = useState<{ start: string; end: string } | null>(null);

  // Inline AI boxes
  const [lineQuestion, setLineQuestion] = useState('');
  const [lineAi, setLineAi] = useState<{ res: ExplainRangeResponse | null; loading: boolean; error: string | null }>({
    res: null, loading: false, error: null,
  });
  const [heatAi, setHeatAi] = useState<{ res: ExplainRangeResponse | null; loading: boolean; error: string | null }>({
    res: null, loading: false, error: null,
  });
  const [rollAi, setRollAi] = useState<{ res: ExplainRangeResponse | null; loading: boolean; error: string | null }>({
    res: null, loading: false, error: null,
  });

  const matrix = showLevels ? corr?.level_matrix : corr?.matrix;
  const keys = corr?.keys ?? [];
  const allSeriesKeys = series?.keys ?? [];

  const toggleKey = (k: string) => {
    setActiveKeys((prev) => {
      if (prev.includes(k)) {
        return prev.length > 1 ? prev.filter((x) => x !== k) : prev;
      }
      return [...prev, k];
    });
  };

  const chartData = useMemo(() => {
    if (!series?.points) return [];
    return series.points.map((pt) => {
      const row: Record<string, string | number> = { date: pt.date };
      for (const k of series.keys) {
        row[k] = pt.values[k];
        row[`__raw_${k}`] = pt.raw[k];
      }
      return row;
    });
  }, [series]);

  const snappedEvents = useMemo(() => {
    if (!rolling?.events?.length || !rolling?.points?.length) return [];
    return rolling.events.map((ev) => ({
      ...ev,
      x: snapDate(rolling.points, ev.date),
    }));
  }, [rolling]);

  const activeX1 = dragStart && dragEnd ? (dragStart <= dragEnd ? dragStart : dragEnd) : selRange?.start;
  const activeX2 = dragStart && dragEnd ? (dragStart <= dragEnd ? dragEnd : dragStart) : selRange?.end;

  const handleMouseUp = () => {
    if (dragStart && dragEnd && dragStart !== dragEnd) {
      const [s, e] = dragStart <= dragEnd ? [dragStart, dragEnd] : [dragEnd, dragStart];
      setSelRange({ start: s, end: e });
      setLineAi({ res: null, loading: false, error: null });
    }
    setDragStart(null);
    setDragEnd(null);
  };

  const askLineAi = async (customStart?: string, customEnd?: string) => {
    const s = customStart ?? selRange?.start ?? start;
    const e = customEnd ?? selRange?.end ?? end;
    const selectedLabels = activeKeys.map((k) => series?.labels[k] ?? k).join(', ');
    setLineAi({ res: null, loading: true, error: null });
    try {
      const res = await api.explainRange({
        start: s,
        end: e,
        question:
          lineQuestion.trim() ||
          `Explain the key moves and fluctuations across ${selectedLabels} during ${s} to ${e}.`,
      });
      setLineAi({ res, loading: false, error: null });
    } catch (err) {
      setLineAi({ res: null, loading: false, error: err instanceof Error ? err.message : 'Request failed' });
    }
  };

  const askHeatAi = async () => {
    setHeatAi({ res: null, loading: true, error: null });
    try {
      const res = await api.explainRange({
        start,
        end,
        question: `Summarize the ${showLevels ? 'price-level' : `${freq} ${returnType}-return`} correlation heatmap between Brent (USD), Brent (INR), USD/INR, Nifty 50, and Nifty 500 during ${start} to ${end}. Highlight the strongest positive and negative links.`,
      });
      setHeatAi({ res, loading: false, error: null });
    } catch (err) {
      setHeatAi({ res: null, loading: false, error: err instanceof Error ? err.message : 'Request failed' });
    }
  };

  const askRollAi = async () => {
    const s = selectedEvent ? selectedEvent.window_start : start;
    const e = selectedEvent ? selectedEvent.window_end : end;
    setRollAi({ res: null, loading: true, error: null });
    try {
      const res = await api.explainRange({
        start: s,
        end: e,
        driver: crudeBasis === 'inr' ? 'brent_inr' : 'brent_usd',
        target: 'nifty_50',
        question: selectedEvent
          ? `Explain why ${selectedEvent.title} (${selectedEvent.raw_date}) shifted the ${rollingWindow}-day rolling correlation to ${selectedEvent.rolling_corr_at_event}.`
          : `Explain the biggest shifts and regime breaks in the ${rollingWindow}-day rolling correlation between Brent (${crudeBasis.toUpperCase()}), USD/INR, and Nifty 50 from ${start} to ${end}.`,
      });
      setRollAi({ res, loading: false, error: null });
    } catch (err) {
      setRollAi({ res: null, loading: false, error: err instanceof Error ? err.message : 'Request failed' });
    }
  };

  const yDomain: [number | 'auto', number | 'auto'] = seriesMode === 'minmax' ? [-4, 104] : ['auto', 'auto'];
  const refY = seriesMode === 'minmax' ? 50 : seriesMode === 'zscore' ? 0 : 100;

  return (
    <div className="space-y-6 fade-in">
      {/* 1. Headline Insight Banner */}
      <section className="surface-card p-5 space-y-3 border-accent/25">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5 max-w-4xl">
            <div className="text-[11px] font-mono text-accent tracking-wide">
              HEADLINE INSIGHT · {summary?.date_range.trading_days ? `${summary.date_range.trading_days.toLocaleString()} trading days` : `${start} → ${end}`}
            </div>
            <h1 className="text-[17px] sm:text-[19px] font-medium text-ink leading-snug">
              {summary?.headline ?? 'Loading headline insight from aligned daily dataset...'}
            </h1>
          </div>
          <div className="flex rounded-[8px] border hairline bg-bg p-0.5 text-[12px] shrink-0">
            <button
              onClick={() => onCrudeBasisChange('inr')}
              className={`px-2.5 h-7 rounded-[6px] transition-colors ${
                crudeBasis === 'inr' ? 'bg-raised text-ink font-medium' : 'text-ink3 hover:text-ink2'
              }`}
            >
              ₹ Crude
            </button>
            <button
              onClick={() => onCrudeBasisChange('usd')}
              className={`px-2.5 h-7 rounded-[6px] transition-colors ${
                crudeBasis === 'usd' ? 'bg-raised text-ink font-medium' : 'text-ink3 hover:text-ink2'
              }`}
            >
              $ Crude
            </button>
          </div>
        </div>
      </section>

      {/* 2. Key Metrics: Latest Level & YTD %, 60d vs 10Y Avg, Betas */}
      {summary && !summary.error && (
        <section className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {summary.cards.map((c) => {
              const up = c.ytd_pct >= 0;
              return (
                <div key={c.key} className="surface-card p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-ink2">{c.label}</span>
                    <span className="font-mono text-[10px] text-ink3">{c.unit}</span>
                  </div>
                  <div className="font-mono text-[22px] font-medium text-ink leading-none tabular">
                    {fmtRaw(c.level, c.unit)}
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono tabular pt-0.5">
                    <span className={up ? 'text-pos' : 'text-neg'}>
                      YTD {up ? '+' : ''}{c.ytd_pct.toFixed(1)}%
                    </span>
                    <span className="text-ink3">
                      1Y {c.chg_1y_pct >= 0 ? '+' : ''}{c.chg_1y_pct.toFixed(1)}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {/* Current 60-day vs Sample Average Correlations */}
            <div className="surface-card p-4">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-[13px] font-medium text-ink">Current 60-day vs sample average (r)</h2>
                <span className="text-[11px] font-mono text-ink3">as of {summary.date_range.end}</span>
              </div>
              <table className="w-full text-[12px] font-mono tabular">
                <thead>
                  <tr className="text-ink3 border-b hairline text-right">
                    <th className="text-left font-sans font-normal pb-1.5">Pair</th>
                    <th className="font-sans font-normal pb-1.5">60d now</th>
                    <th className="font-sans font-normal pb-1.5">Daily avg</th>
                    <th className="font-sans font-normal pb-1.5">Weekly avg</th>
                  </tr>
                </thead>
                <tbody className="divide-y hairline">
                  {summary.corr_comparisons.map((row) => (
                    <tr key={row.pair}>
                      <td className="py-1.5 text-left font-sans text-ink2">{row.label}</td>
                      <td className={`py-1.5 text-right font-medium ${(row.current_60d ?? 0) < 0 ? 'text-neg' : 'text-accent'}`}>
                        {fmtR(row.current_60d, 3)}
                      </td>
                      <td className="py-1.5 text-right text-ink2">{fmtR(row.sample_avg, 3)}</td>
                      <td className="py-1.5 text-right text-ink3">{fmtR(row.weekly_avg, 3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Nifty Betas to Crude & USD/INR */}
            <div className="surface-card p-4">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-[13px] font-medium text-ink">Nifty sensitivity (OLS β)</h2>
                <span className="text-[11px] font-mono text-ink3">Brent ({crudeBasis.toUpperCase()}) &amp; USD/INR</span>
              </div>
              <table className="w-full text-[12px] font-mono tabular">
                <thead>
                  <tr className="text-ink3 border-b hairline text-right">
                    <th className="text-left font-sans font-normal pb-1.5">Exposure</th>
                    <th className="font-sans font-normal pb-1.5">Daily β</th>
                    <th className="font-sans font-normal pb-1.5">Weekly β</th>
                    <th className="font-sans font-normal pb-1.5">Wk R²</th>
                  </tr>
                </thead>
                <tbody className="divide-y hairline">
                  {[
                    { key: 'nifty_50_to_crude', label: `Nifty 50 → Brent (${crudeBasis.toUpperCase()})` },
                    { key: 'nifty_500_to_crude', label: `Nifty 500 → Brent (${crudeBasis.toUpperCase()})` },
                    { key: 'nifty_50_to_usdinr', label: 'Nifty 50 → USD/INR' },
                    { key: 'nifty_500_to_usdinr', label: 'Nifty 500 → USD/INR' },
                  ].map((item) => {
                    const d = summary.betas.daily[item.key];
                    const w = summary.betas.weekly[item.key];
                    return (
                      <tr key={item.key}>
                        <td className="py-1.5 text-left font-sans text-ink2">{item.label}</td>
                        <td className={`py-1.5 text-right ${(d?.beta ?? 0) < 0 ? 'text-neg' : 'text-accent'}`}>
                          {fmtR(d?.beta, 3)}
                        </td>
                        <td className={`py-1.5 text-right font-medium ${(w?.beta ?? 0) < 0 ? 'text-neg' : 'text-accent'}`}>
                          {fmtR(w?.beta, 3)}
                        </td>
                        <td className="py-1.5 text-right text-ink3">
                          {w?.r2 !== null && w?.r2 !== undefined ? `${(w.r2 * 100).toFixed(1)}%` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* 3. Rolling Correlation Chart over 10 Years with Major Events */}
      <section className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-medium text-ink">
              Rolling {rollingWindow}-day correlation &amp; major events
            </h2>
            <p className="text-[12px] text-ink3 mt-0.5 font-mono">
              {rolling?.crude_label ?? `Brent (${crudeBasis.toUpperCase()})`} &amp; USD/INR vs Nifty ({returnType === 'pct' ? 'simple %' : 'log'} returns)
              {rolling?.stats.min !== null && rolling?.stats.min !== undefined
                ? ` · range ${fmtR(rolling.stats.min, 2)} (${rolling.stats.min_date}) to ${fmtR(rolling.stats.max, 2)} (${rolling.stats.max_date})`
                : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <div className="flex rounded-[8px] border hairline bg-bg p-0.5 font-mono">
              {([60, 180] as const).map((w) => (
                <button
                  key={w}
                  onClick={() => onRollingWindowChange(w)}
                  className={`px-2.5 h-7 rounded-[6px] transition-colors ${
                    rollingWindow === w ? 'bg-raised text-ink font-medium' : 'text-ink3 hover:text-ink2'
                  }`}
                >
                  {w}d
                </button>
              ))}
            </div>
            <button
              onClick={askRollAi}
              disabled={rollAi.loading}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] border hairline bg-bg text-ink2 hover:text-ink hover:border-accent/50 transition-colors disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              {rollAi.loading ? 'Asking...' : selectedEvent ? 'Explain event' : 'Ask AI'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-ink2">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-accent" />
            {rolling?.crude_label ?? 'Brent'} vs Nifty 50
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#b392f0]" />
            {rolling?.crude_label ?? 'Brent'} vs Nifty 500
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-neg" />
            USD/INR vs Nifty 50
          </span>
          <span className="text-ink3 ml-auto hidden sm:inline">
            Dashed verticals = sourced macro events
          </span>
        </div>

        <div className="h-[290px] w-full">
          {!rolling || rolling.points.length === 0 ? (
            <div className="h-full rounded-[8px] bg-bg/60 flex items-center justify-center text-[12px] text-ink3">
              Select a wider date range to display {rollingWindow}-day rolling correlations.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rolling.points} margin={{ top: 10, right: 14, bottom: 4, left: -12 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11, fill: '#71717a', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                  minTickGap={65}
                  tickFormatter={(d: string) => d.slice(0, 7)}
                />
                <YAxis
                  domain={[-0.9, 0.9]}
                  tick={{ fontSize: 11, fill: '#71717a', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                />
                <ReferenceLine y={0} stroke="rgba(255,255,255,0.28)" />
                {snappedEvents.map((ev) =>
                  ev.x ? (
                    <ReferenceLine
                      key={`${ev.raw_date}-${ev.title}`}
                      x={ev.x}
                      stroke={selectedEvent?.raw_date === ev.raw_date ? '#e5a84b' : 'rgba(229,168,75,0.32)'}
                      strokeDasharray="2 3"
                      strokeWidth={selectedEvent?.raw_date === ev.raw_date ? 1.8 : 1}
                    />
                  ) : null,
                )}
                <Tooltip
                  content={({ active, label, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload as RollingResponse['points'][number];
                    return (
                      <div className="rounded-[8px] border border-white/15 bg-[#161619] px-3 py-2.5 text-[12px] font-mono shadow-xl space-y-1 min-w-[215px]">
                        <div className="text-ink font-medium border-b hairline pb-1">{label}</div>
                        <div className="flex justify-between gap-4 tabular">
                          <span className="text-ink2 font-sans">{rolling.crude_label} vs N50</span>
                          <span className={(row.crude_nifty50 ?? 0) < 0 ? 'text-neg' : 'text-accent'}>
                            {fmtR(row.crude_nifty50, 3)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-4 tabular">
                          <span className="text-ink2 font-sans">{rolling.crude_label} vs N500</span>
                          <span className="text-[#b392f0]">{fmtR(row.crude_nifty500, 3)}</span>
                        </div>
                        <div className="flex justify-between gap-4 tabular">
                          <span className="text-ink2 font-sans">USD/INR vs N50</span>
                          <span className={(row.usdinr_nifty50 ?? 0) < 0 ? 'text-neg' : 'text-accent'}>
                            {fmtR(row.usdinr_nifty50, 3)}
                          </span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Line type="monotone" dataKey="crude_nifty50" stroke="#2ea89c" strokeWidth={1.7} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="crude_nifty500" stroke="#b392f0" strokeWidth={1.2} strokeOpacity={0.75} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="usdinr_nifty50" stroke="#e5534b" strokeWidth={1.5} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Clickable Macro Event Pills */}
        {rolling?.events && rolling.events.length > 0 && (
          <div className="space-y-2 pt-1 border-t hairline">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-mono text-ink3 mr-1">Events:</span>
              {rolling.events.map((ev) => {
                const active = selectedEvent?.raw_date === ev.raw_date;
                return (
                  <button
                    key={`${ev.raw_date}-${ev.title}`}
                    onClick={() => {
                      setSelectedEvent(active ? null : ev);
                      setRollAi({ res: null, loading: false, error: null });
                    }}
                    className={`h-6 px-2 rounded-[6px] border text-[11px] font-mono transition-colors ${
                      active
                        ? 'bg-raised border-warn/60 text-ink'
                        : 'bg-bg hairline text-ink3 hover:text-ink2 hover:bg-raised/60'
                    }`}
                    title={ev.title}
                  >
                    {ev.raw_date} · {ev.title.length > 24 ? `${ev.title.slice(0, 24)}…` : ev.title}
                  </button>
                );
              })}
            </div>

            {selectedEvent && (
              <div className="rounded-[8px] border border-warn/30 bg-bg/90 p-3 space-y-2 text-[12px]">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-warn mr-2">{selectedEvent.raw_date}</span>
                    <span className="font-medium text-ink">{selectedEvent.title}</span>
                  </div>
                  <span className="font-mono text-[11px] text-ink3">Impact {selectedEvent.rating}/10</span>
                </div>
                <p className="text-ink2 leading-relaxed">{selectedEvent.summary}</p>
                <div className="flex flex-wrap gap-2 font-mono text-[11px] tabular">
                  <span className="px-2 py-0.5 rounded bg-panel border hairline text-ink2">
                    Brent: {selectedEvent.brent_usd_chg_pct >= 0 ? '+' : ''}{selectedEvent.brent_usd_chg_pct}%
                  </span>
                  <span className="px-2 py-0.5 rounded bg-panel border hairline text-ink2">
                    USD/INR: {selectedEvent.usdinr_chg_pct >= 0 ? '+' : ''}{selectedEvent.usdinr_chg_pct}%
                  </span>
                  <span className="px-2 py-0.5 rounded bg-panel border hairline text-ink2">
                    Nifty 50: {selectedEvent.nifty50_chg_pct >= 0 ? '+' : ''}{selectedEvent.nifty50_chg_pct}%
                  </span>
                  <span className="px-2 py-0.5 rounded bg-panel border hairline text-ink2">
                    {rollingWindow}d r: {fmtR(selectedEvent.rolling_corr_at_event, 3)}
                  </span>
                </div>
                {selectedEvent.source_urls.length > 0 && (
                  <div className="flex flex-wrap gap-3 pt-0.5">
                    {selectedEvent.source_urls.map((u) => (
                      <a
                        key={u}
                        href={u}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline"
                      >
                        {u.includes('://') ? u.split('/')[2] : u}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <InlineAiBox
          result={rollAi.res}
          loading={rollAi.loading}
          error={rollAi.error}
          onClose={() => setRollAi({ res: null, loading: false, error: null })}
        />
      </section>

      {/* 4. Correlation Heatmap */}
      <div className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-medium text-ink">Correlation heatmap</h2>
            <p className="text-[12px] text-ink3 mt-0.5 font-mono">
              {showLevels
                ? 'Raw price levels (spurious trend warning)'
                : `${corr?.return_type === 'pct' ? 'Simple %' : 'Log'} returns · ${freq} · n = ${corr?.n_obs ?? '—'}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
            <div className="flex rounded-[8px] border hairline bg-bg p-0.5">
              {(['daily', 'weekly', 'monthly', 'annual'] as Frequency[]).map((fq) => (
                <button
                  key={fq}
                  onClick={() => {
                    setShowLevels(false);
                    onFreqChange(fq);
                  }}
                  className={`px-2.5 h-7 rounded-[6px] capitalize transition-colors ${
                    !showLevels && freq === fq ? 'bg-raised text-ink font-medium' : 'text-ink3 hover:text-ink2'
                  }`}
                >
                  {fq}
                </button>
              ))}
            </div>
            <button
              onClick={() => setShowLevels((v) => !v)}
              className={`px-2.5 h-8 rounded-[8px] border hairline transition-colors ${
                showLevels ? 'bg-neg/20 text-neg border-neg/40 font-medium' : 'bg-bg text-ink3 hover:text-ink2'
              }`}
            >
              Levels
            </button>
            <button
              onClick={askHeatAi}
              disabled={heatAi.loading}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] border hairline bg-bg text-ink2 hover:text-ink hover:border-accent/50 transition-colors disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              {heatAi.loading ? 'Asking...' : 'Ask AI'}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-1.5 text-[13px]">
            <thead>
              <tr>
                <th className="w-28" />
                {keys.map((k) => (
                  <th key={k} className="font-normal text-ink3 pb-1 text-center whitespace-nowrap">
                    {corr?.labels[k]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {keys.map((rk) => (
                <tr key={rk}>
                  <td className="text-ink2 pr-2 text-right whitespace-nowrap text-[12px]">
                    {corr?.labels[rk]}
                  </td>
                  {keys.map((ck) => {
                    const val = matrix?.[rk]?.[ck] ?? null;
                    const p = corr?.p_values?.[rk]?.[ck];
                    const { bg, fg } = heatBg(val);
                    return (
                      <td
                        key={ck}
                        title={showLevels ? `Level r = ${val?.toFixed(3)}` : `r = ${val?.toFixed(3)}, p = ${p?.toFixed(5)}`}
                        style={{ backgroundColor: bg, color: fg }}
                        className="h-12 min-w-[78px] rounded-[6px] text-center font-mono font-medium tabular"
                      >
                        {val !== null ? (rk === ck ? '1.00' : `${val >= 0 ? '+' : ''}${val.toFixed(2)}`) : '—'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <InlineAiBox
          result={heatAi.res}
          loading={heatAi.loading}
          error={heatAi.error}
          onClose={() => setHeatAi({ res: null, loading: false, error: null })}
        />
      </div>

      {/* 5. Normalized Multi-Series Line Graph with Add/Subtract Series */}
      <div className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-medium text-ink">Normalized market comparison</h2>
            <p className="text-[12px] text-ink3 mt-0.5 font-mono">
              {seriesMode === 'minmax'
                ? 'Backend min–max normalized (0–100) so every fluctuation is visible · hover for raw values'
                : seriesMode === 'zscore'
                  ? 'Backend standardized (Z-score, SD from mean) · hover for raw values'
                  : 'Backend rebased to 100 at start date · hover for raw values'}
              {series?.n_days ? ` · ${series.n_days} days` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <div className="flex rounded-[8px] border hairline bg-bg p-0.5">
              {MODES.map((m) => (
                <button
                  key={m.value}
                  onClick={() => onSeriesModeChange(m.value)}
                  className={`px-2.5 h-7 rounded-[6px] font-mono transition-colors ${
                    seriesMode === m.value ? 'bg-raised text-ink font-medium' : 'text-ink3 hover:text-ink2'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => askLineAi()}
              disabled={lineAi.loading}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] border hairline bg-bg text-ink2 hover:text-ink hover:border-accent/50 transition-colors disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              {lineAi.loading ? 'Asking...' : 'Ask AI'}
            </button>
          </div>
        </div>

        {/* Add / Subtract series chips */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono text-ink3 mr-1">Add / remove:</span>
          {allSeriesKeys.map((k) => {
            const on = activeKeys.includes(k);
            const color = SERIES_COLORS[k] ?? '#2ea89c';
            return (
              <button
                key={k}
                onClick={() => toggleKey(k)}
                className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[7px] border text-[12px] transition-colors ${
                  on
                    ? 'bg-raised border-white/15 text-ink'
                    : 'bg-bg hairline text-ink3 hover:text-ink2'
                }`}
                title={on ? `Remove ${series?.labels[k]}` : `Add ${series?.labels[k]}`}
              >
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: color, opacity: on ? 1 : 0.35 }}
                />
                <span>{series?.labels[k] ?? k}</span>
                {on ? <Minus className="h-3 w-3 text-ink3" /> : <Plus className="h-3 w-3 text-accent" />}
              </button>
            );
          })}
          <span className="ml-auto text-[11px] font-mono text-accent/80 hidden md:inline">
            Drag chart to select a date range
          </span>
        </div>

        <div className="h-[320px] w-full select-none cursor-crosshair">
          {seriesLoading && chartData.length === 0 ? (
            <div className="h-full rounded-[8px] bg-bg/60 animate-pulse" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 10, right: 14, bottom: 4, left: -12 }}
                onMouseDown={(e) => {
                  if (e?.activeLabel) {
                    setDragStart(String(e.activeLabel));
                    setDragEnd(String(e.activeLabel));
                  }
                }}
                onMouseMove={(e) => {
                  if (dragStart && e?.activeLabel) setDragEnd(String(e.activeLabel));
                }}
                onMouseUp={handleMouseUp}
                onMouseLeave={() => {
                  if (dragStart) handleMouseUp();
                }}
              >
                <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11, fill: '#71717a', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                  minTickGap={65}
                  tickFormatter={(d: string) => d.slice(0, 7)}
                />
                <YAxis
                  domain={yDomain}
                  tick={{ fontSize: 11, fill: '#71717a', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => (seriesMode === 'zscore' ? v.toFixed(1) : v.toFixed(0))}
                />
                <ReferenceLine y={refY} stroke="rgba(255,255,255,0.22)" strokeDasharray="3 3" />
                {activeX1 && activeX2 && (
                  <ReferenceArea
                    x1={activeX1}
                    x2={activeX2}
                    fill="#2ea89c"
                    fillOpacity={0.16}
                    stroke="#2ea89c"
                    strokeOpacity={0.45}
                  />
                )}
                <Tooltip
                  content={({ active, label, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload as Record<string, number | string>;
                    return (
                      <div className="rounded-[8px] border border-white/15 bg-[#161619] px-3 py-2.5 text-[12px] font-mono shadow-xl space-y-1.5 min-w-[220px]">
                        <div className="text-ink font-medium border-b hairline pb-1">{label}</div>
                        {activeKeys.map((k) => {
                          const normVal = row[k];
                          const rawVal = row[`__raw_${k}`];
                          if (typeof normVal !== 'number' || typeof rawVal !== 'number') return null;
                          const unit = series?.units[k] ?? '';
                          return (
                            <div key={k} className="flex items-center justify-between gap-4 tabular">
                              <span className="inline-flex items-center gap-1.5 text-ink2 font-sans text-[12px]">
                                <span
                                  className="h-2 w-2 rounded-full shrink-0"
                                  style={{ backgroundColor: SERIES_COLORS[k] ?? '#2ea89c' }}
                                />
                                {series?.labels[k] ?? k}
                              </span>
                              <span className="text-ink text-right">
                                {fmtRaw(rawVal, unit)}{' '}
                                <span className="text-ink3 text-[11px]">
                                  ({seriesMode === 'zscore' ? `${normVal >= 0 ? '+' : ''}${normVal.toFixed(2)}σ` : normVal.toFixed(1)})
                                </span>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  }}
                />
                {activeKeys.map((k) => (
                  <Line
                    key={k}
                    type="monotone"
                    dataKey={k}
                    name={k}
                    stroke={SERIES_COLORS[k] ?? '#2ea89c'}
                    strokeWidth={1.7}
                    dot={false}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        {selRange && (
          <div className="pt-2 border-t hairline flex flex-wrap items-center gap-2 text-[12px]">
            <span className="font-mono text-ink2 px-2 py-1 rounded-[6px] bg-bg border hairline tabular">
              {selRange.start} → {selRange.end}
            </span>
            <input
              value={lineQuestion}
              onChange={(e) => setLineQuestion(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') askLineAi(); }}
              placeholder="Optional question about this range..."
              className="flex-1 min-w-[200px] h-8 px-2.5 rounded-[6px] border hairline bg-bg text-[12px] text-ink placeholder:text-ink3 focus:outline-none focus:border-accent"
            />
            <button
              onClick={() => askLineAi()}
              disabled={lineAi.loading}
              className="h-8 px-3 rounded-[6px] bg-accent text-bg font-medium inline-flex items-center gap-1.5 text-[12px] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {lineAi.loading ? 'Asking...' : 'Ask AI'}
            </button>
            <button
              onClick={() => { setSelRange(null); setLineQuestion(''); setLineAi({ res: null, loading: false, error: null }); }}
              className="h-8 px-2.5 rounded-[6px] text-ink3 hover:text-ink hover:bg-raised text-[12px]"
            >
              Clear
            </button>
          </div>
        )}

        <InlineAiBox
          result={lineAi.res}
          loading={lineAi.loading}
          error={lineAi.error}
          onClose={() => setLineAi({ res: null, loading: false, error: null })}
        />
      </div>

      {/* 6. Commentary & Investment Committee Recommendation */}
      {qaSummary && (
        <section className="surface-card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-medium text-ink">Investment committee commentary &amp; playbook</h2>
              <p className="text-[12px] text-ink3 mt-0.5">
                Verified from dataset · {qaSummary.sharp_moves.n_weeks} weekly observations
              </p>
            </div>
            <button
              onClick={() => setShowQa((v) => !v)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] border hairline bg-bg text-[12px] text-ink2 hover:text-ink hover:bg-raised transition-colors"
            >
              {showQa ? 'Hide Q1–Q5' : 'Show Q1–Q5 answers'}
              {showQa ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>

          {qaSummary.decision_summary && (
            <p className="text-[13px] text-ink leading-relaxed rounded-[8px] bg-bg/80 border hairline p-3.5">
              {qaSummary.decision_summary}
            </p>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-[12px] font-mono tabular">
              <thead>
                <tr className="text-ink3 border-b hairline text-right">
                  <th className="text-left font-sans font-normal pb-2 pr-3">Weekly scenario</th>
                  <th className="font-sans font-normal pb-2 pr-3">n</th>
                  <th className="font-sans font-normal pb-2 pr-3">Same-wk N50</th>
                  <th className="font-sans font-normal pb-2 pr-3">Same-wk N500</th>
                  <th className="font-sans font-normal pb-2 pr-3">Fwd 4w N50</th>
                  <th className="text-left font-sans font-normal pb-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y hairline">
                {qaSummary.sharp_moves.scenarios.map((sc) => (
                  <tr key={sc.scenario}>
                    <td className="py-2 pr-3 text-left font-sans text-ink2">
                      <div>{sc.scenario}</div>
                      <div className="text-[10px] font-mono text-ink3">{sc.rule}</div>
                    </td>
                    <td className="py-2 pr-3 text-right text-ink3">{sc.n_weeks}</td>
                    <td className={`py-2 pr-3 text-right font-medium ${(sc.same_wk_n50 ?? 0) < 0 ? 'text-neg' : 'text-pos'}`}>
                      {sc.same_wk_n50 !== undefined ? `${sc.same_wk_n50 >= 0 ? '+' : ''}${sc.same_wk_n50.toFixed(2)}%` : '—'}
                    </td>
                    <td className={`py-2 pr-3 text-right ${(sc.same_wk_n500 ?? 0) < 0 ? 'text-neg' : 'text-pos'}`}>
                      {sc.same_wk_n500 !== undefined ? `${sc.same_wk_n500 >= 0 ? '+' : ''}${sc.same_wk_n500.toFixed(2)}%` : '—'}
                    </td>
                    <td className={`py-2 pr-3 text-right ${(sc.fwd_4w_n50 ?? 0) < 0 ? 'text-neg' : 'text-ink2'}`}>
                      {sc.fwd_4w_n50 !== undefined ? `${sc.fwd_4w_n50 >= 0 ? '+' : ''}${sc.fwd_4w_n50.toFixed(2)}%` : '—'}
                    </td>
                    <td className="py-2 text-left font-sans text-ink2">{sc.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {showQa && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t hairline">
              {qaSummary.questions.map((item) => (
                <div key={item.num} className="rounded-[8px] bg-bg border hairline p-3.5 space-y-1.5">
                  <div className="text-[12px] font-medium text-ink">
                    <span className="font-mono text-accent mr-1.5">Q{item.num}.</span>
                    {item.question}
                  </div>
                  <div className="text-[11px] text-warn">{item.verdict}</div>
                  <p className="text-[12px] text-ink2 leading-relaxed">{item.answer}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
