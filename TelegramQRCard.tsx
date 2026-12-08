import { useState } from 'react';
import { Check, Copy, ExternalLink, QrCode } from 'lucide-react';
import { TELEGRAM_HANDLE, TELEGRAM_QR_IMAGE, TELEGRAM_URL, type Lang } from '../data/catalog';

interface TelegramQRCardProps {
  lang: Lang;
  compact?: boolean;
}

export function TelegramQRCard({ lang, compact = false }: TelegramQRCardProps) {
  const [copied, setCopied] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(TELEGRAM_HANDLE);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#131A26] p-6">
      <div className={`flex flex-col ${compact ? 'gap-5' : 'gap-6 sm:flex-row sm:items-center'}`}>
        <div className="shrink-0 self-center sm:self-start">
          <div className="relative w-48 aspect-[100/108] overflow-hidden rounded-2xl bg-white border border-slate-700/60 shadow-lg">
            {!imgFailed ? (
              <img
                src={TELEGRAM_QR_IMAGE}
                alt={`Telegram QR Code for ${TELEGRAM_HANDLE}`}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="absolute left-1/2 -translate-x-1/2 top-[-79%] w-[135%] max-w-none select-none pointer-events-none"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-slate-100 p-4 text-center text-slate-800">
                <QrCode className="h-12 w-12 text-[#229ED9]" />
                <span className="font-mono text-sm font-semibold">{TELEGRAM_HANDLE}</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#38BDF8]">
              {lang === 'km' ? 'ទំនាក់ទំនងផ្ទាល់តាម Telegram' : 'Official Telegram Support'}
            </p>
            <h3 className="text-xl font-semibold text-white">
              {lang === 'km' ? `ស្កេន QR ឬផ្ញើសារទៅ ${TELEGRAM_HANDLE}` : `Scan QR or message ${TELEGRAM_HANDLE}`}
            </h3>
            <p className="text-sm leading-relaxed text-slate-300">
              {lang === 'km'
                ? 'បន្ទាប់ពីជ្រើសរើសកញ្ចប់ និងបញ្ចូល ID រួចរាល់ សូមស្កេន QR នេះ ឬចុចប៊ូតុងខាងក្រោមដើម្បីផ្ញើវិក្កយបត្រ និងទទួលពេជ្រក្នុងរយៈពេល 1–3 នាទី។'
                : 'After selecting your package and entering your Player ID, scan this QR or open Telegram below to confirm payment and receive delivery in 1–3 minutes.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href={TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#229ED9] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D8CC2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] whitespace-nowrap shrink-0"
            >
              <span>{lang === 'km' ? `បើក Telegram (${TELEGRAM_HANDLE})` : `Open ${TELEGRAM_HANDLE}`}</span>
              <ExternalLink className="h-4 w-4" />
            </a>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#0B0F17] px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" />
                  <span>{lang === 'km' ? 'បានចម្លង @PuNha_KH' : 'Copied @PuNha_KH'}</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-slate-400" />
                  <span>{lang === 'km' ? 'ចម្លង @PuNha_KH' : 'Copy Handle'}</span>
                </>
              )}
            </button>
          </div>

          <p className="font-mono text-xs text-slate-400">
            {TELEGRAM_URL}
          </p>
        </div>
      </div>
    </div>
  );
}
