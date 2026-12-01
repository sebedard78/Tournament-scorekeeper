/**
 * Every game in an event, for the games list.
 *
 * The API has no "games of an event" call: a game exists only through its
 * class and then its court, so the draw is walked class by class. Nothing is
 * written on the way — `GameStart` only reads a game, so listing one does not
 * start it (checked against a game with no frames: its times and counters came
 * back unchanged).
 */
import {
  attempt,
  classCourts,
  courtGames,
  eventClasses,
  startGame,
  type EventClass,
  type GamePair,
} from "./eshoe";

/** One game in the draw, with the game itself once it has been read. */
export type GameEntry = {
  classId: number;
  classCode: string;
  classDescription: string;
  court: number;
  game: number;
  gameId: number;
  gameGUID: string;
  /** Null until the game has been read, or when reading it failed. */
  pair: GamePair | null;
  problem: string | null;
};

export type EventDraw = { classes: EventClass[]; entries: GameEntry[] };

const message = (failure: unknown) =>
  failure instanceof Error ? failure.message : String(failure);

/** In draw order: class by class, court by court, game by game. */
export async function loadDraw(
  eventId: string,
  signal?: AbortSignal,
): Promise<EventDraw> {
  const classes = await eventClasses(eventId, signal);

  // A class whose courts cannot be read is left empty rather than failing the
  // whole list; eShoe's edge drops single requests now and then.
  const courtLists = await Promise.all(
    classes.map((entry) =>
      classCourts(entry.eventClassId, signal).catch(() => [] as number[]),
    ),
  );

  const draws = await Promise.all(
    classes.flatMap((entry, index) =>
      courtLists[index].map((court) =>
        courtGames(entry.eventClassId, court, signal)
          .then((list) => ({ entry, court, list }))
          .catch(() => ({ entry, court, list: [] })),
      ),
    ),
  );

  const entries: GameEntry[] = [];
  for (const { entry, court, list } of draws) {
    for (const game of list) {
      entries.push({
        classId: entry.eventClassId,
        classCode: entry.classCode,
        classDescription: entry.classDescription,
        court,
        game: game.game,
        gameId: game.gameId,
        gameGUID: game.gameGUID,
        pair: null,
        problem: null,
      });
    }
  }

  // The draw arrives court by court; a scorekeeper works through a round game
  // by game, so the list is ordered the way eShoe's own sheet is: every court's
  // game 1, then every court's game 2.
  const rank = new Map(classes.map((entry, index) => [entry.eventClassId, index]));
  entries.sort(
    (a, b) =>
      (rank.get(a.classId) ?? 0) - (rank.get(b.classId) ?? 0) ||
      a.game - b.game ||
      a.court - b.court,
  );

  return { classes, entries };
}

/**
 * Read each game, a few at a time, reporting every answer as it lands.
 *
 * A big event is a few hundred games and the API offers one request per game,
 * so they are queued instead of fired all at once. Each read is retried, as
 * eShoe's edge fails requests at random.
 */
export async function loadPairs(
  entries: GameEntry[],
  onRead: (
    gameId: number,
    pair: GamePair | null,
    problem: string | null,
  ) => void,
  signal?: AbortSignal,
  width = 4,
): Promise<void> {
  let next = 0;

  const worker = async () => {
    while (!signal?.aborted) {
      const index = next;
      next += 1;
      if (index >= entries.length) return;

      const entry = entries[index];
      try {
        const pair = await attempt(
          () => startGame(entry.gameId, entry.gameGUID, signal),
          3,
        );
        onRead(entry.gameId, pair, null);
      } catch (failure) {
        if (signal?.aborted) return;
        onRead(entry.gameId, null, message(failure));
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(width, entries.length) }, () => worker()),
  );
}

/** A game with at least one call on it. */
export const startedGame = (entry: GameEntry) =>
  (entry.pair?.frames?.length ?? 0) > 0;

/** Scoring has begun and the game has not been signed off. */
export const activeGame = (entry: GameEntry) =>
  startedGame(entry) && !entry.pair?.approved;

/**
 * One court's place in the draw.
 *
 * `at` is the game standing in front of the court: the walk steps over games
 * that are being played or have been signed off, because those already have
 * their players.
 */
export type CourtSeat = {
  classId: number;
  classCode: string;
  classDescription: string;
  court: number;
  /** The court's draw in game order, with whatever has been read. */
  games: GameEntry[];
  /** Index of the game on deck; `games.length` once the court is done. */
  at: number;
};

/** The game on deck for a court, or null when its draw is finished. */
export const seatGame = (seat: CourtSeat): GameEntry | null =>
  seat.games[seat.at] ?? null;

/**
 * One seat per court, at the first game that is neither in play nor final.
 *
 * A game still being read is left standing: it may be the one on deck, and the
 * seat moves on by itself once its answer lands.
 */
export function courtSeats(entries: GameEntry[]): CourtSeat[] {
  const byCourt = new Map<string, CourtSeat>();

  for (const entry of entries) {
    const key = `${entry.classId}:${entry.court}`;
    let seat = byCourt.get(key);
    if (!seat) {
      seat = {
        classId: entry.classId,
        classCode: entry.classCode,
        classDescription: entry.classDescription,
        court: entry.court,
        games: [],
        at: 0,
      };
      byCourt.set(key, seat);
    }
    seat.games.push(entry);
  }

  for (const seat of byCourt.values()) {
    while (seat.at < seat.games.length) {
      const game = seat.games[seat.at];
      if (!game.pair || (!game.pair.approved && !startedGame(game))) break;
      seat.at += 1;
    }
  }

  return [...byCourt.values()];
}

/**
 * Walk a court forward to the first game that has not been started yet.
 *
 * Only the game standing in front is read on a normal pass, so a board left
 * open can be kept current with one request per court.
 */
export async function seekSeat(
  seat: CourtSeat,
  signal?: AbortSignal,
): Promise<CourtSeat> {
  const games = [...seat.games];
  let at = seat.at;

  while (at < games.length) {
    const game = games[at];
    let pair: GamePair;
    try {
      pair = await attempt(
        () => startGame(game.gameId, game.gameGUID, signal),
        3,
      );
    } catch (failure) {
      // The seat stays where it is; the next pass reads it again.
      games[at] = { ...game, pair: null, problem: message(failure) };
      return { ...seat, games, at };
    }

    const read = { ...game, pair, problem: null };
    games[at] = read;
    if (!pair.approved && !startedGame(read)) {
      return { ...seat, games, at };
    }
    at += 1;
  }

  return { ...seat, games, at };
}

/** Walk every court forward, a few at a time, keeping their order. */
export async function seekSeats(
  seats: CourtSeat[],
  signal?: AbortSignal,
  width = 4,
): Promise<CourtSeat[]> {
  const out = [...seats];
  let next = 0;

  const worker = async () => {
    while (!signal?.aborted) {
      const index = next;
      next += 1;
      if (index >= seats.length) return;
      out[index] = await seekSeat(seats[index], signal);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(width, seats.length) }, () => worker()),
  );

  return out;
}
