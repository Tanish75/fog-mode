import { useEffect, useState } from 'react';
import { TrainIndexItem, apiClient } from '../api/client';

interface TrainComboboxProps {
  id: string;
  label: string;
  selectedTrain: { number: string; name: string; route?: string } | null;
  /** Optional pre-filtered list (e.g., Train B from /stations/{code}/trains) */
  fixedOptions?: { number: string; name: string; route?: string; dep?: string }[];
  placeholder?: string;
  onSelect: (trainNumber: string) => void;
}

export function TrainCombobox({
  id,
  label,
  selectedTrain,
  fixedOptions,
  placeholder = 'Type train number, name, or station...',
  onSelect,
}: TrainComboboxProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<
    { number: string; name: string; route: string; dep?: string }[]
  >([]);
  const [totalCatalog, setTotalCatalog] = useState<number>(0);
  const [searching, setSearching] = useState(false);

  // Debounced (250ms) /trains/search for Train A, or local filter on fixedOptions for Train B
  useEffect(() => {
    if (!open) return;

    if (fixedOptions) {
      const q = query.trim().toLowerCase();
      const filtered = !q
        ? fixedOptions
        : fixedOptions.filter((t) =>
            `${t.number} ${t.name} ${t.route || ''}`.toLowerCase().includes(q)
          );
      setResults(
        filtered.map((f) => ({
          number: f.number,
          name: f.name,
          route: f.route || '',
          dep: f.dep,
        }))
      );
      setTotalCatalog(fixedOptions.length);
      return;
    }

    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await apiClient.searchTrains(query.trim(), 50);
        setResults(
          res.trains.map((t: TrainIndexItem) => ({
            number: t.number,
            name: t.name,
            route: `${t.fromCode} to ${t.toCode}`,
          }))
        );
        setTotalCatalog(res.totalCatalog);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [query, open, fixedOptions]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="block text-[13px] font-medium text-muted">
          {label}
        </label>
        {fixedOptions && (
          <span className="text-[12px] text-muted tabular-nums">
            {fixedOptions.length} connecting trains
          </span>
        )}
      </div>

      {selectedTrain ? (
        <div className="flex items-center justify-between gap-2 bg-zebra border-[1.5px] border-ink rounded-[6px] px-3 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-chip font-medium text-[13px] px-2.5 py-0.5 rounded-full bg-railBlue text-white shrink-0">
              {selectedTrain.number}
            </span>
            <div className="min-w-0">
              <div className="text-[15px] font-semibold text-ink truncate">
                {selectedTrain.name}
              </div>
              {selectedTrain.route && (
                <div className="text-[12px] text-muted truncate">
                  {selectedTrain.route}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onSelect('');
              setQuery('');
              setOpen(true);
            }}
            className="min-h-[36px] px-2.5 text-[13px] font-semibold text-railBlue hover:underline shrink-0"
          >
            Change
          </button>
        </div>
      ) : (
        <div className="relative">
          <input
            id={id}
            role="combobox"
            aria-expanded={open}
            aria-controls={`${id}-listbox`}
            aria-autocomplete="list"
            value={query}
            placeholder={placeholder}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 180)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            className="w-full min-h-[44px] px-3.5 bg-card border border-rule rounded-[6px] text-[15px] text-ink placeholder:text-muted focus:outline-none focus:border-ink"
          />

          {open && (
            <div
              id={`${id}-listbox`}
              role="listbox"
              className="absolute z-30 left-0 right-0 mt-1 max-h-64 overflow-y-auto bg-card border-[1.5px] border-ink rounded-[6px] divide-y divide-rule"
            >
              <div className="px-3.5 py-1.5 bg-zebra text-[11px] font-semibold text-muted flex justify-between">
                <span>
                  {searching
                    ? 'Searching timetable...'
                    : `${results.length} matches${totalCatalog ? ` of ${totalCatalog}` : ''}`}
                </span>
              </div>

              {results.length === 0 && !searching ? (
                <div className="px-3.5 py-3 text-[14px] text-muted">
                  No trains found
                </div>
              ) : (
                results.map((t) => (
                  <button
                    key={t.number}
                    type="button"
                    onMouseDown={() => {
                      onSelect(t.number);
                      setQuery('');
                      setOpen(false);
                    }}
                    className="w-full min-h-[48px] px-3.5 py-2.5 text-left hover:bg-zebra flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-chip font-medium text-[13px] text-railBlue">
                          {t.number}
                        </span>
                        <span className="text-[15px] font-semibold text-ink truncate">
                          {t.name}
                        </span>
                      </div>
                      <div className="text-[13px] text-muted truncate">{t.route}</div>
                    </div>
                    {t.dep && (
                      <span className="text-[13px] font-semibold text-ink tabular-nums shrink-0">
                        {t.dep}
                      </span>
                    )}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
