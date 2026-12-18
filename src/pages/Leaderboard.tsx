import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Link } from "react-router-dom";
import { leaderBoard } from "../lib/eshoe";
import {
  abbreviatePlayer,
  parseLeaderBoard,
  type LeaderClass,
} from "../lib/leaderboard";
import { connectRealtime, type RealtimeStatus } from "../lib/realtime";
import { isConfigured, loadSettings } from "../lib/settings";

/** Wait a moment after approve so eShoe's standings have caught up. */
const PING_DELAY_MS = 2_000;
/** Never put more than this many classes side by side. */
const MAX_COLS = 3;
/** The marquee speed, in pixels per second. */
const SCROLL_SPEED = 40;
/** The border of one class block, left and right, in pixels. */
const BLOCK_BORDER = 2;

const message = (failure: unknown) =>
  failure instanceof Error ? failure.message : String(failure);

const roomFor = (eventId: string) => `ringer:event:${eventId}`;

/** Teams have no home state, so a doubles class gets no state column. */
const hasCharter = (entry: LeaderClass) =>
  entry.rows.some((row) => row.charter !== "");

function ClassTable({ entry, short }: { entry: LeaderClass; short: boolean }) {
  const charter = hasCharter(entry);

  return (
    <table className="leaderboard-table">
      <thead>
        <tr>
          <th>#</th>
          <th>Player / Team</th>
          {charter ? <th>St</th> : null}
          <th>Won</th>
          <th>Lost</th>
          <th>Rgr%</th>
        </tr>
      </thead>
      <tbody>
        {entry.rows.map((row) => (
          <tr key={`${entry.code}-${row.place}-${row.player}`}>
            <td className="num">{row.place}.</td>
            <td>{short ? abbreviatePlayer(row.player) : row.player}</td>
            {charter ? <td>{row.charter}</td> : null}
            <td className="num">{row.won.toFixed(1)}</td>
            <td className="num">{row.lost.toFixed(1)}</td>
            <td className="num">{row.ringerPct.toFixed(2)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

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

  // Chosen from the measured tables: how many classes fit across, and whether
  // long names need the short form ("J. Rossi").
  const [layout, setLayout] = useState({ cols: 1, short: false });
  // Set when the classes are taller than the screen: the board scrolls on its
  // own, like the Windows scorekeeper's marquee, so a TV needs no one to
  // scroll it.
  const [marquee, setMarquee] = useState<{
    shift: number;
    seconds: number;
  } | null>(null);

  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);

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

  // Pick the column count and the name form. The hidden copies of the tables
  // give every class's width on one line, so a class only takes a place in the
  // row when its widest name still fits without wrapping.
  useLayoutEffect(() => {
    if (!configured || classes.length === 0) return;
    const viewport = viewportRef.current;
    const measure = measureRef.current;
    if (!viewport || !measure) return;

    const widthsIn = (name: "full" | "short") => {
      const set = measure.querySelector<HTMLElement>(`[data-names="${name}"]`);
      if (!set) return [];
      return Array.from(set.querySelectorAll("table")).map(
        (table) => table.getBoundingClientRect().width + BLOCK_BORDER,
      );
    };
    const fullWidths = widthsIn("full");
    const shortWidths = widthsIn("short");
    const widest = (widths: number[]) =>
      widths.reduce((most, width) => Math.max(most, width), 0);

    const choose = () => {
      const width = viewport.clientWidth;
      const page = pageRef.current;
      const gap = page
        ? parseFloat(getComputedStyle(page).columnGap) || 0
        : 0;
      const fits = (need: number, cols: number) =>
        cols * need + (cols - 1) * gap <= width + 0.5;

      // Short names are the fallback for a single column that is still too
      // narrow for the full names.
      let short = false;
      let need = widest(fullWidths);
      if (!fits(need, 1) && shortWidths.length > 0) {
        short = true;
        need = widest(shortWidths);
      }

      // The fewest rows wins. On a tie (4 classes: 2 x 2 or 3 + 1) the
      // smaller count keeps the grid even.
      let cols = 1;
      let rows = Number.POSITIVE_INFINITY;
      for (let count = 1; count <= MAX_COLS; count += 1) {
        if (!fits(need, count)) continue;
        const lines = Math.ceil(classes.length / count);
        if (lines < rows) {
          rows = lines;
          cols = count;
        }
      }

      setLayout((current) =>
        current.cols === cols && current.short === short
          ? current
          : { cols, short },
      );
    };

    choose();
    const observer = new ResizeObserver(choose);
    observer.observe(viewport);
    window.addEventListener("resize", choose);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", choose);
    };
  }, [configured, classes]);

  // Scroll on its own only when the classes are taller than the viewport.
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const page = pageRef.current;
    if (!viewport || !page) return;

    const measure = () => {
      const overflow = page.offsetHeight > viewport.clientHeight + 2;
      if (!overflow) {
        setMarquee((current) => (current === null ? current : null));
        return;
      }
      const track = trackRef.current;
      const gap = track ? parseFloat(getComputedStyle(track).rowGap) || 0 : 0;
      const shift = page.offsetHeight + gap;
      const seconds = Math.max(8, shift / SCROLL_SPEED);
      setMarquee((current) =>
        current &&
        Math.abs(current.shift - shift) < 0.5 &&
        Math.abs(current.seconds - seconds) < 0.1
          ? current
          : { shift, seconds },
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(page);
    return () => observer.disconnect();
  }, [configured, classes, layout]);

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

  const pageStyle = { "--leaderboard-cols": layout.cols } as CSSProperties;
  const trackStyle = marquee
    ? ({
        "--leaderboard-shift": `${marquee.shift}px`,
        "--leaderboard-duration": `${marquee.seconds}s`,
      } as CSSProperties)
    : undefined;

  const pageContent = (
    <>
      {classes.map((entry) => (
        <section key={entry.code} className="class-block">
          <h3>
            {entry.code} — {entry.description}
          </h3>
          <ClassTable entry={entry} short={layout.short} />
        </section>
      ))}

      {!loading && !error && classes.length === 0 ? (
        <p className="placeholder">No standings have been posted for this event yet.</p>
      ) : null}
    </>
  );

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

      <div className="leaderboard-viewport" ref={viewportRef}>
        <div
          className={marquee ? "leaderboard-track is-scrolling" : "leaderboard-track"}
          ref={trackRef}
          style={trackStyle}
        >
          <div className="leaderboard-page" ref={pageRef} style={pageStyle}>
            {pageContent}
          </div>
          {marquee ? (
            <div
              className="leaderboard-page leaderboard-copy"
              style={pageStyle}
              aria-hidden="true"
            >
              {pageContent}
            </div>
          ) : null}
        </div>
      </div>

      {/* Hidden copies measured to pick the column count and the name form. */}
      {classes.length > 0 ? (
        <div className="leaderboard-measure" ref={measureRef} aria-hidden="true">
          <div data-names="full">
            {classes.map((entry) => (
              <ClassTable key={`full-${entry.code}`} entry={entry} short={false} />
            ))}
          </div>
          <div data-names="short">
            {classes.map((entry) => (
              <ClassTable key={`short-${entry.code}`} entry={entry} short={true} />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
