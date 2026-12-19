import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ConnectionCheckResponse,
  FogIntensity,
  LiveEventItem,
  StationTrainItem,
  TrainRecord,
  apiClient,
} from './api/client';
import { SignalLightIcon } from './components/Icons';
import { StationBoard } from './components/StationBoard';
import { TrainCombobox } from './components/TrainCombobox';
import { TicketResult } from './components/TicketResult';
import { TrainATimeline } from './components/TrainATimeline';
import { DepartureBoard } from './components/DepartureBoard';
import { AlertStrip } from './components/AlertStrip';
import { LiveActivity } from './components/LiveActivity';

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

export default function App() {
  const [lang, setLang] = useState<'en' | 'hi'>('en');

  // Form inputs (all fetched dynamically from AWS API)
  const [trainANo, setTrainANo] = useState<string>('12418');
  const [trainADetail, setTrainADetail] = useState<TrainRecord | null>(null);
  const [boardingCode, setBoardingCode] = useState<string>('NDLS');
  const [changeCode, setChangeCode] = useState<string>('CNB');
  const [destinationCode, setDestinationCode] = useState<string>('LKO');
  const [trainBNo, setTrainBNo] = useState<string>('12420');
  const [trainBDetail, setTrainBDetail] = useState<TrainRecord | null>(null);
  const [onwardTrains, setOnwardTrains] = useState<StationTrainItem[]>([]);

  const [minutesNeeded, setMinutesNeeded] = useState<number>(10);
  const [travelDate, setTravelDate] = useState<string>(() => todayIsoDate());
  const [fogIntensity, setFogIntensity] = useState<FogIntensity>('dense');

  // API & UI states
  const [offline, setOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<ConnectionCheckResponse | null>(null);
  const [evaluatedMeta, setEvaluatedMeta] = useState<{
    trainANo: string;
    trainBNo: string;
    boardingCode: string;
    changeCode: string;
    destinationCode: string;
  } | null>(null);

  // Live Activity events from DynamoDB (/events)
  const [events, setEvents] = useState<LiveEventItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState<boolean>(false);

  useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const refreshEvents = useCallback(async () => {
    setEventsLoading(true);
    try {
      const res = await apiClient.getEvents();
      setEvents(res.events || []);
    } catch {
      // Keep previous events if offline
    } finally {
      setEventsLoading(false);
    }
  }, []);

  // Load initial fog config & events
  useEffect(() => {
    apiClient
      .getFogConfig()
      .then((cfg) => setFogIntensity(cfg.intensity))
      .catch(() => {});
    refreshEvents();
  }, [refreshEvents]);

  // Fetch Train A full stops when trainANo changes
  useEffect(() => {
    if (!trainANo) {
      setTrainADetail(null);
      return;
    }
    let cancelled = false;
    apiClient
      .getTrain(trainANo)
      .then(({ train }) => {
        if (cancelled) return;
        setTrainADetail(train);
        const validBoard = train.stops.slice(0, -1).some((s) => s.code === boardingCode);
        const nextBoard = validBoard ? boardingCode : train.stops[0]?.code || '';
        if (nextBoard !== boardingCode) setBoardingCode(nextBoard);

        const bIdx = train.stops.findIndex((s) => s.code === nextBoard);
        const rem = bIdx >= 0 ? train.stops.slice(bIdx + 1) : train.stops.slice(1);
        if (rem.length > 0 && !rem.some((s) => s.code === changeCode)) {
          setChangeCode(rem[0].code);
        }
      })
      .catch((err) => {
        if (!cancelled) setApiError((err as Error).message);
      });
    return () => {
      cancelled = true;
    };
  }, [trainANo]);

  // Fetch Train B full stops when trainBNo changes
  useEffect(() => {
    if (!trainBNo) {
      setTrainBDetail(null);
      return;
    }
    let cancelled = false;
    apiClient
      .getTrain(trainBNo)
      .then(({ train }) => {
        if (!cancelled) setTrainBDetail(train);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [trainBNo]);

  const boardingOptions = useMemo(
    () => (trainADetail ? trainADetail.stops.slice(0, -1) : []),
    [trainADetail]
  );

  const changeOptions = useMemo(() => {
    if (!trainADetail) return [];
    const idx = trainADetail.stops.findIndex((s) => s.code === boardingCode);
    return idx >= 0 ? trainADetail.stops.slice(idx + 1) : trainADetail.stops.slice(1);
  }, [trainADetail, boardingCode]);

  const changeStop = useMemo(
    () => trainADetail?.stops.find((s) => s.code === changeCode),
    [trainADetail, changeCode]
  );

  // Fetch onward trains at changeCode -> destinationCode
  useEffect(() => {
    if (!changeCode || !changeStop) {
      setOnwardTrains([]);
      return;
    }
    let cancelled = false;
    apiClient
      .getStationTrains(changeCode, changeStop.arr, destinationCode)
      .then((res) => {
        if (cancelled) return;
        const list = res.trains.filter((t) => t.number !== trainANo);
        setOnwardTrains(list);
        if (list.length > 0 && !list.some((t) => t.number === trainBNo)) {
          setTrainBNo(list[0].number);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [changeCode, changeStop, destinationCode, trainANo]);

  const runCheck = useCallback(
    async (silent = false) => {
      if (!trainANo || !changeCode || !trainBNo || !destinationCode) {
        setApiError('Please select Train A, Change station, Destination, and Train B.');
        return;
      }
      if (!silent) setLoading(true);
      setApiError(null);

      try {
        const res = await apiClient.checkConnection({
          trainA: trainANo,
          changeStation: changeCode,
          trainB: trainBNo,
          destination: destinationCode,
          minutesNeeded,
          date: travelDate,
        });
        setResult(res);
        setEvaluatedMeta({
          trainANo,
          trainBNo,
          boardingCode,
          changeCode,
          destinationCode,
        });
        refreshEvents();
      } catch (err) {
        setApiError((err as Error).message || 'Train data is patchy right now.');
      } finally {
        setLoading(false);
      }
    },
    [
      trainANo,
      boardingCode,
      changeCode,
      trainBNo,
      destinationCode,
      minutesNeeded,
      travelDate,
      refreshEvents,
    ]
  );

  // Initial check
  useEffect(() => {
    runCheck(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto re-check every 30s
  useEffect(() => {
    if (!evaluatedMeta) return;
    const id = window.setInterval(() => {
      runCheck(true);
    }, 30000);
    return () => window.clearInterval(id);
  }, [runCheck, evaluatedMeta]);

  async function handleFogChange(next: FogIntensity) {
    setFogIntensity(next);
    try {
      await apiClient.setFogConfig(next);
      refreshEvents();
      if (evaluatedMeta) runCheck(true);
    } catch (err) {
      setApiError((err as Error).message);
    }
  }

  function handleClearForm() {
    setTrainANo('');
    setTrainADetail(null);
    setBoardingCode('');
    setChangeCode('');
    setTrainBNo('');
    setTrainBDetail(null);
    setResult(null);
    setEvaluatedMeta(null);
    setApiError(null);
  }

  const boardingStop = trainADetail?.stops.find((s) => s.code === boardingCode);
  const destStop = trainBDetail?.stops.find((s) => s.code === destinationCode);

  const trainBFixedOptions = useMemo(
    () =>
      onwardTrains.map((t) => ({
        number: t.number,
        name: t.name,
        route: `${t.fromCode} to ${t.toCode}`,
        dep: t.dep,
      })),
    [onwardTrains]
  );

  return (
    <div className="min-h-screen bg-paper text-ink">
      {/* Full-width Railway Blue Header (64px) */}
      <header className="bg-railBlue text-white h-16 border-b-2 border-ink">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <SignalLightIcon className="w-6 h-6 text-white shrink-0" />
            <span className="font-display font-bold text-[28px] leading-none tracking-wide uppercase">
              FOG MODE
            </span>
          </div>

          <div
            role="group"
            aria-label="Language"
            className="inline-flex bg-[#082B52] border border-white/30 rounded-[6px] p-0.5"
          >
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`min-h-[36px] px-3 rounded-[4px] text-[13px] font-semibold transition-colors ${
                lang === 'en' ? 'bg-railYellow text-ink' : 'text-white/85 hover:text-white'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLang('hi')}
              className={`min-h-[36px] px-3 rounded-[4px] text-[13px] font-semibold transition-colors ${
                lang === 'hi' ? 'bg-railYellow text-ink' : 'text-white/85 hover:text-white'
              }`}
            >
              हिन्दी
            </button>
          </div>
        </div>
      </header>

      {offline && (
        <div
          role="alert"
          className="bg-stampRed text-white text-[14px] font-semibold px-4 py-2 text-center"
        >
          You are offline. Showing the last timetable estimate.
        </div>
      )}

      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12">
        <main className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* LEFT COLUMN (5/12) */}
          <aside className="lg:col-span-5 bg-card border-[1.5px] border-ink rounded-[6px] p-6 space-y-6">
            <div className="flex items-baseline justify-between border-b border-rule pb-4">
              <h1 className="font-display font-bold text-[28px] leading-none uppercase text-ink">
                {lang === 'hi' ? 'अपनी यात्रा चुनें' : 'Plan your transfer'}
              </h1>
              <button
                type="button"
                onClick={handleClearForm}
                className="text-[13px] font-semibold text-railBlue hover:underline"
              >
                {lang === 'hi' ? 'साफ़ करें' : 'Clear'}
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runCheck(false);
              }}
              className="space-y-6"
            >
              {/* Step 1 */}
              <div className="space-y-4">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-display font-bold text-[28px] leading-none text-railBlue">
                    1
                  </span>
                  <h2 className="text-[18px] font-semibold text-ink">
                    {lang === 'hi' ? 'पहली ट्रेन (आने वाली)' : 'Incoming train'}
                  </h2>
                </div>

                <TrainCombobox
                  id="train-a-input"
                  label={lang === 'hi' ? 'ट्रेन चुनें (5,208 ट्रेनें)' : 'Train A (5,208 trains)'}
                  selectedTrain={
                    trainADetail
                      ? {
                          number: trainADetail.number,
                          name: trainADetail.name,
                          route: `${trainADetail.stops[0]?.station} to ${
                            trainADetail.stops[trainADetail.stops.length - 1]?.station
                          }`,
                        }
                      : null
                  }
                  onSelect={(num) => setTrainANo(num)}
                />

                {trainADetail && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="boarding-select" className="block text-[13px] font-medium text-muted mb-1">
                        Boarding station
                      </label>
                      <select
                        id="boarding-select"
                        value={boardingCode}
                        onChange={(e) => setBoardingCode(e.target.value)}
                        className="w-full min-h-[44px] px-3 bg-card border border-rule rounded-[6px] text-[14px] text-ink focus:outline-none focus:border-ink"
                      >
                        {boardingOptions.map((s) => (
                          <option key={s.code} value={s.code}>
                            {s.station} ({s.dep})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="change-select" className="block text-[13px] font-medium text-muted mb-1">
                        Change at
                      </label>
                      <select
                        id="change-select"
                        value={changeCode}
                        onChange={(e) => setChangeCode(e.target.value)}
                        className="w-full min-h-[44px] px-3 bg-card border border-rule rounded-[6px] text-[14px] text-ink focus:outline-none focus:border-ink"
                      >
                        {changeOptions.map((s) => (
                          <option key={s.code} value={s.code}>
                            {s.station} ({s.arr})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {boardingStop && (
                  <StationBoard
                    stationName={boardingStop.station}
                    stationCode={boardingStop.code}
                    caption="Boarding at"
                  />
                )}
              </div>

              <div className="flex flex-col items-center gap-2" aria-hidden="true">
                <div className="h-5 border-l-2 border-dotted border-ink" />
              </div>

              {changeStop && (
                <>
                  <StationBoard
                    stationName={changeStop.station}
                    stationCode={changeStop.code}
                    caption="Change trains at"
                  />
                  <div className="flex flex-col items-center gap-2" aria-hidden="true">
                    <div className="h-5 border-l-2 border-dotted border-ink" />
                  </div>
                </>
              )}

              {/* Step 2 */}
              <div className="space-y-4">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-display font-bold text-[28px] leading-none text-railBlue">
                    2
                  </span>
                  <h2 className="text-[18px] font-semibold text-ink">
                    {lang === 'hi' ? 'दूसरी ट्रेन (आगे की यात्रा)' : 'Onward train'}
                  </h2>
                </div>

                <div>
                  <label htmlFor="dest-input" className="block text-[13px] font-medium text-muted mb-1">
                    Final destination code (e.g. LKO, PNBE, BSB)
                  </label>
                  <input
                    id="dest-input"
                    value={destinationCode}
                    onChange={(e) => setDestinationCode(e.target.value.toUpperCase())}
                    placeholder="LKO"
                    className="w-full min-h-[44px] px-3 bg-card border border-rule rounded-[6px] text-[14px] uppercase text-ink focus:outline-none focus:border-ink"
                  />
                </div>

                <TrainCombobox
                  id="train-b-input"
                  label={lang === 'hi' ? 'दूसरी ट्रेन चुनें' : 'Train B'}
                  fixedOptions={trainBFixedOptions}
                  selectedTrain={
                    trainBDetail
                      ? {
                          number: trainBDetail.number,
                          name: trainBDetail.name,
                          route: `${changeCode} to ${destinationCode}`,
                        }
                      : null
                  }
                  onSelect={(num) => setTrainBNo(num)}
                />

                {destStop && (
                  <StationBoard
                    stationName={destStop.station}
                    stationCode={destStop.code}
                    caption="Arriving at"
                  />
                )}
              </div>

              {/* Step 3 */}
              <div className="space-y-4 pt-2 border-t border-rule">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-display font-bold text-[28px] leading-none text-railBlue">
                    3
                  </span>
                  <h2 className="text-[18px] font-semibold text-ink">
                    {lang === 'hi' ? 'समय और कोहरे की स्थिति' : 'Transfer & fog'}
                  </h2>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[14px]">
                    <label htmlFor="minutes-slider" className="font-medium text-ink">
                      Minutes needed to change platforms
                    </label>
                    <span className="font-semibold tabular-nums text-railBlue">
                      {minutesNeeded} min
                    </span>
                  </div>
                  <input
                    id="minutes-slider"
                    type="range"
                    min={5}
                    max={30}
                    step={1}
                    value={minutesNeeded}
                    onChange={(e) => setMinutesNeeded(Number(e.target.value))}
                    className="w-full accent-[#0B3C73] min-h-[36px] cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="travel-date" className="block text-[13px] font-medium text-muted mb-1">
                      Travel date
                    </label>
                    <input
                      id="travel-date"
                      type="date"
                      value={travelDate}
                      onChange={(e) => setTravelDate(e.target.value)}
                      className="w-full min-h-[44px] px-3 bg-card border border-rule rounded-[6px] text-[14px] tabular-nums text-ink focus:outline-none focus:border-ink"
                    />
                  </div>

                  <div>
                    <span className="block text-[13px] font-medium text-muted mb-1">
                      Fog intensity (AWS)
                    </span>
                    <div
                      role="group"
                      aria-label="Fog intensity"
                      className="grid grid-cols-3 border border-rule rounded-[6px] overflow-hidden bg-card"
                    >
                      {(['clear', 'light', 'dense'] as FogIntensity[]).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => handleFogChange(lvl)}
                          className={`min-h-[44px] text-[13px] font-semibold capitalize transition-colors ${
                            fogIntensity === lvl
                              ? 'bg-railYellow text-ink'
                              : 'text-muted hover:text-ink'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {apiError && (
                <div
                  role="alert"
                  className="border border-stampRed bg-[#FBE9E7] px-3.5 py-2.5 rounded-[6px] text-[14px] text-stampRed font-medium"
                >
                  {apiError}
                </div>
              )}

              <button
                type="submit"
                className="w-full h-[52px] bg-railBlue hover:bg-[#082E59] active:translate-y-[1px] text-white font-semibold text-[16px] rounded-[6px] transition-all"
              >
                {lang === 'hi' ? 'कनेक्शन जाँचें' : 'Check my connection'}
              </button>

              <p className="text-[12px] text-muted text-center">
                Sample timetable, verify before travel
              </p>
            </form>
          </aside>

          {/* RIGHT COLUMN (7/12) */}
          <div className="lg:col-span-7 lg:sticky lg:top-6 space-y-8">
            {loading ? (
              <div
                aria-busy="true"
                className="bg-card border-[1.5px] border-ink rounded-[6px] p-6 space-y-4 ticket-shadow"
              >
                <div className="h-5 w-36 bg-zebra animate-pulse rounded-[4px]" />
                <div className="h-14 w-full bg-zebra animate-pulse rounded-[4px]" />
                <div className="h-24 w-full bg-zebra animate-pulse rounded-[4px]" />
              </div>
            ) : !result || !evaluatedMeta ? (
              <div className="bg-card border-[1.5px] border-ink rounded-[6px] p-8 ticket-shadow text-center space-y-2">
                <span className="text-[13px] font-medium text-muted block">
                  Your ticket stub
                </span>
                <h2 className="font-display font-bold text-[32px] uppercase text-ink">
                  Select Train A and Train B on the left
                </h2>
                <p className="text-[15px] text-muted max-w-md mx-auto">
                  Search any of the 5,212 Indian Railways trains on the left, then press Check my connection.
                </p>
              </div>
            ) : (
              <>
                <TicketResult
                  data={result}
                  trainANo={evaluatedMeta.trainANo}
                  trainBNo={evaluatedMeta.trainBNo}
                  lang={lang}
                />

                <TrainATimeline
                  trainNumber={evaluatedMeta.trainANo}
                  trainName={result.trainAName}
                  stops={result.trainAStops}
                  boardingCode={evaluatedMeta.boardingCode}
                  changeCode={evaluatedMeta.changeCode}
                  delayA={result.delayA}
                />

                <DepartureBoard
                  title={lang === 'hi' ? 'आगे की उपलब्ध ट्रेनें' : 'Next trains you can take'}
                  changeCode={evaluatedMeta.changeCode}
                  destinationCode={evaluatedMeta.destinationCode}
                  options={result.nextOptions}
                  loading={loading}
                />

                <AlertStrip
                  trainA={evaluatedMeta.trainANo}
                  trainB={evaluatedMeta.trainBNo}
                  changeStation={evaluatedMeta.changeCode}
                  destination={evaluatedMeta.destinationCode}
                  minutesNeeded={minutesNeeded}
                  onEventRefresh={refreshEvents}
                />
              </>
            )}
          </div>
        </main>

        {/* Real AWS LIVE ACTIVITY Log */}
        <footer className="pt-4 border-t border-rule">
          <LiveActivity
            events={events}
            loading={eventsLoading}
            onRefresh={refreshEvents}
          />
        </footer>
      </div>
    </div>
  );
}
