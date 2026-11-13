import { loadSettings, panelCount } from "./settings";

/** What each score panel is showing, remembered per tab so leaving the score
 *  screen — or opening the scoreboard — does not lose the games in play. */

export type Slot = {
  classId: number | null;
  court: number | null;
  gameId: number | null;
  gameGUID: string | null;
};

export const EMPTY_SLOT: Slot = {
  classId: null,
  court: null,
  gameId: null,
  gameGUID: null,
};

const KEY = "ringer.slots.v1";

/** One slot per panel the score screen can show, so every panel remembers its
 *  own game however many are being scored. */
const SLOT_COUNT = 4;

const emptySlots = () =>
  Array.from({ length: SLOT_COUNT }, () => ({ ...EMPTY_SLOT }));

export function readSlots(): Slot[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return emptySlots();
    const parsed = JSON.parse(raw) as Partial<Slot>[];
    return Array.from({ length: SLOT_COUNT }, (_, index) => ({
      ...EMPTY_SLOT,
      ...(parsed?.[index] ?? {}),
    }));
  } catch {
    return emptySlots();
  }
}

export function saveSlot(index: number, slot: Slot): void {
  try {
    const all = readSlots();
    all[index] = slot;
    sessionStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Remembering the last game is a convenience, not a requirement.
  }
}

/** The games currently loaded in the panels being scored, in panel order. */
export function loadedGames(): { gameId: number; gameGUID: string }[] {
  return readSlots()
    .slice(0, panelCount(loadSettings()))
    .filter((slot): slot is Slot & { gameId: number; gameGUID: string } =>
      Boolean(slot.gameId && slot.gameGUID),
    )
    .map((slot) => ({ gameId: slot.gameId, gameGUID: slot.gameGUID }));
}
