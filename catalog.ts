export const TELEGRAM_HANDLE = '@PuNha_KH';
export const TELEGRAM_URL = 'https://t.me/PuNha_KH';
export const TELEGRAM_QR_IMAGE = '/assets/aistudio/Screenshot_20261207-165656_Telegram_1ed24a9d.jpg';
export const MLBB_DIAMOND_ICON = '/assets/aistudio/404dd566575e3c1092e0058bec54fc0e_4136c821.jpg';
export const MLBB_WEEKLY_PASS_ICON = '/assets/aistudio/971ab59b7f877cf68af24f8cd295d2d3_f2a3d163.jpg';
export const FREEFIRE_DIAMOND_ICON = '/assets/aistudio/e28813b9d768565d7485f11495d66df5_725e5a9e.jpg';
export const FREEFIRE_WEEKLY_ICON = '/assets/aistudio/bb62f13d620b2ff8f272156a4e25e058_5c08a92c.jpg';
export const FREEFIRE_MONTHLY_ICON = '/assets/aistudio/81031275366815a9bce52342af229493_e4b359a6.jpg';
export const PUBG_UC_ICON = '/src/assets/images/pubg_uc_coin_1796756627150.jpg';
export const HOK_TOKEN_ICON = '/src/assets/images/hok_token_emblem_1796756627567.jpg';
export const PASS_TICKET_ICON = '/src/assets/images/weekly_pass_ticket_1796756628204.jpg';

export type GameId = 'mlbb' | 'freefire' | 'pubg' | 'hok';

export interface PromoBanner {
  id: string;
  image: string;
  altKm: string;
  altEn: string;
  targetGameId?: GameId;
}

export const PROMO_BANNERS: PromoBanner[] = [
  {
    id: 'promo-mlbb-friendfest',
    image: '/assets/aistudio/1796594175644_dd10ab05.jpg',
    altKm: 'PuNha KH មានប្រម៉ូសិនពិសេស Mobile Legends Friend Fest x Avatar',
    altEn: 'PuNha KH Special Promotion — Mobile Legends Friend Fest x Avatar',
    targetGameId: 'mlbb',
  },
  {
    id: 'promo-ff-naruto',
    image: '/assets/aistudio/1796594131110_4273258d.jpg',
    altKm: 'PuNha KH មានប្រម៉ូសិនពិសេស Free Fire x Naruto',
    altEn: 'PuNha KH Special Promotion — Free Fire x Naruto',
    targetGameId: 'freefire',
  },
  {
    id: 'promo-punha-247',
    image: '/assets/aistudio/1796595342015_0b11aeed.jpg',
    altKm: 'ប្រម៉ូសិនពេជ្រហ្គេមពិសេស Punha KH លឿន រហ័ស និងទំនុកចិត្តខ្ពស់ ២៤/៧',
    altEn: 'Special Game Diamond Promotion — Punha KH Fast & Trusted 24/7',
    targetGameId: 'mlbb',
  },
];

export type PackageCategory = 'all' | 'currency' | 'pass';
export type Lang = 'km' | 'en';

export interface TopUpPackage {
  id: string;
  label: string;
  bonus?: string;
  priceUsd: number;
  category: 'currency' | 'pass';
  note?: string;
  icon?: string;
  iconLightBg?: boolean;
}

export interface GameConfig {
  id: GameId;
  name: string;
  publisher: string;
  currencyName: string;
  currencyIcon: string;
  image: string;
  requiresZone: boolean;
  idLabelKm: string;
  idLabelEn: string;
  idPlaceholder: string;
  zonePlaceholder?: string;
  idHintKm: string;
  idHintEn: string;
  packages: TopUpPackage[];
}

export interface PaymentMethod {
  id: 'aba' | 'acleda' | 'wing' | 'telegram';
  name: string;
  subtitleKm: string;
  subtitleEn: string;
}

export interface SavedOrder {
  orderId: string;
  gameId: GameId;
  gameName: string;
  userId: string;
  zoneId?: string;
  packageLabel: string;
  priceUsd: number;
  paymentMethod: string;
  createdAt: string;
}

/**
 * Wholesale supplier baseline cost estimates (USD) for Admin profit tracking only.
 * Stored separately from public packages so customer storefront never exposes supplier costs.
 */
export const DEFAULT_WHOLESALE_COSTS: Record<string, number> = {
  'mlbb-wp': 1.42,
  'mlbb-twilight': 7.6,
  'mlbb-86': 1.18,
  'mlbb-172': 2.36,
  'mlbb-257': 3.52,
  'mlbb-344': 4.7,
  'mlbb-514': 7.05,
  'mlbb-706': 9.5,
  'mlbb-1050': 14.2,
  'mlbb-2195': 28.4,
  'ff-weekly': 1.48,
  'ff-monthly': 7.15,
  'ff-100': 0.83,
  'ff-310': 2.42,
  'ff-520': 4.02,
  'ff-1060': 8.15,
  'ff-2180': 16.3,
  'ff-5600': 40.5,
  'pubg-60': 0.86,
  'pubg-325': 4.35,
  'pubg-660': 8.65,
  'pubg-1800': 21.4,
  'pubg-3850': 42.8,
  'pubg-8100': 85.2,
  'hok-wc': 0.8,
  'hok-wc-plus': 2.42,
  'hok-80': 0.83,
  'hok-240': 2.48,
  'hok-400': 4.15,
  'hok-800': 8.25,
  'hok-1200': 12.4,
  'hok-2400': 24.8,
};

export const GAMES: GameConfig[] = [
  {
    id: 'mlbb',
    name: 'Mobile Legends: Bang Bang',
    publisher: 'Moonton',
    currencyName: 'Diamonds',
    currencyIcon: MLBB_DIAMOND_ICON,
    image: '/assets/aistudio/9d250e67a2e1a55e8507511e24af05a7__1__89d12d49.jpg',
    requiresZone: true,
    idLabelKm: 'User ID & Zone ID',
    idLabelEn: 'User ID & Zone ID',
    idPlaceholder: '123456789',
    zonePlaceholder: '1234',
    idHintKm: 'ចុចលើ Avatar ក្នុងហ្គេម ដើម្បីមើល User ID និង (Zone ID)',
    idHintEn: 'Tap your in-game Avatar to copy your User ID and (Zone ID).',
    packages: [
      {
        id: 'mlbb-wp',
        label: 'Weekly Diamond Pass',
        priceUsd: 1.79,
        category: 'pass',
        note: '220 Diamonds total',
        icon: MLBB_WEEKLY_PASS_ICON,
        iconLightBg: true,
      },
      { id: 'mlbb-twilight', label: 'Twilight Pass', priceUsd: 8.99, category: 'pass', note: 'Instant unlock' },
      { id: 'mlbb-86', label: '86 Diamonds', bonus: '78 + 8', priceUsd: 1.45, category: 'currency' },
      { id: 'mlbb-172', label: '172 Diamonds', bonus: '156 + 16', priceUsd: 2.85, category: 'currency' },
      { id: 'mlbb-257', label: '257 Diamonds', bonus: '234 + 23', priceUsd: 4.19, category: 'currency' },
      { id: 'mlbb-344', label: '344 Diamonds', bonus: '312 + 32', priceUsd: 5.59, category: 'currency' },
      { id: 'mlbb-514', label: '514 Diamonds', bonus: '468 + 46', priceUsd: 8.29, category: 'currency' },
      { id: 'mlbb-706', label: '706 Diamonds', bonus: '625 + 81', priceUsd: 11.2, category: 'currency' },
      { id: 'mlbb-1050', label: '1,050 Diamonds', bonus: '937 + 113', priceUsd: 16.5, category: 'currency' },
      { id: 'mlbb-2195', label: '2,195 Diamonds', bonus: '1,860 + 335', priceUsd: 32.9, category: 'currency' },
    ],
  },
  {
    id: 'freefire',
    name: 'Free Fire',
    publisher: 'Garena',
    currencyName: 'Diamonds',
    currencyIcon: FREEFIRE_DIAMOND_ICON,
    image: '/assets/aistudio/35bb5af231507e04fa472687d360b560_fe16f04a.jpg',
    requiresZone: false,
    idLabelKm: 'Player UID',
    idLabelEn: 'Player UID',
    idPlaceholder: '1928374650',
    idHintKm: 'ចូល Profile ក្នុងហ្គេម ហើយចម្លងលេខ UID របស់អ្នក',
    idHintEn: 'Open your in-game profile and copy your numeric Player UID.',
    packages: [
      {
        id: 'ff-weekly',
        label: 'Weekly Membership',
        priceUsd: 1.79,
        category: 'pass',
        note: '450 Diamonds',
        icon: FREEFIRE_WEEKLY_ICON,
        iconLightBg: true,
      },
      {
        id: 'ff-monthly',
        label: 'Monthly Membership',
        priceUsd: 8.49,
        category: 'pass',
        note: '2,600 Diamonds',
        icon: FREEFIRE_MONTHLY_ICON,
      },
      { id: 'ff-100', label: '100 Diamonds', bonus: '100 + 10', priceUsd: 0.99, category: 'currency' },
      { id: 'ff-310', label: '310 Diamonds', bonus: '310 + 31', priceUsd: 2.89, category: 'currency' },
      { id: 'ff-520', label: '520 Diamonds', bonus: '520 + 52', priceUsd: 4.79, category: 'currency' },
      { id: 'ff-1060', label: '1,060 Diamonds', bonus: '1,060 + 106', priceUsd: 9.59, category: 'currency' },
      { id: 'ff-2180', label: '2,180 Diamonds', bonus: '2,180 + 218', priceUsd: 18.9, category: 'currency' },
      { id: 'ff-5600', label: '5,600 Diamonds', bonus: '5,600 + 560', priceUsd: 46.5, category: 'currency' },
    ],
  },
  {
    id: 'pubg',
    name: 'PUBG Mobile',
    publisher: 'Krafton / Level Infinite',
    currencyName: 'UC',
    currencyIcon: PUBG_UC_ICON,
    image: '/assets/aistudio/36801c4624e4c5e136624bc45c120cc3_22ea8cc7.jpg',
    requiresZone: false,
    idLabelKm: 'Character ID',
    idLabelEn: 'Character ID',
    idPlaceholder: '5142839012',
    idHintKm: 'បើក Profile ផ្នែកខាងលើឆ្វេង ដើម្បីមើល Character ID',
    idHintEn: 'Open your top-left profile page to locate your Character ID.',
    packages: [
      { id: 'pubg-60', label: '60 UC', priceUsd: 0.99, category: 'currency' },
      { id: 'pubg-325', label: '325 UC', bonus: '300 + 25', priceUsd: 4.89, category: 'currency' },
      { id: 'pubg-660', label: '660 UC', bonus: '600 + 60', priceUsd: 9.69, category: 'currency' },
      { id: 'pubg-1800', label: '1,800 UC', bonus: '1,500 + 300', priceUsd: 23.9, category: 'currency' },
      { id: 'pubg-3850', label: '3,850 UC', bonus: '3,000 + 850', priceUsd: 47.5, category: 'currency' },
      { id: 'pubg-8100', label: '8,100 UC', bonus: '6,000 + 2,100', priceUsd: 93.9, category: 'currency' },
    ],
  },
  {
    id: 'hok',
    name: 'Honor of Kings',
    publisher: 'TiMi Studio / Level Infinite',
    currencyName: 'Tokens',
    currencyIcon: HOK_TOKEN_ICON,
    image: '/assets/aistudio/7a8c435c5071336f0bb4f22dea2adced_b31be5be.jpg',
    requiresZone: false,
    idLabelKm: 'Player UID',
    idLabelEn: 'Player UID',
    idPlaceholder: '4029183746501',
    idHintKm: 'ចុច Avatar -> Settings ដើម្បីចម្លង Player UID របស់អ្នក',
    idHintEn: 'Open your Avatar profile or Settings to copy your Player UID.',
    packages: [
      { id: 'hok-wc', label: 'Weekly Card', priceUsd: 0.99, category: 'pass', note: 'Daily Token rewards' },
      { id: 'hok-wc-plus', label: 'Weekly Card Plus', priceUsd: 2.89, category: 'pass', note: 'Bonus voucher & tokens' },
      { id: 'hok-80', label: '80 Tokens', priceUsd: 0.99, category: 'currency' },
      { id: 'hok-240', label: '240 Tokens', priceUsd: 2.89, category: 'currency' },
      { id: 'hok-400', label: '400 Tokens', priceUsd: 4.79, category: 'currency' },
      { id: 'hok-800', label: '800 Tokens', bonus: '800 + 30', priceUsd: 9.59, category: 'currency' },
      { id: 'hok-1200', label: '1,200 Tokens', bonus: '1,200 + 45', priceUsd: 14.3, category: 'currency' },
      { id: 'hok-2400', label: '2,400 Tokens', bonus: '2,400 + 108', priceUsd: 28.5, category: 'currency' },
    ],
  },
];

export const PAYMENT_METHODS: PaymentMethod[] = [
  {
    id: 'aba',
    name: 'ABA KHQR',
    subtitleKm: 'ស្កេន KHQR ទូទាត់ភ្លាមៗ និងបញ្ជាក់ស្វ័យប្រវត្តិ',
    subtitleEn: 'Scan KHQR for instant automatic verification',
  },
  {
    id: 'acleda',
    name: 'ACLEDA / Bakong',
    subtitleKm: 'ផ្ទេរប្រាក់ភ្លាមៗគ្មានកម្រៃសេវា',
    subtitleEn: 'Instant Bakong transfer with zero fee',
  },
  {
    id: 'wing',
    name: 'Wing Bank',
    subtitleKm: 'បង់តាម Wing App ឬភ្នាក់ងារ Wing',
    subtitleEn: 'Pay via Wing App or local agent',
  },
  {
    id: 'telegram',
    name: 'Direct Telegram',
    subtitleKm: 'ជជែកផ្ទាល់ជាមួយភ្នាក់ងារលក់លើ Telegram',
    subtitleEn: 'Order and pay directly on Telegram',
  },
];

export function formatKhr(usd: number, rate = 4100): string {
  const khr = Math.round((usd * rate) / 100) * 100;
  return `${khr.toLocaleString('en-US')} ៛`;
}

export function buildTelegramDirectUrl(handle = TELEGRAM_HANDLE): string {
  const clean = handle.trim().replace(/^@+/, '');
  if (!clean || !/^[a-zA-Z0-9_]{3,40}$/.test(clean)) return TELEGRAM_URL;
  return `https://t.me/${clean}`;
}

export function buildTelegramOrderLink(order: {
  orderId: string;
  gameName: string;
  userId: string;
  zoneId?: string;
  packageLabel: string;
  priceUsd: number;
  paymentMethod: string;
  telegramHandle?: string;
}): string {
  const baseUrl = buildTelegramDirectUrl(order.telegramHandle);
  const idLine = order.zoneId ? `${order.userId} (${order.zoneId})` : order.userId;
  const text = [
    `New Top-Up Order — ${order.orderId}`,
    `Game: ${order.gameName}`,
    `Account ID: ${idLine}`,
    `Package: ${order.packageLabel}`,
    `Total: $${order.priceUsd.toFixed(2)} (${formatKhr(order.priceUsd)})`,
    `Payment: ${order.paymentMethod}`,
  ].join('\n');
  return `${baseUrl}?text=${encodeURIComponent(text)}`;
}
