/**
 * Client for eShoe's JSON API.
 *
 * The API is camelCase on the wire (`p1Points`, `frames`, `eventGUID`) — that is
 * what the server really sends, and it is what this file reads. Requests go to
 * `/eshoe-api`, which Vite proxies to `https://nhpa-eshoe.com/api` because
 * eShoe sends no CORS headers.
 *
 * `TestConnection` is the only call that uses the token; every write is
 * authorised by `gameGUID` alone.
 */

const TIMEOUT_MS = 15_000;

export type EventClass = {
  eventClassId: number;
  classCode: string;
  classDescription: string;
  /** Points that end a game in this class — read it, never assume 40. */
  endAtShoesPoints: number;
  gameEndFormat: number;
};

export type CourtGame = {
  gameId: number;
  game: number;
  gameGUID: string;
};

export type Frame = {
  frameId: number;
  p1Ringers: string;
  p1Points: number;
  p1Score: number;
  shoes: number;
  p2Ringers: string;
  p2Points: number;
  p2Score: number;
};

export type GamePair = {
  gameId: number;
  gameGUID: string;
  eventId: number;
  eventGUID: string;
  eventName: string;
  eventClassId: number;
  classCode: string;
  classDescription: string;
  reportedTime: string;
  timeOfPlay: string;
  game: number;
  court: string;
  approved: boolean;
  infoText: string;
  lastText: string;
  p1PlayerId: number;
  p1FullName: string;
  p1TeamId: number;
  p1Number: number;
  p1EntryAvg: number;
  p1Handicap: number;
  p1Shoes: number;
  p1Ringers: number;
  p1Points: number;
  p1Forfeit: boolean;
  p2PlayerId: number;
  p2FullName: string;
  p2TeamId: number;
  p2Number: number;
  p2EntryAvg: number;
  p2Handicap: number;
  p2Shoes: number;
  p2Ringers: number;
  p2Points: number;
  p2Forfeit: boolean;
  /** Absent until the first shoe is pitched. */
  frames?: Frame[] | null;
};

export type Sent = { ok: boolean; status: number; text: string };

/** One round trip, with a timeout and the caller's abort forwarded. */
export async function send(
  path: string,
  init: RequestInit = {},
  signal?: AbortSignal,
): Promise<Sent> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const forward = () => controller.abort();
  signal?.addEventListener("abort", forward);

  try {
    const response = await fetch(`/eshoe-api/${path}`, {
      ...init,
      signal: controller.signal,
      headers: { Accept: "application/json", ...init.headers },
    });
    return {
      ok: response.ok,
      status: response.status,
      text: (await response.text()).trim(),
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      if (signal?.aborted) throw error;
      throw new Error(`eShoe did not answer within ${TIMEOUT_MS / 1000}s`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", forward);
  }
}

async function json<T>(
  path: string,
  init?: RequestInit,
  signal?: AbortSignal,
): Promise<T> {
  const { ok, status, text } = await send(path, init, signal);
  if (!ok) throw new Error(`eShoe answered ${status} for ${path}`);
  if (!text.startsWith("[") && !text.startsWith("{")) {
    throw new Error(text || `eShoe sent an empty reply for ${path}`);
  }
  return JSON.parse(text) as T;
}

/**
 * eShoe's CDN fails a request now and then. A read that dies on one bad reply
 * would leave a dropdown empty with nothing to do about it, so each read is
 * tried twice before the error reaches the screen.
 */
async function retry<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (failure) {
    if (failure instanceof DOMException && failure.name === "AbortError") {
      throw failure;
    }
    await new Promise((resolve) => setTimeout(resolve, 600));
    return call();
  }
}

/**
 * Try a read a few times with a widening gap.
 *
 * eShoe's edge fails whole requests at random, so a single bad answer would
 * otherwise leave a dropdown empty with nothing to choose — which reads to the
 * scorekeeper as "it won't let me change the court".
 */
export async function attempt<T>(call: () => Promise<T>, tries = 3): Promise<T> {
  let last: unknown;

  for (let index = 0; index < tries; index += 1) {
    try {
      return await call();
    } catch (failure) {
      if (failure instanceof DOMException && failure.name === "AbortError") {
        throw failure;
      }
      last = failure;
      await new Promise((resolve) => setTimeout(resolve, 400 * (index + 1)));
    }
  }

  throw last instanceof Error ? last : new Error(String(last));
}

function post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  return json<T>(
    path,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    signal,
  );
}

export type CalledScore = {
  value: number;
  label: string;
};

/** The ten calls, with the captions the Windows client puts on its buttons. */
export const CALLED_SCORES: CalledScore[] = [
  { value: 0, label: "No Score" },
  { value: 1, label: "1 Point" },
  { value: 2, label: "2 Points" },
  { value: 3, label: "1 Ringer 3" },
  { value: 4, label: "1 Ringer 4" },
  { value: 5, label: "2 Ringers 6" },
  { value: 6, label: "2 Dead" },
  { value: 7, label: "2 Dead 1" },
  { value: 8, label: "2 Dead 3" },
  { value: 9, label: "4 Dead" },
];

/**
 * Ask eShoe whether this event number and token are accepted.
 *
 * The answer is plain text, not JSON: a wrong token comes back as
 * "Error Invalid API Token for Event" with a 200, so the body decides.
 */
export async function testConnection(
  eventId: string,
  token: string,
  signal?: AbortSignal,
): Promise<{ ok: boolean; message: string }> {
  const { ok, status, text } = await send(
    `TestConnection/${encodeURIComponent(eventId)}/${encodeURIComponent(token)}`,
    {},
    signal,
  );
  if (!ok) return { ok: false, message: `eShoe answered ${status}` };
  const message = text || "eShoe sent an empty reply";
  return { ok: !/^error/i.test(message), message };
}

/*
 * Lists — classes, the courts of a class, the draw on a court — change rarely,
 * while eShoe's edge fails requests at random. They are therefore cached for
 * five minutes, de-duplicated in flight, and kept in `sessionStorage` so a
 * failed read can fall back to the last good copy. The long cache also saves a
 * read each time the scorekeeper moves between Setup and Score. Without that
 * fallback a dropdown goes empty and the scorekeeper cannot change class,
 * court or game.
 */

const LIST_TTL_MS = 300_000;
const listMemory = new Map<string, { at: number; value: unknown }>();
const listInflight = new Map<string, Promise<unknown>>();

function storedKey(path: string): string {
  return `ringer.list.${path}`;
}

function readStored<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeStored(key: string, value: unknown): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is a fallback, not a requirement.
  }
}

async function cachedList<T>(path: string, call: () => Promise<T>): Promise<T> {
  const fresh = listMemory.get(path);
  if (fresh && Date.now() - fresh.at < LIST_TTL_MS) return fresh.value as T;

  const running = listInflight.get(path);
  if (running) return running as Promise<T>;

  const promise = (async () => {
    try {
      const value = await call();
      listMemory.set(path, { at: Date.now(), value });
      writeStored(storedKey(path), value);
      return value;
    } catch (failure) {
      const stored = readStored<T>(storedKey(path));
      if (stored) {
        listMemory.set(path, { at: Date.now(), value: stored });
        return stored;
      }
      throw failure;
    } finally {
      listInflight.delete(path);
    }
  })();

  listInflight.set(path, promise);
  return promise;
}

/** Every class the event is running, in event order. */
export function eventClasses(
  eventId: string,
  signal?: AbortSignal,
): Promise<EventClass[]> {
  const path = `EventClasses/${encodeURIComponent(eventId)}`;
  return cachedList(path, () =>
    attempt(() => json<EventClass[]>(path, {}, signal), 3),
  );
}

/** The court numbers a class is drawn onto. */
export function classCourts(
  classId: number,
  signal?: AbortSignal,
): Promise<number[]> {
  const path = `EventClassCourts/${classId}`;
  return cachedList(path, () => attempt(() => json<number[]>(path, {}, signal), 3));
}

/** Every game drawn onto one court of a class, in draw order. */
export function courtGames(
  classId: number,
  court: number,
  signal?: AbortSignal,
): Promise<CourtGame[]> {
  const path = `EventCourtGames/${classId}/${court}`;
  return cachedList(path, () =>
    attempt(() => json<CourtGame[]>(path, {}, signal), 3),
  );
}

/**
 * Attach to a game: identity, scores, frames and approval.
 *
 * `GameStart` is named as an action, so it is called when a game is loaded, not
 * on a timer; the display refreshes from the public page instead.
 */
/**
 * `GameStart` answers with the game but never with its GUID — the court draw is
 * the only place that GUID exists — and every later call is keyed by it. Each
 * reply is therefore stamped with the GUID the caller already holds, otherwise
 * the next write sends `gameGUID: undefined` and eShoe answers 500.
 */
function withGuid(game: GamePair, gameGUID: string): GamePair {
  const record = game as GamePair & {
    GameGUID?: string;
    GameGuid?: string;
    Frames?: Frame[];
  };

  return {
    ...game,
    gameGUID: game.gameGUID ?? record.GameGUID ?? record.GameGuid ?? gameGUID,
    frames: record.frames ?? record.Frames ?? null,
  };
}

/** The GUID a write has to carry; a game without one cannot be scored. */
function guidOf(pair: GamePair): string {
  if (!pair.gameGUID) {
    throw new Error(
      "This game came back without a GUID — press Reload Game, or Load it again.",
    );
  }
  return pair.gameGUID;
}

/** A POST that keeps the game's GUID on the game it answers with. */
async function postGame(
  path: string,
  body: unknown,
  gameGUID: string,
  signal?: AbortSignal,
): Promise<GamePair> {
  return withGuid(await post<GamePair>(path, body, signal), gameGUID);
}

export async function startGame(
  gameId: number,
  gameGUID: string,
  signal?: AbortSignal,
): Promise<GamePair> {
  const game = await retry(() =>
    json<GamePair>(`GameStart/${gameId}/${gameGUID}`, {}, signal),
  );
  return withGuid(game, gameGUID);
}

/**
 * Record one called score. `AddScoreParams` is camelCase.
 *
 * This POST comes back 500 from eShoe's edge without the call being refused —
 * the same host fails reads the same way — so a plain retry could record one
 * shoe twice. After a failure the game is read back instead: if a frame
 * appeared, that reply is the answer; only when nothing changed is the call
 * sent a second time, and only once.
 */
export async function addScore(
  pair: GamePair,
  playerId: number,
  calledScore: number,
  signal?: AbortSignal,
): Promise<GamePair> {
  // A game with no GUID cannot be scored: say so instead of posting a body
  // with the field missing.
  const gameGUID = guidOf(pair);

  const body = {
    gameId: pair.gameId,
    gameGUID,
    playerId,
    calledScore,
  };

  const framesIn = (game: GamePair | null) => (game?.frames ?? []).length;
  const before = framesIn(pair);

  const readBack = async () => {
    try {
      return await startGame(pair.gameId, gameGUID, signal);
    } catch {
      return null;
    }
  };

  try {
    return await postGame("GameAddScore/", body, gameGUID, signal);
  } catch (failure) {
    await new Promise((resolve) => setTimeout(resolve, 400));

    const landed = await readBack();
    if (landed && framesIn(landed) > before) return landed;

    try {
      return await postGame("GameAddScore/", body, gameGUID, signal);
    } catch (again) {
      const after = await readBack();
      if (after && framesIn(after) > before) return after;
      throw again;
    }
  }
}

/** `ChangeFrameParams` is PascalCase, unlike `AddScoreParams`. */
export function changeFrame(
  pair: GamePair,
  frameId: number,
  playerId: number,
  calledScore: number,
  signal?: AbortSignal,
): Promise<GamePair> {
  const gameGUID = guidOf(pair);
  return postGame(
    "GameChangeFrame/",
    {
      GameId: pair.gameId,
      GameGUID: gameGUID,
      FrameId: frameId,
      PlayerId: playerId,
      CalledScore: calledScore,
    },
    gameGUID,
    signal,
  );
}

/** `DeleteFrameParams` is PascalCase as well. */
export function deleteFrame(
  pair: GamePair,
  frameId: number,
  signal?: AbortSignal,
): Promise<GamePair> {
  const gameGUID = guidOf(pair);
  return postGame(
    "GameDeleteFrame/",
    { GameId: pair.gameId, GameGUID: gameGUID, FrameId: frameId },
    gameGUID,
    signal,
  );
}

/** `RemoveLastScoreParams` is camelCase. */
export function undoLastScore(
  pair: GamePair,
  signal?: AbortSignal,
): Promise<GamePair> {
  const gameGUID = guidOf(pair);
  return postGame(
    "GameUndoLastScore/",
    { gameId: pair.gameId, gameGUID },
    gameGUID,
    signal,
  );
}

/**
 * Sign a game off. Answers success/failure rather than a game, and there is no
 * un-approve, so the caller must ask first.
 */
export async function approveGame(
  pair: GamePair,
  signal?: AbortSignal,
): Promise<void> {
  const { ok, status, text } = await send(
    "GameApprove/",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // Read by the site Worker to ping the event's leaderboard after approval.
        "X-Ringer-Event": String(pair.eventId),
      },
      body: JSON.stringify({ gameId: pair.gameId }),
    },
    signal,
  );
  if (!ok) throw new Error(`eShoe answered ${status} for GameApprove/ ${text}`.trim());
}

/** The event's leaderboard, as the HTML page eShoe serves for it. */
export async function leaderBoard(
  tournament: string,
  signal?: AbortSignal,
): Promise<string> {
  const { ok, status, text } = await send(
    `EventLeaderBoard/${encodeURIComponent(tournament)}`,
    {},
    signal,
  );
  if (!ok) throw new Error(`eShoe answered ${status} for the leaderboard`);
  return text;
}

export type EventDetails = { name: string; director: string };

const DETAILS_TTL_MS = 300_000;
const detailsMemory = new Map<string, { at: number; value: EventDetails }>();

const plainText = (html: string): string =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();

/**
 * The event's name and director, as its public page prints them.
 *
 * The JSON API carries the name only per game, so the page is read through the
 * same `/eshoe-web` proxy the live scores use. When it cannot be read the last
 * answer this tab saw is used, and failing that the name is empty — a share
 * sheet without a name is still a working code.
 */
export async function eventDetails(
  eventId: string,
  signal?: AbortSignal,
): Promise<EventDetails> {
  const key = `ringer.event.${eventId}`;
  const fresh = detailsMemory.get(key);
  if (fresh && Date.now() - fresh.at < DETAILS_TTL_MS) return fresh.value;

  const stored = (): EventDetails | null => {
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return null;
      const kept = JSON.parse(raw) as { value: EventDetails };
      detailsMemory.set(key, { at: Date.now(), value: kept.value });
      return kept.value;
    } catch {
      return null;
    }
  };

  try {
    const response = await fetch(
      `/eshoe-web/Home/EventSearch/Event/${encodeURIComponent(eventId)}`,
      { signal, headers: { Accept: "text/html" } },
    );
    if (!response.ok) throw new Error(`eShoe answered ${response.status} for the event`);

    const html = await response.text();
    const name = /<h4>\s*Event:\s*<span[^>]*>([\s\S]*?)<\/span>/i.exec(html)?.[1] ?? "";
    const director = /Director\s*<\/th>\s*<td>([\s\S]*?)<\/td>/i.exec(html)?.[1] ?? "";

    const value: EventDetails = { name: plainText(name), director: plainText(director) };
    detailsMemory.set(key, { at: Date.now(), value });
    try {
      sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), value }));
    } catch {
      // Storage is a fallback, not a requirement.
    }
    return value;
  } catch (failure) {
    if (failure instanceof DOMException && failure.name === "AbortError") throw failure;
    return stored() ?? { name: "", director: "" };
  }
}

/** How an inning is scored: cancellation, count-all, or not known yet. */
export type ScoringMethod = "cancellation" | "count-all" | "unknown";

const SCORING_TTL_MS = 300_000;
const scoringMemory = new Map<string, { at: number; value: ScoringMethod }>();

/**
 * Whether the event uses cancellation or count-all scoring.
 *
 * The JSON API does not say: `EventClasses` carries only `endAtShoesPoints` and
 * `gameEndFormat`, and a count-all event still reports `gameEndFormat: 1`. What
 * does say is eShoe's own event page — `Format | Singles`, `Scoring | Count All`
 * — which is public, so it is read through the same `/eshoe-web` proxy that
 * serves the live page. When it cannot be read the last answer this tab saw is
 * used, and failing that the method is unknown and the calls stay as they are.
 */
export async function eventScoring(
  eventId: string,
  signal?: AbortSignal,
): Promise<ScoringMethod> {
  const key = `ringer.scoring.${eventId}`;
  const fresh = scoringMemory.get(key);
  if (fresh && Date.now() - fresh.at < SCORING_TTL_MS) return fresh.value;

  const read = (): ScoringMethod | null => {
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return null;
      const kept = JSON.parse(raw) as { at: number; value: ScoringMethod };
      scoringMemory.set(key, kept);
      return kept.value;
    } catch {
      return null;
    }
  };

  try {
    const response = await fetch(
      `/eshoe-web/Home/EventSearch/Event/${encodeURIComponent(eventId)}`,
      { signal, headers: { Accept: "text/html" } },
    );
    if (!response.ok) throw new Error(`eShoe answered ${response.status} for the event page`);

    const page = (await response.text())
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/\s+/g, " ");

    const found = /Scoring\s*(Count\s*-?\s*All|Cancellation)/i.exec(page);
    if (!found) return "unknown";

    const value: ScoringMethod = /^count/i.test(found[1]) ? "count-all" : "cancellation";
    scoringMemory.set(key, { at: Date.now(), value });
    try {
      sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), value }));
    } catch {
      // Storage is a fallback, not a requirement.
    }
    return value;
  } catch (failure) {
    if (failure instanceof DOMException && failure.name === "AbortError") throw failure;
    return read() ?? "unknown";
  }
}
