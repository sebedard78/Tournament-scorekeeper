/**
 * Scores as eShoe's public "games in progress" page prints them.
 *
 * The JSON API has no query that returns current scores — `GameStart` is the
 * only one, and it is an action — so the display refreshes from this
 * server-rendered table instead. It is a plain GET with no write path.
 */
import type { GamePair } from "./eshoe";

export type LiveRow = {
  classLabel: string;
  game: number;
  court: number;
  player: string;
  shoes: number;
  ringers: number;
  score: number;
};

const TIMEOUT_MS = 15_000;

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'");
}

function text(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, ""))
    .replace(/\s+/g, " ")
    .trim();
}

function toCount(html: string): number {
  const digits = text(html).replace(/[^0-9-]/g, "");
  if (!digits || digits === "-") return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Every `<tr>` in the fragment, split into its `<td>` markup. */
function tableRows(html: string): string[][] {
  const rows: string[][] = [];
  const rowPattern = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let row: RegExpExecArray | null;
  while ((row = rowPattern.exec(html)) !== null) {
    const cells: string[] = [];
    const cellPattern = /<td[^>]*>([\s\S]*?)<\/td>/gi;
    let cell: RegExpExecArray | null;
    while ((cell = cellPattern.exec(row[1])) !== null) {
      cells.push(cell[1]);
    }
    if (cells.length > 0) rows.push(cells);
  }
  return rows;
}

/**
 * The table repeats class/game/court on every row, but a continuation row can
 * leave them blank, so the last values are carried forward.
 */
export function parseLiveRows(html: string): LiveRow[] {
  const rows: LiveRow[] = [];
  let previous = { classLabel: "", game: 0, court: 0 };

  for (const cells of tableRows(html)) {
    if (cells.length < 7) continue;
    const player = text(cells[3]);
    if (!player) continue;

    const classLabel = text(cells[0]) || previous.classLabel;
    const game = toCount(cells[1]) || previous.game;
    const court = toCount(cells[2]) || previous.court;
    previous = { classLabel, game, court };

    rows.push({
      classLabel,
      game,
      court,
      player,
      shoes: toCount(cells[4]),
      ringers: toCount(cells[5]),
      score: toCount(cells[6]),
    });
  }

  return rows;
}

/** Every pitcher row currently printed for one class of one event. */
export async function fetchLiveRows(
  eventId: string,
  eventClassId: number,
  signal?: AbortSignal,
): Promise<LiveRow[]> {
  const params = new URLSearchParams({
    EventId: eventId,
    PlayerId: "0",
    EventClassId: String(eventClassId),
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const forward = () => controller.abort();
  signal?.addEventListener("abort", forward);

  try {
    const response = await fetch(
      `/eshoe-web/Home/FeaturedEvents/GamesInProgressPartial?${params}`,
      { signal: controller.signal, headers: { Accept: "text/html" } },
    );
    if (!response.ok) {
      throw new Error(`eShoe's live page answered ${response.status}`);
    }
    return parseLiveRows(await response.text());
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      if (signal?.aborted) throw error;
      throw new Error(`eShoe's live page did not answer within ${TIMEOUT_MS / 1000}s`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", forward);
  }
}

const normalise = (value: string) =>
  value.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Fold the public numbers onto the game being shown.
 *
 * Names decide the two sides, because the page lists rows in server order and
 * has no notion of "player one". Only shoes, ringers and points are taken —
 * approval and the GUID stay as the API reported them.
 */
export function applyLiveRows(pair: GamePair, rows: LiveRow[]): GamePair {
  const court = Number(pair.court);
  const onCourt = rows.filter(
    (row) => row.court === court && row.game === pair.game,
  );
  if (onCourt.length === 0) return pair;

  const p1 = onCourt.find(
    (row) => normalise(row.player) === normalise(pair.p1FullName),
  );
  const p2 = onCourt.find(
    (row) => normalise(row.player) === normalise(pair.p2FullName),
  );

  return {
    ...pair,
    p1Shoes: p1 ? p1.shoes : pair.p1Shoes,
    p1Ringers: p1 ? p1.ringers : pair.p1Ringers,
    p1Points: p1 ? p1.score : pair.p1Points,
    p2Shoes: p2 ? p2.shoes : pair.p2Shoes,
    p2Ringers: p2 ? p2.ringers : pair.p2Ringers,
    p2Points: p2 ? p2.score : pair.p2Points,
  };
}
