import { loadSettings, saveSettings, type RingerSettings } from "./settings";

/**
 * Handing a tournament to another device.
 *
 * The setup screen's two values travel in a link, so a phone can be set up by
 * pointing its camera at a code instead of typing a tournament number and a
 * token onto a phone keyboard. The token is a credential, so the link is
 * applied once and then stripped out of the address bar rather than left in the
 * browser's history.
 */

export type Shared = { eventId: string; token: string; lockHash: string };

/** The link a code carries: this app, with the tournament and token on it. */
export function shareLink(
  settings: RingerSettings,
  origin: string = window.location.origin,
): string {
  const url = new URL("/", origin);
  url.searchParams.set("event", settings.eventId.trim());
  const token = settings.token.trim();
  if (token) url.searchParams.set("token", token);
  // The PIN's hash, not the PIN: a device that joins from this code locks its
  // Setup screen, and only whoever knows the PIN can open it again.
  if (settings.lockHash) url.searchParams.set("lock", settings.lockHash);
  return url.toString();
}

/**
 * What a code carries: the share link, or the bare `number:token` somebody
 * typed out by hand.
 */
export function readShared(text: string): Shared | null {
  const value = text.trim();
  if (!value) return null;

  try {
    const url = new URL(value, window.location.origin);
    const eventId = (url.searchParams.get("event") ?? "").trim();
    if (/^\d+$/.test(eventId)) {
      return {
        eventId,
        token: (url.searchParams.get("token") ?? "").trim(),
        lockHash: (url.searchParams.get("lock") ?? "").trim(),
      };
    }
  } catch {
    // Not a URL — the bare form is tried below.
  }

  const bare = /^(\d{4,})\s*[:|/]\s*(\S+)$/.exec(value);
  if (bare) return { eventId: bare[1], token: bare[2], lockHash: "" };
  return null;
}

/** Set this device up from a scanned or typed value. */
export function applyShared(shared: Shared): void {
  const settings = loadSettings();
  saveSettings({
    ...settings,
    eventId: shared.eventId,
    token: shared.token || settings.token,
    lockHash: shared.lockHash || settings.lockHash,
    // A code that carries a PIN locks this device's Setup; one without leaves
    // the device as it was.
    locked: shared.lockHash ? true : settings.locked,
  });
}

/**
 * A share link that was opened directly — a scan with the phone's own camera
 * app, or a link in a message — is applied on load and removed from the address
 * bar. True when one was found.
 */
export function applyLinkFromAddress(): boolean {
  if (typeof window === "undefined") return false;
  if (!window.location.search) return false;

  const shared = readShared(window.location.href);
  if (!shared) return false;

  applyShared(shared);

  const url = new URL(window.location.href);
  url.searchParams.delete("event");
  url.searchParams.delete("token");
  url.searchParams.delete("lock");
  window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  return true;
}
