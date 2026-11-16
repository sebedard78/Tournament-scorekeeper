/**
 * The setup screen's values, kept where the Windows client kept its registry
 * key: on this device. The token only ever travels to eShoe inside
 * `TestConnection`, and it never leaves the browser anywhere else.
 */

export type RingerSettings = {
  /** Tournament number as typed into setup — eShoe's event id. */
  eventId: string;
  /** The event's API token. */
  token: string;
  /** Shown on the score board, like the Windows "Scorekeeper" dropdown. */
  scorekeeper: string;
  /** 1 facing towards laptop … 4 back-to-back II. */
  mode: string;
  /** Windows calls this "Score Panel Size" (20–80). */
  panelSize: string;
  /** Windows calls this "Panel Font Size". */
  fontSize: string;
  /** How many games are scored at once: "1" to "4". */
  panels: string;
  /** A sponsor's logo as a data URL, drawn on the leaderboard. */
  sponsorLogo: string;
  /** Hash of the setup PIN that guards this tournament. */
  lockHash: string;
  /** Set on a device that joined from a code carrying a PIN: Setup needs it. */
  locked: boolean;
  /** A game ends when a player reaches this many points — blank to ignore it. */
  endPoints: string;
  /** …or when this many shoes a side have been pitched — blank to ignore it. */
  endShoes: string;
};

const KEY = "ringer.setup.v1";

export const DEFAULT_SETTINGS: RingerSettings = {
  eventId: "",
  token: "",
  scorekeeper: "",
  mode: "2",
  panelSize: "60",
  fontSize: "30",
  panels: "2",
  sponsorLogo: "",
  lockHash: "",
  locked: false,
  endPoints: "",
  endShoes: "",
};

/** The choice offered on setup: one game at a time, up to four at once. */
export const PANEL_CHOICES = [
  { id: "1", label: "One game" },
  { id: "2", label: "Two games" },
  { id: "3", label: "Three games" },
  { id: "4", label: "Four games" },
];

/** How many score panels the score screen shows. Four is the most it draws. */
export function panelCount(settings: RingerSettings): 1 | 2 | 3 | 4 {
  const asked = Math.trunc(Number(settings.panels));
  if (!Number.isFinite(asked)) return 2;
  return Math.min(Math.max(asked, 1), 4) as 1 | 2 | 3 | 4;
}

export const SCOREBOARD_MODES = [
  { id: "1", label: "1 — Scoreboard facing towards laptop" },
  { id: "2", label: "2 — Scoreboard facing away" },
  { id: "3", label: "3 — Back-to-back" },
  { id: "4", label: "4 — Back-to-back II" },
];

export function loadSettings(): RingerSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const stored = JSON.parse(raw) as Partial<RingerSettings>;
    return { ...DEFAULT_SETTINGS, ...stored };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: RingerSettings): void {
  localStorage.setItem(KEY, JSON.stringify(settings));
}

export function clearSettings(): void {
  localStorage.removeItem(KEY);
}

/** When a game is over, in the terms the scorekeeper set in Setup. */
export type EndRule = { points: number | null; shoes: number | null };

/**
 * The game's end rule, read from Setup.
 *
 * eShoe publishes its own limit on the class, but only as a code
 * (`gameEndFormat` 2 is points, 1 is shoes), and a director often runs a
 * shorter game than the class says — 35 points or 50 shoes, whichever comes
 * first — so this is its own setting rather than a copy of eShoe's.
 */
export function endRule(settings: RingerSettings): EndRule {
  const read = (value: string) => {
    const number = Math.trunc(Number(value));
    return Number.isFinite(number) && number > 0 ? number : null;
  };
  return { points: read(settings.endPoints), shoes: read(settings.endShoes) };
}

/** A tournament number is required before any screen can talk to eShoe. */
export function isConfigured(settings: RingerSettings): boolean {
  return /^\d+$/.test(settings.eventId.trim());
}
