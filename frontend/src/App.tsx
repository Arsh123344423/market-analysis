import { useEffect, useState } from 'react';
import { Database, MessageSquare, RotateCcw } from 'lucide-react';
import {
  api,
  CorrelationsResponse,
  CrudeBasis,
  DataNotesResponse,
  Frequency,
  NormalizedSeriesResponse,
  PairResponse,
  QaSummaryResponse,
  RegimeModelResponse,
  RegimesResponse,
  ReturnType,
  RollingResponse,
  SeriesMode,
  SummaryResponse,
} from './api';
import { OverallView } from './components/OverallView';
import { PairDashboardView } from './components/PairDashboardView';
import { AiDrawer, DataDrawer } from './components/Drawers';

type TabId = 'overall' | 'fx-crude' | 'crude-nifty' | 'fx-nifty';

const FULL_START = '2016-04-18';
const FULL_END = '2026-12-18';

const TABS: { id: TabId; label: string }[] = [
  { id: 'overall', label: 'Overall' },
  { id: 'fx-crude', label: 'USD/INR ↔ Crude' },
  { id: 'crude-nifty', label: 'Crude ↔ Nifty' },
  { id: 'fx-nifty', label: 'USD/INR ↔ Nifty' },
];

const YEARS = ['2016', '2017', '2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025', '2026'];
const MONTHS = [
  { v: '01', l: 'Jan' }, { v: '02', l: 'Feb' }, { v: '03', l: 'Mar' }, { v: '04', l: 'Apr' },
  { v: '05', l: 'May' }, { v: '06', l: 'Jun' }, { v: '07', l: 'Jul' }, { v: '08', l: 'Aug' },
  { v: '09', l: 'Sep' }, { v: '10', l: 'Oct' }, { v: '11', l: 'Nov' }, { v: '12', l: 'Dec' },
];

function computeYearMonthBounds(year: string, month: string): { start: string; end: string } {
  if (!year) return { start: FULL_START, end: FULL_END };
  if (!month) {
    return {
      start: year === '2016' ? FULL_START : `${year}-01-01`,
      end: year === '2026' ? FULL_END : `${year}-12-31`,
    };
  }
  const y = Number(year);
  const m = Number(month);
  const lastDay = new Date(y, m, 0).getDate();
  const s = `${year}-${month}-01`;
  const e = `${year}-${month}-${String(lastDay).padStart(2, '0')}`;
  return {
    start: s < FULL_START ? FULL_START : s,
    end: e > FULL_END ? FULL_END : e,
  };
}

export default function App() {
  const [tab, setTab] = useState<TabId>('overall');
  const [start, setStart] = useState(FULL_START);
  const [end, setEnd] = useState(FULL_END);
  const [year, setYear] = useState('');
  const [month, setMonth] = useState('');
  const [freq, setFreq] = useState<Frequency>('weekly');
  const [returnType, setReturnType] = useState<ReturnType>('log');
  const [crudeBasisGlobal, setCrudeBasisGlobal] = useState<CrudeBasis>('inr');
  const [rollingWindow, setRollingWindow] = useState<60 | 180>(60);
  const [seriesMode, setSeriesMode] = useState<SeriesMode>('minmax');

  // Pair selectors
  const [fxCrudeDriver, setFxCrudeDriver] = useState('brent_usd');
  const [fxCrudeTarget, setFxCrudeTarget] = useState('usd_inr');
  const [crudeBasis, setCrudeBasis] = useState('brent_inr');
  const [crudeEquity, setCrudeEquity] = useState('nifty_50');
  const [fxEquity, setFxEquity] = useState('nifty_50');

  // Data state
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [rollingData, setRollingData] = useState<RollingResponse | null>(null);
  const [qaSummary, setQaSummary] = useState<QaSummaryResponse | null>(null);
  const [regimesData, setRegimesData] = useState<RegimesResponse | null>(null);
  const [corr, setCorr] = useState<CorrelationsResponse | null>(null);
  const [series, setSeries] = useState<NormalizedSeriesResponse | null>(null);
  const [seriesLoading, setSeriesLoading] = useState(false);
  const [pairData, setPairData] = useState<PairResponse | null>(null);
  const [pairLoading, setPairLoading] = useState(false);
  const [model, setModel] = useState<RegimeModelResponse | null>(null);
  const [notes, setNotes] = useState<DataNotesResponse | null>(null);

  const [aiOpen, setAiOpen] = useState(false);
  const [dataOpen, setDataOpen] = useState(false);

  const isFiltered = start !== FULL_START || end !== FULL_END;

  const handleYearChange = (y: string) => {
    setYear(y);
    if (!y) {
      setMonth('');
      setStart(FULL_START);
      setEnd(FULL_END);
      return;
    }
    const b = computeYearMonthBounds(y, month);
    setStart(b.start);
    setEnd(b.end);
  };

  const handleMonthChange = (m: string) => {
    setMonth(m);
    const targetYear = year || '2026';
    if (!year && m) setYear(targetYear);
    const b = computeYearMonthBounds(m ? targetYear : year, m);
    setStart(b.start);
    setEnd(b.end);
  };

  const handleDirectRange = (s: string, e: string) => {
    setStart(s);
    setEnd(e);
    if (s.slice(0, 4) === e.slice(0, 4)) {
      setYear(s.slice(0, 4));
      setMonth(s.slice(5, 7) === e.slice(5, 7) ? s.slice(5, 7) : '');
    } else {
      setYear('');
      setMonth('');
    }
  };

  const handleReset = () => {
    setYear('');
    setMonth('');
    setStart(FULL_START);
    setEnd(FULL_END);
  };

  useEffect(() => {
    api.regimeModel().then(setModel).catch(() => {});
    api.dataNotes().then(setNotes).catch(() => {});
  }, []);

  useEffect(() => {
    if (tab !== 'overall') return;
    api.correlations(start, end, freq, returnType).then(setCorr).catch(() => {});
  }, [tab, start, end, freq, returnType]);

  useEffect(() => {
    if (tab !== 'overall') return;
    api.summary(start, end, crudeBasisGlobal).then(setSummary).catch(() => {});
  }, [tab, start, end, crudeBasisGlobal]);

  useEffect(() => {
    if (tab !== 'overall') return;
    api.rolling(start, end, rollingWindow, crudeBasisGlobal, returnType).then(setRollingData).catch(() => {});
  }, [tab, start, end, rollingWindow, crudeBasisGlobal, returnType]);

  useEffect(() => {
    if (tab !== 'overall') return;
    api.qaSummary(start, end).then(setQaSummary).catch(() => {});
  }, [tab, start, end]);

  useEffect(() => {
    if (tab !== 'overall') return;
    let active = true;
    setSeriesLoading(true);
    api
      .normalizedSeries(start, end, seriesMode)
      .then((res) => {
        if (active) setSeries(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setSeriesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab, start, end, seriesMode]);

  useEffect(() => {
    if (tab === 'overall') return;
    const driver = tab === 'fx-crude' ? fxCrudeDriver : tab === 'crude-nifty' ? crudeBasis : 'usd_inr';
    const target = tab === 'fx-crude' ? fxCrudeTarget : tab === 'crude-nifty' ? crudeEquity : fxEquity;
    const basis: CrudeBasis = driver === 'brent_usd' ? 'usd' : 'inr';
    let active = true;
    setPairLoading(true);
    api
      .pair(driver, target, start, end, rollingWindow, returnType)
      .then((res) => {
        if (active) setPairData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setPairLoading(false);
      });
    api
      .regimes(start, end, 'weekly', basis, returnType)
      .then((res) => {
        if (active) setRegimesData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [tab, start, end, fxCrudeDriver, fxCrudeTarget, crudeBasis, crudeEquity, fxEquity, rollingWindow, returnType]);

  return (
    <div className="min-h-screen bg-bg text-ink">
      {/* Minimal sticky dark header with 4 tabs */}
      <header className="sticky top-0 z-30 border-b hairline bg-bg/95 backdrop-blur-sm">
        <div className="mx-auto max-w-[1380px] px-5 lg:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <span className="font-medium text-[14px] text-ink whitespace-nowrap">
              Crude · Rupee · Nifty
            </span>
            <nav className="flex items-center gap-1" aria-label="Dashboards">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`px-3 h-8 rounded-[7px] text-[13px] whitespace-nowrap transition-colors ${
                    tab === t.id ? 'bg-raised text-ink font-medium' : 'text-ink3 hover:text-ink2'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 text-[12px]">
            <button
              onClick={() => setAiOpen(true)}
              className="h-8 px-2.5 rounded-[7px] border hairline bg-panel text-ink2 hover:text-ink hover:bg-raised flex items-center gap-1.5 transition-colors"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ask AI</span>
            </button>
            <button
              onClick={() => setDataOpen(true)}
              className="h-8 px-2.5 rounded-[7px] border hairline bg-panel text-ink2 hover:text-ink hover:bg-raised flex items-center gap-1.5 transition-colors"
            >
              <Database className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Data</span>
            </button>
          </div>
        </div>

        {/* Clean date bar: EVERY year (2016–2026), EVERY month (Jan–Dec), ANY exact day */}
        <div className="border-t hairline bg-panel/70">
          <div className="mx-auto max-w-[1380px] px-5 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={year}
                onChange={(e) => handleYearChange(e.target.value)}
                aria-label="Select year"
                className="h-7 px-2 rounded-[6px] border hairline bg-bg text-ink font-mono focus:outline-none focus:border-accent"
              >
                <option value="">All years (2016–2026)</option>
                {YEARS.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>

              <select
                value={month}
                onChange={(e) => handleMonthChange(e.target.value)}
                aria-label="Select month"
                className="h-7 px-2 rounded-[6px] border hairline bg-bg text-ink font-mono focus:outline-none focus:border-accent"
              >
                <option value="">All months</option>
                {MONTHS.map((m) => (
                  <option key={m.v} value={m.v}>{m.l}</option>
                ))}
              </select>

              <div className="flex items-center gap-1.5 h-7 px-2 rounded-[6px] border hairline bg-bg font-mono tabular">
                <input
                  type="date"
                  value={start}
                  min={FULL_START}
                  max={end}
                  onChange={(e) => handleDirectRange(e.target.value, end)}
                  aria-label="Start date"
                  className="bg-transparent text-ink2 focus:outline-none"
                />
                <span className="text-ink3">→</span>
                <input
                  type="date"
                  value={end}
                  min={start}
                  max={FULL_END}
                  onChange={(e) => handleDirectRange(start, e.target.value)}
                  aria-label="End date"
                  className="bg-transparent text-ink2 focus:outline-none"
                />
              </div>

              {isFiltered && (
                <button
                  onClick={handleReset}
                  className="h-7 px-2 rounded-[6px] text-ink3 hover:text-ink hover:bg-raised flex items-center gap-1 transition-colors"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              )}

              <div className="flex rounded-[6px] border hairline bg-bg p-0.5 text-[11px] font-mono">
                <button
                  onClick={() => setReturnType('log')}
                  className={`px-2 h-6 rounded-[4px] transition-colors ${
                    returnType === 'log' ? 'bg-raised text-ink font-medium' : 'text-ink3 hover:text-ink2'
                  }`}
                >
                  Log ret
                </button>
                <button
                  onClick={() => setReturnType('pct')}
                  className={`px-2 h-6 rounded-[4px] transition-colors ${
                    returnType === 'pct' ? 'bg-raised text-ink font-medium' : 'text-ink3 hover:text-ink2'
                  }`}
                >
                  % ret
                </button>
              </div>
            </div>

            <span className="text-[11px] font-mono text-ink3 tabular">
              {start} to {end}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1380px] px-5 lg:px-8 py-6">
        {tab === 'overall' && (
          <OverallView
            summary={summary}
            rolling={rollingData}
            qaSummary={qaSummary}
            crudeBasis={crudeBasisGlobal}
            onCrudeBasisChange={setCrudeBasisGlobal}
            rollingWindow={rollingWindow}
            onRollingWindowChange={setRollingWindow}
            returnType={returnType}
            corr={corr}
            series={series}
            seriesLoading={seriesLoading}
            seriesMode={seriesMode}
            onSeriesModeChange={setSeriesMode}
            start={start}
            end={end}
            freq={freq}
            onFreqChange={setFreq}
          />
        )}

        {tab === 'fx-crude' && (
          <PairDashboardView
            title={
              fxCrudeTarget === 'usd_inr'
                ? 'USD/INR ↔ Brent Crude'
                : fxCrudeTarget === 'nifty_50'
                  ? 'Brent Crude ↔ Nifty 50'
                  : 'Brent Crude ↔ Nifty 500'
            }
            subtitle={
              fxCrudeTarget === 'usd_inr'
                ? 'Does higher crude weaken the rupee? Daily link is near zero; 2026 supply shock pushed 60d r to +0.44.'
                : 'Switch between USD/INR and Nifty to compare how crude relates to the rupee versus Indian equities.'
            }
            data={pairData}
            regimesData={regimesData}
            rollingWindow={rollingWindow}
            onRollingWindowChange={setRollingWindow}
            loading={pairLoading}
            start={start}
            end={end}
            selectedYear={year}
            onSelectRange={handleDirectRange}
            driverOptions={[
              { value: 'brent_usd', label: 'Brent (USD)' },
              { value: 'brent_inr', label: 'Brent (INR)' },
            ]}
            driverValue={fxCrudeDriver}
            onDriverChange={setFxCrudeDriver}
            targetOptions={[
              { value: 'usd_inr', label: 'USD/INR' },
              { value: 'nifty_50', label: 'Nifty 50' },
              { value: 'nifty_500', label: 'Nifty 500' },
            ]}
            targetValue={fxCrudeTarget}
            onTargetChange={setFxCrudeTarget}
            caveat={
              fxCrudeTarget === 'usd_inr'
                ? 'Note: Brent (INR) = Brent (USD) × USD/INR mechanically embeds USD/INR, so use Brent (USD) to measure true oil → rupee co-movement.'
                : 'Positive full-sample monthly r reflects demand shocks (e.g., 2020–21). Rising-crude weeks and 2026 supply stress flip sharply negative.'
            }
          />
        )}

        {tab === 'crude-nifty' && (
          <PairDashboardView
            title={
              crudeEquity === 'usd_inr'
                ? 'Brent Crude ↔ USD/INR'
                : 'Brent Crude ↔ Nifty 50 / Nifty 500'
            }
            subtitle="Compare dollar vs rupee-priced crude against USD/INR, large caps, or broader equities across regimes."
            data={pairData}
            regimesData={regimesData}
            rollingWindow={rollingWindow}
            onRollingWindowChange={setRollingWindow}
            loading={pairLoading}
            start={start}
            end={end}
            selectedYear={year}
            onSelectRange={handleDirectRange}
            driverOptions={[
              { value: 'brent_inr', label: '₹ Crude' },
              { value: 'brent_usd', label: '$ Crude' },
            ]}
            driverValue={crudeBasis}
            onDriverChange={setCrudeBasis}
            targetOptions={[
              { value: 'nifty_50', label: 'Nifty 50' },
              { value: 'nifty_500', label: 'Nifty 500' },
              { value: 'usd_inr', label: 'USD/INR' },
            ]}
            targetValue={crudeEquity}
            onTargetChange={setCrudeEquity}
            caveat={
              crudeEquity === 'usd_inr'
                ? 'Note: Brent (INR) = Brent (USD) × USD/INR mechanically embeds USD/INR, so use $ Crude to measure true oil → rupee co-movement.'
                : 'Positive full-sample monthly r reflects demand shocks (e.g., 2020–21). Rising-crude weeks and 2026 supply stress flip sharply negative.'
            }
          />
        )}

        {tab === 'fx-nifty' && (
          <PairDashboardView
            title="USD/INR ↔ Nifty 50 / Nifty 500"
            subtitle="India's most reliable macro equity-stress signal — negative in all 11 calendar years."
            data={pairData}
            regimesData={regimesData}
            rollingWindow={rollingWindow}
            onRollingWindowChange={setRollingWindow}
            loading={pairLoading}
            start={start}
            end={end}
            selectedYear={year}
            onSelectRange={handleDirectRange}
            targetOptions={[
              { value: 'nifty_50', label: 'Nifty 50' },
              { value: 'nifty_500', label: 'Nifty 500' },
            ]}
            targetValue={fxEquity}
            onTargetChange={setFxEquity}
            caveat="Timezone caveat: Fed H.10 USD/INR prints at 12:00 ET (~6h after NSE closes at 15:30 IST), explaining part of the small lag-1 Granger spillover."
          />
        )}
      </main>

      <AiDrawer open={aiOpen} onClose={() => setAiOpen(false)} model={model} />
      <DataDrawer open={dataOpen} onClose={() => setDataOpen(false)} notes={notes} />
    </div>
  );
}
