import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  attempt,
  courtGames,
  leaderBoard,
  startGame,
  type GamePair,
} from "../lib/eshoe";
import {
  applyLiveRows,
  fetchLiveRows,
  gameSides,
  parseTeamNames,
  teamNameFor,
  type LiveRow,
} from "../lib/live";
import { loadedGames } from "../lib/slots";
import { isConfigured, loadSettings } from "../lib/settings";

const POLL_MS = 10_000;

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

/** The first game in a court's draw that has not been signed off. */
async function currentGame(classId: number, court: number): Promise<GamePair | null> {
  const draw = await courtGames(classId, court);
  const ordered = [...draw].sort((a, b) => a.game - b.game);

  let lastProblem: unknown = null;
  for (const entry of ordered) {
    try {
      const game = await attempt(() => startGame(entry.gameId, entry.gameGUID), 2);
      if (!game.approved) return game;
    } catch (failure) {
      lastProblem = failure;
    }
  }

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
  const valid =
    mode === "games" || (Number.isInteger(classId) && classId > 0 && courtList.length > 0);

  const [tiles, setTiles] = useState<Tile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  // Games are held across polls so a refresh only reads scores.
  const games = useRef(new Map<string, GamePair>());
  // Team names change only when an entry does, so they are asked for rarely.
  const teams = useRef<{ at: number; names: string[] }>({ at: 0, names: [] });

  const refresh = useCallback(
    async (signal: AbortSignal) => {
      const next: Tile[] = [];

      if (mode === "games") {
        for (const spec of specs) {
          const key = `g${spec.gameId}`;
          const known = games.current.get(key);
          if (known) {
            next.push({ id: key, label: `Game ${spec.gameId}`, game: known, problem: null, loading: false });
            continue;
          }
          try {
            const game = await attempt(() => startGame(spec.gameId, spec.gameGUID), 2);
            games.current.set(key, game);
            next.push({ id: key, label: `Game ${spec.gameId}`, game, problem: null, loading: false });
          } catch (failure) {
            next.push({
              id: key,
              label: `Game ${spec.gameId}`,
              game: null,
              problem: message(failure),
              loading: false,
            });
          }
        }
      } else {
        for (const court of courtList) {
          const key = `c${court}`;
          const known = games.current.get(key);
          if (known) {
            next.push({ id: key, label: `Court ${court}`, game: known, problem: null, loading: false });
            continue;
          }
          try {
            const game = await currentGame(classId, court);
            if (game) games.current.set(key, game);
            next.push({ id: key, label: `Court ${court}`, game, problem: null, loading: false });
          } catch (failure) {
            next.push({
              id: key,
              label: `Court ${court}`,
              game: null,
              problem: message(failure),
              loading: false,
            });
          }
        }
      }

      if (signal.aborted) return;

      const rows = new Map<number, LiveRow[]>();
      const classIds = new Set<number>();
      for (const entry of next) {
        if (entry.game) classIds.add(entry.game.eventClassId);
      }

      // A failed live page keeps the numbers already on screen instead of
      // blanking the board.
      for (const id of classIds) {
        try {
          rows.set(id, await fetchLiveRows(settings.eventId.trim(), id, signal));
        } catch {
          rows.set(id, []);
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
    const controller = new AbortController();
    let stopped = false;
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

    const tick = async () => {
      try {
        await refresh(controller.signal);
      } catch (failure) {
        if (!stopped) setError(message(failure));
      } finally {
        if (!stopped) timer = setTimeout(tick, POLL_MS);
      }
    };

    void tick();
    return () => {
      stopped = true;
      controller.abort();
      if (timer) clearTimeout(timer);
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

  return (
    <div className="display">
      <div className="display-bar">
        <span className="display-title">Court Board</span>
        <span className="display-status">
          {error
            ? "Reconnecting"
            : updatedAt
              ? `Updated ${updatedAt.toLocaleTimeString()}`
              : "Connecting…"}
        </span>
        <Link className="display-link" to="/score">
          Score Entry
        </Link>
      </div>

      {error ? <p className="display-error">{error}</p> : null}

      <div className="display-courts">
        {tiles.map((tile) => (
          <BoardTile key={tile.id} tile={tile} teams={teams.current.names} />
        ))}
        {tiles.length === 0 ? (
          <p className="display-waiting">Loading the games…</p>
        ) : null}
      </div>
    </div>
  );
}

function BoardTile({ tile, teams }: { tile: Tile; teams: string[] }) {
  if (!tile.game) {
    return (
      <article className="court court-empty">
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
  const leading =
    game.p1Points === game.p2Points
      ? null
      : game.p1Points > game.p2Points
        ? "p1"
        : "p2";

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

  return (
    <article className="court">
      <p className="court-label">
        Court {game.court} · Game {game.game} · Class {game.classCode}
      </p>

      <div className="court-scores">
        <div className="court-side">
          <div
            className={leading === "p1" ? "court-player court-leading" : "court-player"}
          >
            <span className="court-name">{sideLabel(sides.p1, game.p1FullName)}</span>
            <span className="court-points">{game.p1Forfeit ? "FF" : game.p1Points}</span>
          </div>
          {sides.doubles ? <p className="court-members">{memberLine(sides.p1)}</p> : null}
        </div>
        <div className="court-side">
          <div
            className={leading === "p2" ? "court-player court-leading" : "court-player"}
          >
            <span className="court-name">{sideLabel(sides.p2, game.p2FullName)}</span>
            <span className="court-points">{game.p2Forfeit ? "FF" : game.p2Points}</span>
          </div>
          {sides.doubles ? <p className="court-members">{memberLine(sides.p2)}</p> : null}
        </div>
      </div>

      <p className="court-footer">
        {game.court}. {game.p1Shoes || game.p2Shoes} {game.p1Ringers} {game.p2Ringers}
      </p>
    </article>
  );
}
