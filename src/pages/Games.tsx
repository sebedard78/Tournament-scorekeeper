import { Fragment, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { EventClass, GamePair } from "../lib/eshoe";
import { activeGame, courtSeats, loadDraw, loadPairs, type GameEntry } from "../lib/games";
import { NextUpBoard } from "../components/NextUp";
import { PIN_PATTERN, pinMatches } from "../lib/lock";
import { BOARD_DISPLAY_ENABLED, isConfigured, loadSettings } from "../lib/settings";

const message = (failure: unknown) =>
  failure instanceof Error ? failure.message : String(failure);

const digits = (value: string) => value.replace(/[^0-9]/g, "");

const average = (value: number | undefined) =>
  typeof value === "number" && Number.isFinite(value) ? `${value.toFixed(2)}%` : "—";

type View = "active" | "next" | "classes" | "all";

const VIEWS: { id: View; label: string }[] = [
  { id: "active", label: "Active games" },
  { id: "next", label: "Next up" },
  { id: "classes", label: "Classes" },
  { id: "all", label: "All games" },
];

/**
 * Every game in the event.
 *
 * The list is read from the draw — class, court, game — and each game is then
 * read for its players and totals. Games are shown as eShoe's own entry sheet
 * shows them, a row per player. Tapping a row asks whether to open that game
 * for editing in eShoe, which is where scores, ringers and forfeits are typed.
 *
 * The screen is behind the setup PIN, because it opens eShoe's admin screens.
 */
export default function Games() {
  const settings = useMemo(() => loadSettings(), []);
  const configured = isConfigured(settings);

  // Unlocking lasts as long as this visit: leaving the screen asks again.
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [pinProblem, setPinProblem] = useState<string | null>(null);

  const [view, setView] = useState<View>("active");
  const [classes, setClasses] = useState<EventClass[]>([]);
  const [entries, setEntries] = useState<GameEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState<GameEntry | null>(null);
  // The class shown in the Classes view; the first one until one is picked.
  const [classPick, setClassPick] = useState<number | null>(null);

  const eventId = settings.eventId.trim();
  const locked = settings.lockHash !== "";

  const unlock = async () => {
    setUnlocking(true);
    setPinProblem(null);
    try {
      if (await pinMatches(pin, settings.lockHash)) {
        setUnlocked(true);
        setPin("");
      } else {
        setPinProblem("That PIN does not match.");
      }
    } finally {
      setUnlocking(false);
    }
  };

  useEffect(() => {
    if (!unlocked || !configured) return undefined;
    const controller = new AbortController();
    let cancelled = false;

    setLoading(true);
    setError(null);
    setEntries([]);
    setClasses([]);

    void (async () => {
      try {
        const draw = await loadDraw(eventId, controller.signal);
        if (cancelled) return;
        setClasses(draw.classes);
        setEntries(draw.entries);

        await loadPairs(
          draw.entries,
          (gameId, pair, problem) => {
            if (cancelled) return;
            setEntries((current) =>
              current.map((entry) =>
                entry.gameId === gameId ? { ...entry, pair, problem } : entry,
              ),
            );
          },
          controller.signal,
        );
      } catch (failure) {
        if (!cancelled && !controller.signal.aborted) setError(message(failure));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [unlocked, configured, eventId, round]);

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

  if (!locked) {
    return (
      <div className="dialog setup-locked">
        <div className="dialog-title">Games</div>
        <div className="dialog-body">
          <h1 className="locked-title">This screen needs a PIN</h1>
          <p className="locked-note">
            The games list opens eShoe's own game editor, so it unlocks only for
            whoever knows the setup PIN. Set a PIN on the Setup screen first — it
            is the same PIN the setup screen asks for.
          </p>
        </div>
        <div className="dialog-buttons">
          <Link className="button button-primary" to="/">
            Open System Setup
          </Link>
        </div>
      </div>
    );
  }

  if (!unlocked) {
    return (
      <div className="dialog setup-locked">
        <div className="dialog-title">Games</div>
        <div className="dialog-body">
          <h1 className="locked-title">Enter the setup PIN</h1>
          <p className="locked-note">
            Every game in the tournament is listed here, and tapping one opens
            the place to edit it in eShoe. The PIN is the one set on the Setup
            screen.
          </p>

          <label className="locked-field" htmlFor="gamesPin">
            <span>Setup PIN</span>
            <input
              id="gamesPin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              value={pin}
              onChange={(event) => {
                setPin(digits(event.target.value));
                setPinProblem(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") void unlock();
              }}
            />
          </label>

          {pinProblem ? <p className="reply reply-bad">{pinProblem}</p> : null}
        </div>

        <div className="dialog-buttons">
          <button
            type="button"
            className="button button-primary"
            onClick={() => void unlock()}
            disabled={unlocking || !PIN_PATTERN.test(pin)}
          >
            {unlocking ? "Checking…" : "Unlock"}
          </button>
          <Link className="button" to="/score">
            Score Entry
          </Link>
        </div>
      </div>
    );
  }

  const read = entries.filter((entry) => entry.pair !== null).length;
  const inPlay = entries.filter(activeGame).length;
  const finals = entries.filter((entry) => entry.pair?.approved).length;
  const active = entries.filter(activeGame);
  const shown =
    classes.find((entry) => entry.eventClassId === classPick) ?? classes[0] ?? null;
  const shownRows = shown
    ? entries.filter((game) => game.classId === shown.eventClassId)
    : [];
  // Who is on deck on every court: the first game of each that has not been
  // started. It is computed from what the list has already read, so it fills in
  // as the draw is walked.
  const seats = courtSeats(entries);

  // A board for the players to read gets its own window, out of this one's way.
  const popOut = () => {
    window.open("/games/next", "ringer-next", "popup=yes,width=1280,height=900");
  };

  const table = (rows: GameEntry[], zebra = true) => (
    <table className="games-table">
      <thead>
        <tr>
          <th>Class</th>
          <th>Game</th>
          <th>Court</th>
          <th>Seed</th>
          <th>Player</th>
          <th className="num">Entry%</th>
          <th className="num">Hcp</th>
          <th className="num">Shoes</th>
          <th className="num">Rgrs</th>
          <th className="num">Points</th>
          <th className="num">Final</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((entry, index) => {
          const pair = entry.pair;
          const alt = zebra && index % 2 === 1;

          const player = (side: 1 | 2) => (
            <tr
              key={`${entry.gameId}-${side}`}
              className={[
                alt ? "games-alt" : "",
                side === 1 ? "games-first-of-two" : "",
                pair?.approved ? "games-approved" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => setOpen(entry)}
            >
              <td>{entry.classCode}</td>
              <td>{entry.game}</td>
              <td>{entry.court}</td>
              <td className="num">
                {pair ? (side === 1 ? pair.p1Number : pair.p2Number) : "—"}
              </td>
              <td className="games-player">
                {pair
                  ? side === 1
                    ? pair.p1FullName
                    : pair.p2FullName
                  : entry.problem
                    ? "Could not read this game"
                    : "Reading…"}
              </td>
              <td className="num">
                {pair ? average(side === 1 ? pair.p1EntryAvg : pair.p2EntryAvg) : "—"}
              </td>
              <td className="num">
                {pair ? (side === 1 ? pair.p1Handicap : pair.p2Handicap) : "—"}
              </td>
              <td className="num">
                {pair ? (side === 1 ? pair.p1Shoes : pair.p2Shoes) : "—"}
              </td>
              <td className="num">
                {pair ? (side === 1 ? pair.p1Ringers : pair.p2Ringers) : "—"}
              </td>
              <td className="num games-points">
                {pair ? (side === 1 ? pair.p1Points : pair.p2Points) : "—"}
              </td>
              <td className="num">
                {side === 1 ? (
                  <span
                    className={
                      pair?.approved ? "games-final games-final-on" : "games-final"
                    }
                    title={pair?.approved ? "Approved" : "Not signed off"}
                  >
                    {pair?.approved ? "✓" : ""}
                  </span>
                ) : null}
              </td>
            </tr>
          );

          return (
            <Fragment key={entry.gameId}>
              {player(1)}
              {player(2)}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );

  return (
    <div className="games">
      <header className="games-head">
        <h1>Games</h1>
        <span className="games-meta">
          {entries.length === 0
            ? loading
              ? "Reading the draw…"
              : "No games drawn"
            : `${entries.length} game${entries.length === 1 ? "" : "s"} · ${inPlay} in play · ${finals} final`}
          {loading && entries.length > 0
            ? ` · reading ${read} of ${entries.length}`
            : null}
        </span>

        <div className="games-tabs" role="tablist">
          {VIEWS.map((choice) => (
            <button
              key={choice.id}
              type="button"
              role="tab"
              aria-selected={view === choice.id}
              className={
                view === choice.id ? "games-tab games-tab-active" : "games-tab"
              }
              onClick={() => setView(choice.id)}
            >
              {choice.label}
            </button>
          ))}
          <button
            type="button"
            className="button button-tiny"
            onClick={() => setRound((current) => current + 1)}
            disabled={loading}
          >
            {loading ? "Reading…" : "Refresh"}
          </button>
        </div>
      </header>

      {error ? (
        <p className="reply reply-bad games-reply">
          {error}
          <button
            type="button"
            className="button button-tiny"
            onClick={() => setRound((current) => current + 1)}
          >
            Retry
          </button>
        </p>
      ) : null}

      <div className={view === "next" ? "games-body games-body-board" : "games-body"}>
        {view === "next" ? (
          <NextUpBoard
            seats={seats}
            loading={loading}
            onPopOut={BOARD_DISPLAY_ENABLED ? popOut : undefined}
          />
        ) : view === "classes" ? (
          classes.length === 0 ? (
            <p className="games-empty">
              {loading ? "Reading the draw…" : "No classes in this tournament."}
            </p>
          ) : (
            <>
              <div className="games-tabs games-class-tabs" role="tablist" aria-label="Class">
                {classes.map((entry) => {
                  const chosen = entry.eventClassId === shown?.eventClassId;
                  const rows = entries.filter((game) => game.classId === entry.eventClassId);
                  const playing = rows.filter(activeGame).length;
                  return (
                    <button
                      key={entry.eventClassId}
                      type="button"
                      role="tab"
                      aria-selected={chosen}
                      className={chosen ? "games-tab games-tab-active" : "games-tab"}
                      title={`${entry.classCode} — ${entry.classDescription}: ${rows.length} game${rows.length === 1 ? "" : "s"}${playing > 0 ? `, ${playing} in play` : ""}`}
                      onClick={() => setClassPick(entry.eventClassId)}
                    >
                      {entry.classCode}
                    </button>
                  );
                })}
              </div>

              {shown ? (
                <section className="games-class">
                  <h2>
                    {shown.classCode} — {shown.classDescription}
                    <span className="games-class-meta">
                      {shownRows.length} game{shownRows.length === 1 ? "" : "s"}
                      {shownRows.filter(activeGame).length > 0
                        ? ` · ${shownRows.filter(activeGame).length} in play`
                        : ""}
                    </span>
                  </h2>
                  {shownRows.length === 0 ? (
                    <p className="games-empty">
                      No games have been drawn for this class.
                    </p>
                  ) : (
                    table(shownRows)
                  )}
                </section>
              ) : null}
            </>
          )
        ) : view === "all" ? (
          entries.length === 0 ? (
            <p className="games-empty">
              {loading ? "Reading the draw…" : "No games have been drawn yet."}
            </p>
          ) : (
            table(entries)
          )
        ) : active.length === 0 ? (
          <p className="games-empty">
            {loading
              ? "Reading the draw…"
              : "No game is in play. Games appear here once the first call is made."}
          </p>
        ) : (
          table(active)
        )}
      </div>

      {open ? (
        <EditPrompt
          entry={open}
          eventId={eventId}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </div>
  );
}

/**
 * The question a game row asks: edit this one in eShoe?
 *
 * eShoe keeps a game as the calls it received, and its own screen is the only
 * place to type shoes, ringers and points, so the answer here is a link that
 * opens that screen for the event in a new tab.
 */
function EditPrompt({
  entry,
  eventId,
  onClose,
}: {
  entry: GameEntry;
  eventId: string;
  onClose: () => void;
}) {
  const pair: GamePair | null = entry.pair;

  return (
    <div className="games-modal">
      <div className="picker-backdrop" onClick={onClose} />
      <div
        className="dialog games-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="editGameTitle"
      >
        <div className="dialog-title">
          {entry.classCode} · Game {entry.game} · Court {entry.court}
          {pair?.approved ? " · Final" : ""}
        </div>

        <div className="dialog-body">
          <h1 className="locked-title" id="editGameTitle">
            Edit this game in eShoe?
          </h1>

          {pair ? (
            <p className="score-target">
              {pair.p1FullName} <strong>{pair.p1Points}</strong> · {pair.p2FullName}{" "}
              <strong>{pair.p2Points}</strong> — {pair.p1Shoes + pair.p2Shoes} shoes
              entered so far
            </p>
          ) : null}

          <p className="hint">
            eShoe's game screen is where scores, ringers, totals and forfeits are
            typed. It opens in a new tab and asks you to sign in first; this list
            can be refreshed when you come back.
          </p>
        </div>

        <div className="dialog-buttons">
          <a
            className="button button-primary"
            href={`https://www.nhpa-eshoe.com/Home/MyEvents/MyEventGames?EventId=${encodeURIComponent(eventId)}&EventClassId=0`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
          >
            Edit in eShoe
          </a>
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
