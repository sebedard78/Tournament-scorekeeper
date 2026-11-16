/**
 * Who pitches first in each inning, per NHPA Rule 7.
 *
 * Two rotations matter to a scorekeeper. Under cancellation play the next
 * inning's first pitch goes to whoever scored it, and to whoever pitched last
 * when nobody scored. Alternate first pitch — required for count-all games and
 * standard for handicap games — is NHPA rule 7 Section A-2(a), the pattern the
 * book recommends and the one most tournaments use: the contestant on the left
 * opens the game, and from then on each contestant pitches first twice in a
 * row — innings 1, then 4-5, 8-9, 12-13 for one; 2-3, 6-7, 10-11 for the other.
 */

export type Side = 1 | 2;
export type PitchRule = "cancellation" | "alternate";

/** An inning as the scoresheet lines it up: what each side scored. */
export type InningPoints = { p1Points: number; p2Points: number };

const other = (side: Side): Side => (side === 1 ? 2 : 1);

/**
 * Alternate first pitch for one inning.
 *
 * Inning 1 belongs to whoever won the flip; after that the innings pair up —
 * 2-3, 4-5, 6-7 — and the pair starting with an odd number hands the first
 * pitch to the other contestant. So a game that opens on the left runs
 * 1, 2, 2, 1, 1, 2, 2, 1, 1.
 */
function alternateFirst(inning: number, start: Side): Side {
  if (inning <= 1) return start;
  const pair = Math.ceil((inning - 1) / 2);
  return pair % 2 === 1 ? other(start) : start;
}

/**
 * The first pitcher of every inning: the innings already played, in order, then
 * the one about to be pitched — so one more entry than there are innings.
 */
export function pitchOrder(
  innings: InningPoints[],
  start: Side,
  rule: PitchRule,
): Side[] {
  const order: Side[] = [];
  let first = start;

  for (let index = 0; index <= innings.length; index += 1) {
    if (rule === "alternate") {
      first = alternateFirst(index + 1, start);
    } else if (index > 0) {
      const played = innings[index - 1];
      if (played.p1Points > played.p2Points) {
        first = 1;
      } else if (played.p2Points > played.p1Points) {
        first = 2;
      } else {
        // Nobody scored, so whoever pitched last pitches first this time.
        first = other(first);
      }
    }
    order.push(first);
  }

  return order;
}

/**
 * The innings a game has already played, as the scoresheet lines them up: one
 * frame each under cancellation, two halves of an inning under count-all.
 *
 * The board needs this to say who pitches next, and it can read it from the
 * game alone — no scoresheet required.
 */
export function inningsPlayed(
  frames:
    | { frameId: number; p1Points: number; p2Points: number }[]
    | null
    | undefined,
  countAll: boolean,
): InningPoints[] {
  const ordered = [...(frames ?? [])].sort((a, b) => a.frameId - b.frameId);
  if (!countAll) {
    return ordered.map((frame) => ({
      p1Points: frame.p1Points,
      p2Points: frame.p2Points,
    }));
  }

  const innings: InningPoints[] = [];
  for (let index = 0; index < ordered.length; index += 2) {
    const halves = ordered.slice(index, index + 2);
    innings.push({
      p1Points: halves.reduce((total, frame) => total + frame.p1Points, 0),
      p2Points: halves.reduce((total, frame) => total + frame.p2Points, 0),
    });
  }
  return innings;
}

/**
 * Who pitched first in inning 1, per game.
 *
 * It is the flip of a shoe that decides this, so it cannot be worked out from
 * the frames after the fact — it has to be remembered. Losing it (another
 * device, cleared storage) falls back to the first player, which Flip corrects.
 */
const storageKey = (gameGUID: string) => `ringer.firstPitch.${gameGUID}`;

export function readStartPitch(gameGUID: string): Side {
  try {
    return localStorage.getItem(storageKey(gameGUID)) === "2" ? 2 : 1;
  } catch {
    return 1;
  }
}

export function saveStartPitch(gameGUID: string, side: Side): void {
  try {
    localStorage.setItem(storageKey(gameGUID), String(side));
  } catch {
    // A forgotten flip is not worth failing a score over.
  }
}
