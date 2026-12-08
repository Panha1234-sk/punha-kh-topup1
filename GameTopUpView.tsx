import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Gem,
  Loader2,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  buildTelegramOrderLink,
  formatKhr,
  PASS_TICKET_ICON,
  PAYMENT_METHODS,
  type GameConfig,
  type Lang,
  type PackageCategory,
  type SavedOrder,
  type TopUpPackage,
} from '../data/catalog';
import {
  createOrderInFirestore,
  type FirestoreOrder,
  type FirestorePackage,
  type StoreSettings,
} from '../lib/firebase';
import {
  getSavedProfilesForGame,
  removeCustomerPlayerProfile,
  saveCustomerPlayerProfile,
  type SavedPlayerProfile,
} from '../lib/customerMemory';
import { KHQRModal } from './KHQRModal';

interface GameTopUpViewProps {
  game: GameConfig;
  livePackages?: FirestorePackage[];
  settings: StoreSettings;
  lang: Lang;
  onBack: () => void;
  onOrderCreated: (order: SavedOrder) => void;
}

export function GameTopUpView({
  game,
  livePackages,
  settings,
  lang,
  onBack,
  onOrderCreated,
}: GameTopUpViewProps) {
  const packagesList: TopUpPackage[] = useMemo(() => {
    if (!livePackages || livePackages.length === 0) return game.packages;
    const forGame = livePackages.filter((p) => p.gameId === game.id && p.active);
    return forGame.length > 0 ? forGame : game.packages;
  }, [game, livePackages]);

  const [savedProfiles, setSavedProfiles] = useState<SavedPlayerProfile[]>(() =>
    getSavedProfilesForGame(game.id)
  );
  const [categoryFilter, setCategoryFilter] = useState<PackageCategory>('all');
  const [selectedPackageId, setSelectedPackageId] = useState<string>(
    packagesList[0]?.id ?? game.packages[0].id
  );
  const [selectedPaymentId, setSelectedPaymentId] = useState<
    (typeof PAYMENT_METHODS)[number]['id']
  >('aba');
  const [userId, setUserId] = useState(() => savedProfiles[0]?.userId ?? '');
  const [zoneId, setZoneId] = useState(() => savedProfiles[0]?.zoneId ?? '');
  const [formError, setFormError] = useState('');
  const [idVerified, setIdVerified] = useState(() => Boolean(savedProfiles[0]?.userId));
  const [submitting, setSubmitting] = useState(false);
  const [activeOrder, setActiveOrder] = useState<FirestoreOrder | null>(null);
  const [khqrModalOpen, setKhqrModalOpen] = useState(false);
  const [copiedReceipt, setCopiedReceipt] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const storeTelegram = settings.telegramHandle || '@PuNha_KH';

  const filteredPackages = useMemo(() => {
    if (categoryFilter === 'all') return packagesList;
    return packagesList.filter((p) => p.category === categoryFilter);
  }, [packagesList, categoryFilter]);

  const selectedPackage = useMemo(() => {
    return (
      packagesList.find((p) => p.id === selectedPackageId) ??
      packagesList[0] ??
      game.packages[0]
    );
  }, [packagesList, selectedPackageId, game.packages]);

  const selectedPayment = useMemo(
    () => PAYMENT_METHODS.find((m) => m.id === selectedPaymentId) ?? PAYMENT_METHODS[0],
    [selectedPaymentId]
  );

  const hasPassPackages = packagesList.some((p) => p.category === 'pass');

  const computeKhr = (usd: number) =>
    Math.round((usd * settings.exchangeRateKhr) / 100) * 100;

  const validateIds = () => {
    const cleanUserId = userId.trim();
    const cleanZoneId = zoneId.trim();

    if (!cleanUserId || !/^\d{5,20}$/.test(cleanUserId)) {
      setIdVerified(false);
      setFormError(
        lang === 'km'
          ? 'សូមបញ្ចូល Player ID ជាលេខឱ្យបានត្រឹមត្រូវ (៥–២០ ខ្ទង់)'
          : 'Please enter a valid numeric Player ID (5–20 digits).'
      );
      return false;
    }

    if (game.requiresZone && (!cleanZoneId || !/^\d{3,6}$/.test(cleanZoneId))) {
      setIdVerified(false);
      setFormError(
        lang === 'km'
          ? 'សូមបញ្ចូល Zone ID ជាលេខ (៣–៦ ខ្ទង់) សម្រាប់ Mobile Legends'
          : 'Please enter a valid numeric Zone ID (3–6 digits) for Mobile Legends.'
      );
      return false;
    }

    setFormError('');
    setIdVerified(true);
    saveCustomerPlayerProfile({
      gameId: game.id,
      userId: cleanUserId,
      zoneId: game.requiresZone ? cleanZoneId : undefined,
    });
    setSavedProfiles(getSavedProfilesForGame(game.id));
    return true;
  };

  const handleSelectSavedProfile = (profile: SavedPlayerProfile) => {
    setUserId(profile.userId);
    setZoneId(profile.zoneId ?? '');
    setFormError('');
    setIdVerified(true);
  };

  const handleRemoveSavedProfile = (profile: SavedPlayerProfile) => {
    removeCustomerPlayerProfile(game.id, profile.userId, profile.zoneId);
    setSavedProfiles(getSavedProfilesForGame(game.id));
  };

  const handleSubmitOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (!validateIds() || submitting) return;

    const cleanUserId = userId.trim();
    const cleanZoneId = zoneId.trim();
    const orderNumber = `PN-${Math.floor(100000 + Math.random() * 900000)}`;
    const priceKhr = computeKhr(selectedPackage.priceUsd);

    setSubmitting(true);
    setFormError('');
    try {
      const created = await createOrderInFirestore({
        orderId: orderNumber,
        gameId: game.id,
        gameName: game.name,
        userId: cleanUserId,
        zoneId: game.requiresZone ? cleanZoneId : undefined,
        packageId: selectedPackage.id,
        packageLabel: selectedPackage.label,
        priceUsd: selectedPackage.priceUsd,
        priceKhr,
        paymentMethod: selectedPayment.name,
      });

      saveCustomerPlayerProfile({
        gameId: game.id,
        userId: cleanUserId,
        zoneId: game.requiresZone ? cleanZoneId : undefined,
      });
      setSavedProfiles(getSavedProfilesForGame(game.id));

      setActiveOrder(created);
      onOrderCreated({
        orderId: created.orderId,
        gameId: created.gameId,
        gameName: created.gameName,
        userId: created.userId,
        zoneId: created.zoneId,
        packageLabel: created.packageLabel,
        priceUsd: created.priceUsd,
        paymentMethod: created.paymentMethod,
        createdAt: new Date().toISOString(),
      });

      if (selectedPayment.id !== 'telegram') {
        setKhqrModalOpen(true);
      }
    } catch {
      setFormError(
        lang === 'km'
          ? 'មិនអាចបង្កើតការកម្ម៉ង់បានទេ សូមព្យាយាមម្តងទៀត។'
          : 'Could not create order. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyOrder = async (order: FirestoreOrder) => {
    const idLine = order.zoneId ? `${order.userId} (${order.zoneId})` : order.userId;
    const summary = [
      `Order: ${order.orderId}`,
      `Game: ${order.gameName}`,
      `ID: ${idLine}`,
      `Package: ${order.packageLabel}`,
      `Price: $${order.priceUsd.toFixed(2)} (${formatKhr(order.priceUsd, settings.exchangeRateKhr)})`,
      `Payment: ${order.paymentMethod}`,
      `Telegram: ${storeTelegram}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(summary);
      setCopiedReceipt(true);
      window.setTimeout(() => setCopiedReceipt(false), 1800);
    } catch {
      setCopiedReceipt(false);
    }
  };

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#131A26] px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{lang === 'km' ? 'ត្រឡប់ទៅផ្ទាំងហ្គេម' : 'Back to Games'}</span>
          </button>

          <p className="text-xs text-slate-400 truncate">
            {lang === 'km'
              ? `បញ្ចូលភ្លាមៗ · ${storeTelegram}`
              : `Instant Delivery · ${storeTelegram}`}
          </p>
        </div>

        {/* Selected Game Header Card */}
        <div className="rounded-2xl border border-slate-800 bg-[#131A26] p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-700/70 bg-[#0B0F17]">
                {!failedImages['game-hero'] ? (
                  <img
                    src={game.image}
                    alt={game.name}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, 'game-hero': true }))
                    }
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <Gem className="h-8 w-8 text-[#38BDF8]" />
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <p className="text-xs font-medium text-[#38BDF8]">
                  {game.publisher} · {game.currencyName}
                </p>
                <h1 className="text-xl font-bold text-white sm:text-2xl">{game.name}</h1>
                <p className="text-xs text-slate-400">
                  {lang === 'km'
                    ? 'មិនត្រូវការ Password ឡើយ · ប្រើតែ Player ID ដើម្បីបញ្ចូល'
                    : 'No password required · Top up securely using Player ID only'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-emerald-400">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{lang === 'km' ? 'បញ្ចូលក្នុង ១–៣ នាទី' : '1–3 Min Delivery'}</span>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmitOrder} className="grid items-start gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            {/* Step 1: Enter Player ID */}
            <div className="rounded-2xl border border-slate-800 bg-[#131A26] p-6 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-base font-semibold text-white">
                  {lang === 'km'
                    ? `01. បញ្ចូល ${game.idLabelKm}`
                    : `01. Enter ${game.idLabelEn}`}
                </h2>

                <button
                  type="button"
                  onClick={validateIds}
                  className="rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-[#38BDF8] transition-colors hover:border-[#229ED9] cursor-pointer whitespace-nowrap shrink-0"
                >
                  {lang === 'km' ? 'ពិនិត្យ ID' : 'Verify ID'}
                </button>
              </div>

              <div
                className={`grid gap-3 ${
                  game.requiresZone ? 'sm:grid-cols-3' : 'grid-cols-1'
                }`}
              >
                <div className={game.requiresZone ? 'sm:col-span-2' : ''}>
                  <label
                    htmlFor="detail-user-id"
                    className="mb-1.5 block text-xs font-medium text-slate-300"
                  >
                    {game.requiresZone
                      ? 'User ID'
                      : lang === 'km'
                      ? game.idLabelKm
                      : game.idLabelEn}
                  </label>
                  <input
                    id="detail-user-id"
                    type="text"
                    inputMode="numeric"
                    value={userId}
                    onChange={(e) => {
                      setUserId(e.target.value);
                      setIdVerified(false);
                      if (formError) setFormError('');
                    }}
                    placeholder={game.idPlaceholder}
                    className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-slate-500 focus:border-[#229ED9] focus:outline-none tabular-nums"
                  />
                </div>

                {game.requiresZone && (
                  <div>
                    <label
                      htmlFor="detail-zone-id"
                      className="mb-1.5 block text-xs font-medium text-slate-300"
                    >
                      Zone ID
                    </label>
                    <input
                      id="detail-zone-id"
                      type="text"
                      inputMode="numeric"
                      value={zoneId}
                      onChange={(e) => {
                        setZoneId(e.target.value);
                        setIdVerified(false);
                        if (formError) setFormError('');
                      }}
                      placeholder={game.zonePlaceholder}
                      className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-slate-500 focus:border-[#229ED9] focus:outline-none tabular-nums"
                    />
                  </div>
                )}
              </div>

              {savedProfiles.length > 0 && (
                <div className="space-y-2 rounded-xl border border-slate-800 bg-[#0B0F17] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#38BDF8]">
                    <BookmarkCheck className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {lang === 'km'
                        ? 'គណនីដែលបានចងចាំ (ចុចដើម្បីប្រើ)'
                        : 'Remembered IDs (click to fill)'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {savedProfiles.map((profile) => {
                      const isCurrent =
                        userId.trim() === profile.userId &&
                        (!game.requiresZone || zoneId.trim() === (profile.zoneId ?? ''));
                      const labelText = profile.zoneId
                        ? `${profile.userId} (${profile.zoneId})`
                        : profile.userId;
                      return (
                        <div
                          key={`${profile.userId}-${profile.zoneId ?? ''}`}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-mono transition-colors ${
                            isCurrent
                              ? 'border-[#229ED9] bg-[#229ED9]/15 text-white'
                              : 'border-slate-700 bg-[#131A26] text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectSavedProfile(profile)}
                            className="cursor-pointer tabular-nums"
                          >
                            {labelText}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveSavedProfile(profile)}
                            aria-label={`Remove ${labelText}`}
                            className="text-slate-500 hover:text-rose-400 cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {savedProfiles.length > 0 && (
                <div className="space-y-2 rounded-xl border border-slate-800 bg-[#0B0F17] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#38BDF8]">
                    <BookmarkCheck className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {lang === 'km'
                        ? 'គណនីដែលបានចងចាំ (ចុចដើម្បីប្រើ)'
                        : 'Remembered IDs (click to fill)'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {savedProfiles.map((profile) => {
                      const isCurrent =
                        userId.trim() === profile.userId &&
                        (!game.requiresZone || zoneId.trim() === (profile.zoneId ?? ''));
                      const labelText = profile.zoneId
                        ? `${profile.userId} (${profile.zoneId})`
                        : profile.userId;
                      return (
                        <div
                          key={`${profile.userId}-${profile.zoneId ?? ''}`}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-mono transition-colors ${
                            isCurrent
                              ? 'border-[#229ED9] bg-[#229ED9]/15 text-white'
                              : 'border-slate-700 bg-[#131A26] text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectSavedProfile(profile)}
                            className="cursor-pointer tabular-nums"
                          >
                            {labelText}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveSavedProfile(profile)}
                            aria-label={`Remove ${labelText}`}
                            className="text-slate-500 hover:text-rose-400 cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <p className="text-xs text-slate-400">
                {lang === 'km' ? game.idHintKm : game.idHintEn}
              </p>

              {idVerified && !formError && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    {lang === 'km'
                      ? `លេខ ID ត្រឹមត្រូវ៖ ${
                          game.requiresZone
                            ? `${userId.trim()} (${zoneId.trim()})`
                            : userId.trim()
                        }`
                      : `Valid Account ID: ${
                          game.requiresZone
                            ? `${userId.trim()} (${zoneId.trim()})`
                            : userId.trim()
                        }`}
                  </span>
                </p>
              )}

              {formError && (
                <p role="alert" className="text-xs font-medium text-rose-400">
                  {formError}
                </p>
              )}
            </div>

            {/* Step 2: Square Package Grid */}
            <div className="rounded-2xl border border-slate-800 bg-[#131A26] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-white">
                  {lang === 'km' ? '02. ជ្រើសរើសកញ្ចប់បញ្ចូល' : '02. Choose Package'}
                </h2>

                {hasPassPackages && (
                  <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B0F17] p-1">
                    <button
                      type="button"
                      onClick={() => setCategoryFilter('all')}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        categoryFilter === 'all'
                          ? 'bg-[#229ED9] text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {lang === 'km' ? 'ទាំងអស់' : 'All'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCategoryFilter('currency')}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        categoryFilter === 'currency'
                          ? 'bg-[#229ED9] text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {game.currencyName}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCategoryFilter('pass')}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        categoryFilter === 'pass'
                          ? 'bg-[#229ED9] text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {lang === 'km' ? 'Pass / សមាជិក' : 'Passes'}
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {filteredPackages.map((pkg) => {
                  const active = pkg.id === selectedPackage.id;
                  const iconSrc =
                    pkg.icon ??
                    (pkg.category === 'pass' ? PASS_TICKET_ICON : game.currencyIcon);
                  const iconKey = `${pkg.id}`;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => {
                        setSelectedPackageId(pkg.id);
                        setActiveOrder(null);
                      }}
                      className={`group relative flex aspect-square flex-col items-center justify-between rounded-xl border p-3.5 text-center transition-all cursor-pointer ${
                        active
                          ? 'border-[#229ED9] bg-[#0B0F17] ring-2 ring-[#229ED9]/40'
                          : 'border-slate-800 bg-[#0B0F17]/70 hover:border-slate-600'
                      }`}
                    >
                      <div
                        className={`mt-1 flex h-16 w-20 items-center justify-center overflow-hidden rounded-xl ${
                          pkg.iconLightBg ? 'bg-white p-1' : 'bg-[#0B0F17]'
                        }`}
                      >
                        {!failedImages[iconKey] ? (
                          <img
                            src={iconSrc}
                            alt={pkg.category === 'pass' ? pkg.label : game.currencyName}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedImages((prev) => ({
                                ...prev,
                                [iconKey]: true,
                              }))
                            }
                            className={`h-full w-full transition-transform duration-150 group-hover:scale-105 ${
                              pkg.iconLightBg ? 'object-contain' : 'object-cover'
                            }`}
                          />
                        ) : (
                          <Gem className="h-6 w-6 text-[#38BDF8]" />
                        )}
                      </div>

                      <div className="w-full space-y-0.5 px-1">
                        <p className="text-sm font-semibold text-white leading-tight line-clamp-2">
                          {pkg.label}
                        </p>
                        {(pkg.bonus || pkg.note) && (
                          <p className="text-[11px] text-slate-400 truncate">
                            {pkg.bonus ?? pkg.note}
                          </p>
                        )}
                      </div>

                      <div className="w-full border-t border-slate-800/80 pt-2">
                        <p className="font-mono text-sm font-bold text-[#38BDF8] tabular-nums">
                          ${pkg.priceUsd.toFixed(2)}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {computeKhr(pkg.priceUsd).toLocaleString('en-US')} ៛
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 3: Payment Method */}
            <div className="rounded-2xl border border-slate-800 bg-[#131A26] p-6 space-y-4">
              <h2 className="text-base font-semibold text-white">
                {lang === 'km' ? '03. ជ្រើសរើសវិធីទូទាត់ប្រាក់' : '03. Payment Method'}
              </h2>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {PAYMENT_METHODS.map((method) => {
                  const active = method.id === selectedPayment.id;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => {
                        setSelectedPaymentId(method.id);
                        setActiveOrder(null);
                      }}
                      className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#229ED9] bg-[#0B0F17] ring-1 ring-[#229ED9]/40'
                          : 'border-slate-800 bg-[#0B0F17]/60 hover:border-slate-700'
                      }`}
                    >
                      <p className="text-sm font-semibold text-white">{method.name}</p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {lang === 'km' ? method.subtitleKm : method.subtitleEn}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Sticky Order Summary */}
          <div className="space-y-5 lg:col-span-5 lg:sticky lg:top-24">
            <div className="rounded-2xl border border-slate-800 bg-[#131A26] p-6 space-y-5">
              <h2 className="border-b border-slate-800 pb-3 text-base font-semibold text-white">
                {lang === 'km' ? 'សង្ខេបការកម្ម៉ង់' : 'Order Summary'}
              </h2>

              {!activeOrder ? (
                <>
                  <dl className="space-y-3 text-sm">
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-slate-400">{lang === 'km' ? 'ហ្គេម' : 'Game'}</dt>
                      <dd className="font-medium text-white text-right">{game.name}</dd>
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-slate-400">
                        {lang === 'km' ? 'លេខគណនី' : 'Account ID'}
                      </dt>
                      <dd className="font-mono text-white tabular-nums">
                        {userId.trim()
                          ? game.requiresZone && zoneId.trim()
                            ? `${userId.trim()} (${zoneId.trim()})`
                            : userId.trim()
                          : '—'}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-slate-400">{lang === 'km' ? 'កញ្ចប់' : 'Package'}</dt>
                      <dd className="font-medium text-white text-right">
                        {selectedPackage.label}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-slate-400">{lang === 'km' ? 'ទូទាត់តាម' : 'Payment'}</dt>
                      <dd className="text-slate-200">{selectedPayment.name}</dd>
                    </div>

                    <div className="flex items-center justify-between gap-4 border-t border-slate-800 pt-3">
                      <dt className="font-medium text-white">
                        {lang === 'km' ? 'សរុបត្រូវបង់' : 'Total'}
                      </dt>
                      <dd className="text-right">
                        <span className="block font-mono text-xl font-bold text-[#38BDF8] tabular-nums">
                          ${selectedPackage.priceUsd.toFixed(2)}
                        </span>
                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          {computeKhr(selectedPackage.priceUsd).toLocaleString('en-US')} ៛
                        </span>
                      </dd>
                    </div>
                  </dl>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#229ED9] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1D8CC2] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] cursor-pointer"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <span>
                          {selectedPayment.id === 'telegram'
                            ? lang === 'km'
                              ? `បញ្ជាទិញ & ផ្ញើទៅ ${storeTelegram}`
                              : `Place Order via ${storeTelegram}`
                            : lang === 'km'
                            ? 'បង្កើតវិក្កយបត្រ & ស្កេន KHQR'
                            : 'Create Order & Pay with KHQR'}
                        </span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-1">
                    <p className="text-xs font-semibold text-emerald-300">
                      {lang === 'km'
                        ? `បានបង្កើតការកម្ម៉ង់ ${activeOrder.orderId}`
                        : `Order ${activeOrder.orderId} Created`}
                    </p>
                    <p className="text-xs text-slate-300">
                      {lang === 'km'
                        ? 'អ្នកអាចស្កេន KHQR ដើម្បីបង់ប្រាក់ ឬផ្ញើព័ត៌មានកម្ម៉ង់ទៅ Telegram។'
                        : 'Scan KHQR to pay or send your order details directly on Telegram.'}
                    </p>
                  </div>

                  <dl className="space-y-2 text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">Player ID</dt>
                      <dd className="font-mono text-white tabular-nums">
                        {activeOrder.zoneId
                          ? `${activeOrder.userId} (${activeOrder.zoneId})`
                          : activeOrder.userId}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">Package</dt>
                      <dd className="font-medium text-white">{activeOrder.packageLabel}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">Amount</dt>
                      <dd className="font-mono font-semibold text-[#38BDF8] tabular-nums">
                        ${activeOrder.priceUsd.toFixed(2)} (
                        {activeOrder.priceKhr.toLocaleString('en-US')} ៛)
                      </dd>
                    </div>
                  </dl>

                  <div className="space-y-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setKhqrModalOpen(true)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#E1232E] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#C81E28] cursor-pointer"
                    >
                      <QrCode className="h-4 w-4" />
                      <span>
                        {lang === 'km' ? 'បើកផ្ទាំងស្កេន KHQR' : 'Open KHQR Payment'}
                      </span>
                    </button>

                    <a
                      href={buildTelegramOrderLink({
                        orderId: activeOrder.orderId,
                        gameName: activeOrder.gameName,
                        userId: activeOrder.userId,
                        zoneId: activeOrder.zoneId,
                        packageLabel: activeOrder.packageLabel,
                        priceUsd: activeOrder.priceUsd,
                        paymentMethod: activeOrder.paymentMethod,
                        telegramHandle: storeTelegram,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#229ED9] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1D8CC2]"
                    >
                      <span>
                        {lang === 'km'
                          ? `ផ្ញើទៅ ${storeTelegram} ឥឡូវនេះ`
                          : `Send to ${storeTelegram} Now`}
                      </span>
                      <ExternalLink className="h-4 w-4" />
                    </a>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleCopyOrder(activeOrder)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2.5 text-xs font-medium text-slate-200 hover:border-slate-500 cursor-pointer"
                      >
                        {copiedReceipt ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            <span>{lang === 'km' ? 'បានចម្លង' : 'Copied'}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>{lang === 'km' ? 'ចម្លងវិក្កយបត្រ' : 'Copy Details'}</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveOrder(null)}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2.5 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-white cursor-pointer"
                      >
                        {lang === 'km' ? 'កម្ម៉ង់ថ្មី' : 'New Order'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </form>
      </div>

      {khqrModalOpen && activeOrder && (
        <KHQRModal
          order={activeOrder}
          settings={settings}
          lang={lang}
          onClose={() => setKhqrModalOpen(false)}
        />
      )}
    </section>
  );
}
