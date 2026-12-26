import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Download, X } from 'lucide-react';
import { api, DataNotesResponse, QueryResponse, RegimeModelResponse } from '../api';

const EXAMPLES = [
  'What was the 60-day correlation between crude and Nifty 500 in March 2022?',
  'Is Brent in INR a better signal than USD for Nifty 50?',
  'Does USD/INR lead Nifty 50?',
  'Compare Nifty 50 vs Nifty 500 beta to USD/INR in 2026',
];

export const AiDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  model: RegimeModelResponse | null;
}> = ({ open, onClose, model }) => {
  const [question, setQuestion] = useState(EXAMPLES[0]);
  const [res, setRes] = useState<QueryResponse | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const submit = async (q?: string) => {
    const text = (q ?? question).trim();
    if (!text) return;
    if (q) setQuestion(q);
    setLoading(true);
    try {
      setRes(await api.ask(text));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]" onClick={onClose}>
      <div
        className="w-full max-w-lg bg-panel border-l hairline h-full overflow-y-auto p-6 space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-medium text-ink">Ask AI & stress model</h2>
            <p className="text-[12px] text-ink3">Verified Pandas query engine + out-of-sample ML check</p>
          </div>
          <button onClick={onClose} className="h-8 w-8 rounded-[6px] flex items-center justify-center text-ink3 hover:text-ink hover:bg-raised">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question"
            className="flex-1 h-10 px-3 rounded-[8px] border hairline bg-bg text-[13px] text-ink placeholder:text-ink3 focus:outline-none focus:border-accent"
          />
          <button type="submit" disabled={loading} className="h-10 px-4 rounded-[8px] bg-accent text-bg text-[13px] font-medium flex items-center gap-1">
            {loading ? '...' : 'Ask'}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {EXAMPLES.map((ex) => (
            <button key={ex} onClick={() => submit(ex)} className="text-left text-[12px] px-2.5 py-1 rounded-[6px] border hairline bg-bg text-ink2 hover:bg-raised">
              {ex}
            </button>
          ))}
        </div>

        {res && (
          <div className="surface-card p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[13px] text-ink leading-relaxed">{res.answer}</p>
              {res.verified && (
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-pos shrink-0">
                  <CheckCircle2 className="h-3.5 w-3.5" /> OK
                </span>
              )}
            </div>
            {res.metrics && res.metrics.length > 0 && (
              <div className="grid grid-cols-2 gap-2 pt-2 border-t hairline">
                {res.metrics.map((m) => (
                  <div key={m.label} className="bg-bg rounded-[6px] px-2.5 py-2 border hairline">
                    <div className="text-[11px] text-ink3">{m.label}</div>
                    <div className="font-mono text-[13px] text-ink tabular">{m.value}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {model && (
          <div className="pt-4 border-t hairline space-y-3">
            <h3 className="text-[14px] font-medium text-ink">Out-of-sample stress model (2023–2026)</h3>
            <div className="grid grid-cols-3 gap-2">
              <div className="surface-card p-3">
                <div className="text-[11px] text-ink3">ROC-AUC</div>
                <div className="font-mono text-[20px] font-medium text-ink tabular">{model.metrics_oos.roc_auc.toFixed(3)}</div>
              </div>
              <div className="surface-card p-3">
                <div className="text-[11px] text-ink3">Accuracy</div>
                <div className="font-mono text-[20px] font-medium text-ink tabular">{(model.metrics_oos.accuracy * 100).toFixed(1)}%</div>
              </div>
              <div className="surface-card p-3">
                <div className="text-[11px] text-ink3">Signal</div>
                <div className="font-mono text-[20px] font-medium text-neg tabular">{(model.latest_signal.stress_probability * 100).toFixed(0)}%</div>
              </div>
            </div>
            <p className="text-[12px] text-ink2 leading-relaxed">{model.verdict}</p>
            <p className="text-[11px] text-ink3 font-mono">
              Target: {model.target_definition}. Baseline (always calm): {(model.metrics_oos.always_calm_accuracy * 100).toFixed(1)}%.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export const DataDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  notes: DataNotesResponse | null;
}> = ({ open, onClose, notes }) => {
  if (!open) return null;
  const log = notes?.cleaning_log;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]" onClick={onClose}>
      <div
        className="w-full max-w-2xl bg-panel border-l hairline h-full overflow-y-auto p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-medium text-ink">Sources, alignment & data dictionary</h2>
            <p className="text-[12px] text-ink3 font-mono">
              {log
                ? `${log.aligned_common_trading_days.toLocaleString()} days · ${log.aligned_date_min} to ${log.aligned_date_max}${
                    log.generated_at_utc ? ` · refreshed ${log.generated_at_utc.slice(0, 10)}` : ''
                  }`
                : ''}
            </p>
          </div>
          <button onClick={onClose} className="h-8 w-8 rounded-[6px] flex items-center justify-center text-ink3 hover:text-ink hover:bg-raised">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2 text-[12px]">
          {[
            { file: 'market_daily.csv', label: 'Daily CSV' },
            { file: 'market_analysis_dataset.xlsx', label: 'Excel workbook' },
            { file: 'data_dictionary.csv', label: 'Dictionary CSV' },
            { file: 'cleaning_log.json', label: 'Audit JSON' },
          ].map((dl) => (
            <a
              key={dl.file}
              href={`/api/download/${dl.file}`}
              download
              className="inline-flex items-center gap-1.5 px-3 h-8 rounded-[8px] border hairline bg-bg text-ink2 hover:bg-raised hover:text-ink transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              {dl.label}
            </a>
          ))}
        </div>

        {log && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px] text-ink2">
            <div className="surface-card p-3.5 space-y-1.5">
              <div className="font-medium text-ink">Holiday alignment</div>
              <p className="leading-relaxed">{log.calendar_alignment_method}</p>
              <p className="font-mono text-[11px] text-ink3">
                Dropped {log.holiday_mismatches.nse_days_dropped_missing_fred_brent_or_fx} NSE · {log.holiday_mismatches.fred_days_dropped_missing_nse} FRED days
              </p>
            </div>
            <div className="surface-card p-3.5 space-y-1.5">
              <div className="font-medium text-ink">Index: {log.index_version_note.used}</div>
              <p className="leading-relaxed">{log.index_version_note.why}</p>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="text-ink3 border-b hairline text-left">
                <th className="font-normal py-2 pr-3">Field</th>
                <th className="font-normal py-2 pr-3">Source</th>
                <th className="font-normal py-2 pr-3">Unit</th>
                <th className="font-normal py-2">Derivation</th>
              </tr>
            </thead>
            <tbody className="divide-y hairline">
              {(notes?.data_dictionary ?? []).map((row) => (
                <tr key={row.field}>
                  <td className="py-2 pr-3 font-mono text-ink whitespace-nowrap">{row.field}</td>
                  <td className="py-2 pr-3 text-ink2 whitespace-nowrap">{row.source}</td>
                  <td className="py-2 pr-3 text-ink3 whitespace-nowrap">{row.unit}</td>
                  <td className="py-2 text-ink2">{row.derivation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {log && (
          <ul className="text-[12px] text-ink3 space-y-1.5 list-disc pl-4 border-t hairline pt-3">
            {log.known_limits.map((lim, i) => (
              <li key={i} className="leading-relaxed">{lim}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
