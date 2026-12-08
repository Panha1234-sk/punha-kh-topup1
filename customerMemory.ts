import type { GameId } from '../data/catalog';

const SAVED_IDS_STORAGE_KEY = 'punha_saved_player_ids_v1';

export interface SavedPlayerProfile {
  gameId: GameId;
  userId: string;
  zoneId?: string;
  label?: string;
  lastUsedAt: string;
}

export function loadSavedPlayerProfiles(): SavedPlayerProfile[] {
  try {
    const raw = window.localStorage.getItem(SAVED_IDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedPlayerProfile =>
        Boolean(item) &&
        typeof item.gameId === 'string' &&
        typeof item.userId === 'string' &&
        /^\d{5,20}$/.test(item.userId)
    );
  } catch {
    return [];
  }
}

export function getSavedProfilesForGame(gameId: GameId): SavedPlayerProfile[] {
  return loadSavedPlayerProfiles().filter((p) => p.gameId === gameId);
}

export function saveCustomerPlayerProfile(input: {
  gameId: GameId;
  userId: string;
  zoneId?: string;
  label?: string;
}): SavedPlayerProfile[] {
  const cleanUserId = input.userId.trim();
  const cleanZoneId = input.zoneId?.trim() || undefined;
  if (!/^\d{5,20}$/.test(cleanUserId)) return loadSavedPlayerProfiles();

  const existing = loadSavedPlayerProfiles();
  const filtered = existing.filter(
    (p) =>
      !(
        p.gameId === input.gameId &&
        p.userId === cleanUserId &&
        (p.zoneId || undefined) === cleanZoneId
      )
  );

  const nextEntry: SavedPlayerProfile = {
    gameId: input.gameId,
    userId: cleanUserId,
    zoneId: cleanZoneId,
    label: input.label?.trim().slice(0, 24) || undefined,
    lastUsedAt: new Date().toISOString(),
  };

  const updated = [nextEntry, ...filtered].slice(0, 15);
  try {
    window.localStorage.setItem(SAVED_IDS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
  return updated;
}

export function removeCustomerPlayerProfile(
  gameId: GameId,
  userId: string,
  zoneId?: string
): SavedPlayerProfile[] {
  const updated = loadSavedPlayerProfiles().filter(
    (p) =>
      !(
        p.gameId === gameId &&
        p.userId === userId &&
        (p.zoneId || undefined) === (zoneId || undefined)
      )
  );
  try {
    window.localStorage.setItem(SAVED_IDS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
  return updated;
}
