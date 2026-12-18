import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { leaderBoard } from "../lib/eshoe";
import { parseLeaderBoard, type LeaderClass } from "../lib/leaderboard";
import { connectRealtime, type RealtimeStatus } from "../lib/realtime";
import { isConfigured, loadSettings } from "../lib/settings";

/** Wait a moment after approve so eShoe's standings have caught up. */
const PING_DELAY_MS = 2_000;

const message = (failure: unknown) =>
  failure instanceof Error ? failure.message : String(failure);

const roomFor = (eventId: string) => `ringer:event:${eventId}`;

/** Event standings, one section per class, as eShoe's own page prints them. */
export default function Leaderboard() {
  const settings = loadSettings();
  const configured = isConfigured(settings);

  const [classes, setClasses] = useState<LeaderClass[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [loading, setLoading] = useState(false);
  const [live, setLive] = useState<RealtimeStatus>("connecting");
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!configured) return;
    let stopped = false;
    let running = false;
    const controller = new AbortController();

    const tick = async () => {
      if (stopped || running) return;
      running = true;
      setLoading(true);
      try {
        const html = await leaderBoard(settings.eventId.trim(), controller.signal);
        if (stopped) return;
        setClasses(parseLeaderBoard(html));
        setError(null);
        setUpdatedAt(new Date());
      } catch (failure) {
        if (!stopped) setError(message(failure));
      } finally {
        running = false;
        if (!stopped) setLoading(false);
      }
    };

    // A hidden tab or a sleeping phone does not re-read: every read is a proxy
    // call. The page reads again as soon as it is back in front.
    const onVisible = () => {
      if (stopped) return;
      if (document.visibilityState === "visible") void tick();
    };
    document.addEventListener("visibilitychange", onVisible);

    if (document.visibilityState === "visible") void tick();
    return () => {
      stopped = true;
      controller.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
    // `round` changes after a live ping: the effect restarts and reads again.
  }, [configured, settings.eventId, round]);

  // The live ping. A scoring device sends "refresh" after a game is approved;
  // the leaderboard reads eShoe again about two seconds later. If the browser
  // is not signed in with Freebuff, the ticket route refuses it and the
  // standings stay as they were when the page last opened.
  useEffect(() => {
    if (!configured) return;
    const eventId = settings.eventId.trim();
    if (!/^\d+$/.test(eventId)) return;

    let pingTimer: ReturnType<typeof setTimeout> | undefined;
    const connection = connectRealtime({
      room: roomFor(eventId),
      onStatus: setLive,
      onMessage(message) {
        if (message.type !== "broadcast" || message.event !== "refresh") return;
        if (pingTimer) clearTimeout(pingTimer);
        pingTimer = setTimeout(() => {
          pingTimer = undefined;
          if (document.visibilityState === "visible") {
            setRound((current) => current + 1);
          }
        }, PING_DELAY_MS);
      },
    });

    return () => {
      if (pingTimer) clearTimeout(pingTimer);
      connection.close();
    };
  }, [configured, settings.eventId]);

  if (!configured) {
    return (
      <div className="notice">
        <p>No tournament is set up yet.</p>
        <Link className="button button-primary" to="/">
          Open System Setup
        </Link>
      </div>
    );
  }

  return (
    <div className="leaderboard">
      <div className="leaderboard-head">
        <h2>Event {settings.eventId.trim()} — Leaderboard</h2>
        <span className="leaderboard-meta">
          {loading && !updatedAt ? "Loading…" : null}
          {updatedAt ? `Updated ${updatedAt.toLocaleTimeString()}` : null}
          {live === "connected" ? <span className="leaderboard-live"> · Live</span> : null}
          {live === "unauthorized" ? (
            <>
              {" · "}
              <a href="/auth/freebuff/signin?returnTo=%2Fleaderboard">
                Sign in with Freebuff for live refresh
              </a>
            </>
          ) : null}
        </span>
      </div>

      {/* The sponsor's spot: set up on the setup screen, drawn under the heading
          so it reads as part of the event rather than as an advert. */}
      {settings.sponsorLogo ? (
        <div className="leaderboard-sponsor">
          <span className="sponsor-caption">Sponsored by</span>
          <img
            className="sponsor-logo"
            src={settings.sponsorLogo}
            alt="Sponsor of this event"
          />
        </div>
      ) : null}

      {error ? <p className="reply reply-bad">{error}</p> : null}

      {classes.map((entry) => {
        // Teams have no home state, so a doubles class gets no state column.
        const hasCharter = entry.rows.some((row) => row.charter !== "");

        return (
          <section key={entry.code} className="class-block">
            <h3>
              {entry.code} — {entry.description}
            </h3>
            <table className="leaderboard-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Player / Team</th>
                  {hasCharter ? <th>St</th> : null}
                  <th>Won</th>
                  <th>Lost</th>
                  <th>Rgr%</th>
                </tr>
              </thead>
              <tbody>
                {entry.rows.map((row) => (
                  <tr key={`${entry.code}-${row.place}-${row.player}`}>
                    <td className="num">{row.place}.</td>
                    <td>{row.player}</td>
                    {hasCharter ? <td>{row.charter}</td> : null}
                    <td className="num">{row.won.toFixed(1)}</td>
                    <td className="num">{row.lost.toFixed(1)}</td>
                    <td className="num">{row.ringerPct.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}

      {!loading && !error && classes.length === 0 ? (
        <p className="placeholder">No standings have been posted for this event yet.</p>
      ) : null}
    </div>
  );
}
