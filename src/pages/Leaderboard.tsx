import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { leaderBoard } from "../lib/eshoe";
import { parseLeaderBoard, type LeaderClass } from "../lib/leaderboard";
import { isConfigured, loadSettings } from "../lib/settings";

/** Long on purpose: every read is a call through the eShoe proxy. */
const REFRESH_MS = 45_000;

const message = (failure: unknown) =>
  failure instanceof Error ? failure.message : String(failure);

/** Event standings, one section per class, as eShoe's own page prints them. */
export default function Leaderboard() {
  const settings = loadSettings();
  const configured = isConfigured(settings);

  const [classes, setClasses] = useState<LeaderClass[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!configured) return;
    let stopped = false;
    let running = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();

    const schedule = () => {
      if (stopped || document.visibilityState !== "visible") return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(tick, REFRESH_MS);
    };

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
        if (!stopped) {
          setLoading(false);
          schedule();
        }
      }
    };

    // A hidden tab or a sleeping phone does not re-read: every read is a proxy
    // call. The page reads again as soon as it is back in front.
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
