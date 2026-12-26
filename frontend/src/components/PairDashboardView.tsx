import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { api, ExplainRangeResponse, PairResponse, RegimesResponse, SeriesMode } from '../api';
import { InlineAiBox } from './InlineAiBox';

const MODES: { value: SeriesMode; label: string }[] = [
  { value: 'minmax', label: '0–100' },
  { value: 'zscore', label: 'Z-score' },
  { value: 'index', label: 'Base 100' },
];

interface ToggleOption {
  value: string;
  label: string;
}

interface Props {
  title: string;
  subtitle: string;
  data: PairResponse | null;
  regimesData?: RegimesResponse | null;
  rollingWindow: 60 | 180;
  onRollingWindowChange: (w: 60 | 180) => void;
  loading: boolean;
  start: string;
  end: string;
  selectedYear?: string;
  onSelectRange?: (start: string, end: string) => void;
  driverOptions?: ToggleOption[];
  driverValue?: string;
  onDriverChange?: (v: string) => void;
  targetOptions?: ToggleOption[];
  targetValue?: string;
  onTargetChange?: (v: string) => void;
  caveat?: string;
}

function fmtR(v: number | null | undefined, d = 2): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return `${v >= 0 ? '+' : ''}${v.toFixed(d)}`;
}

function fmtRaw(v: number, unit: string): string {
  if (unit === '$/bbl') return `$${v.toFixed(2)}`;
  if (unit === '₹/$') return `₹${v.toFixed(2)}`;
  if (unit === '₹/bbl') return `₹${v.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  return v.toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

const tooltipStyle = {
  backgroundColor: '#161619',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: 8,
  fontSize: 12,
  fontFamily: 'IBM Plex Mono',
  color: '#ececef',
};

interface AiState {
  res: ExplainRangeResponse | null;
  loading: boolean;
  error: string | null;
}

const EMPTY_AI: AiState = { res: null, loading: false, error: null };

export const PairDashboardView: React.FC<Props> = ({
  title,
  subtitle,
  data,
  regimesData,
  rollingWindow,
  onRollingWindowChange,
  loading,
  start,
  end,
  selectedYear,
  onSelectRange,
  driverOptions,
  driverValue,
  onDriverChange,
  targetOptions,
  targetValue,
  onTargetChange,
  caveat,
}) => {
  const [normMode, setNormMode] = useState<SeriesMode>('minmax');
  const [dragStart, setDragStart] = useState<string | null>(null);
  const [dragEnd, setDragEnd] = useState<string | null>(null);
  const [selRange, setSelRange] = useState<{ start: string; end: string } | null>(null);
  const [aiQuestion, setAiQuestion] = useState('');

  const [mainAi, setMainAi] = useState<AiState>(EMPTY_AI);
  const [lagAi, setLagAi] = useState<AiState>(EMPTY_AI);
  const [scatterAi, setScatterAi] = useState<AiState>(EMPTY_AI);

  useEffect(() => {
    setSelRange(null);
    setDragStart(null);
    setDragEnd(null);
    setMainAi(EMPTY_AI);
    setLagAi(EMPTY_AI);
    setScatterAi(EMPTY_AI);
  }, [data?.driver, data?.target]);

  if (!data && loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-[12px] bg-card animate-pulse" />
        <div className="h-72 rounded-[12px] bg-card animate-pulse" />
      </div>
    );
  }
  if (!data || data.error) {
    return <div className="surface-card p-6 text-[13px] text-ink2">{data?.error ?? 'No data loaded.'}</div>;
  }

  const sig = data.sig_band;
  const gFwd = data.lead_lag_summary.granger_driver_to_target;
  const gRev = data.lead_lag_summary.granger_target_to_driver;

  const driverKey = normMode === 'minmax' ? 'driver_norm' : normMode === 'zscore' ? 'driver_z' : 'driver_index';
  const targetKey = normMode === 'minmax' ? 'target_norm' : normMode === 'zscore' ? 'target_z' : 'target_index';
  const yDomain: [number | 'auto', number | 'auto'] = normMode === 'minmax' ? [-4, 104] : ['auto', 'auto'];
  const refY = normMode === 'minmax' ? 50 : normMode === 'zscore' ? 0 : 100;

  const activeX1 = dragStart && dragEnd ? (dragStart <= dragEnd ? dragStart : dragEnd) : selRange?.start;
  const activeX2 = dragStart && dragEnd ? (dragStart <= dragEnd ? dragEnd : dragStart) : selRange?.end;

  const handleMouseUp = () => {
    if (dragStart && dragEnd && dragStart !== dragEnd) {
      const [s, e] = dragStart <= dragEnd ? [dragStart, dragEnd] : [dragEnd, dragStart];
      setSelRange({ start: s, end: e });
      setMainAi(EMPTY_AI);
    }
    setDragStart(null);
    setDragEnd(null);
  };

  const askChartAi = async (
    setter: React.Dispatch<React.SetStateAction<AiState>>,
    questionText: string,
    s?: string,
    e?: string,
  ) => {
    setter({ res: null, loading: true, error: null });
    try {
      const res = await api.explainRange({
        start: s ?? start,
        end: e ?? end,
        driver: data.driver,
        target: data.target,
        question: questionText,
      });
      setter({ res, loading: false, error: null });
    } catch (err) {
      setter({ res: null, loading: false, error: err instanceof Error ? err.message : 'Request failed' });
    }
  };

  return (
    <div className="space-y-5 fade-in">
      {/* Compact view header + toggles */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-medium text-ink tracking-[-0.015em]">{title}</h1>
          <p className="text-[13px] text-ink3 mt-0.5">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          {driverOptions && onDriverChange && (
            <div className="flex rounded-[8px] border hairline bg-panel p-0.5">
              {driverOptions.map((o) => (
                <button
                  key={o.value}
                  onClick={() => onDriverChange(o.value)}
                  className={`px-2.5 h-7 rounded-[6px] transition-colors ${
                    driverValue === o.value ? 'bg-raised text-ink font-medium' : 'text-ink3 hover:text-ink2'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          )}
          {targetOptions && onTargetChange && (
            <div className="flex rounded-[8px] border hairline bg-panel p-0.5">
              {targetOptions.map((o) => (
                <button
                  key={o.value}
                  onClick={() => onTargetChange(o.value)}
                  className={`px-2.5 h-7 rounded-[6px] transition-colors ${
                    targetValue === o.value ? 'bg-accent text-bg font-medium' : 'text-ink3 hover:text-ink2'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 4 Multi-frequency correlation cards + Level trap card */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {data.freq_stats.map((fs) => {
          const neg = (fs.r ?? 0) < 0;
          return (
            <div key={fs.frequency} className="surface-card p-4 space-y-2">
              <div className="flex items-center justify-between text-[12px]">
                <span className="capitalize text-ink2">{fs.frequency}</span>
                <span className="font-mono text-ink3">n={fs.n}</span>
              </div>
              <div className={`font-mono text-[24px] font-medium leading-none tabular ${neg ? 'text-neg' : 'text-accent'}`}>
                {fmtR(fs.r, 2)}
              </div>
              <div className="text-[11px] font-mono text-ink3 tabular">
                β {fmtR(fs.beta, 3)} · R² {fs.r2 !== null ? `${(fs.r2 * 100).toFixed(1)}%` : '—'}
              </div>
            </div>
          );
        })}
        <div className="surface-card p-4 space-y-2">
          <div className="flex items-center justify-between text-[12px]">
            <span className="text-ink2">Raw levels</span>
            <span className="font-mono text-warn">trap</span>
          </div>
          <div className="font-mono text-[24px] font-medium leading-none text-ink2 tabular">
            {fmtR(data.level_corr, 2)}
          </div>
          <div className="text-[11px] text-ink3">
            60d now: <span className="font-mono text-ink2">{fmtR(data.rolling_stats.current, 2)}</span>
          </div>
        </div>
      </div>

      {/* Main normalized 2-line relation chart (single-line rolling chart removed) */}
      <div className="surface-card p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-medium text-ink">
              Normalized relation · {data.driver_label} vs {data.target_label}
            </h2>
            <p className="text-[12px] text-ink3 mt-0.5 font-mono">
              {normMode === 'minmax'
                ? 'Backend min–max normalized (0–100)'
                : normMode === 'zscore'
                  ? 'Backend standardized (Z-score)'
                  : 'Backend rebased to 100'}
              {' · '}daily return r = {fmtR(data.freq_stats.find((item) => item.frequency === 'daily')?.r, 3)} · drag to select range
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <div className="flex items-center gap-3 text-ink2 mr-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-accent" />
                {data.driver_label}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#e5a84b]" />
                {data.target_label}
              </span>
            </div>
            <div className="flex rounded-[8px] border hairline bg-bg p-0.5">
              {MODES.map((m) => (
                <button
                  key={m.value}
                  onClick={() => setNormMode(m.value)}
                  className={`px-2 h-7 rounded-[6px] transition-colors ${
                    normMode === m.value ? 'bg-raised text-ink font-medium' : 'text-ink3 hover:text-ink2'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <button
              onClick={() =>
                askChartAi(
                  setMainAi,
                  aiQuestion.trim() || `Explain why ${data.driver_label} and ${data.target_label} moved the way they did in this period.`,
                  selRange?.start ?? start,
                  selRange?.end ?? end,
                )
              }
              disabled={mainAi.loading}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[8px] border hairline bg-bg text-ink2 hover:text-ink hover:border-accent/50 transition-colors disabled:opacity-60 font-sans text-[12px]"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              {mainAi.loading ? 'Asking...' : 'Ask AI'}
            </button>
          </div>
        </div>

        <div className="h-[300px] w-full select-none cursor-crosshair">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={data.comparison_series}
              margin={{ top: 8, right: 12, bottom: 4, left: -12 }}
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
                tickFormatter={(v: number) => (normMode === 'zscore' ? v.toFixed(1) : v.toFixed(0))}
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
                  const pt = payload[0].payload as PairResponse['comparison_series'][number];
                  const dNorm = pt[driverKey];
                  const tNorm = pt[targetKey];
                  return (
                    <div className="rounded-[8px] border border-white/15 bg-[#161619] px-3 py-2.5 text-[12px] font-mono shadow-xl space-y-1.5 min-w-[225px]">
                      <div className="text-ink font-medium border-b hairline pb-1">{label}</div>
                      <div className="flex items-center justify-between gap-4 tabular">
                        <span className="inline-flex items-center gap-1.5 text-ink2 font-sans">
                          <span className="h-2 w-2 rounded-full bg-accent" />
                          {data.driver_label}
                        </span>
                        <span className="text-ink">
                          {fmtRaw(pt.driver_raw, data.driver_unit)}{' '}
                          <span className="text-ink3 text-[11px]">
                            ({normMode === 'zscore' ? `${dNorm >= 0 ? '+' : ''}${dNorm.toFixed(2)}σ` : dNorm.toFixed(1)})
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4 tabular">
                        <span className="inline-flex items-center gap-1.5 text-ink2 font-sans">
                          <span className="h-2 w-2 rounded-full bg-[#e5a84b]" />
                          {data.target_label}
                        </span>
                        <span className="text-ink">
                          {fmtRaw(pt.target_raw, data.target_unit)}{' '}
                          <span className="text-ink3 text-[11px]">
                            ({normMode === 'zscore' ? `${tNorm >= 0 ? '+' : ''}${tNorm.toFixed(2)}σ` : tNorm.toFixed(1)})
                          </span>
                        </span>
                      </div>
                    </div>
                  );
                }}
              />
              <Line
                type="monotone"
                dataKey={driverKey}
                name={data.driver_label}
                stroke="#2ea89c"
                strokeWidth={1.8}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey={targetKey}
                name={data.target_label}
                stroke="#e5a84b"
                strokeWidth={1.8}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Inline range Ask AI bar */}
        {selRange && (
          <div className="pt-2 border-t hairline flex flex-wrap items-center gap-2 text-[12px]">
            <span className="font-mono text-ink2 px-2 py-1 rounded-[6px] bg-bg border hairline tabular">
              {selRange.start} → {selRange.end}
            </span>
            <input
              value={aiQuestion}
              onChange={(e) => setAiQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  askChartAi(
                    setMainAi,
                    aiQuestion.trim() || `Explain why ${data.driver_label} and ${data.target_label} moved the way they did in this period.`,
                    selRange.start,
                    selRange.end,
                  );
                }
              }}
              placeholder="Optional question about this range..."
              className="flex-1 min-w-[200px] h-8 px-2.5 rounded-[6px] border hairline bg-bg text-[12px] text-ink placeholder:text-ink3 focus:outline-none focus:border-accent"
            />
            <button
              onClick={() =>
                askChartAi(
                  setMainAi,
                  aiQuestion.trim() || `Explain why ${data.driver_label} and ${data.target_label} moved the way they did in this period.`,
                  selRange.start,
                  selRange.end,
                )
              }
              disabled={mainAi.loading}
              className="h-8 px-3 rounded-[6px] bg-accent text-bg font-medium inline-flex items-center gap-1.5 text-[12px] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {mainAi.loading ? 'Asking...' : 'Ask AI'}
            </button>
            <button
              onClick={() => { setSelRange(null); setMainAi(EMPTY_AI); setAiQuestion(''); }}
              className="h-8 px-2.5 rounded-[6px] text-ink3 hover:text-ink hover:bg-raised text-[12px]"
            >
              Clear
            </button>
          </div>
        )}

        <InlineAiBox
          result={mainAi.res}
          loading={mainAi.loading}
          error={mainAi.error}
          onClose={() => setMainAi(EMPTY_AI)}
        />
      </div>

      {/* Pair rolling correlation chart with anomaly dots */}
      <div className="surface-card p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-medium text-ink">
              Rolling {rollingWindow}-day correlation · {data.driver_label} vs {data.target_label}
            </h2>
            <p className="text-[12px] text-ink3 mt-0.5 font-mono">
              Mean {fmtR(data.rolling_stats.mean, 3)} · min {fmtR(data.rolling_stats.min, 3)} ({data.rolling_stats.min_date ?? '—'}) · max {fmtR(data.rolling_stats.max, 3)} ({data.rolling_stats.max_date ?? '—'}) · negative {data.rolling_stats.pct_negative ?? 0}% of days
            </p>
          </div>
          <div className="flex rounded-[8px] border hairline bg-bg p-0.5 text-[11px] font-mono">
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
        </div>
        <div className="h-[220px] w-full">
          {data.rolling.length === 0 ? (
            <div className="h-full rounded-[8px] bg-bg/60 flex items-center justify-center text-[12px] text-ink3">
              No {rollingWindow}-day rolling observations in this range.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.rolling} margin={{ top: 8, right: 12, bottom: 4, left: -12 }}>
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
                  domain={[-0.95, 0.95]}
                  tick={{ fontSize: 11, fill: '#71717a', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                />
                <ReferenceLine y={0} stroke="rgba(255,255,255,0.28)" />
                {data.rolling_stats.mean !== null && (
                  <ReferenceLine
                    y={data.rolling_stats.mean}
                    stroke="#2ea89c"
                    strokeDasharray="3 3"
                    strokeOpacity={0.55}
                  />
                )}
                <Tooltip contentStyle={tooltipStyle} />
                <Line
                  type="monotone"
                  dataKey="r"
                  name={`${rollingWindow}d r`}
                  stroke="#2ea89c"
                  strokeWidth={1.7}
                  dot={false}
                  isAnimationActive={false}
                />
                {data.anomalies.map((anm) => {
                  const pt = data.rolling.find((p) => p.date >= anm.date);
                  if (!pt) return null;
                  return (
                    <ReferenceDot
                      key={anm.date}
                      x={pt.date}
                      y={pt.r}
                      r={3.5}
                      fill={anm.direction === 'positive' ? '#e5a84b' : '#e5534b'}
                      stroke="#0a0a0b"
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Bottom 2-col: Lead-lag + Scatter / Regimes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 surface-card p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-medium text-ink">Lead-lag (−5 to +20 trading days)</h2>
              <p className="text-[12px] text-ink3 mt-0.5">
                +k means {data.driver_label} moves first · dashed = 95% band (±{sig.toFixed(3)})
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="text-[11px] font-mono text-ink3">
                Granger:{' '}
                <span className={gFwd?.significant_5pct ? 'text-accent' : 'text-ink2'}>
                  p={gFwd ? gFwd.p_value.toFixed(4) : '—'}
                </span>
                {' · '}rev:{' '}
                <span className={gRev?.significant_5pct ? 'text-accent' : 'text-ink2'}>
                  p={gRev ? gRev.p_value.toFixed(4) : '—'}
                </span>
              </div>
              <button
                onClick={() =>
                  askChartAi(
                    setLagAi,
                    `Explain the lead-lag relationship between ${data.driver_label} and ${data.target_label}: lag-0 r is ${data.lead_lag_summary.lag0}, strongest driver-leads lag is +${data.lead_lag_summary.best_driver_leads.lag}d (r=${data.lead_lag_summary.best_driver_leads.r}), Granger forward p=${gFwd?.p_value}. Does one actually predict the other?`,
                  )
                }
                disabled={lagAi.loading}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[6px] border hairline bg-bg text-ink2 hover:text-ink hover:border-accent/50 transition-colors text-[11px] disabled:opacity-60"
              >
                <Sparkles className="h-3 w-3 text-accent" />
                {lagAi.loading ? 'Asking...' : 'Ask AI'}
              </button>
            </div>
          </div>

          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.lags} margin={{ top: 8, right: 8, bottom: 4, left: -14 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis
                  dataKey="lag"
                  tick={{ fontSize: 11, fill: '#71717a', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                  tickFormatter={(v: number) => (v > 0 ? `+${v}` : String(v))}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#71717a', fontFamily: 'IBM Plex Mono' }}
                  tickLine={false}
                  axisLine={false}
                />
                <ReferenceLine y={0} stroke="rgba(255,255,255,0.22)" />
                <ReferenceLine y={sig} stroke="rgba(255,255,255,0.28)" strokeDasharray="3 3" />
                <ReferenceLine y={-sig} stroke="rgba(255,255,255,0.28)" strokeDasharray="3 3" />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.06)' }}
                  content={({ active, label, payload }) => {
                    if (!active || !payload?.length) return null;
                    const lagNum = Number(label);
                    const val = Number(payload[0].value ?? 0);
                    const isSig = Math.abs(val) >= sig;
                    const valColor = lagNum === 0
                      ? 'text-ink'
                      : isSig
                        ? val < 0 ? 'text-neg' : 'text-accent'
                        : 'text-ink2';
                    return (
                      <div className="rounded-[8px] border border-white/15 bg-[#161619] px-3 py-2 text-[12px] font-mono shadow-xl space-y-1">
                        <div className="text-ink font-medium">
                          Lag {lagNum > 0 ? `+${lagNum}` : lagNum}d
                          <span className="text-ink3 font-sans font-normal ml-1.5 text-[11px]">
                            {lagNum === 0 ? 'same day' : lagNum > 0 ? `${data.driver_label} leads` : `${data.target_label} leads`}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4 tabular">
                          <span className="text-ink3">r</span>
                          <span className={`font-medium ${valColor}`}>
                            {val >= 0 ? '+' : ''}{val.toFixed(4)}
                          </span>
                        </div>
                        <div className="text-[10px] text-ink3">
                          {isSig || lagNum === 0 ? 'Significant (outside ±95% band)' : 'Within ±95% noise band'}
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="r" radius={[2, 2, 0, 0]} isAnimationActive={false}>
                  {data.lags.map((entry) => {
                    const v = entry.r ?? 0;
                    const fill = entry.lag === 0
                      ? '#ececef'
                      : Math.abs(v) >= sig
                        ? v < 0 ? '#e5534b' : '#2ea89c'
                        : '#2a2a30';
                    return <Cell key={entry.lag} fill={fill} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          {caveat && <p className="text-[12px] text-ink3 leading-relaxed">{caveat}</p>}
          <InlineAiBox
            result={lagAi.res}
            loading={lagAi.loading}
            error={lagAi.error}
            onClose={() => setLagAi(EMPTY_AI)}
          />
        </div>

        <div className="lg:col-span-5 space-y-5">
          {/* Scatter */}
          <div className="surface-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-medium text-ink">
                {data.scatter_freq === 'daily' ? 'Daily' : 'Weekly'} return scatter ({data.target_label} vs {data.driver_label})
              </h2>
              <button
                onClick={() =>
                  askChartAi(
                    setScatterAi,
                    `Interpret the ${data.scatter_freq === 'daily' ? 'daily' : 'weekly'} return scatter between ${data.driver_label} and ${data.target_label} during ${start} to ${end}. Explain what the slope and outlier clusters mean economically.`,
                  )
                }
                disabled={scatterAi.loading}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[6px] border hairline bg-bg text-ink2 hover:text-ink hover:border-accent/50 transition-colors text-[11px] shrink-0 disabled:opacity-60"
              >
                <Sparkles className="h-3 w-3 text-accent" />
                {scatterAi.loading ? 'Asking...' : 'Ask AI'}
              </button>
            </div>
            <div className="h-[190px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 6, right: 8, bottom: 2, left: -14 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" />
                  <XAxis
                    type="number"
                    dataKey="x"
                    name={data.driver_label}
                    unit="%"
                    tick={{ fontSize: 10, fill: '#71717a', fontFamily: 'IBM Plex Mono' }}
                    tickLine={false}
                    axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                  />
                  <YAxis
                    type="number"
                    dataKey="y"
                    name={data.target_label}
                    unit="%"
                    tick={{ fontSize: 10, fill: '#71717a', fontFamily: 'IBM Plex Mono' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <ZAxis range={[16, 16]} />
                  <Tooltip
                    cursor={{ stroke: 'rgba(255,255,255,0.2)', strokeDasharray: '3 3' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as { date: string; x: number; y: number };
                      return (
                        <div className="rounded-[8px] border border-white/15 bg-[#161619] px-3 py-2 text-[12px] font-mono shadow-xl space-y-1 min-w-[180px]">
                          <div className="text-ink font-medium border-b hairline pb-1">{pt.date}</div>
                          <div className="flex items-center justify-between gap-4 tabular">
                            <span className="text-ink2 font-sans">{data.driver_label}</span>
                            <span className={pt.x < 0 ? 'text-neg' : 'text-accent'}>
                              {pt.x >= 0 ? '+' : ''}{pt.x.toFixed(2)}%
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4 tabular">
                            <span className="text-ink2 font-sans">{data.target_label}</span>
                            <span className={pt.y < 0 ? 'text-neg' : 'text-accent'}>
                              {pt.y >= 0 ? '+' : ''}{pt.y.toFixed(2)}%
                            </span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Scatter data={data.scatter} fill="#2ea89c" fillOpacity={0.5} isAnimationActive={false} />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <InlineAiBox
              result={scatterAi.res}
              loading={scatterAi.loading}
              error={scatterAi.error}
              onClose={() => setScatterAi(EMPTY_AI)}
            />
          </div>

          {/* Rising vs Falling + Full Regime Table (incl. High vs Low Volatility) */}
          <div className="surface-card p-4 space-y-3">
            <table className="w-full text-[12px] font-mono tabular">
              <thead>
                <tr className="text-ink3 border-b hairline text-right">
                  <th className="text-left font-sans font-normal pb-2">
                    {data.regime_freq === 'daily' ? 'Daily' : 'Weekly'} regime
                  </th>
                  <th className="font-sans font-normal pb-2">n</th>
                  <th className="font-sans font-normal pb-2">r</th>
                  <th className="font-sans font-normal pb-2">β</th>
                  <th className="font-sans font-normal pb-2">Avg {data.target_label}</th>
                </tr>
              </thead>
              <tbody className="divide-y hairline">
                {data.regimes.map((rg) => (
                  <tr key={rg.label}>
                    <td className="py-2 text-left font-sans text-ink2">{rg.label}</td>
                    <td className="py-2 text-right text-ink3">{rg.n}</td>
                    <td className={`py-2 text-right font-medium ${(rg.r ?? 0) < 0 ? 'text-neg' : 'text-accent'}`}>{fmtR(rg.r, 2)}</td>
                    <td className="py-2 text-right text-ink2">{fmtR(rg.beta, 3)}</td>
                    <td className={`py-2 text-right ${(rg.avg_target_pct ?? 0) < 0 ? 'text-neg' : 'text-pos'}`}>
                      {rg.avg_target_pct !== null ? `${rg.avg_target_pct >= 0 ? '+' : ''}${rg.avg_target_pct.toFixed(2)}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {regimesData && regimesData.regimes.length > 0 && (
              <div className="pt-2 border-t hairline">
                <div className="text-[11px] font-mono text-ink3 mb-1.5">
                  Volatility &amp; macro regimes (weekly, {regimesData.crude_label})
                </div>
                <table className="w-full text-[11px] font-mono tabular">
                  <thead>
                    <tr className="text-ink3 border-b hairline text-right">
                      <th className="text-left font-sans font-normal pb-1.5">Regime</th>
                      <th className="font-sans font-normal pb-1.5">n</th>
                      <th className="font-sans font-normal pb-1.5">Crude r</th>
                      <th className="font-sans font-normal pb-1.5">FX r</th>
                      <th className="font-sans font-normal pb-1.5">FX β</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y hairline">
                    {regimesData.regimes
                      .filter((r) => r.group === 'Equity Volatility' || r.group === 'Rupee Direction')
                      .map((r) => (
                        <tr key={r.regime}>
                          <td className="py-1.5 text-left font-sans text-ink2">{r.regime}</td>
                          <td className="py-1.5 text-right text-ink3">{r.n_obs}</td>
                          <td className={`py-1.5 text-right ${(r.corr_crude_n50 ?? 0) < 0 ? 'text-neg' : 'text-accent'}`}>
                            {fmtR(r.corr_crude_n50, 2)}
                          </td>
                          <td className={`py-1.5 text-right font-medium ${(r.corr_usdinr_n50 ?? 0) < 0 ? 'text-neg' : 'text-accent'}`}>
                            {fmtR(r.corr_usdinr_n50, 2)}
                          </td>
                          <td className="py-1.5 text-right text-ink2">{fmtR(r.beta_usdinr_n50, 2)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Clickable every-year strip (2016–2026) + month drill-down */}
      <div className="surface-card p-4 space-y-3 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink3">
          <span>Every year (2016–2026) — click any year to inspect</span>
          {selectedYear && onSelectRange && (
            <button
              onClick={() => onSelectRange('2016-04-18', '2026-12-18')}
              className="text-accent hover:underline font-mono"
            >
              Reset to all years
            </button>
          )}
        </div>
        <div className="grid grid-cols-6 sm:grid-cols-11 gap-1.5 font-mono text-[12px] tabular">
          {data.yearly.map((y) => {
            const val = y.r ?? 0;
            const active = selectedYear === String(y.year);
            return (
              <button
                key={y.year}
                onClick={() => {
                  if (!onSelectRange) return;
                  if (active) {
                    onSelectRange('2016-04-18', '2026-12-18');
                  } else {
                    const s = y.year === 2016 ? '2016-04-18' : `${y.year}-01-01`;
                    const e = y.year === 2026 ? '2026-12-18' : `${y.year}-12-31`;
                    onSelectRange(s, e);
                  }
                }}
                className={`rounded-[6px] border px-2 py-2 text-center transition-colors ${
                  active
                    ? 'bg-raised border-accent/60'
                    : 'bg-bg hairline hover:bg-raised/70'
                }`}
              >
                <div className="text-[11px] text-ink3">{y.year}</div>
                <div className={`font-medium mt-0.5 ${val < -0.1 ? 'text-neg' : val > 0.1 ? 'text-accent' : 'text-ink2'}`}>
                  {fmtR(y.r, 2)}
                </div>
              </button>
            );
          })}
        </div>

        {/* Monthly breakdown grid when filtered to <= 24 months */}
        {data.monthly && data.monthly.length > 0 && data.monthly.length <= 24 && (
          <div className="pt-2 border-t hairline space-y-2">
            <div className="text-[12px] text-ink3">Monthly breakdown in selected range (click any month)</div>
            <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5 font-mono text-[11px] tabular">
              {data.monthly.map((m) => {
                const val = m.r ?? 0;
                const lastDay = new Date(m.year, m.month, 0).getDate();
                const ms = `${m.year}-${String(m.month).padStart(2, '0')}-01`;
                const me = `${m.year}-${String(m.month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
                const clampedStart = ms < '2016-04-18' ? '2016-04-18' : ms;
                const clampedEnd = me > '2026-12-18' ? '2026-12-18' : me;
                return (
                  <button
                    key={m.period}
                    onClick={() => onSelectRange?.(clampedStart, clampedEnd)}
                    className="rounded-[6px] bg-bg border hairline hover:bg-raised/70 px-1.5 py-1.5 text-center transition-colors"
                    title={`${m.period}: ${m.n} trading days`}
                  >
                    <div className="text-[10px] text-ink3">{m.period}</div>
                    <div className={`font-medium mt-0.5 ${m.r === null ? 'text-ink3' : val < -0.1 ? 'text-neg' : val > 0.1 ? 'text-accent' : 'text-ink2'}`}>
                      {fmtR(m.r, 2)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
