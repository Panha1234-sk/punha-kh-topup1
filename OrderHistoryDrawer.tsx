import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  BookmarkCheck,
  ExternalLink,
  Loader2,
  LogIn,
  LogOut,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildTelegramOrderLink,
  formatKhr,
  GAMES,
  type GameId,
  type Lang,
  type SavedOrder,
} from '../data/catalog';
import {
  lookupOrderById,
  signInWithGoogle,
  signOutAccount,
  subscribeUserOrders,
  type FirestoreOrder,
  type OrderStatus,
  type StoreSettings,
} from '../lib/firebase';
import {
  loadSavedPlayerProfiles,
  removeCustomerPlayerProfile,
  type SavedPlayerProfile,
} from '../lib/customerMemory';

interface OrderHistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  orders: SavedOrder[];
  onClearOrders: () => void;
  onSelectGame: (gameId: GameId) => void;
  user: User | null;
  settings: StoreSettings;
  lang: Lang;
}

const STATUS_BADGE: Record<OrderStatus, { km: string; en: string; cls: string }> = {
  pending_payment: {
    km: 'រង់ចាំបង់ប្រាក់',
    en: 'Pending Payment',
    cls: 'text-amber-300',
  },
  verifying: {
    km: 'កំពុងផ្ទៀងផ្ទាត់',
    en: 'Verifying',
    cls: 'text-sky-300',
  },
  completed: {
    km: 'ជោគជ័យ',
    en: 'Completed',
    cls: 'text-emerald-400',
  },
  cancelled: {
    km: 'បានបោះបង់',
    en: 'Cancelled',
    cls: 'text-rose-400',
  },
};

export function OrderHistoryDrawer({
  open,
  onClose,
  orders,
  onClearOrders,
  onSelectGame,
  user,
  settings,
  lang,
}: OrderHistoryDrawerProps) {
  const [query, setQuery] = useState('');
  const [lookupResult, setLookupResult] = useState<FirestoreOrder | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [cloudOrders, setCloudOrders] = useState<FirestoreOrder[]>([]);
  const [savedProfiles, setSavedProfiles] = useState<SavedPlayerProfile[]>([]);
  const [authLoading, setAuthLoading] = useState(false);

  const storeTelegram = settings.telegramHandle || '@PuNha_KH';

  useEffect(() => {
    if (open) {
      setSavedProfiles(loadSavedPlayerProfiles());
    }
  }, [open]);

  useEffect(() => {
    if (!open || !user || !user.emailVerified) {
      setCloudOrders([]);
      return;
    }
    const unsub = subscribeUserOrders(user.uid, (list) => {
      setCloudOrders(list);
    });
    return unsub;
  }, [open, user]);

  if (!open) return null;

  const trimmed = query.trim().toLowerCase();

  // Merge cloud orders (for signed-in customers) and device local orders cleanly
  const mergedMap = new Map<string, SavedOrder & { liveStatus?: OrderStatus }>();
  for (const co of cloudOrders) {
    mergedMap.set(co.orderId, {
      orderId: co.orderId,
      gameId: co.gameId,
      gameName: co.gameName,
      userId: co.userId,
      zoneId: co.zoneId,
      packageLabel: co.packageLabel,
      priceUsd: co.priceUsd,
      paymentMethod: co.paymentMethod,
      createdAt: typeof co.createdAt === 'string' ? co.createdAt : '',
      liveStatus: co.status,
    });
  }
  for (const lo of orders) {
    if (!mergedMap.has(lo.orderId)) {
      mergedMap.set(lo.orderId, lo);
    }
  }
  const mergedOrders = Array.from(mergedMap.values());

  const filtered = trimmed
    ? mergedOrders.filter(
        (o) =>
          o.orderId.toLowerCase().includes(trimmed) ||
          o.userId.toLowerCase().includes(trimmed) ||
          o.gameName.toLowerCase().includes(trimmed)
      )
    : mergedOrders;

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    const clean = query.trim().toUpperCase();
    setLookupError('');
    setLookupResult(null);

    if (!/^PN-[0-9]{6}$/.test(clean)) {
      setLookupError(
        lang === 'km'
          ? 'សូមវ៉ៃលេខកម្ម៉ង់ទម្រង់ PN-XXXXXX ដើម្បីឆែកពី Database'
          : 'Enter Order ID in PN-XXXXXX format to check live status.'
      );
      return;
    }

    setLookupLoading(true);
    try {
      const found = await lookupOrderById(clean);
      if (!found) {
        setLookupError(
          lang === 'km'
            ? `រកមិនឃើញលេខកម្ម៉ង់ ${clean} ទេ`
            : `Order ${clean} not found.`
        );
      } else {
        setLookupResult(found);
      }
    } catch {
      setLookupError(
        lang === 'km'
          ? 'មានបញ្ហាក្នុងការឆែកទិន្នន័យ'
          : 'Unable to fetch order status right now.'
      );
    } finally {
      setLookupLoading(false);
    }
  };

  const handleCustomerSignIn = async () => {
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch {
      // Ignore popup close
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'km' ? 'ប្រវត្តិការកម្ម៉ង់' : 'Order History'}
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-[#0B0F17]">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-white">
              {lang === 'km' ? 'ពិនិត្យស្ថានភាពការកម្ម៉ង់' : 'Track Orders'}
            </h2>
            <p className="text-xs text-slate-400">
              {lang === 'km'
                ? `វ៉ៃលេខ PN-XXXXXX ដើម្បីឆែកស្ថានភាពពិត ឬផ្ញើទៅ ${storeTelegram}`
                : `Enter PN-XXXXXX for live status or contact ${storeTelegram}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-800 text-slate-300 transition-colors hover:border-slate-600 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Customer Account Memory Sync Banner */}
        <div className="border-b border-slate-800 bg-[#131A26]/70 px-6 py-3">
          {user ? (
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-emerald-300 truncate">
                  {lang === 'km' ? 'បានភ្ជាប់គណនីចងចាំភ្ញៀវ' : 'Customer Sync Active'}
                </p>
                <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => void signOutAccount()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0B0F17] px-2.5 py-1.5 text-[11px] text-slate-300 hover:text-white cursor-pointer shrink-0"
              >
                <LogOut className="h-3 w-3" />
                <span>{lang === 'km' ? 'ចាកចេញ' : 'Sign Out'}</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] leading-snug text-slate-300">
                {lang === 'km'
                  ? 'ចូលគណនី Google ដើម្បីរក្សាទុកប្រវត្តិការកម្ម៉ង់ឆ្លងទូរស័ព្ទ'
                  : 'Sign in with Google to remember your orders across devices'}
              </p>
              <button
                type="button"
                disabled={authLoading}
                onClick={handleCustomerSignIn}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#229ED9] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1D8CC2] disabled:opacity-60 cursor-pointer shrink-0"
              >
                {authLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogIn className="h-3.5 w-3.5" />
                )}
                <span>{lang === 'km' ? 'ចូល' : 'Sign In'}</span>
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleLookup} className="border-b border-slate-800 px-6 py-3 space-y-2">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLookupError('');
                }}
                placeholder={
                  lang === 'km' ? 'PN-123456 ឬ Player ID...' : 'PN-123456 or Player ID...'
                }
                className="w-full rounded-lg border border-slate-800 bg-[#131A26] py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-[#229ED9] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={lookupLoading}
              className="rounded-lg bg-[#229ED9] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1D8CC2] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
            >
              {lookupLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : lang === 'km' ? (
                'ឆែក'
              ) : (
                'Check'
              )}
            </button>
          </div>

          {lookupError && <p className="text-xs text-rose-400">{lookupError}</p>}
        </form>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {/* Remembered Player IDs */}
          {savedProfiles.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-[#131A26] p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#38BDF8]">
                <BookmarkCheck className="h-3.5 w-3.5" />
                <span>
                  {lang === 'km' ? 'គណនីហ្គេមដែលបានចងចាំ' : 'Saved Game IDs'}
                </span>
              </div>
              <div className="space-y-1.5">
                {savedProfiles.map((prof) => {
                  const game = GAMES.find((g) => g.id === prof.gameId);
                  const idDisplay = prof.zoneId
                    ? `${prof.userId} (${prof.zoneId})`
                    : prof.userId;
                  return (
                    <div
                      key={`${prof.gameId}-${prof.userId}-${prof.zoneId ?? ''}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B0F17] px-3 py-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectGame(prof.gameId);
                        }}
                        className="flex-1 text-left cursor-pointer hover:text-[#38BDF8]"
                      >
                        <span className="font-medium text-white">
                          {game?.name ?? prof.gameId}
                        </span>
                        <span className="ml-2 font-mono text-slate-400 tabular-nums">
                          {idDisplay}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSavedProfiles(
                            removeCustomerPlayerProfile(
                              prof.gameId,
                              prof.userId,
                              prof.zoneId
                            )
                          );
                        }}
                        aria-label={`Remove ${idDisplay}`}
                        className="text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {lookupResult && (
            <div className="rounded-xl border border-[#229ED9]/60 bg-[#131A26] p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs font-semibold text-[#38BDF8] tabular-nums">
                    {lookupResult.orderId}
                  </p>
                  <p className="text-sm font-semibold text-white">
                    {lookupResult.gameName}
                  </p>
                </div>
                <span className={`text-xs font-semibold ${STATUS_BADGE[lookupResult.status].cls}`}>
                  {lang === 'km'
                    ? STATUS_BADGE[lookupResult.status].km
                    : STATUS_BADGE[lookupResult.status].en}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                <span>{lookupResult.packageLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  ID:{' '}
                  {lookupResult.zoneId
                    ? `${lookupResult.userId} (${lookupResult.zoneId})`
                    : lookupResult.userId}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-white tabular-nums">
                  ${lookupResult.priceUsd.toFixed(2)}
                </span>
              </div>
            </div>
          )}

          {filtered.length === 0 && !lookupResult ? (
            <div className="rounded-xl border border-slate-800/80 bg-[#131A26] p-6 text-center space-y-2">
              <p className="text-sm font-medium text-slate-200">
                {lang === 'km' ? 'មិនទាន់មានប្រវត្តិការកម្ម៉ង់ទេ' : 'No saved orders yet'}
              </p>
              <p className="text-xs text-slate-400">
                {lang === 'km'
                  ? 'រាល់ការកម្ម៉ង់ដែលអ្នកបង្កើតលើឧបករណ៍នេះ នឹងបង្ហាញនៅទីនេះ។'
                  : 'Orders you create on this device will appear here for quick status checks.'}
              </p>
            </div>
          ) : (
            filtered.map((order) => (
              <div
                key={order.orderId}
                className="rounded-xl border border-slate-800 bg-[#131A26] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs font-semibold text-[#38BDF8] tabular-nums">
                      {order.orderId}
                    </p>
                    <p className="text-sm font-semibold text-white">{order.gameName}</p>
                    {order.liveStatus && (
                      <p className={`text-[11px] font-semibold ${STATUS_BADGE[order.liveStatus].cls}`}>
                        {lang === 'km'
                          ? STATUS_BADGE[order.liveStatus].km
                          : STATUS_BADGE[order.liveStatus].en}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-sm font-semibold text-white tabular-nums">
                      ${order.priceUsd.toFixed(2)}
                    </p>
                    <p className="font-mono text-xs text-slate-400 tabular-nums">
                      {formatKhr(order.priceUsd, settings.exchangeRateKhr)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                  <span>{order.packageLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    ID: {order.zoneId ? `${order.userId} (${order.zoneId})` : order.userId}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{order.paymentMethod}</span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      setQuery(order.orderId);
                      setLookupLoading(true);
                      setLookupError('');
                      try {
                        const found = await lookupOrderById(order.orderId);
                        if (found) setLookupResult(found);
                      } finally {
                        setLookupLoading(false);
                      }
                    }}
                    className="rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#229ED9] cursor-pointer"
                  >
                    {lang === 'km' ? 'ឆែកស្ថានភាព' : 'Live Status'}
                  </button>

                  <a
                    href={buildTelegramOrderLink({
                      ...order,
                      telegramHandle: storeTelegram,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#229ED9] hover:text-white"
                  >
                    <span>{storeTelegram}</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            ))
          )}
        </div>

        {orders.length > 0 && (
          <div className="border-t border-slate-800 px-6 py-4">
            <button
              type="button"
              onClick={onClearOrders}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-800 px-4 py-2 text-xs font-medium text-slate-400 transition-colors hover:border-rose-500/40 hover:text-rose-300 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{lang === 'km' ? 'លុបប្រវត្តិទាំងអស់' : 'Clear Local History'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
