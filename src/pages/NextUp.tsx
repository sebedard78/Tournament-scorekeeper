import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { NextUpBoard } from "../components/NextUp";
import {
  courtSeats,
  loadDraw,
  seekSeats,
  type CourtSeat,
} from "../lib/games";
import { isConfigured, loadSettings } from "../lib/settings";

/** How often the board re-reads, while it is in front. Long: each read is a proxy call. */
const POLL_MS = 45_000;

/** The draw itself changes only when the director changes it. */
const DRAW_MS = 300_000;

const message = (failure: unknown) =>
  failure instanceof Error ? failure.message : String(failure);

/**
 * Next Up in its own window, for a screen the players can read.
 *
 * Only the game standing in front of each court is read again on a pass, so a
 * board left open all day costs a handful of requests a minute rather than one
 * per game in the draw.
 */
export default function NextUp() {
  const settings = useMemo(() => loadSettings(), []);
  const configured = isConfigured(settings);
  const eventId = settings.eventId.trim();

  const [seats, setSeats] = useState<CourtSeat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!configured) return undefined;
    const controller = new AbortController();
    let stopped = false;
    let running = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let deck: CourtSeat[] | null = null;
    let drawAt = 0;

    const schedule = () => {
      if (stopped || document.visibilityState !== "visible") return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void tick(), POLL_MS);
    };

    const tick = async () => {
      if (stopped || running) return;
      running = true;
      try {
        if (!deck || Date.now() - drawAt > DRAW_MS) {
          const draw = await loadDraw(eventId, controller.signal);
          deck = courtSeats(draw.entries);
          drawAt = Date.now();
        }

        const next = await seekSeats(deck, controller.signal);
        if (stopped || controller.signal.aborted) return;

        deck = next;
        setSeats(next);
        setLoading(false);
        setError(null);
      } catch (failure) {
        if (stopped || controller.signal.aborted) return;
        setLoading(false);
        setError(message(failure));
      } finally {
        running = false;
        schedule();
      }
    };

    // A hidden tab or a sleeping screen does not poll: every read is a proxy
    // call. The board reads again as soon as it is back in front.
    const onVisible = () => {
      if (stopped) return;
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
      if (document.visibilityState === "visible") void tick();
    };
    document.addEventListener("visibilitychange", onVisible);

    if (document.visibilityState === "visible") void tick();

    return () => {
      stopped = true;
      controller.abort();
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [configured, eventId]);

  // The board gets a screen of its own, out of the scorekeeper's way.
  const popOut = () => {
    window.open("/games/next", "ringer-next", "popup=yes,width=1280,height=900");
  };

  if (!configured) {
    return (
      <div className="display-empty">
        <p>No tournament is set up yet.</p>
        <Link className="button" to="/">
          Open System Setup
        </Link>
      </div>
    );
  }

  return (
    <NextUpBoard
      seats={seats}
      loading={loading}
      error={error}
      link
      onPopOut={window.opener ? undefined : popOut}
    />
  );
}
