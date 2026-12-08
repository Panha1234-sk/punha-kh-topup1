import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  Database,
  LogIn,
  LogOut,
  Plus,
  Save,
  Search,
  ShieldAlert,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  DEFAULT_WHOLESALE_COSTS,
  GAMES,
  PROMO_BANNERS,
  type GameId,
  type Lang,
} from '../data/catalog';
import {
  deletePackageFromFirestore,
  deletePromoFromFirestore,
  fetchAdminCosts,
  isAdminUser,
  saveAdminCostItem,
  savePackageToFirestore,
  savePromoToFirestore,
  saveStoreSettings,
  seedCatalogToFirestore,
  signInWithGoogle,
  signOutAccount,
  subscribeAdminOrders,
  updateAdminOrderStatus,
  type AdminCostItem,
  type FirestoreOrder,
  type FirestorePackage,
  type FirestorePromo,
  type OrderStatus,
  type StoreSettings,
} from '../lib/firebase';

interface AdminDashboardViewProps {
  user: User | null;
  authReady: boolean;
  lang: Lang;
  packages: FirestorePackage[];
  promos: FirestorePromo[];
  settings: StoreSettings;
  onCatalogUpdated: () => Promise<void>;
  onBack: () => void;
}

type AdminTab = 'orders' | 'packages' | 'settings';

export function AdminDashboardView({
  user,
  authReady,
  lang,
  packages,
  promos,
  settings,
  onCatalogUpdated,
  onBack,
}: AdminDashboardViewProps) {
  const [tab, setTab] = useState<AdminTab>('orders');
  const [orders, setOrders] = useState<FirestoreOrder[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedGameId, setSelectedGameId] = useState<GameId>('mlbb');
  const [draftPackages, setDraftPackages] = useState<Record<string, FirestorePackage>>({});
  const [draftCosts, setDraftCosts] = useState<Record<string, number>>(() => ({
    ...DEFAULT_WHOLESALE_COSTS,
  }));
  const [draftSettings, setDraftSettings] = useState<StoreSettings>(settings);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [authError, setAuthError] = useState('');

  // Add New Package state
  const [newPkgLabel, setNewPkgLabel] = useState('');
  const [newPkgBonus, setNewPkgBonus] = useState('');
  const [newPkgCategory, setNewPkgCategory] = useState<'currency' | 'pass'>('currency');
  const [newPkgCost, setNewPkgCost] = useState('1.00');
  const [newPkgPrice, setNewPkgPrice] = useState('1.25');

  // Add New Promo Banner state
  const [newPromoImage, setNewPromoImage] = useState('');
  const [newPromoAltKm, setNewPromoAltKm] = useState('');
  const [newPromoAltEn, setNewPromoAltEn] = useState('');
  const [newPromoGame, setNewPromoGame] = useState<GameId | ''>('mlbb');

  const isAdmin = isAdminUser(user);

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  useEffect(() => {
    const map: Record<string, FirestorePackage> = {};
    for (const p of packages) {
      map[p.id] = { ...p };
    }
    setDraftPackages(map);
  }, [packages]);

  useEffect(() => {
    if (!authReady || !isAdmin) return;
    const unsub = subscribeAdminOrders((list) => {
      setOrders(list);
    });
    fetchAdminCosts()
      .then((costMap: Record<string, AdminCostItem>) => {
        setDraftCosts((prev) => {
          const merged = { ...prev };
          for (const [id, item] of Object.entries(costMap)) {
            if (item.costUsd > 0) merged[id] = item.costUsd;
          }
          return merged;
        });
      })
      .catch(() => {
        // Keep baseline wholesale cost table if not yet saved
      });
    return unsub;
  }, [authReady, isAdmin]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(''), 2800);
  };

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not sign in with Google.'
      );
    }
  };

  const kpis = useMemo(() => {
    const total = orders.length;
    const pending = orders.filter(
      (o) => o.status === 'pending_payment' || o.status === 'verifying'
    ).length;
    const completedOrders = orders.filter((o) => o.status === 'completed');
    const revenue = completedOrders.reduce((sum, o) => sum + o.priceUsd, 0);
    return { total, pending, completed: completedOrders.length, revenue };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.orderId.toLowerCase().includes(q) ||
        o.userId.toLowerCase().includes(q) ||
        o.gameName.toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, orderSearch]);

  const gamePackages = useMemo(
    () =>
      Object.values(draftPackages)
        .filter((p) => p.gameId === selectedGameId)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [draftPackages, selectedGameId]
  );

  const handleSeedCatalog = async () => {
    setSavingId('seed');
    try {
      const defaultPackages: FirestorePackage[] = GAMES.flatMap((g) =>
        g.packages.map((p, idx) => ({
          ...p,
          gameId: g.id,
          active: true,
          sortOrder: idx,
        }))
      );
      const defaultPromos: FirestorePromo[] = PROMO_BANNERS.map((b, idx) => ({
        ...b,
        active: true,
        sortOrder: idx,
      }));
      await seedCatalogToFirestore(defaultPackages, defaultPromos, draftSettings);
      await onCatalogUpdated();
      showToast(
        lang === 'km'
          ? 'បានរក្សាទុកតម្លៃចំណេញ និងទិន្នន័យដើមទៅ Database រួចរាល់!'
          : 'Synced profitable catalog & settings to Database.'
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleSavePackage = async (pkg: FirestorePackage) => {
    if (!pkg.label.trim() || pkg.priceUsd <= 0) return;
    setSavingId(pkg.id);
    try {
      await savePackageToFirestore(pkg);
      const costVal = draftCosts[pkg.id];
      if (typeof costVal === 'number' && costVal > 0) {
        await saveAdminCostItem({
          packageId: pkg.id,
          costUsd: costVal,
        });
      }
      await onCatalogUpdated();
      showToast(
        lang === 'km'
          ? `បានរក្សាទុក ${pkg.label} ជាអចិន្ត្រៃយ៍`
          : `Saved ${pkg.label}`
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleAddPackage = async () => {
    const label = newPkgLabel.trim();
    const priceUsd = Number(newPkgPrice);
    const costUsd = Number(newPkgCost);
    if (!label || !Number.isFinite(priceUsd) || priceUsd <= 0) return;

    const id = `${selectedGameId}-${Date.now().toString(36)}`;
    const nextPkg: FirestorePackage = {
      id,
      gameId: selectedGameId,
      label: label.slice(0, 80),
      bonus: newPkgCategory === 'currency' && newPkgBonus.trim() ? newPkgBonus.trim() : undefined,
      note: newPkgCategory === 'pass' && newPkgBonus.trim() ? newPkgBonus.trim() : undefined,
      priceUsd: Number(priceUsd.toFixed(2)),
      category: newPkgCategory,
      active: true,
      sortOrder: gamePackages.length,
    };

    setSavingId('add-pkg');
    try {
      await savePackageToFirestore(nextPkg);
      if (Number.isFinite(costUsd) && costUsd > 0) {
        await saveAdminCostItem({ packageId: id, costUsd });
        setDraftCosts((prev) => ({ ...prev, [id]: costUsd }));
      }
      setNewPkgLabel('');
      setNewPkgBonus('');
      await onCatalogUpdated();
      showToast(lang === 'km' ? `បានបន្ថែមកញ្ចប់ ${label}` : `Added ${label}`);
    } finally {
      setSavingId(null);
    }
  };

  const handleDeletePackage = async (pkgId: string, label: string) => {
    setSavingId(`del-${pkgId}`);
    try {
      await deletePackageFromFirestore(pkgId);
      await onCatalogUpdated();
      showToast(lang === 'km' ? `បានលុប ${label}` : `Deleted ${label}`);
    } finally {
      setSavingId(null);
    }
  };

  const handleTogglePromo = async (promo: FirestorePromo) => {
    setSavingId(promo.id);
    try {
      await savePromoToFirestore({ ...promo, active: !promo.active });
      await onCatalogUpdated();
      showToast(lang === 'km' ? 'បានកែប្រែបដាប្រម៉ូសិន' : 'Updated banner visibility.');
    } finally {
      setSavingId(null);
    }
  };

  const handleAddPromo = async () => {
    const img = newPromoImage.trim();
    const altKm = newPromoAltKm.trim() || 'ប្រម៉ូសិនពិសេស PuNha KH';
    const altEn = newPromoAltEn.trim() || 'Special Promotion PuNha KH';
    if (img.length < 5) return;

    const id = `promo-${Date.now().toString(36)}`;
    const nextPromo: FirestorePromo = {
      id,
      image: img.slice(0, 300),
      altKm: altKm.slice(0, 160),
      altEn: altEn.slice(0, 160),
      targetGameId: newPromoGame || undefined,
      active: true,
      sortOrder: promos.length,
    };

    setSavingId('add-promo');
    try {
      await savePromoToFirestore(nextPromo);
      setNewPromoImage('');
      setNewPromoAltKm('');
      setNewPromoAltEn('');
      await onCatalogUpdated();
      showToast(lang === 'km' ? 'បានបន្ថែមបដាប្រម៉ូសិនថ្មី' : 'Added new banner.');
    } finally {
      setSavingId(null);
    }
  };

  const handleDeletePromo = async (promoId: string) => {
    setSavingId(`del-promo-${promoId}`);
    try {
      await deletePromoFromFirestore(promoId);
      await onCatalogUpdated();
      showToast(lang === 'km' ? 'បានលុបបដាប្រម៉ូសិន' : 'Deleted banner.');
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveSettings = async () => {
    setSavingId('settings');
    try {
      await saveStoreSettings(draftSettings);
      await onCatalogUpdated();
      showToast(
        lang === 'km'
          ? 'បានរក្សាទុកការកែប្រែ Website និង KHQR ជាប់ជារៀងរហូត!'
          : 'Saved permanent website & KHQR settings!'
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    setSavingId(orderId);
    try {
      await updateAdminOrderStatus(orderId, status);
      showToast(`${orderId} -> ${status}`);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#131A26] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{lang === 'km' ? 'ទំព័រហាង' : 'Storefront'}</span>
            </button>
            <h1 className="text-xl font-bold text-white sm:text-2xl">
              {lang === 'km' ? 'ផ្ទាំងគ្រប់គ្រងហាង (Private)' : 'Store Control Panel'}
            </h1>
          </div>

          {user && (
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400 truncate max-w-[200px]">
                {user.email}
              </span>
              <button
                type="button"
                onClick={() => signOutAccount()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#131A26] px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-600 cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{lang === 'km' ? 'ចាកចេញ' : 'Sign Out'}</span>
              </button>
            </div>
          )}
        </div>

        {!authReady ? (
          <div className="rounded-2xl border border-slate-800 bg-[#131A26] p-8 text-center text-sm text-slate-400">
            Loading authentication...
          </div>
        ) : !user ? (
          <div className="mx-auto max-w-md rounded-2xl border border-slate-800 bg-[#131A26] p-8 text-center space-y-4">
            <h2 className="text-lg font-semibold text-white">
              {lang === 'km' ? 'ចូលគណនីម្ចាស់ហាង' : 'Owner Sign-In'}
            </h2>
            <p className="text-xs leading-relaxed text-slate-400">
              {lang === 'km'
                ? 'សូមចូលដោយប្រើគណនី Google របស់ម្ចាស់ហាង ដើម្បីគ្រប់គ្រងការកម្ម៉ង់ កញ្ចប់តម្លៃ និងកែប្រែវេបសាយ។'
                : 'Sign in with the store owner Google account to manage orders, pricing, and website settings.'}
            </p>
            {authError && <p className="text-xs text-rose-400">{authError}</p>}
            <button
              type="button"
              onClick={handleSignIn}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#229ED9] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1D8CC2] cursor-pointer"
            >
              <LogIn className="h-4 w-4" />
              <span>{lang === 'km' ? 'ចូលជាមួយ Google' : 'Sign in with Google'}</span>
            </button>
          </div>
        ) : !isAdmin ? (
          <div className="mx-auto max-w-md rounded-2xl border border-rose-500/30 bg-[#131A26] p-8 text-center space-y-3">
            <ShieldAlert className="mx-auto h-8 w-8 text-rose-400" />
            <h2 className="text-base font-semibold text-white">
              Access Restricted
            </h2>
            <p className="text-xs text-slate-400">
              {lang === 'km'
                ? 'គណនីនេះមិនមានសិទ្ធិគ្រប់គ្រងហាងទេ។ សូមចូលដោយគណនីម្ចាស់ហាង។'
                : 'This account does not have owner permissions.'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {toastMsg && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-300">
                {toastMsg}
              </div>
            )}

            {/* KPI Row */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-[#131A26] p-4">
                <p className="text-xs text-slate-400">
                  {lang === 'km' ? 'ការកម្ម៉ង់សរុប' : 'Total Orders'}
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
                  {kpis.total}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#131A26] p-4">
                <p className="text-xs text-slate-400">
                  {lang === 'km' ? 'រង់ចាំ / ផ្ទៀងផ្ទាត់' : 'Pending / Verifying'}
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-amber-300 tabular-nums">
                  {kpis.pending}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#131A26] p-4">
                <p className="text-xs text-slate-400">
                  {lang === 'km' ? 'បានបញ្ចូលរួច' : 'Completed'}
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
                  {kpis.completed}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#131A26] p-4">
                <p className="text-xs text-slate-400">
                  {lang === 'km' ? 'ចំណូលសរុប' : 'Completed Revenue'}
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-[#38BDF8] tabular-nums">
                  ${kpis.revenue.toFixed(2)}
                </p>
              </div>
            </div>

            {/* Admin Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#131A26] p-1">
                <button
                  type="button"
                  onClick={() => setTab('orders')}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    tab === 'orders'
                      ? 'bg-[#229ED9] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {lang === 'km' ? 'ការកម្ម៉ង់' : 'Orders'}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('packages')}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    tab === 'packages'
                      ? 'bg-[#229ED9] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {lang === 'km' ? 'កញ្ចប់ តម្លៃ & ចំណេញ' : 'Packages & Profit'}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('settings')}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    tab === 'settings'
                      ? 'bg-[#229ED9] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {lang === 'km' ? 'កែ Website & KHQR' : 'Website & KHQR'}
                </button>
              </div>

              <button
                type="button"
                disabled={savingId === 'seed'}
                onClick={handleSeedCatalog}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#131A26] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-[#229ED9] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Database className="h-3.5 w-3.5 text-[#38BDF8]" />
                <span>
                  {savingId === 'seed'
                    ? 'Syncing...'
                    : lang === 'km'
                    ? 'រក្សាទុកទិន្នន័យដើមទៅ Database'
                    : 'Sync Default Catalog to DB'}
                </span>
              </button>
            </div>

            {/* Tab 1: Orders */}
            {tab === 'orders' && (
              <div className="rounded-2xl border border-slate-800 bg-[#131A26] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#0B0F17] p-1">
                    {(
                      [
                        ['all', 'All'],
                        ['pending_payment', 'Pending'],
                        ['verifying', 'Verifying'],
                        ['completed', 'Completed'],
                        ['cancelled', 'Cancelled'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setStatusFilter(key)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                          statusFilter === key
                            ? 'bg-[#229ED9] text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Order ID / Player ID..."
                      className="w-full rounded-lg border border-slate-800 bg-[#0B0F17] py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-[#229ED9] focus:outline-none"
                    />
                  </div>
                </div>

                {filteredOrders.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    No matching orders yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-2.5 pr-4 font-medium">Order</th>
                          <th className="py-2.5 pr-4 font-medium">Game & Package</th>
                          <th className="py-2.5 pr-4 font-medium">Player ID</th>
                          <th className="py-2.5 pr-4 font-medium">Total</th>
                          <th className="py-2.5 pr-4 font-medium">Status</th>
                          <th className="py-2.5 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {filteredOrders.map((o) => (
                          <tr key={o.orderId}>
                            <td className="py-3 pr-4 font-mono font-semibold text-[#38BDF8] tabular-nums">
                              {o.orderId}
                            </td>
                            <td className="py-3 pr-4">
                              <p className="font-medium text-white">{o.gameName}</p>
                              <p className="text-slate-400">{o.packageLabel}</p>
                            </td>
                            <td className="py-3 pr-4 font-mono text-slate-200 tabular-nums">
                              {o.zoneId ? `${o.userId} (${o.zoneId})` : o.userId}
                              {o.paymentRef && (
                                <span className="block text-[11px] text-emerald-300">
                                  Ref: {o.paymentRef}
                                </span>
                              )}
                            </td>
                            <td className="py-3 pr-4 font-mono text-white tabular-nums">
                              ${o.priceUsd.toFixed(2)}
                            </td>
                            <td className="py-3 pr-4 font-mono text-slate-300">
                              {o.status}
                            </td>
                            <td className="py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {o.status !== 'completed' && (
                                  <button
                                    type="button"
                                    disabled={savingId === o.orderId}
                                    onClick={() =>
                                      handleStatusChange(o.orderId, 'completed')
                                    }
                                    className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    Approve
                                  </button>
                                )}
                                {o.status !== 'cancelled' && (
                                  <button
                                    type="button"
                                    disabled={savingId === o.orderId}
                                    onClick={() =>
                                      handleStatusChange(o.orderId, 'cancelled')
                                    }
                                    className="rounded-md border border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-rose-500/50 hover:text-rose-300 cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    Cancel
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: Packages, Pricing & Supplier Profit */}
            {tab === 'packages' && (
              <div className="space-y-6">
                <div className="rounded-2xl border border-slate-800 bg-[#131A26] p-5 space-y-5">
                  <div className="flex flex-wrap items-center gap-2">
                    {GAMES.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setSelectedGameId(g.id)}
                        className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          selectedGameId === g.id
                            ? 'bg-[#229ED9] text-white'
                            : 'border border-slate-800 bg-[#0B0F17] text-slate-300 hover:text-white'
                        }`}
                      >
                        {g.name}
                      </button>
                    ))}
                  </div>

                  {/* Column Header */}
                  <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-3 text-[11px] font-medium text-slate-400">
                    <span className="sm:col-span-3">Package Label</span>
                    <span className="sm:col-span-2">Bonus / Note</span>
                    <span className="sm:col-span-2">Supplier Cost ($)</span>
                    <span className="sm:col-span-2">Sell Price ($)</span>
                    <span className="sm:col-span-3 text-right">Profit & Actions</span>
                  </div>

                  <div className="space-y-3">
                    {gamePackages.map((pkg) => {
                      const cost = draftCosts[pkg.id] ?? 0;
                      const profit = cost > 0 ? pkg.priceUsd - cost : 0;
                      const marginPct =
                        cost > 0 ? Math.round((profit / cost) * 100) : 0;

                      return (
                        <div
                          key={pkg.id}
                          className="grid items-center gap-3 rounded-xl border border-slate-800 bg-[#0B0F17] p-3.5 sm:grid-cols-12"
                        >
                          <div className="sm:col-span-3">
                            <input
                              type="text"
                              value={pkg.label}
                              onChange={(e) =>
                                setDraftPackages((prev) => ({
                                  ...prev,
                                  [pkg.id]: { ...pkg, label: e.target.value },
                                }))
                              }
                              className="w-full rounded-lg border border-slate-700 bg-[#131A26] px-3 py-1.5 text-xs font-semibold text-white"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <input
                              type="text"
                              value={pkg.bonus ?? pkg.note ?? ''}
                              placeholder="Bonus / Note"
                              onChange={(e) =>
                                setDraftPackages((prev) => ({
                                  ...prev,
                                  [pkg.id]: {
                                    ...pkg,
                                    bonus:
                                      pkg.category === 'currency'
                                        ? e.target.value
                                        : undefined,
                                    note:
                                      pkg.category === 'pass'
                                        ? e.target.value
                                        : undefined,
                                  },
                                }))
                              }
                              className="w-full rounded-lg border border-slate-700 bg-[#131A26] px-3 py-1.5 text-xs text-slate-300"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              value={cost || ''}
                              placeholder="Cost $"
                              onChange={(e) =>
                                setDraftCosts((prev) => ({
                                  ...prev,
                                  [pkg.id]: Number(e.target.value) || 0,
                                }))
                              }
                              className="w-full rounded-lg border border-slate-700 bg-[#131A26] px-3 py-1.5 font-mono text-xs text-amber-300 tabular-nums"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0.1"
                              value={pkg.priceUsd}
                              onChange={(e) =>
                                setDraftPackages((prev) => ({
                                  ...prev,
                                  [pkg.id]: {
                                    ...pkg,
                                    priceUsd: Number(e.target.value) || 0,
                                  },
                                }))
                              }
                              className="w-full rounded-lg border border-slate-700 bg-[#131A26] px-3 py-1.5 font-mono text-xs text-[#38BDF8] tabular-nums"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:col-span-3">
                            {cost > 0 && (
                              <span
                                className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold tabular-nums ${
                                  profit > 0
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-rose-500/15 text-rose-300'
                                }`}
                              >
                                {profit >= 0 ? '+' : ''}${profit.toFixed(2)} ({marginPct}%)
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setDraftPackages((prev) => ({
                                  ...prev,
                                  [pkg.id]: { ...pkg, active: !pkg.active },
                                }))
                              }
                              className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium cursor-pointer ${
                                pkg.active
                                  ? 'border-emerald-500/40 text-emerald-300'
                                  : 'border-slate-700 text-slate-400'
                              }`}
                            >
                              {pkg.active ? 'On' : 'Off'}
                            </button>

                            <button
                              type="button"
                              disabled={savingId === pkg.id}
                              onClick={() => handleSavePackage(pkg)}
                              aria-label={`Save ${pkg.label}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#229ED9] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1D8CC2] cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Save</span>
                            </button>

                            <button
                              type="button"
                              disabled={savingId === `del-${pkg.id}`}
                              onClick={() => handleDeletePackage(pkg.id, pkg.label)}
                              aria-label={`Delete ${pkg.label}`}
                              className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:border-rose-500/50 hover:text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Add New Package Form */}
                  <div className="rounded-xl border border-dashed border-slate-700 bg-[#0B0F17] p-4 space-y-3">
                    <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <Plus className="h-4 w-4 text-[#38BDF8]" />
                      <span>
                        {lang === 'km'
                          ? 'បន្ថែមកញ្ចប់ហ្គេមថ្មី (រក្សាទុកជាអចិន្ត្រៃយ៍)'
                          : 'Add New Package (Saved Permanently)'}
                      </span>
                    </p>
                    <div className="grid gap-2.5 sm:grid-cols-12">
                      <input
                        type="text"
                        value={newPkgLabel}
                        onChange={(e) => setNewPkgLabel(e.target.value)}
                        placeholder="e.g. 500 Diamonds"
                        className="rounded-lg border border-slate-700 bg-[#131A26] px-3 py-2 text-xs text-white sm:col-span-3"
                      />
                      <input
                        type="text"
                        value={newPkgBonus}
                        onChange={(e) => setNewPkgBonus(e.target.value)}
                        placeholder="Bonus / Note"
                        className="rounded-lg border border-slate-700 bg-[#131A26] px-3 py-2 text-xs text-white sm:col-span-2"
                      />
                      <select
                        value={newPkgCategory}
                        onChange={(e) =>
                          setNewPkgCategory(e.target.value as 'currency' | 'pass')
                        }
                        className="rounded-lg border border-slate-700 bg-[#131A26] px-3 py-2 text-xs text-white sm:col-span-2"
                      >
                        <option value="currency">Currency</option>
                        <option value="pass">Pass / Card</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        value={newPkgCost}
                        onChange={(e) => setNewPkgCost(e.target.value)}
                        placeholder="Cost $"
                        className="rounded-lg border border-slate-700 bg-[#131A26] px-3 py-2 font-mono text-xs text-amber-300 sm:col-span-2"
                      />
                      <input
                        type="number"
                        step="0.01"
                        value={newPkgPrice}
                        onChange={(e) => setNewPkgPrice(e.target.value)}
                        placeholder="Sell $"
                        className="rounded-lg border border-slate-700 bg-[#131A26] px-3 py-2 font-mono text-xs text-[#38BDF8] sm:col-span-2"
                      />
                      <button
                        type="button"
                        disabled={savingId === 'add-pkg'}
                        onClick={handleAddPackage}
                        className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer sm:col-span-1"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>

                {/* Private Supplier Directory & Margin Guide */}
                <div className="rounded-2xl border border-slate-800 bg-[#131A26] p-5 space-y-3">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                    <TrendingUp className="h-4 w-4 text-emerald-400" />
                    <span>
                      {lang === 'km'
                        ? 'ប្រភពអ្នកផ្គត់ផ្គង់ដើម (សម្រាប់ម្ចាស់ហាងតែប៉ុណ្ណោះ)'
                        : 'Recommended Wholesale Suppliers (Owner Only)'}
                    </span>
                  </h2>
                  <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-800 bg-[#0B0F17] p-3.5 space-y-1">
                      <p className="font-semibold text-[#38BDF8]">Smile.One</p>
                      <p className="text-slate-400">
                        MLBB Official Partner (តម្លៃដើមល្អបំផុតសម្រាប់ MLBB Diamonds & Weekly Pass)
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-[#0B0F17] p-3.5 space-y-1">
                      <p className="font-semibold text-[#38BDF8]">MooGold API</p>
                      <p className="text-slate-400">
                        Wholesale Aggregator (MLBB, Free Fire SG/KH, PUBG UC, HOK — API ស្វ័យប្រវត្តិ)
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-[#0B0F17] p-3.5 space-y-1">
                      <p className="font-semibold text-[#38BDF8]">Midasbuy / Razer Gold</p>
                      <p className="text-slate-400">
                        Official Tencent Partner (PUBG Mobile UC & Honor of Kings Tokens)
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-[#0B0F17] p-3.5 space-y-1">
                      <p className="font-semibold text-[#38BDF8]">FazerCards / SEAGM</p>
                      <p className="text-slate-400">
                        Backup B2B Reseller Panel (បំពេញទុនតាម USDT ឬកាត និងទិញបញ្ចូលភ្លាមៗ)
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Permanent Website & KHQR Settings + Promos */}
            {tab === 'settings' && (
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="rounded-2xl border border-slate-800 bg-[#131A26] p-6 space-y-4 lg:col-span-6">
                  <h2 className="text-base font-semibold text-white">
                    {lang === 'km'
                      ? 'កែប្រែព័ត៌មាន Website & KHQR (រក្សាទុកជាអចិន្ត្រៃយ៍)'
                      : 'Website Copy & KHQR Settings (Permanent)'}
                  </h2>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="mb-1 block text-slate-400">
                        Website Brand Name
                      </label>
                      <input
                        type="text"
                        value={draftSettings.siteName}
                        onChange={(e) =>
                          setDraftSettings((s) => ({
                            ...s,
                            siteName: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-white"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-slate-400">
                          Hero Title (Khmer)
                        </label>
                        <input
                          type="text"
                          value={draftSettings.heroTitleKm}
                          onChange={(e) =>
                            setDraftSettings((s) => ({
                              ...s,
                              heroTitleKm: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-slate-400">
                          Hero Title (English)
                        </label>
                        <input
                          type="text"
                          value={draftSettings.heroTitleEn}
                          onChange={(e) =>
                            setDraftSettings((s) => ({
                              ...s,
                              heroTitleEn: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-slate-400">
                          Hero Badge (Khmer)
                        </label>
                        <input
                          type="text"
                          value={draftSettings.heroBadgeKm}
                          onChange={(e) =>
                            setDraftSettings((s) => ({
                              ...s,
                              heroBadgeKm: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-slate-400">
                          Hero Badge (English)
                        </label>
                        <input
                          type="text"
                          value={draftSettings.heroBadgeEn}
                          onChange={(e) =>
                            setDraftSettings((s) => ({
                              ...s,
                              heroBadgeEn: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-slate-400">
                          Top Announcement (Khmer - Optional)
                        </label>
                        <input
                          type="text"
                          value={draftSettings.announcementKm}
                          placeholder="ឧ. ប្រម៉ូសិនបញ្ចុះតម្លៃពិសេសថ្ងៃនេះ!"
                          onChange={(e) =>
                            setDraftSettings((s) => ({
                              ...s,
                              announcementKm: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-slate-400">
                          Top Announcement (English - Optional)
                        </label>
                        <input
                          type="text"
                          value={draftSettings.announcementEn}
                          placeholder="Optional announcement bar"
                          onChange={(e) =>
                            setDraftSettings((s) => ({
                              ...s,
                              announcementEn: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-slate-400">
                        KHQR Merchant Name
                      </label>
                      <input
                        type="text"
                        value={draftSettings.merchantName}
                        onChange={(e) =>
                          setDraftSettings((s) => ({
                            ...s,
                            merchantName: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-white"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-slate-400">
                        Bakong / ABA KHQR Account ID
                      </label>
                      <input
                        type="text"
                        value={draftSettings.khqrAccount}
                        onChange={(e) =>
                          setDraftSettings((s) => ({
                            ...s,
                            khqrAccount: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 font-mono text-white"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-slate-400">City</label>
                        <input
                          type="text"
                          value={draftSettings.khqrCity}
                          onChange={(e) =>
                            setDraftSettings((s) => ({
                              ...s,
                              khqrCity: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-white"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-slate-400">
                          KHR Rate (per $1)
                        </label>
                        <input
                          type="number"
                          value={draftSettings.exchangeRateKhr}
                          onChange={(e) =>
                            setDraftSettings((s) => ({
                              ...s,
                              exchangeRateKhr: Number(e.target.value) || 4100,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 font-mono text-white tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-slate-400">
                          Telegram Handle
                        </label>
                        <input
                          type="text"
                          value={draftSettings.telegramHandle}
                          onChange={(e) =>
                            setDraftSettings((s) => ({
                              ...s,
                              telegramHandle: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-slate-400">
                          Footer Note (Khmer - Optional)
                        </label>
                        <input
                          type="text"
                          value={draftSettings.footerNoteKm}
                          placeholder="ឧ. បម្រើសេវាកម្ម ២៤/៧"
                          onChange={(e) =>
                            setDraftSettings((s) => ({
                              ...s,
                              footerNoteKm: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-white"
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={savingId === 'settings'}
                    onClick={handleSaveSettings}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#229ED9] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D8CC2] cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'km'
                        ? 'រក្សាទុកការកែប្រែ Website'
                        : 'Save Website Settings'}
                    </span>
                  </button>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-[#131A26] p-6 space-y-4 lg:col-span-6">
                  <h2 className="text-base font-semibold text-white">
                    {lang === 'km'
                      ? 'បដាប្រម៉ូសិន (Promotional Banners)'
                      : 'Promotional Banners'}
                  </h2>

                  <div className="space-y-3">
                    {promos.map((promo) => (
                      <div
                        key={promo.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B0F17] p-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={promo.image}
                            alt={promo.altEn}
                            referrerPolicy="no-referrer"
                            className="h-12 w-20 shrink-0 rounded-lg object-cover"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {promo.altKm}
                            </p>
                            <p className="text-[11px] text-slate-400 truncate">
                              Target: {promo.targetGameId ?? 'All'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={savingId === promo.id}
                            onClick={() => handleTogglePromo(promo)}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                              promo.active
                                ? 'border-emerald-500/40 text-emerald-300'
                                : 'border-slate-700 text-slate-400'
                            }`}
                          >
                            {promo.active ? 'Visible' : 'Hidden'}
                          </button>

                          <button
                            type="button"
                            disabled={savingId === `del-promo-${promo.id}`}
                            onClick={() => handleDeletePromo(promo.id)}
                            aria-label="Delete banner"
                            className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:border-rose-500/50 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Add New Promo Banner */}
                  <div className="rounded-xl border border-dashed border-slate-700 bg-[#0B0F17] p-4 space-y-2.5 text-xs">
                    <p className="font-semibold text-white flex items-center gap-1.5">
                      <Plus className="h-3.5 w-3.5 text-[#38BDF8]" />
                      <span>
                        {lang === 'km' ? 'បន្ថែមបដាថ្មី' : 'Add New Promo Banner'}
                      </span>
                    </p>
                    <input
                      type="text"
                      value={newPromoImage}
                      onChange={(e) => setNewPromoImage(e.target.value)}
                      placeholder="Image URL (/assets/... or https://...)"
                      className="w-full rounded-lg border border-slate-700 bg-[#131A26] px-3 py-2 text-white"
                    />
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={newPromoAltKm}
                        onChange={(e) => setNewPromoAltKm(e.target.value)}
                        placeholder="Title (Khmer)"
                        className="w-full rounded-lg border border-slate-700 bg-[#131A26] px-3 py-2 text-white"
                      />
                      <input
                        type="text"
                        value={newPromoAltEn}
                        onChange={(e) => setNewPromoAltEn(e.target.value)}
                        placeholder="Title (English)"
                        className="w-full rounded-lg border border-slate-700 bg-[#131A26] px-3 py-2 text-white"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={newPromoGame}
                        onChange={(e) =>
                          setNewPromoGame(e.target.value as GameId | '')
                        }
                        className="flex-1 rounded-lg border border-slate-700 bg-[#131A26] px-3 py-2 text-white"
                      >
                        <option value="mlbb">Mobile Legends</option>
                        <option value="freefire">Free Fire</option>
                        <option value="pubg">PUBG Mobile</option>
                        <option value="hok">Honor of Kings</option>
                        <option value="">No Target Game</option>
                      </select>
                      <button
                        type="button"
                        disabled={savingId === 'add-promo'}
                        onClick={handleAddPromo}
                        className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                      >
                        Add Banner
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
