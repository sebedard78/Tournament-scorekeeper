import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  attempt,
  courtGames,
  eventScoring,
  leaderBoard,
  startGame,
  type GamePair,
  type ScoringMethod,
} from "../lib/eshoe";
import {
  inningsPlayed,
  pitchOrder,
  readStartPitch,
  type PitchRule,
} from "../lib/firstPitch";
import {
  applyLiveRows,
  fetchLiveRows,
  gameSides,
  parseTeamNames,
  teamNameFor,
  type LiveRow,
} from "../lib/live";
import { FitCell } from "../components/FitCell";
import { loadedGames } from "../lib/slots";
import { isConfigured, loadSettings } from "../lib/settings";

/** How often the board re-reads, while it is in front. Long: each read is a proxy call. */
const POLL_MS = 45_000;

/**
 * How long a game whose scores were approved keeps the board.
 *
 * A scorekeeper approves a game at the end of it. The board would otherwise
 * jump to the court's next game on its next read, and nobody at the wall would
 * get to read the final score. It holds the finished game for a few minutes and
 * then takes the next game itself, so a board left open all day follows the
 * draw without being touched.
 */
const HOLD_APPROVED_MS = 3 * 60_000;

type Tile = {
  id: string;
  label: string;
  game: GamePair | null;
  problem: string | null;
  loading: boolean;
  /** The live page's rows for this game's class, one per pitcher. */
  live?: LiveRow[];
};

const message = (failure: unknown) =>
  failure instanceof Error ? failure.message : String(failure);

/** Keep a Setup value inside the range the board can actually draw. */
const within = (value: number, low: number, high: number) =>
  Number.isFinite(value) ? Math.min(Math.max(value, low), high) : low;

/** The next game on the court a finished game was played on. */
async function nextOnCourt(finished: GamePair): Promise<GamePair | null> {
  const court = Number(finished.court);
  if (!Number.isInteger(court) || court <= 0) return null;
  return currentGame(finished.eventClassId, court, finished.game);
}

/**
 * The first game in a court's draw that has not been signed off.
 *
 * `after` is the game the board has just left: its court moves on down the
 * draw, and an earlier game that was never signed off is not the next game to
 * be played — it is history the board must not go back to.
 */
async function currentGame(
  classId: number,
  court: number,
  after = 0,
): Promise<GamePair | null> {
  const draw = await courtGames(classId, court);
  const ordered = [...draw].sort((a, b) => a.game - b.game);
  const candidates = after > 0 ? ordered.filter((entry) => entry.game > after) : ordered;

  let lastProblem: unknown = null;
  for (const entry of candidates) {
    try {
      const game = await attempt(() => startGame(entry.gameId, entry.gameGUID), 2);
      if (!game.approved) return game;
    } catch (failure) {
      lastProblem = failure;
    }
  }

  // Every read failed: say so rather than claiming the court is finished.
  if (lastProblem) throw lastProblem;
  return null;
}

/**
 * The scoreboard: the games being scored, side by side, with the names, large
 * scores and the shoe/ringer footer the Windows display prints under each one.
 *
 * It shows the two games loaded on Score Entry (`?game=id:guid`, or the ones
 * remembered in this tab), and falls back to "whatever is on court 1 and 2 of
 * this class" for a board left open on another screen.
 *
 * A game is attached once. After that the numbers come from the public
 * games-in-progress page, which has no write path, so leaving this screen open
 * cannot change a score.
 */
export default function Display() {
  const settings = loadSettings();
  const [params] = useSearchParams();
  const configured = isConfigured(settings);

  // Setup's scoreboard controls, read the way the Windows scoreboard read them:
  // Mode turns the board for where it stands on the wall, Score Panel Size is
  // the share of each column the two scores take (the names and the shoe line
  // share the rest), and Panel Font Size scales the type around the fit.
  const boardMode = within(Number(settings.mode) || 1, 1, 4);
  const panelSize = within(Number(settings.panelSize) || 60, 20, 80);
  const nameSize = within(Number(settings.fontSize) || 30, 10, 120);
  const thinRow = (100 - panelSize) / 3;
  // The Windows board had no font setting: it sized every line to fill its box.
  // Panel Font Size scales that fit back down, so 30 fills the panel.
  const boardFit = Math.min(1, nameSize / 30);
  const boardStyle = {
    "--board-rows": `${thinRow}fr ${panelSize / 2}fr ${thinRow}fr ${panelSize / 2}fr ${thinRow}fr`,
  } as CSSProperties;

  // A board popped out to its own window keeps the scorekeeper's screen free.
  const popOut = () => {
    window.open(
      window.location.href,
      "ringer-board",
      "popup=yes,width=1280,height=720",
    );
  };

  const classId = Number(params.get("class") ?? 0);
  const courtList = (params.get("courts") ?? "1,2")
    .split(",")
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isInteger(value) && value > 0);
  const courtsKey = courtList.join(",");

  const specs = useMemo(() => {
    const asked = params
      .getAll("game")
      .map((spec) => {
        const [id, guid] = spec.split(":");
        return { gameId: Number(id), gameGUID: guid ?? "" };
      })
      .filter(
        (spec) => Number.isInteger(spec.gameId) && spec.gameId > 0 && spec.gameGUID.length > 0,
      );
    return asked.length > 0 ? asked : loadedGames();
  }, [params]);

  const gameKey = specs.map((spec) => `${spec.gameId}:${spec.gameGUID}`).join(",");
  const mode = specs.length > 0 ? "games" : "courts";
  // What the board is about to draw, so the layout is right before the games
  // answer rather than reflowing once they do.
  const boardCount = mode === "games" ? specs.length : courtList.length;
  const valid =
    mode === "games" || (Number.isInteger(classId) && classId > 0 && courtList.length > 0);

  const [tiles, setTiles] = useState<Tile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  // Count-all turns first pitch into an alternating rotation, and the API does
  // not carry the method — so the board reads it from eShoe's event page, the
  // same way Score Entry does. Until it answers, cancellation is assumed.
  const [scoring, setScoring] = useState<ScoringMethod>("unknown");
  useEffect(() => {
    if (!configured) return;
    let cancelled = false;
    eventScoring(settings.eventId.trim())
      .then((method) => {
        if (!cancelled) setScoring(method);
      })
      .catch(() => {
        // The dot falls back to the cancellation rotation.
      });
    return () => {
      cancelled = true;
    };
  }, [configured, settings.eventId]);

  // Games are held across polls so a failed read cannot blank the board. A
  // game being scored is not read from the API again each poll: the public
  // live page carries its shoes, ringers and points, so a poll is one live-page
  // read per class instead of a tile read plus a live-page read. The tile is
  // read again only when the live page no longer lists the game, or when the
  // tile has no game yet.
  const games = useRef(new Map<string, GamePair>());
  // When each tile's game was first seen approved, so the board knows how long
  // the final score has been up.
  const approvedAt = useRef(new Map<string, number>());
  /** Note a game's approval the moment it is seen, and forget it otherwise. */
  const stamp = (key: string, game: GamePair | null) => {
    if (game?.approved) {
      if (!approvedAt.current.has(key)) approvedAt.current.set(key, Date.now());
    } else {
      approvedAt.current.delete(key);
    }
  };
  /** Is this tile still holding a game that has just been signed off? */
  const holding = (key: string, game: GamePair | null) => {
    const since = approvedAt.current.get(key);
    return Boolean(game?.approved) && since !== undefined && Date.now() - since < HOLD_APPROVED_MS;
  };
  // Team names change only when an entry does, so they are asked for rarely.
  const teams = useRef<{ at: number; names: string[] }>({ at: 0, names: [] });

  const refresh = useCallback(
    async (signal: AbortSignal) => {
      const next: Tile[] = [];
      // Tiles whose game is on the board but may have left the live page.
      const checkLater = new Set<string>();

      if (mode === "games") {
        for (const spec of specs) {
          const key = `g${spec.gameId}`;
          const known = games.current.get(key) ?? null;
          // The final score of an approved game stays up for a few minutes,
          // and then the tile follows its court to the next game.
          if (holding(key, known)) {
            next.push({ id: key, label: `Game ${spec.gameId}`, game: known, problem: null, loading: false });
            continue;
          }
          if (known && !known.approved) {
            // The live page is read below and carries the current numbers. If
            // it still lists this game, no API read is needed for the tile.
            checkLater.add(key);
            next.push({ id: key, label: `Game ${spec.gameId}`, game: known, problem: null, loading: false });
            continue;
          }
          try {
            // A finished game hands the tile to the court's next game; a tile
            // with no game yet reads it once to get the names and the GUID.
            const game = known
              ? await nextOnCourt(known)
              : await attempt(() => startGame(spec.gameId, spec.gameGUID), 2);
            if (game) {
              games.current.set(key, game);
            } else {
              games.current.delete(key);
            }
            stamp(key, game);
            next.push({ id: key, label: `Game ${spec.gameId}`, game, problem: null, loading: false });
          } catch (failure) {
            next.push({
              id: key,
              label: `Game ${spec.gameId}`,
              // A failed re-read keeps the last good game on the board.
              game: known ?? null,
              problem: known ? null : message(failure),
              loading: false,
            });
          }
        }
      } else {
        for (const court of courtList) {
          const key = `c${court}`;
          const known = games.current.get(key) ?? null;
          // A game whose scores were approved keeps the tile for a few
          // minutes, then the court's next game moves in by itself.
          if (holding(key, known)) {
            next.push({ id: key, label: `Court ${court}`, game: known, problem: null, loading: false });
            continue;
          }
          if (known && !known.approved) {
            checkLater.add(key);
            next.push({ id: key, label: `Court ${court}`, game: known, problem: null, loading: false });
            continue;
          }
          try {
            // Only the game in front of the court is read; the rest of the
            // draw is walked when it is signed off.
            const game = await currentGame(classId, court, known?.game ?? 0);
            if (game) {
              games.current.set(key, game);
            } else {
              // Nothing left to score on this court, so the board says so
              // instead of holding on to the game that just finished.
              games.current.delete(key);
            }
            stamp(key, game);
            next.push({ id: key, label: `Court ${court}`, game, problem: null, loading: false });
          } catch (failure) {
            next.push({
              id: key,
              label: `Court ${court}`,
              game: known ?? null,
              problem: known ? null : message(failure),
              loading: false,
            });
          }
        }
      }

      if (signal.aborted) return;

      const rows = new Map<number, LiveRow[]>();
      const readOk = new Set<number>();
      const classIds = new Set<number>();
      for (const entry of next) {
        if (entry.game) classIds.add(entry.game.eventClassId);
      }

      // A failed live page keeps the numbers already on screen instead of
      // blanking the board.
      for (const id of classIds) {
        try {
          rows.set(id, await fetchLiveRows(settings.eventId.trim(), id, signal));
          readOk.add(id);
        } catch {
          rows.set(id, []);
        }
      }

      if (signal.aborted) return;

      // A game that has left the live page has finished or moved on: read it
      // once from the API to learn whether it was approved and what follows.
      for (const key of checkLater) {
        const entry = next.find((tile) => tile.id === key);
        const known = entry?.game;
        if (!entry || !known) continue;
        if (!readOk.has(known.eventClassId)) continue;
        const onLive = (rows.get(known.eventClassId) ?? []).some(
          (row) => row.court === Number(known.court) && row.game === known.game,
        );
        if (onLive) continue;
        try {
          const game = await attempt(() => startGame(known.gameId, known.gameGUID), 2);
          games.current.set(key, game);
          stamp(key, game);
          entry.game = game;
        } catch {
          // A failed read keeps the last good game on the board.
        }
      }

      if (signal.aborted) return;

      // A failure here leaves the board showing the pitchers' own names.
      if (Date.now() - teams.current.at > 60_000) {
        try {
          teams.current = {
            at: Date.now(),
            names: parseTeamNames(await leaderBoard(settings.eventId.trim(), signal)),
          };
        } catch {
          // keep whatever names were last read
        }
      }

      if (signal.aborted) return;

      setTiles(
        next.map((entry) =>
          entry.game
            ? {
                ...entry,
                game: applyLiveRows(entry.game, rows.get(entry.game.eventClassId) ?? []),
                live: rows.get(entry.game.eventClassId) ?? [],
              }
            : entry,
        ),
      );
      setUpdatedAt(new Date());
      setError(null);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, gameKey, classId, courtsKey, settings.eventId],
  );

  useEffect(() => {
    if (!configured || !valid) return;
    games.current.clear();
    approvedAt.current.clear();
    const controller = new AbortController();
    let stopped = false;
    let running = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    // Show the boards straight away rather than an empty screen.
    setTiles(
      (mode === "games"
        ? specs.map((spec) => ({
            id: `g${spec.gameId}`,
            label: `Game ${spec.gameId}`,
          }))
        : courtList.map((court) => ({ id: `c${court}`, label: `Court ${court}` }))
      ).map((entry) => ({ ...entry, game: null, problem: null, loading: true })),
    );

    const schedule = () => {
      if (stopped || document.visibilityState !== "visible") return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(tick, POLL_MS);
    };

    const tick = async () => {
      if (stopped || running) return;
      running = true;
      try {
        await refresh(controller.signal);
      } catch (failure) {
        if (!stopped) setError(message(failure));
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configured, valid, mode, gameKey, classId, courtsKey, refresh, settings.eventId]);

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

  if (!valid) {
    return (
      <div className="display-empty">
        <p>No game to show yet — load one on Score Entry first.</p>
        <Link className="button" to="/score">
          Open Score Entry
        </Link>
      </div>
    );
  }

  // One column per game, as the Windows board drew them, four at the most.
  const boardColumns = Math.min(Math.max(boardCount, 1), 4);

  const board = (
    <div
      className="display-courts"
      style={{ "--board-cols": String(boardColumns) } as CSSProperties}
    >
      {tiles.map((tile, index) => (
        <BoardTile
          key={tile.id}
          tile={tile}
          teams={teams.current.names}
          position={(index % 4) + 1}
          factor={boardFit}
          scoring={scoring}
        />
      ))}
      {tiles.length === 0 ? (
        <p className="display-waiting">Loading the games…</p>
      ) : null}
    </div>
  );

  return (
    <div className={`display display-mode-${boardMode}`} style={boardStyle}>
      <div className="display-bar">
        <span className="display-title">Court Board</span>
        <span className="display-status">
          {error
            ? "Reconnecting"
            : updatedAt
              ? `Updated ${updatedAt.toLocaleTimeString()}`
              : "Connecting…"}
        </span>
        {window.opener ? null : (
          <button type="button" className="display-pop" onClick={popOut}>
            Pop Out
          </button>
        )}
        <Link className="display-link" to="/score">
          Score Entry
        </Link>
      </div>

      {error ? <p className="display-error">{error}</p> : null}

      <div className="display-board">
        <div className="board-half">{board}</div>
        {/* Back to back: the same games a second time, turned to face the other
            way, for a display read from both sides. */}
        {boardMode >= 3 ? <div className="board-half">{board}</div> : null}
      </div>
    </div>
  );
}

function BoardTile({
  tile,
  teams,
  position,
  factor,
  scoring,
}: {
  tile: Tile;
  teams: string[];
  position: number;
  factor: number;
  scoring: ScoringMethod;
}) {
  if (!tile.game) {
    return (
      <article className={`court court-colour-${position} court-empty`}>
        <p className="court-label">{tile.label}</p>
        <p className="court-none">
          {tile.problem ??
            (tile.loading ? "Loading this game…" : "No game in progress.")}
        </p>
      </article>
    );
  }

  const game = tile.game;
  const sides = gameSides(game, tile.live ?? []);

  // Who pitches first this inning, worked out from the frames the same way
  // Score Entry works it out — NHPA rule 7 for the event's scoring method.
  const countAll = scoring === "count-all";
  const handicap = (game.p1Handicap ?? 0) > 0 || (game.p2Handicap ?? 0) > 0;
  const pitchRule: PitchRule =
    countAll || handicap ? "alternate" : "cancellation";
  const order = pitchOrder(
    inningsPlayed(game.frames, countAll),
    readStartPitch(game.gameGUID),
    pitchRule,
  );
  const firstSide = order[order.length - 1];
  // The amber block-off is there to flag the alternate rule a handicap brings.
  // An ordinary game follows "scorer pitches first", which the scorer already
  // knows from the sheet, so the tile stays plain.
  const markFirst = handicap;

  /** A doubles side is known by its team; the API only knows players. */
  const sideLabel = (members: LiveRow[], fullName: string) => {
    if (!sides.doubles) return fullName;
    return teamNameFor(members, teams) ?? members.map((member) => member.player).join(" & ");
  };

  /** Each partner's own ringers, so a team total cannot hide whose they were. */
  const memberLine = (members: LiveRow[]) =>
    `Ringers: ${members
      .map((member) => `${member.player.trim().split(/\s+/)[0]} ${member.ringers}`)
      .join(" · ")}`;

  /** One side of a column: the name, and their own ringers when they are two. */
  const nameCell = (members: LiveRow[], fullName: string, pitchesFirst: boolean) => (
    <FitCell
      className={pitchesFirst ? "court-name court-name-first" : "court-name"}
      factor={factor}
    >
      <span className="court-name-text">{sideLabel(members, fullName)}</span>
      {sides.doubles ? (
        <span className="court-members">{memberLine(members)}</span>
      ) : null}
    </FitCell>
  );

  const scoreCell = (forfeit: boolean, points: number) => (
    <FitCell className="court-points" factor={factor}>
      <span>{forfeit ? "FF" : points}</span>
    </FitCell>
  );

  // Court, shoes and both ringers, spaced as the Windows board printed them.
  const shoes = `${game.court}.  ${game.p1Shoes || game.p2Shoes}   ${game.p1Ringers}  ${game.p2Ringers}`;

  return (
    // The five lines of the Windows board: name, score, name, score, then the
    // court, the shoe count and both ringers.
    <article className={`court court-colour-${position}`}>
      {nameCell(sides.p1, game.p1FullName, markFirst && firstSide === 1)}
      {scoreCell(game.p1Forfeit, game.p1Points)}
      {nameCell(sides.p2, game.p2FullName, markFirst && firstSide === 2)}
      {scoreCell(game.p2Forfeit, game.p2Points)}
      <FitCell className="court-shoes" factor={factor}>
        <span>{shoes}</span>
      </FitCell>
    </article>
  );
}
