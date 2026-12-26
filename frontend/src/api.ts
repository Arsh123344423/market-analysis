export type Frequency = 'daily' | 'weekly' | 'monthly' | 'annual';
export type ReturnType = 'log' | 'pct';
export type SeriesMode = 'minmax' | 'zscore' | 'index';
export type CrudeBasis = 'inr' | 'usd';

export interface SummaryOls {
  n: number;
  alpha: number | null;
  beta: number | null;
  r: number | null;
  r2: number | null;
  t_stat: number | null;
  p_value: number | null;
}

export interface SummaryResponse {
  date_range: { start: string; end: string; trading_days: number };
  full_date_range: { start: string; end: string };
  crude_basis: CrudeBasis;
  headline: string;
  cards: {
    key: string;
    label: string;
    unit: string;
    level: number;
    ytd_pct: number;
    chg_1y_pct: number;
    date: string;
    ytd_base_date: string;
  }[];
  corr_comparisons: {
    pair: string;
    label: string;
    current_60d: number | null;
    sample_avg: number | null;
    weekly_avg: number | null;
  }[];
  betas: {
    daily: Record<string, SummaryOls>;
    weekly: Record<string, SummaryOls>;
  };
  error?: string;
}

export interface RollingEvent {
  raw_date: string;
  date: string;
  window_start: string;
  window_end: string;
  year: number;
  precision: string;
  title: string;
  summary: string;
  source_urls: string[];
  rating: number;
  brent_usd_chg_pct: number;
  usdinr_chg_pct: number;
  nifty50_chg_pct: number;
  rolling_corr_at_event: number | null;
}

export interface RollingResponse {
  window: number;
  crude_basis: CrudeBasis;
  crude_label: string;
  stats: {
    mean: number | null;
    std: number | null;
    min: number | null;
    min_date: string | null;
    max: number | null;
    max_date: string | null;
    pct_negative_days: number | null;
  };
  points: {
    date: string;
    crude_nifty50: number | null;
    crude_nifty500: number | null;
    usdinr_nifty50: number | null;
    crude_usdinr: number | null;
  }[];
  events: RollingEvent[];
  anomalies: {
    date: string;
    value: number;
    z_score: number;
    direction: 'spike_positive' | 'spike_negative';
  }[];
}

export interface RegimesResponse {
  frequency: Frequency;
  return_type: ReturnType;
  crude_basis: CrudeBasis;
  crude_label: string;
  regimes: {
    group: string;
    regime: string;
    n_obs: number;
    corr_crude_n50: number | null;
    corr_crude_n500: number | null;
    corr_usdinr_n50: number | null;
    beta_crude_n50: number | null;
    beta_crude_n500: number | null;
    beta_usdinr_n50: number | null;
    avg_n50_ret_pct: number | null;
    avg_n500_ret_pct: number | null;
  }[];
}

export interface NormalizedSeriesResponse {
  mode: SeriesMode;
  keys: string[];
  labels: Record<string, string>;
  units: Record<string, string>;
  n_days: number;
  start: string;
  end: string;
  points: {
    date: string;
    values: Record<string, number>;
    raw: Record<string, number>;
  }[];
  error?: string;
}

export interface CorrelationsResponse {
  frequency: Frequency;
  return_type: ReturnType;
  n_obs: number;
  keys: string[];
  labels: Record<string, string>;
  matrix: Record<string, Record<string, number | null>>;
  p_values: Record<string, Record<string, number | null>>;
  level_matrix: Record<string, Record<string, number | null>>;
  spurious_note: string;
}

export interface GrangerBest {
  lag: number;
  f_stat: number;
  p_value: number;
  significant_5pct: boolean;
}

export interface PairResponse {
  driver: string;
  driver_label: string;
  driver_unit: string;
  target: string;
  target_label: string;
  target_unit: string;
  window: number;
  return_type: ReturnType;
  level_corr: number;
  comparison_series: {
    date: string;
    driver_norm: number;
    target_norm: number;
    driver_z: number;
    target_z: number;
    driver_index: number;
    target_index: number;
    driver_raw: number;
    target_raw: number;
  }[];
  freq_stats: {
    frequency: Frequency;
    n: number;
    beta: number | null;
    r: number | null;
    r2: number | null;
    t_stat: number | null;
    p_value: number | null;
  }[];
  rolling_stats: {
    current: number | null;
    mean: number | null;
    std: number | null;
    min: number | null;
    min_date: string | null;
    max: number | null;
    max_date: string | null;
    pct_negative: number | null;
  };
  rolling: { date: string; r: number }[];
  anomalies: { date: string; value: number; z_score: number; direction: string }[];
  sig_band: number;
  lags: { lag: number; r: number | null }[];
  lead_lag_summary: {
    lag0: number | null;
    best_driver_leads: { lag: number; r: number | null };
    best_target_leads: { lag: number; r: number | null };
    granger_driver_to_target: GrangerBest | null;
    granger_target_to_driver: GrangerBest | null;
  };
    yearly: { year: number; r: number | null; beta: number | null; n: number }[];
    monthly: { period: string; year: number; month: number; r: number | null; n: number }[];
    scatter_freq?: 'daily' | 'weekly';
    regime_freq?: 'daily' | 'weekly';
    scatter: { date: string; x: number; y: number }[];
  regimes: { label: string; n: number; r: number | null; beta: number | null; avg_target_pct: number | null }[];
  error?: string;
}

export interface SharpMovesResponse {
  n_weeks: number;
  scenarios: {
    scenario: string;
    rule: string;
    n_weeks: number;
    same_wk_n50?: number;
    same_wk_n500?: number;
    pct_neg_same_wk_n50?: number;
    fwd_4w_n50?: number;
    fwd_4w_n500?: number;
    action: string;
  }[];
}

export interface QaSummaryResponse {
  questions: { num: number; question: string; verdict: string; answer: string }[];
  decision_summary: string;
  sharp_moves: SharpMovesResponse;
}

export interface RegimeModelResponse {
  model: string;
  target_definition: string;
  train_period: string;
  test_period: string;
  metrics_oos: {
    roc_auc: number;
    accuracy: number;
    precision: number;
    recall: number;
    stress_base_rate: number;
    always_calm_accuracy: number;
  };
  confusion_matrix: { tn: number; fp: number; fn: number; tp: number };
  latest_signal: { date: string; stress_probability: number; label: string };
  verdict: string;
}

export interface DataNotesResponse {
  cleaning_log: {
    generated_at_utc?: string;
    aligned_common_trading_days: number;
    aligned_date_min: string;
    aligned_date_max: string;
    calendar_alignment_method: string;
    holiday_mismatches: {
      nse_days_dropped_missing_fred_brent_or_fx: number;
      fred_days_dropped_missing_nse: number;
    };
    index_version_note: { used: string; why: string };
    sanity_checks: { note_brent_vs_wti: string };
    known_limits: string[];
  };
  data_dictionary: {
    field: string;
    source: string;
    unit: string;
    derivation: string;
    notes: string;
  }[];
}

export interface QueryResponse {
  question: string;
  answer: string;
  metrics?: { label: string; value: string }[];
  method?: string;
  verified?: boolean;
}

export interface YearSummary {
  year: number;
  n_days: number;
  brent_usd_ret_pct: number;
  brent_usd_peak: number;
  brent_usd_low: number;
  usdinr_ret_pct: number;
  usdinr_peak: number;
  nifty50_ret_pct: number;
  nifty500_ret_pct: number;
  corr_fx_n50: number | null;
  corr_brent_inr_n50: number | null;
  event_count: number;
}

export interface MeasuredMove {
  n_days: number;
  measured_start: string;
  measured_end: string;
  brent_usd_chg_pct: number;
  brent_usd_range: string;
  usdinr_chg_pct: number;
  usdinr_range: string;
  nifty50_chg_pct: number;
  nifty500_chg_pct: number;
}

export interface RankedEvent {
  rank: number;
  raw_date: string;
  date: string;
  window_start: string;
  window_end: string;
  year: number;
  precision: string;
  title: string;
  summary: string;
  source_urls: string[];
  rating: number;
  in_dataset: boolean;
  measured: MeasuredMove | null;
  shock_magnitude: number;
  year_context: YearSummary | null;
}

export interface UnexplainedSpike {
  date: string;
  window_start: string;
  window_end: string;
  driver: string;
  z_score: number;
  day_pct: number;
  year: number;
  measured: MeasuredMove | null;
}

export interface AnomaliesResponse {
  source_file: string;
  date_range: { start: string; end: string };
  year_summaries: YearSummary[];
  ranked_events: RankedEvent[];
  unexplained_spikes: UnexplainedSpike[];
}

export interface ExplainRangeResponse {
  range: { start: string; end: string };
  source: 'gemini' | 'csv_only';
  model: string | null;
  answer: string;
  metrics: { label: string; value: string }[];
  citations: { title: string; url: string }[];
  matched_events: { date: string; title: string; rating: number }[];
  note: string | null;
}

async function getJson<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') qs.set(k, String(v));
  }
  const res = await fetch(qs.toString() ? `${path}?${qs}` : path);
  if (!res.ok) throw new Error(`${res.status} on ${path}`);
  return res.json();
}

export const api = {
  summary: (start: string, end: string, crudeBasis: CrudeBasis) =>
    getJson<SummaryResponse>('/api/summary', { start, end, crude_basis: crudeBasis }),
  rolling: (start: string, end: string, window: number, crudeBasis: CrudeBasis, returnType: ReturnType) =>
    getJson<RollingResponse>('/api/rolling', { start, end, window, crude_basis: crudeBasis, return_type: returnType }),
  regimes: (start: string, end: string, freq: Frequency, crudeBasis: CrudeBasis, returnType: ReturnType) =>
    getJson<RegimesResponse>('/api/regimes', { start, end, freq, crude_basis: crudeBasis, return_type: returnType }),
  qaSummary: (start: string, end: string) => getJson<QaSummaryResponse>('/api/qa-summary', { start, end }),
  anomalies: (start: string, end: string) => getJson<AnomaliesResponse>('/api/anomalies', { start, end }),
  correlations: (start: string, end: string, freq: Frequency, returnType: ReturnType) =>
    getJson<CorrelationsResponse>('/api/correlations', { start, end, freq, return_type: returnType }),
  normalizedSeries: (start: string, end: string, mode: SeriesMode) =>
    getJson<NormalizedSeriesResponse>('/api/series', { start, end, mode }),
  pair: (driver: string, target: string, start: string, end: string, window: number, returnType: ReturnType) =>
    getJson<PairResponse>('/api/pair', { driver, target, start, end, window, return_type: returnType }),
  regimeModel: () => getJson<RegimeModelResponse>('/api/regime-model'),
  dataNotes: () => getJson<DataNotesResponse>('/api/data-notes'),
  ask: async (question: string): Promise<QueryResponse> => {
    const res = await fetch('/api/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });
    if (!res.ok) throw new Error(`${res.status} on /api/query`);
    return res.json();
  },
  explainRange: async (payload: {
    start: string;
    end: string;
    driver?: string;
    target?: string;
    question?: string;
  }): Promise<ExplainRangeResponse> => {
    const res = await fetch('/api/explain-range', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`${res.status} on /api/explain-range`);
    return res.json();
  },
};
