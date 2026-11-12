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
  /** How many games are scored at once: "1" or "2". */
  panels: string;
};

const KEY = "ringer.setup.v1";

export const DEFAULT_SETTINGS: RingerSettings = {
  eventId: "",
  token: "",
  scorekeeper: "",
  mode: "2",
  panelSize: "40",
  fontSize: "30",
  panels: "2",
};

/** The choice offered on setup: score one game at a time, or two at once. */
export const PANEL_CHOICES = [
  { id: "1", label: "One game" },
  { id: "2", label: "Two games" },
];

/** How many score panels the score screen shows. */
export function panelCount(settings: RingerSettings): 1 | 2 {
  return settings.panels === "1" ? 1 : 2;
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

/** A tournament number is required before any screen can talk to eShoe. */
export function isConfigured(settings: RingerSettings): boolean {
  return /^\d+$/.test(settings.eventId.trim());
}
