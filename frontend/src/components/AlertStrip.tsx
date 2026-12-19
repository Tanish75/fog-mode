import { useEffect, useState } from 'react';
import { apiClient } from '../api/client';

interface AlertStripProps {
  trainA: string;
  trainB: string;
  changeStation: string;
  destination: string;
  minutesNeeded: number;
  onEventRefresh: () => void;
}

type AlertStatus = 'PENDING_CONFIRMATION' | 'ACTIVE' | 'TRIGGERED' | 'EXPIRED' | 'UNSUBSCRIBED';

export function AlertStrip({
  trainA,
  trainB,
  changeStation,
  destination,
  minutesNeeded,
  onEventRefresh,
}: AlertStripProps) {
  const [threshold, setThreshold] = useState<number>(10);
  const [email, setEmail] = useState<string>('');
  const [alertId, setAlertId] = useState<string | null>(null);
  const [status, setStatus] = useState<AlertStatus | null>(null);
  const [maskedEmail, setMaskedEmail] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState<boolean>(false);

  // Poll SNS confirmation status every 5s while PENDING_CONFIRMATION
  useEffect(() => {
    if (!alertId || status !== 'PENDING_CONFIRMATION') return;
    const id = window.setInterval(async () => {
      try {
        const res = await apiClient.getAlertStatus(alertId);
        if (res.alert.status !== status) {
          setStatus(res.alert.status);
          if (res.alert.status === 'ACTIVE') {
            setFeedback('Email confirmed! Your alert is now ACTIVE.');
            onEventRefresh();
          }
        }
      } catch {
        // Ignore transient poll error
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, [alertId, status, onEventRefresh]);

  async function handleArm(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) {
      setFeedback('Enter a valid email address.');
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiClient.createAlert({
        trainA,
        trainB,
        changeStation,
        destination,
        thresholdMin: threshold,
        minutesNeeded,
        contact: cleaned,
      });
      setAlertId(res.alert.alertId);
      setStatus(res.alert.status);
      setMaskedEmail(res.alert.contactMasked);
      setFeedback(
        res.alert.status === 'ACTIVE'
          ? `Alert active for ${res.alert.contactMasked}.`
          : 'Check your inbox and click Confirm Subscription (check spam folder too), then your alert becomes active.'
      );
      onEventRefresh();
    } catch (err) {
      setFeedback((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSendTest() {
    if (!alertId) return;
    setBusy(true);
    try {
      await apiClient.sendTestAlert(alertId);
      setFeedback(`Test email sent to ${maskedEmail}.`);
      onEventRefresh();
    } catch (err) {
      setFeedback((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleUnsubscribe() {
    if (!alertId) return;
    setBusy(true);
    try {
      await apiClient.unsubscribeAlert(alertId);
      setStatus('UNSUBSCRIBED');
      setAlertId(null);
      setFeedback('Unsubscribed and alert data deleted.');
      onEventRefresh();
    } catch (err) {
      setFeedback((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label="Email alert settings"
      className="bg-[#FFF7DC] border-[1.5px] border-ink rounded-[6px] p-4 space-y-3"
    >
      <form
        onSubmit={handleArm}
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-2 text-[15px] text-ink">
          <span className="font-medium">Warn me when margin drops below</span>
          <input
            aria-label="Margin threshold in minutes"
            type="number"
            min={0}
            max={60}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="w-16 min-h-[44px] px-2 text-center bg-card border border-ink rounded-[6px] font-semibold tabular-nums text-ink focus:outline-none focus:ring-2 focus:ring-railBlue"
          />
          <span className="font-medium">min</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <input
            aria-label="Email address for SNS alert"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="flex-1 sm:w-52 min-h-[44px] px-3 bg-card border border-rule rounded-[6px] text-[14px] text-ink focus:outline-none focus:border-ink"
          />
          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] px-5 bg-railBlue hover:bg-[#082E59] active:translate-y-[1px] text-white font-semibold text-[14px] rounded-[6px] transition-all disabled:opacity-50"
          >
            {busy ? 'Saving...' : alertId ? 'Update alert' : 'Warn me'}
          </button>
        </div>
      </form>

      {alertId && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-rule/80 text-[13px]">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full bg-card border border-ink font-semibold text-[12px]">
              {status}
            </span>
            <span className="text-muted">{maskedEmail}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSendTest}
              disabled={busy}
              className="min-h-[36px] px-3 rounded-[4px] border border-ink bg-card hover:bg-zebra font-semibold text-[12px] text-ink"
            >
              Send test email
            </button>
            <button
              type="button"
              onClick={handleUnsubscribe}
              disabled={busy}
              className="min-h-[36px] px-3 rounded-[4px] text-[12px] font-semibold text-stampRed hover:underline"
            >
              Unsubscribe
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <p className="text-[13px] font-medium text-ink" role="status">
          {feedback}
        </p>
      )}

      <p className="text-[12px] text-muted">
        Privacy: We store only your masked email and trip for 18 hours, and delete all data when you unsubscribe.
      </p>
    </section>
  );
}
