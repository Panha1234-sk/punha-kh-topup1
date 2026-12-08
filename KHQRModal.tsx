import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Check,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  buildTelegramOrderLink,
  formatKhr,
  TELEGRAM_HANDLE,
  type Lang,
} from '../data/catalog';
import {
  submitOrderPaymentRef,
  subscribeOrderById,
  type FirestoreOrder,
  type OrderStatus,
  type StoreSettings,
} from '../lib/firebase';
import { buildKhqrPayload, generateKhqrDataUrl } from '../lib/khqr';

interface KHQRModalProps {
  order: FirestoreOrder;
  settings: StoreSettings;
  lang: Lang;
  onClose: () => void;
}

interface BakongVerifiedInfo {
  ref: string;
  amount?: number;
  currency?: string;
}

const STATUS_LABELS: Record<OrderStatus, { km: string; en: string; cls: string }> = {
  pending_payment: {
    km: 'រង់ចាំការស្កេនបង់ប្រាក់',
    en: 'Waiting for Payment',
    cls: 'text-amber-300 border-amber-500/40 bg-amber-500/10',
  },
  verifying: {
    km: 'កំពុងផ្ទៀងផ្ទាត់ការបង់ប្រាក់',
    en: 'Verifying Payment',
    cls: 'text-sky-300 border-sky-500/40 bg-sky-500/10',
  },
  completed: {
    km: 'បញ្ចូលពេជ្រជោគជ័យ',
    en: 'Completed',
    cls: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10',
  },
  cancelled: {
    km: 'បានបោះបង់',
    en: 'Cancelled',
    cls: 'text-rose-300 border-rose-500/40 bg-rose-500/10',
  },
};

export function KHQRModal({ order, settings, lang, onClose }: KHQRModalProps) {
  const [liveOrder, setLiveOrder] = useState<FirestoreOrder>(order);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrMd5, setQrMd5] = useState<string>('');
  const [apiConfigured, setApiConfigured] = useState<boolean>(false);
  const [checkingPayment, setCheckingPayment] = useState<boolean>(false);
  const [checkMessage, setCheckMessage] = useState<string>('');
  const [bakongVerified, setBakongVerified] = useState<BakongVerifiedInfo | null>(
    null
  );
  const [paymentRef, setPaymentRef] = useState('');
  const [submittingRef, setSubmittingRef] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);
  const [copiedId, setCopiedId] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    const unsub = subscribeOrderById(order.orderId, (updated) => {
      if (updated) setLiveOrder(updated);
    });
    return unsub;
  }, [order.orderId]);

  useEffect(() => {
    if (liveOrder.status === 'completed' || liveOrder.status === 'cancelled') {
      return;
    }

    let active = true;
    const controller = new AbortController();

    async function initKhqr() {
      try {
        const res = await fetch('/api/bakong/create-qr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            account: settings.khqrAccount,
            merchantName: settings.merchantName,
            city: settings.khqrCity,
            amountUsd: order.priceUsd,
            orderId: order.orderId,
          }),
          signal: controller.signal,
        });

        if (res.ok) {
          const data = (await res.json()) as {
            qr?: string;
            md5?: string;
            expiresAt?: number;
            apiConfigured?: boolean;
          };

          if (data.qr && active) {
            const url = await generateKhqrDataUrl(data.qr);
            if (!active) return;
            setQrDataUrl(url);
            setQrMd5(data.md5 ?? '');
            setApiConfigured(Boolean(data.apiConfigured));
            if (typeof data.expiresAt === 'number') {
              const remaining = Math.max(
                0,
                Math.floor((data.expiresAt - Date.now()) / 1000)
              );
              setSecondsLeft(remaining);
            }
            return;
          }
        }
      } catch {
        // Fallback to local KHQR payload builder if backend is unavailable
      }

      if (!active) return;
      try {
        const fallbackPayload = buildKhqrPayload({
          account: settings.khqrAccount,
          merchantName: settings.merchantName,
          city: settings.khqrCity,
          amountUsd: order.priceUsd,
          orderId: order.orderId,
        });
        const url = await generateKhqrDataUrl(fallbackPayload);
        if (active) {
          setQrDataUrl(url);
          setQrMd5('');
          setApiConfigured(false);
        }
      } catch {
        if (active) setQrDataUrl('');
      }
    }

    void initKhqr();

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    liveOrder.status,
    order.orderId,
    order.priceUsd,
    settings.khqrAccount,
    settings.khqrCity,
    settings.merchantName,
  ]);

  const checkBakongStatus = useCallback(
    async (isManual = false) => {
      if (!qrMd5 || !apiConfigured || bakongVerified) return;
      if (isManual) {
        setCheckingPayment(true);
        setCheckMessage('');
      }

      try {
        const res = await fetch('/api/bakong/check-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ md5: qrMd5 }),
        });

        if (!res.ok) {
          if (isManual) {
            setCheckMessage(
              lang === 'km'
                ? 'មិនអាចភ្ជាប់ទៅ Bakong បានទេ សូមព្យាយាមម្តងទៀត។'
                : 'Could not reach Bakong verification service.'
            );
          }
          return;
        }

        const data = (await res.json()) as {
          paid?: boolean;
          configured?: boolean;
          ref?: string;
          amount?: number;
          currency?: string;
        };

        if (data.paid) {
          const verifiedRef = data.ref || 'BAKONG_PAID';
          setBakongVerified({
            ref: verifiedRef,
            amount: data.amount,
            currency: data.currency,
          });
          setCheckMessage('');

          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            const refValue = verifiedRef.startsWith('BAKONG:')
              ? verifiedRef
              : `BAKONG:${verifiedRef}`;
            submitOrderPaymentRef(liveOrder.orderId, refValue).catch(() => {
              // Order reference sync can be retried manually if offline
            });
          }
        } else if (isManual) {
          setCheckMessage(
            lang === 'km'
              ? 'មិនទាន់ឃើញការបង់ប្រាក់ចូលទេ សូមស្កេនរួចសាកល្បងម្តងទៀត។'
              : 'Payment not received yet. Please complete the transfer and check again.'
          );
        }
      } catch {
        if (isManual) {
          setCheckMessage(
            lang === 'km'
              ? 'មានបញ្ហាការតភ្ជាប់ សូមពិនិត្យអ៊ីនធឺណិតរបស់អ្នក។'
              : 'Connection error while checking payment.'
          );
        }
      } finally {
        if (isManual) setCheckingPayment(false);
      }
    },
    [apiConfigured, bakongVerified, lang, liveOrder.orderId, qrMd5]
  );

  useEffect(() => {
    if (
      !qrMd5 ||
      !apiConfigured ||
      bakongVerified ||
      liveOrder.status !== 'pending_payment'
    ) {
      return;
    }

    const poll = window.setInterval(() => {
      void checkBakongStatus(false);
    }, 4000);

    return () => window.clearInterval(poll);
  }, [apiConfigured, bakongVerified, checkBakongStatus, liveOrder.status, qrMd5]);

  useEffect(() => {
    if (liveOrder.status === 'completed' || liveOrder.status === 'cancelled') {
      return;
    }
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [liveOrder.status]);

  const mins = Math.floor(secondsLeft / 60)
    .toString()
    .padStart(2, '0');
  const secs = (secondsLeft % 60).toString().padStart(2, '0');

  const statusMeta = STATUS_LABELS[liveOrder.status];
  const isBakongAutoVerified =
    Boolean(bakongVerified) || Boolean(liveOrder.paymentRef?.startsWith('BAKONG:'));
  const verifiedRefDisplay =
    bakongVerified?.ref ||
    liveOrder.paymentRef?.replace(/^BAKONG:/, '') ||
    '';

  const handleConfirmPaid = async () => {
    setSubmitError('');
    setSubmittingRef(true);
    try {
      await submitOrderPaymentRef(liveOrder.orderId, paymentRef);
    } catch {
      setSubmitError(
        lang === 'km'
          ? 'មិនអាចបញ្ជូនការបញ្ជាក់បានទេ សូមផ្ញើវិក្កយបត្រទៅ Telegram។'
          : 'Could not update order status. Please send your receipt on Telegram.'
      );
    } finally {
      setSubmittingRef(false);
    }
  };

  const handleCopyOrderId = async () => {
    try {
      await navigator.clipboard.writeText(liveOrder.orderId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1600);
    } catch {
      setCopiedId(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="KHQR Checkout"
    >
      <div className="my-auto w-full max-w-md overflow-hidden rounded-2xl border border-slate-800 bg-[#0B0F17] shadow-2xl">
        {/* Top Modal Bar */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-white">
              {lang === 'km' ? 'ទូទាត់តាម KHQR' : 'KHQR Payment'}
            </span>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {liveOrder.orderId}
            </span>
            <button
              type="button"
              onClick={handleCopyOrderId}
              aria-label="Copy Order ID"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              {copiedId ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Live Status Banner */}
          <div
            className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${statusMeta.cls}`}
          >
            <span className="flex items-center gap-2">
              {liveOrder.status === 'completed' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <Clock className="h-4 w-4 shrink-0" />
              )}
              <span>{lang === 'km' ? statusMeta.km : statusMeta.en}</span>
            </span>

            {liveOrder.status === 'pending_payment' && (
              <span className="font-mono tabular-nums">
                {mins}:{secs}
              </span>
            )}
          </div>

          {/* Bakong Auto-Verification Banner */}
          {isBakongAutoVerified && liveOrder.status !== 'completed' && (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-3 text-xs text-emerald-200">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div className="space-y-0.5">
                <p className="font-semibold text-emerald-300">
                  {lang === 'km'
                    ? 'Bakong បានបញ្ជាក់ការបង់ប្រាក់ជោគជ័យ!'
                    : 'Payment Verified by Bakong!'}
                </p>
                {verifiedRefDisplay && (
                  <p className="font-mono text-[11px] text-emerald-300/90">
                    Ref: {verifiedRefDisplay}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Branded KHQR Card */}
          {liveOrder.status !== 'completed' ? (
            <div className="mx-auto max-w-[290px] overflow-hidden rounded-2xl border border-slate-700/70 bg-white text-slate-900 shadow-lg">
              <div className="bg-[#E1232E] px-4 py-2.5 text-center">
                <span className="text-base font-bold tracking-wider text-white">
                  KHQR
                </span>
              </div>

              <div className="px-5 pt-3 pb-4 text-center space-y-2">
                <div className="text-left border-b border-dashed border-slate-200 pb-2.5">
                  <p className="text-xs font-medium text-slate-500">
                    {settings.merchantName}
                  </p>
                  <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    ${liveOrder.priceUsd.toFixed(2)}
                  </p>
                  <p className="font-mono text-xs text-slate-500 tabular-nums">
                    {formatKhr(liveOrder.priceUsd, settings.exchangeRateKhr)}
                  </p>
                </div>

                <div className="flex items-center justify-center py-1">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`KHQR ${liveOrder.orderId}`}
                      className="h-48 w-48 object-contain"
                    />
                  ) : (
                    <div className="flex h-48 w-48 items-center justify-center">
                      <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
                    </div>
                  )}
                </div>

                <p className="font-mono text-[11px] text-slate-500 truncate">
                  {settings.khqrAccount}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center space-y-2">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
              <h3 className="text-lg font-bold text-white">
                {lang === 'km' ? 'បញ្ចូលពេជ្រជោគជ័យ!' : 'Top-Up Completed!'}
              </h3>
              <p className="text-xs text-slate-300">
                {liveOrder.gameName} · {liveOrder.packageLabel}
              </p>
              <p className="font-mono text-xs text-emerald-300 tabular-nums">
                ID:{' '}
                {liveOrder.zoneId
                  ? `${liveOrder.userId} (${liveOrder.zoneId})`
                  : liveOrder.userId}
              </p>
            </div>
          )}

          {/* Auto-Polling Action for Bakong */}
          {liveOrder.status === 'pending_payment' &&
            apiConfigured &&
            qrMd5 &&
            !bakongVerified && (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={checkingPayment}
                  onClick={() => void checkBakongStatus(true)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#229ED9]/50 bg-[#229ED9]/10 px-4 py-2 text-xs font-semibold text-[#38BDF8] transition-colors hover:bg-[#229ED9]/20 disabled:opacity-60 cursor-pointer"
                >
                  {checkingPayment ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {lang === 'km'
                      ? 'ពិនិត្យការបង់ប្រាក់ (ស្វ័យប្រវត្តិ)'
                      : 'Check Payment Status'}
                  </span>
                </button>
                {checkMessage && (
                  <p className="text-center text-[11px] text-amber-300">
                    {checkMessage}
                  </p>
                )}
              </div>
            )}

          {/* Manual Payment Confirmation Fallback */}
          {liveOrder.status === 'pending_payment' && !bakongVerified && (
            <div className="space-y-2.5">
              <div>
                <label
                  htmlFor="khqr-ref"
                  className="mb-1 block text-xs font-medium text-slate-400"
                >
                  {lang === 'km'
                    ? 'លេខយោងប្រតិបត្តិការ ឬ ៤ ខ្ទង់ចុងក្រោយ (ជម្រើស)'
                    : 'Transaction Ref / Last 4 digits (optional)'}
                </label>
                <input
                  id="khqr-ref"
                  type="text"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="e.g. 8842"
                  maxLength={40}
                  className="w-full rounded-lg border border-slate-700 bg-[#131A26] px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-[#229ED9] focus:outline-none"
                />
              </div>

              {submitError && (
                <p className="text-xs text-rose-400">{submitError}</p>
              )}

              <button
                type="button"
                disabled={submittingRef}
                onClick={handleConfirmPaid}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
              >
                {submittingRef && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {lang === 'km'
                    ? 'ខ្ញុំបានស្កេនបង់រួចហើយ'
                    : 'I Have Completed Payment'}
                </span>
              </button>
            </div>
          )}

          <a
            href={buildTelegramOrderLink({
              orderId: liveOrder.orderId,
              gameName: liveOrder.gameName,
              userId: liveOrder.userId,
              zoneId: liveOrder.zoneId,
              packageLabel: liveOrder.packageLabel,
              priceUsd: liveOrder.priceUsd,
              paymentMethod: liveOrder.paymentMethod,
              telegramHandle: settings.telegramHandle || TELEGRAM_HANDLE,
            })}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#131A26] px-4 py-2.5 text-xs font-semibold text-[#38BDF8] transition-colors hover:border-[#229ED9] hover:text-white"
          >
            <span>
              {lang === 'km'
                ? `ផ្ញើវិក្កយបត្រទៅ ${settings.telegramHandle || TELEGRAM_HANDLE}`
                : `Send Receipt to ${settings.telegramHandle || TELEGRAM_HANDLE}`}
            </span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
