import { useEffect, useMemo, useState } from "react";
import { CALLED_SCORES } from "../lib/eshoe";
import { pitchOrder, type PitchRule, type Side } from "../lib/firstPitch";

/**
 * Practice: two sides, a scoresheet, no tournament.
 *
 * Nothing here touches eShoe — there is no event, no game GUID and no write
 * path — so a practice game can be started by anybody, scored the way a real
 * one is, and thrown away. The rules are the real ones: singles or doubles,
 * cancellation or count-all, alternate first pitch in a handicap or count-all
 * game, the same ten calls the score panel offers, and a game that ends at the
 * points or shoes the scorekeeper sets.
 */

type Method = "cancellation" | "count-all";
type Format = "singles" | "doubles";

/** One side of the court: one name in singles, two in doubles. */
type SideSetup = { names: string[]; handicap: number };

type PracticeGame = {
  format: Format;
  method: Method;
  sides: [SideSetup, SideSetup];
  /** Null means that limit is not in use. */
  endAtPoints: number | null;
  endAtShoes: number | null;
  /** Who won the opening flip. */
  start: Side;
  calls: { side: Side; value: number }[];
};

/**
 * What each call is worth. `value` is eShoe's own enum, so the labels come
 * straight from the score panel's list.
 *
 * A call describes the whole inning, both contestants' shoes, which is why the
 * dead calls mark the opponent too: ringers cancel one for one, so two dead
 * ringers is one of each. `scored` is marked O on the sheet and scores, `dead`
 * is marked X — it was still a ringer, just a cancelled one. So 2 Dead 3 is
 * `OX` for the caller and 3 points, with an `X` against the opponent, and 4
 * Dead is `XX` against both.
 */
type CallResult = {
  points: number;
  scored: number;
  dead: number;
  otherScored: number;
  otherDead: number;
};

const CALL_RESULT: Record<number, CallResult> = {
  0: { points: 0, scored: 0, dead: 0, otherScored: 0, otherDead: 0 }, // No Score
  1: { points: 1, scored: 0, dead: 0, otherScored: 0, otherDead: 0 }, // 1 Point
  2: { points: 2, scored: 0, dead: 0, otherScored: 0, otherDead: 0 }, // 2 Points
  3: { points: 3, scored: 1, dead: 0, otherScored: 0, otherDead: 0 }, // 1 Ringer 3
  4: { points: 4, scored: 1, dead: 0, otherScored: 0, otherDead: 0 }, // 1 Ringer 4
  5: { points: 6, scored: 2, dead: 0, otherScored: 0, otherDead: 0 }, // 2 Ringers 6
  6: { points: 0, scored: 0, dead: 1, otherScored: 0, otherDead: 1 }, // 2 Dead
  7: { points: 1, scored: 0, dead: 1, otherScored: 0, otherDead: 1 }, // 2 Dead 1
  8: { points: 3, scored: 1, dead: 1, otherScored: 0, otherDead: 1 }, // 2 Dead 3
  9: { points: 0, scored: 0, dead: 2, otherScored: 0, otherDead: 2 }, // 4 Dead
};

/** Shoes a side pitches in one inning: two each, four for a doubles team. */
const SHOES_PER_INNING: Record<Format, number> = { singles: 2, doubles: 4 };

type SheetRow = {
  calls: { side: Side; value: number }[];
  /** The Rngrs column the way the Windows sheet marks it: O scores, X was dead. */
  marks1: string;
  marks2: string;
  p1Points: number;
  p1Score: number;
  p2Points: number;
  p2Score: number;
  shoes: number;
  /** Cumulative ringers pitched, cancelled ones included. */
  ringers1: number;
  ringers2: number;
  /** Cumulative ringers that were cancelled, for the result summary. */
  dead1: number;
  dead2: number;
  /** A count-all inning is only over once both sides have called. */
  complete: boolean;
};

/** Cancellation is one call an inning; count-all is one call each. */
function buildRows(game: PracticeGame | null): SheetRow[] {
  if (!game) return [];

  const innings: PracticeGame["calls"][] = [];
  if (game.method === "count-all") {
    for (let index = 0; index < game.calls.length; index += 2) {
      innings.push(game.calls.slice(index, index + 2));
    }
  } else {
    for (const call of game.calls) innings.push([call]);
  }

  let score1 = 0;
  let score2 = 0;
  let ringers1 = 0;
  let ringers2 = 0;
  let dead1 = 0;
  let dead2 = 0;

  return innings.map((calls, index) => {
    const complete =
      game.method === "count-all" ? calls.length === 2 : calls.length === 1;
    const perInning = SHOES_PER_INNING[game.format];

    let points1 = 0;
    let points2 = 0;
    let scored1 = 0;
    let scored2 = 0;
    let cancelled1 = 0;
    let cancelled2 = 0;

    for (const call of calls) {
      const result = CALL_RESULT[call.value] ?? {
        points: 0,
        scored: 0,
        dead: 0,
        otherScored: 0,
        otherDead: 0,
      };
      // A side cannot have more ringers than the shoes it pitched that inning.
      const room = (scoring: number) => Math.max(0, perInning - scoring);
      const scored = Math.min(result.scored, perInning);
      const dead = Math.min(result.dead, room(scored));
      const otherScored = Math.min(result.otherScored, perInning);
      const otherDead = Math.min(result.otherDead, room(otherScored));

      if (call.side === 1) {
        points1 += result.points;
        scored1 += scored;
        cancelled1 += dead;
        scored2 += otherScored;
        cancelled2 += otherDead;
      } else {
        points2 += result.points;
        scored2 += scored;
        cancelled2 += dead;
        scored1 += otherScored;
        cancelled1 += otherDead;
      }
    }

    score1 += points1;
    score2 += points2;
    ringers1 += scored1 + cancelled1;
    ringers2 += scored2 + cancelled2;
    dead1 += cancelled1;
    dead2 += cancelled2;

    const marks = (scored: number, cancelled: number) =>
      `${"O".repeat(scored)}${"X".repeat(cancelled)}` || "-";

    return {
      calls,
      marks1: marks(scored1, cancelled1),
      marks2: marks(scored2, cancelled2),
      p1Points: points1,
      p1Score: score1,
      p2Points: points2,
      p2Score: score2,
      // A side pitches its shoes every inning it has finished, so a half-played
      // count-all inning has not added any yet.
      shoes: (index + (complete ? 1 : 0)) * perInning,
      ringers1,
      ringers2,
      dead1,
      dead2,
      complete,
    };
  });
}

/** Whether the game has reached either of the scorekeeper's limits. */
function isOver(game: PracticeGame, rows: SheetRow[]): boolean {
  // Only a finished inning counts: a count-all inning with one call still has
  // the other side to pitch, and ending on it would rob them of the points.
  const last = [...rows].reverse().find((row) => row.complete);
  if (!last) return false;
  if (game.endAtPoints !== null && Math.max(last.p1Score, last.p2Score) >= game.endAtPoints) {
    return true;
  }
  if (game.endAtShoes !== null && last.shoes >= game.endAtShoes) {
    return true;
  }
  return false;
}

const KEY = "ringer.practice.v2";

const sideNames = (side: SideSetup) => side.names.filter(Boolean).join(" & ");

function readGame(): PracticeGame | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as PracticeGame;
    if (!saved || !Array.isArray(saved.calls) || !Array.isArray(saved.sides)) return null;
    const method: Method = saved.method === "count-all" ? "count-all" : "cancellation";
    const format: Format = saved.format === "doubles" ? "doubles" : "singles";
    const side = (value: SideSetup | undefined): SideSetup => ({
      names: Array.isArray(value?.names)
        ? value.names.map((name) => String(name ?? "")).filter(Boolean).slice(0, 2)
        : [],
      handicap: Math.max(0, Math.trunc(Number(value?.handicap) || 0)),
    });
    const limit = (value: unknown) => {
      const number = Math.trunc(Number(value));
      return Number.isFinite(number) && number > 0 ? number : null;
    };

    return {
      format,
      method,
      sides: [side(saved.sides[0]), side(saved.sides[1])],
      endAtPoints: limit(saved.endAtPoints),
      endAtShoes: limit(saved.endAtShoes),
      start: saved.start === 2 ? 2 : 1,
      calls: saved.calls.filter(
        (call): call is { side: Side; value: number } =>
          (call?.side === 1 || call?.side === 2) &&
          Number.isInteger(call?.value) &&
          call.value >= 0 &&
          call.value <= 9,
      ),
    };
  } catch {
    return null;
  }
}

const other = (side: Side): Side => (side === 1 ? 2 : 1);
const ringPercent = (ringers: number, shoes: number) =>
  shoes > 0 ? `${((ringers / shoes) * 100).toFixed(1)}%` : "—";

const EMPTY_DRAFT = {
  format: "singles" as Format,
  method: "cancellation" as Method,
  p1: "",
  p1Partner: "",
  p1Handicap: "",
  p2: "",
  p2Partner: "",
  p2Handicap: "",
  points: "40",
  shoes: "50",
};

type Draft = typeof EMPTY_DRAFT;

const digits = (value: string) => value.replace(/[^0-9]/g, "");

function limitOf(value: string): number | null {
  const number = Number.parseInt(digits(value), 10);
  return Number.isFinite(number) && number > 0 ? number : null;
}

export default function Practice() {
  const [game, setGame] = useState<PracticeGame | null>(readGame);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [target, setTarget] = useState<Side | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [confirmNew, setConfirmNew] = useState(false);

  // A practice game survives a reload — a scorekeeper's thumb is a real risk —
  // but it is not a record: New Game drops it.
  useEffect(() => {
    try {
      if (game) localStorage.setItem(KEY, JSON.stringify(game));
      else localStorage.removeItem(KEY);
    } catch {
      // A lost practice game is not worth an error message.
    }
  }, [game]);

  const rows = useMemo(() => buildRows(game), [game]);
  const last = rows[rows.length - 1];
  const over = game !== null && isOver(game, rows);

  const handicap = game
    ? (game.sides[0].handicap ?? 0) > 0 || (game.sides[1].handicap ?? 0) > 0
    : false;
  const countAll = game?.method === "count-all";
  const rule: PitchRule = countAll || handicap ? "alternate" : "cancellation";

  const order = useMemo(
    () =>
      pitchOrder(
        rows.map((row) => ({ p1Points: row.p1Points, p2Points: row.p2Points })),
        game?.start ?? 1,
        rule,
      ),
    [rows, game?.start, rule],
  );

  const inning = rows.length + 1;
  const firstSide = order[order.length - 1];
  const nameOf = (side: Side) =>
    sideNames(game?.sides[side - 1] ?? { names: [], handicap: 0 });
  const firstPitcher = nameOf(firstSide);

  // In count-all both sides call once an inning, so a side that has already
  // called this inning cannot call again until it is finished.
  const pending =
    game && game.calls.length % 2 === 1
      ? game.calls[game.calls.length - 1]?.side
      : null;
  const canCall = (side: Side) =>
    !countAll || pending === null || pending === undefined || pending !== side;

  const record = (value: number) => {
    if (!game || target === null || over) return;
    if (!canCall(target)) {
      setHint("Both sides have called this inning — undo to change one.");
      return;
    }
    setGame({ ...game, calls: [...game.calls, { side: target, value }] });
    setTarget(null);
    setHint(null);
  };

  const undo = () => {
    if (!game || game.calls.length === 0) return;
    setGame({ ...game, calls: game.calls.slice(0, -1) });
    setTarget(null);
    setHint(null);
  };

  const flip = () => {
    if (!game) return;
    setGame({ ...game, start: other(game.start) });
  };

  const doubles = draft.format === "doubles";
  const canStart =
    draft.p1.trim().length > 0 &&
    draft.p2.trim().length > 0 &&
    (!doubles || (draft.p1Partner.trim().length > 0 && draft.p2Partner.trim().length > 0));

  const start = () => {
    if (!canStart) return;
    const names = (first: string, partner: string) =>
      [first.trim(), doubles ? partner.trim() : ""].filter(Boolean);

    setGame({
      format: draft.format,
      method: draft.method,
      sides: [
        { names: names(draft.p1, draft.p1Partner), handicap: Number(digits(draft.p1Handicap)) || 0 },
        { names: names(draft.p2, draft.p2Partner), handicap: Number(digits(draft.p2Handicap)) || 0 },
      ],
      endAtPoints: limitOf(draft.points),
      endAtShoes: limitOf(draft.shoes),
      start: 1,
      calls: [],
    });
    setTarget(null);
    setHint(null);
    setConfirmNew(false);
  };

  const newGame = () => {
    if (!confirmNew) {
      setConfirmNew(true);
      return;
    }
    setGame(null);
    setTarget(null);
    setHint(null);
    setConfirmNew(false);
  };

  const blocked = target !== null && !canCall(target);
  const targetText =
    hint ??
    (target === null
      ? "Pick a side, then a call."
      : blocked
        ? "Both sides have called this inning — undo to change one."
        : `Scoring ${nameOf(target)}`);

  const set = <Key extends keyof Draft>(key: Key, value: Draft[Key]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  if (!game) {
    return (
      <div className="score-screen score-screen-single">
        <section className="game-panel practice-setup">
          <header className="game-head">
            <h1 className="practice-title">Practice game</h1>
            <span className="game-summary">
              No tournament and no eShoe — names, handicaps and a scoresheet,
              nothing sent anywhere.
            </span>
          </header>

          <div className="practice-form">
            <div className="practice-field">
              <span>Format</span>
              <div className="practice-choice">
                <button
                  type="button"
                  className={
                    draft.format === "singles"
                      ? "button practice-option practice-option-active"
                      : "button practice-option"
                  }
                  onClick={() => set("format", "singles")}
                >
                  Singles
                </button>
                <button
                  type="button"
                  className={
                    draft.format === "doubles"
                      ? "button practice-option practice-option-active"
                      : "button practice-option"
                  }
                  onClick={() => set("format", "doubles")}
                >
                  Doubles
                </button>
              </div>
            </div>

            <div className="practice-team">
              <h2 className="practice-heading">Left side</h2>
              <div className="practice-row">
                <label className="practice-field">
                  <span>{doubles ? "Player" : "Name"}</span>
                  <input
                    value={draft.p1}
                    placeholder="Name"
                    onChange={(event) => set("p1", event.target.value)}
                  />
                </label>
                <label className="practice-field practice-handicap">
                  <span>{doubles ? "Team hcp" : "Handicap"}</span>
                  <input
                    value={draft.p1Handicap}
                    inputMode="numeric"
                    placeholder="0"
                    onChange={(event) => set("p1Handicap", digits(event.target.value))}
                  />
                </label>
              </div>
              {doubles ? (
                <label className="practice-field">
                  <span>Partner</span>
                  <input
                    value={draft.p1Partner}
                    placeholder="Name"
                    onChange={(event) => set("p1Partner", event.target.value)}
                  />
                </label>
              ) : null}
            </div>

            <div className="practice-team">
              <h2 className="practice-heading">Right side</h2>
              <div className="practice-row">
                <label className="practice-field">
                  <span>{doubles ? "Player" : "Name"}</span>
                  <input
                    value={draft.p2}
                    placeholder="Name"
                    onChange={(event) => set("p2", event.target.value)}
                  />
                </label>
                <label className="practice-field practice-handicap">
                  <span>{doubles ? "Team hcp" : "Handicap"}</span>
                  <input
                    value={draft.p2Handicap}
                    inputMode="numeric"
                    placeholder="0"
                    onChange={(event) => set("p2Handicap", digits(event.target.value))}
                  />
                </label>
              </div>
              {doubles ? (
                <label className="practice-field">
                  <span>Partner</span>
                  <input
                    value={draft.p2Partner}
                    placeholder="Name"
                    onChange={(event) => set("p2Partner", event.target.value)}
                  />
                </label>
              ) : null}
            </div>

            <div className="practice-field">
              <span>Scoring</span>
              <div className="practice-choice">
                <button
                  type="button"
                  className={
                    draft.method === "cancellation"
                      ? "button practice-option practice-option-active"
                      : "button practice-option"
                  }
                  onClick={() => set("method", "cancellation")}
                >
                  Cancellation
                </button>
                <button
                  type="button"
                  className={
                    draft.method === "count-all"
                      ? "button practice-option practice-option-active"
                      : "button practice-option"
                  }
                  onClick={() => set("method", "count-all")}
                >
                  Count all
                </button>
              </div>
            </div>

            <div className="practice-field">
              <span>Game ends at — either one, whichever comes first</span>
              <div className="practice-row">
                <label className="practice-field">
                  <span>Points</span>
                  <input
                    value={draft.points}
                    inputMode="numeric"
                    placeholder="none"
                    onChange={(event) => set("points", digits(event.target.value))}
                  />
                </label>
                <label className="practice-field">
                  <span>Shoes a side</span>
                  <input
                    value={draft.shoes}
                    inputMode="numeric"
                    placeholder="none"
                    onChange={(event) => set("shoes", digits(event.target.value))}
                  />
                </label>
              </div>
            </div>

            <p className="practice-note">
              {draft.method === "count-all"
                ? "Count all: both sides keep the points they pitch each inning, and first pitch alternates. "
                : Number(draft.p1Handicap) > 0 || Number(draft.p2Handicap) > 0
                  ? "A handicap makes this a handicap game, so first pitch alternates. "
                  : "Cancellation: the side that scores pitches first in the next inning. "}
              {doubles
                ? "Doubles counts four shoes a side each inning."
                : "Singles counts two shoes a side each inning."}
            </p>

            <button
              type="button"
              className="button button-primary practice-start"
              onClick={start}
              disabled={!canStart}
            >
              Start game
            </button>
          </div>
        </section>
      </div>
    );
  }

  // What ends this game, in the scorekeeper's terms: either limit is enough,
  // so the header names both and the result says which one arrived.
  const limits = [
    game.endAtPoints !== null ? `first to ${game.endAtPoints}` : null,
    game.endAtShoes !== null ? `${game.endAtShoes} shoes a side` : null,
  ].filter((part): part is string => part !== null);
  const limitsText = limits.length > 0 ? ` · ends at ${limits.join(" or ")}` : " · no limit";

  const winner =
    last && last.p1Score !== last.p2Score ? (last.p1Score > last.p2Score ? 1 : 2) : 0;
  const shoes = last?.shoes ?? 0;
  const ringers1 = last?.ringers1 ?? 0;
  const ringers2 = last?.ringers2 ?? 0;

  return (
    <div className="score-screen score-screen-single">
      <section className="game-panel">
        <header className="game-head">
          <h1 className="practice-title">Practice game</h1>
          <span className="game-summary">
            {game.format === "doubles" ? "Doubles" : "Singles"}
            {` · ${countAll ? "Count all" : "Cancellation"}`}
            {handicap ? " · Handicap" : ""}
            {over ? " · Game over" : ` · Inning ${inning}`}
            {limitsText}
          </span>
        </header>

        {over ? null : (
          <div className="first-pitch">
            <span className="fp-label">Pitches first</span>
            <span className="fp-name">{firstPitcher}</span>
            <button
              type="button"
              className="button button-tiny"
              onClick={flip}
              title="The flip went the other way"
            >
              Flip
            </button>
            <span className="fp-rule">
              {rule === "alternate"
                ? handicap
                  ? "alternate first pitch (handicap)"
                  : "alternate first pitch (count all)"
                : "scorer pitches first"}
            </span>
          </div>
        )}

        <div className="game-players">
          <Player
            name={sideNames(game.sides[0])}
            points={last?.p1Score ?? 0}
            ringers={ringers1}
            shoes={shoes}
            handicap={game.sides[0].handicap}
            leading={(last?.p1Score ?? 0) > (last?.p2Score ?? 0)}
            active={target === 1}
            onPick={() => {
              if (over) return;
              setHint(null);
              setTarget(1);
            }}
          />
          <Player
            name={sideNames(game.sides[1])}
            points={last?.p2Score ?? 0}
            ringers={ringers2}
            shoes={shoes}
            handicap={game.sides[1].handicap}
            leading={(last?.p2Score ?? 0) > (last?.p1Score ?? 0)}
            active={target === 2}
            onPick={() => {
              if (over) return;
              setHint(null);
              setTarget(2);
            }}
          />
        </div>

        {over ? (
          <div className="practice-result">
            <p className="practice-winner">
              {winner === 0
                ? `Tied ${last?.p1Score ?? 0}–${last?.p2Score ?? 0}`
                : `${sideNames(game.sides[winner - 1])} ${
                    game.sides[winner - 1].names.length > 1 ? "win" : "wins"
                  } ${
                    winner === 1
                      ? `${last?.p1Score ?? 0}–${last?.p2Score ?? 0}`
                      : `${last?.p2Score ?? 0}–${last?.p1Score ?? 0}`
                  }`}
            </p>
            <p className="practice-result-line">
              {rows.length} {rows.length === 1 ? "inning" : "innings"} · {shoes} shoes
              a side
              {game.endAtPoints !== null ? ` · first to ${game.endAtPoints}` : ""}
              {game.endAtShoes !== null ? ` · ${game.endAtShoes}-shoe limit` : ""}
            </p>
            <ul className="practice-stats">
              <li>
                <span className="practice-stat-name">{sideNames(game.sides[0])}</span>
                <span className="practice-stat-score">{last?.p1Score ?? 0}</span>
                <span className="practice-stat-meta">
                  Ringers {ringers1}
                  {last?.dead1 ? ` (${last.dead1} cancelled)` : ""} ·{" "}
                  {ringPercent(ringers1, shoes)}
                </span>
              </li>
              <li>
                <span className="practice-stat-name">{sideNames(game.sides[1])}</span>
                <span className="practice-stat-score">{last?.p2Score ?? 0}</span>
                <span className="practice-stat-meta">
                  Ringers {ringers2}
                  {last?.dead2 ? ` (${last.dead2} cancelled)` : ""} ·{" "}
                  {ringPercent(ringers2, shoes)}
                </span>
              </li>
            </ul>
          </div>
        ) : (
          <>
            <div className={countAll ? "call-grid call-grid-six" : "call-grid"}>
              {(countAll ? CALLED_SCORES.slice(0, 6) : CALLED_SCORES).map((call) => (
                <button
                  key={call.value}
                  type="button"
                  className="call-button"
                  disabled={target === null || blocked}
                  onClick={() => record(call.value)}
                >
                  {call.label}
                </button>
              ))}
            </div>

            <p
              className={
                target && !blocked ? "score-target" : "score-target score-target-warn"
              }
            >
              {targetText}
            </p>
          </>
        )}

        <div className="panel-actions">
          <button
            type="button"
            className="button"
            onClick={undo}
            disabled={game.calls.length === 0}
          >
            Undo Last Score
          </button>
          <button
            type="button"
            className={confirmNew ? "button button-warn" : "button"}
            onClick={newGame}
          >
            {confirmNew ? "Tap again for a new game" : "New Game"}
          </button>
        </div>

        <div className="scoresheet">
          <div className="scoresheet-scroll">
            {rows.length === 0 ? (
              <p className="scoresheet-empty">No innings yet.</p>
            ) : (
              <table className="sheet">
                <thead>
                  <tr className="sheet-names">
                    <th colSpan={4}>
                      {sideNames(game.sides[0])}
                      {game.sides[0].handicap ? ` (Hcp ${game.sides[0].handicap})` : ""}
                    </th>
                    <th colSpan={3}>
                      {sideNames(game.sides[1])}
                      {game.sides[1].handicap ? ` (Hcp ${game.sides[1].handicap})` : ""}
                    </th>
                  </tr>
                  <tr>
                    <th>Rngrs</th>
                    <th>Pts</th>
                    <th>Score</th>
                    <th>Shoes</th>
                    <th>Rngrs</th>
                    <th>Pts</th>
                    <th>Score</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr
                      key={`${index}-${row.calls[0]?.value ?? 0}`}
                      className={index % 2 === 0 ? "sheet-peach" : "sheet-green"}
                    >
                      <td>{row.marks1}</td>
                      <td>{row.p1Points}</td>
                      <td>{row.p1Score}</td>
                      <td>{row.shoes}</td>
                      <td>{row.marks2}</td>
                      <td>{row.p2Points}</td>
                      <td>{row.p2Score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function Player({
  name,
  points,
  ringers,
  shoes,
  handicap,
  leading,
  active,
  onPick,
}: {
  name: string;
  points: number;
  ringers: number;
  shoes: number;
  handicap: number;
  leading: boolean;
  active: boolean;
  onPick: () => void;
}) {
  const state = active ? "game-player game-player-active" : "game-player";
  return (
    <button
      type="button"
      className={leading ? `${state} game-player-leading` : state}
      onClick={onPick}
      aria-pressed={active}
    >
      <span className="gp-name">{name}</span>
      <span className="gp-points">{points}</span>
      <span className="gp-meta">
        Shoes {shoes} · Ringers {ringers}
        {handicap ? ` · Hcp ${handicap}` : ""}
      </span>
    </button>
  );
}
