import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowRight,
  ExternalLink,
  Gem,
  History,
  Menu,
  QrCode,
  Send,
  X,
} from 'lucide-react';
import {
  buildTelegramDirectUrl,
  GAMES,
  PROMO_BANNERS,
  TELEGRAM_HANDLE,
  type GameId,
  type Lang,
  type SavedOrder,
} from './data/catalog';
import {
  auth,
  DEFAULT_STORE_SETTINGS,
  fetchPackages,
  fetchPromos,
  fetchStoreSettings,
  testConnection,
  type FirestorePackage,
  type FirestorePromo,
  type StoreSettings,
} from './lib/firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PromoCarousel } from './components/PromoCarousel';
import { GameTopUpView } from './components/GameTopUpView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { TelegramQRCard } from './components/TelegramQRCard';
import { OrderHistoryDrawer } from './components/OrderHistoryDrawer';

const ORDERS_STORAGE_KEY = 'punha_topup_orders_v1';

type RouteState =
  | { type: 'home' }
  | { type: 'admin' }
  | { type: 'game'; gameId: GameId };

function parseRouteHash(): RouteState {
  const hash = window.location.hash;
  if (hash === '#/admin') return { type: 'admin' };
  if (hash.startsWith('#/game/')) {
    const id = hash.replace('#/game/', '') as GameId;
    if (GAMES.some((g) => g.id === id)) {
      return { type: 'game', gameId: id };
    }
  }
  return { type: 'home' };
}

function StorefrontApp() {
  const [lang, setLang] = useState<Lang>('km');
  const [route, setRoute] = useState<RouteState>(() => parseRouteHash());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [livePackages, setLivePackages] = useState<FirestorePackage[]>([]);
  const [livePromos, setLivePromos] = useState<FirestorePromo[]>(() =>
    PROMO_BANNERS.map((b, idx) => ({ ...b, active: true, sortOrder: idx }))
  );
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [secretTapCount, setSecretTapCount] = useState(0);

  const [orders, setOrders] = useState<SavedOrder[]>(() => {
    try {
      const raw = window.localStorage.getItem(ORDERS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedOrder[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
    } catch {
      // Ignore storage quota errors
    }
  }, [orders]);

  useEffect(() => {
    const titleName = settings.siteName?.trim() || 'PuNha KH';
    document.title = `${titleName} — Fast Game Top-Up & KHQR`;
  }, [settings.siteName]);

  const loadCatalogFromFirestore = useCallback(async () => {
    try {
      const [pkgs, promos, storeSettings] = await Promise.all([
        fetchPackages(),
        fetchPromos(),
        fetchStoreSettings(),
      ]);
      if (pkgs.length > 0) setLivePackages(pkgs);
      if (promos.length > 0) setLivePromos(promos);
      setSettings(storeSettings);
    } catch {
      // Keep default fallback catalog if Firestore is unreachable or empty
    }
  }, []);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    loadCatalogFromFirestore();
    return unsub;
  }, [loadCatalogFromFirestore]);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseRouteHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const openAdminPage = useCallback(() => {
    window.location.hash = '#/admin';
    setRoute({ type: 'admin' });
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Secret keyboard shortcut (Ctrl+Shift+A or Cmd+Shift+A) to open Admin without showing any UI link
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        openAdminPage();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openAdminPage]);

  const activeGame = useMemo(() => {
    if (route.type !== 'game') return null;
    return GAMES.find((g) => g.id === route.gameId) ?? null;
  }, [route]);

  const activeBanners = useMemo(
    () => livePromos.filter((p) => p.active),
    [livePromos]
  );

  const storeName = settings.siteName?.trim() || 'PuNha KH';
  const storeTelegramHandle = settings.telegramHandle?.trim() || TELEGRAM_HANDLE;
  const storeTelegramUrl = buildTelegramDirectUrl(storeTelegramHandle);

  const openGamePage = (gameId: GameId) => {
    window.location.hash = `#/game/${gameId}`;
    setRoute({ type: 'game', gameId });
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSecretCopyrightTap = () => {
    const next = secretTapCount + 1;
    if (next >= 5) {
      setSecretTapCount(0);
      openAdminPage();
    } else {
      setSecretTapCount(next);
      window.setTimeout(() => setSecretTapCount(0), 2500);
    }
  };

  const goHome = (sectionId?: string) => {
    if (window.location.hash !== '#/' && window.location.hash !== '') {
      window.location.hash = '#/';
    }
    setRoute({ type: 'home' });
    setMobileMenuOpen(false);
    if (sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOrderCreated = (order: SavedOrder) => {
    setOrders((prev) => [order, ...prev].slice(0, 20));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0F17] text-[#F1F5F9]">
      {/* Top Bar: strict 3-zone contract */}
      <header className="sticky top-0 z-40 border-b border-slate-800/90 bg-[#0B0F17]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => goHome()}
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            {storeName}
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <button
              type="button"
              onClick={() => goHome()}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'km' ? 'ទំព័រដើម' : 'Home'}
            </button>
            <button
              type="button"
              onClick={() => goHome('games')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'km' ? 'ហ្គេមទាំងអស់' : 'Games'}
            </button>
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'km' ? 'ពិនិត្យការកម្ម៉ង់' : 'Check Orders'}
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <a
              href={storeTelegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-2 rounded-lg bg-[#229ED9] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1D8CC2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] whitespace-nowrap shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{storeTelegramHandle}</span>
            </a>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-800 text-slate-200 md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-slate-800 bg-[#0B0F17] px-4 py-3 md:hidden">
            <div className="flex flex-col gap-2 text-sm font-medium text-slate-200">
              <button
                type="button"
                onClick={() => goHome()}
                className="rounded-lg px-3 py-2 text-left hover:bg-[#131A26]"
              >
                {lang === 'km' ? 'ទំព័រដើម' : 'Home'}
              </button>
              <button
                type="button"
                onClick={() => goHome('games')}
                className="rounded-lg px-3 py-2 text-left hover:bg-[#131A26]"
              >
                {lang === 'km' ? 'ហ្គេមទាំងអស់' : 'Games'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setHistoryOpen(true);
                }}
                className="rounded-lg px-3 py-2 text-left hover:bg-[#131A26]"
              >
                {lang === 'km' ? 'ពិនិត្យការកម្ម៉ង់' : 'Check Orders'}
              </button>
              <a
                href={storeTelegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#229ED9] px-4 py-2.5 text-sm font-semibold text-white"
              >
                <Send className="h-4 w-4" />
                <span>{storeTelegramHandle}</span>
              </a>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {route.type === 'admin' ? (
          <AdminDashboardView
            user={user}
            authReady={authReady}
            lang={lang}
            packages={
              livePackages.length > 0
                ? livePackages
                : GAMES.flatMap((g) =>
                    g.packages.map((p, idx) => ({
                      ...p,
                      gameId: g.id,
                      active: true,
                      sortOrder: idx,
                    }))
                  )
            }
            promos={livePromos}
            settings={settings}
            onCatalogUpdated={loadCatalogFromFirestore}
            onBack={() => goHome()}
          />
        ) : activeGame ? (
          <GameTopUpView
            key={activeGame.id}
            game={activeGame}
            livePackages={livePackages}
            settings={settings}
            lang={lang}
            onBack={() => goHome()}
            onOrderCreated={handleOrderCreated}
          />
        ) : (
          <>
            <PromoCarousel
              lang={lang}
              banners={activeBanners}
              onSelectGame={openGamePage}
            />

            {(lang === 'km' ? settings.announcementKm : settings.announcementEn)?.trim() && (
              <div className="border-b border-[#229ED9]/30 bg-[#229ED9]/10 py-2.5">
                <div className="mx-auto max-w-6xl px-4 text-center text-xs font-medium text-[#38BDF8] sm:px-6">
                  {lang === 'km' ? settings.announcementKm : settings.announcementEn}
                </div>
              </div>
            )}

            <section id="games" className="border-b border-slate-800/80 py-10 sm:py-14">
              <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-[#38BDF8]">
                      {lang === 'km'
                        ? settings.heroBadgeKm || 'បញ្ចូលភ្លាមៗ · គាំទ្រ KHQR ២៤/៧'
                        : settings.heroBadgeEn || 'Instant Delivery · KHQR Supported 24/7'}
                    </p>
                    <h1 className="text-2xl font-bold text-white sm:text-3xl">
                      {lang === 'km'
                        ? settings.heroTitleKm || 'ជ្រើសរើសហ្គេមដើម្បីបញ្ចូល'
                        : settings.heroTitleEn || 'Popular Games'}
                    </h1>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setHistoryOpen(true)}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#131A26] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <History className="h-3.5 w-3.5 text-[#38BDF8]" />
                      <span>
                        {lang === 'km'
                          ? `ពិនិត្យការកម្ម៉ង់ (${orders.length})`
                          : `Orders (${orders.length})`}
                      </span>
                    </button>

                    <div
                      className="inline-flex items-center rounded-lg border border-slate-800 bg-[#131A26] p-1"
                      role="group"
                      aria-label="Language"
                    >
                      <button
                        type="button"
                        onClick={() => setLang('km')}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          lang === 'km'
                            ? 'bg-[#229ED9] text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        ខ្មែរ
                      </button>
                      <button
                        type="button"
                        onClick={() => setLang('en')}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          lang === 'en'
                            ? 'bg-[#229ED9] text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        EN
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
                  {GAMES.map((game) => (
                    <button
                      key={game.id}
                      type="button"
                      onClick={() => openGamePage(game.id)}
                      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#131A26] text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-[#229ED9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] cursor-pointer"
                    >
                      <div className="relative aspect-square w-full overflow-hidden bg-[#0B0F17]">
                        {!failedImages[game.id] ? (
                          <img
                            src={game.image}
                            alt={game.name}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedImages((prev) => ({ ...prev, [game.id]: true }))
                            }
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Gem className="h-10 w-10 text-[#38BDF8]" />
                          </div>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                        <div className="space-y-1">
                          <p className="text-xs text-slate-400 truncate">{game.publisher}</p>
                          <h2 className="text-base font-semibold text-white leading-snug line-clamp-2">
                            {game.name}
                          </h2>
                        </div>

                        <div className="flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs font-semibold text-[#38BDF8]">
                          <span>
                            {lang === 'km' ? 'បញ្ចូលឥឡូវនេះ' : `Top Up ${game.currencyName}`}
                          </span>
                          <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section id="how-it-works" className="py-12 sm:py-14">
              <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-[#38BDF8]">
                    {lang === 'km' ? 'ដំណើរការងាយស្រួល ៣ ជំហាន' : '3 Simple Steps'}
                  </p>
                  <h2 className="text-xl font-bold text-white sm:text-2xl">
                    {lang === 'km' ? 'របៀបបញ្ចូលពេជ្រហ្គេម' : 'How to Top Up'}
                  </h2>
                </div>

                <div className="grid gap-6 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-800 bg-[#131A26] p-5 space-y-2">
                    <p className="font-mono text-xs font-semibold text-[#38BDF8]">01</p>
                    <h3 className="text-sm font-semibold text-white">
                      {lang === 'km' ? 'ជ្រើសរើសហ្គេម' : 'Select your game'}
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-400">
                      {lang === 'km'
                        ? 'ចុចលើហ្គេមខាងលើ ដើម្បីបើកផ្ទាំងវ៉ៃ Player ID និងកញ្ចប់តម្លៃ។'
                        : 'Click any game card above to open its dedicated ID and package page.'}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#131A26] p-5 space-y-2">
                    <p className="font-mono text-xs font-semibold text-[#38BDF8]">02</p>
                    <h3 className="text-sm font-semibold text-white">
                      {lang === 'km' ? 'វ៉ៃ ID និងរើសកញ្ចប់' : 'Enter ID & pick package'}
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-400">
                      {lang === 'km'
                        ? 'ប្រើតែ User ID ប៉ុណ្ណោះ (មិនត្រូវការ Password) ហើយរើសកញ្ចប់ដែលត្រូវការ។'
                        : 'Enter your numeric Player ID (no password) and pick your package.'}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#131A26] p-5 space-y-2">
                    <p className="font-mono text-xs font-semibold text-[#38BDF8]">03</p>
                    <h3 className="text-sm font-semibold text-white">
                      {lang === 'km' ? 'ស្កេន KHQR & ទទួលពេជ្រ' : 'Scan KHQR & receive instantly'}
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-400">
                      {lang === 'km'
                        ? `ស្កេនបង់តាម ABA / Bakong KHQR ឬទាក់ទង ${storeTelegramHandle} ដើម្បីទទួលពេជ្រភ្លាមៗ។`
                        : `Scan ABA / Bakong KHQR or contact ${storeTelegramHandle} for instant delivery.`}
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      <footer className="border-t border-slate-800/90 bg-[#0B0F17] py-8 pb-24 sm:pb-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-slate-200">{storeName}</span>
            <span aria-hidden="true">·</span>
            <span onClick={handleSecretCopyrightTap}>© 2026</span>
            {(lang === 'km' ? settings.footerNoteKm : settings.footerNoteEn)?.trim() && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-400">
                  {lang === 'km' ? settings.footerNoteKm : settings.footerNoteEn}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <a
              href={storeTelegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[#38BDF8] hover:underline"
            >
              {storeTelegramHandle}
            </a>
          </div>

          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => goHome('games')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              {lang === 'km' ? 'ហ្គេម' : 'Games'}
            </button>
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>QR</span>
            </button>
            <a
              href={storeTelegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-white transition-colors"
            >
              <span>Telegram</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </footer>

      <a
        href={storeTelegramUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={
          lang === 'km'
            ? `ឆាតទៅ Telegram ${storeTelegramHandle}`
            : `Open Telegram ${storeTelegramHandle}`
        }
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 rounded-full bg-[#229ED9] px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-black/40 transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#1D8CC2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] whitespace-nowrap shrink-0"
      >
        <Send className="h-4 w-4 shrink-0" />
        <span>{lang === 'km' ? `Telegram ${storeTelegramHandle}` : storeTelegramHandle}</span>
      </a>

      {qrModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Telegram QR Code"
        >
          <div className="relative w-full max-w-lg">
            <button
              type="button"
              onClick={() => setQrModalOpen(false)}
              aria-label="Close"
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-[#0B0F17] text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <TelegramQRCard lang={lang} />
          </div>
        </div>
      )}

      <OrderHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        orders={orders}
        onClearOrders={() => setOrders([])}
        onSelectGame={openGamePage}
        user={user}
        settings={settings}
        lang={lang}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StorefrontApp />
    </ErrorBoundary>
  );
}
