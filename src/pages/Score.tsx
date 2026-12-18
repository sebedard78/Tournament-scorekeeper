import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  CALLED_SCORES,
  addScore,
  approveGame,
  attempt,
  changeFrame,
  classCourts,
  courtGames,
  eventClasses,
  eventScoring,
  startGame,
  undoLastScore,
  type CourtGame,
  type EventClass,
  type Frame,
  type GamePair,
  type ScoringMethod,
} from "../lib/eshoe";
import { EMPTY_SLOT, loadedGames, readSlots, saveSlot, type Slot } from "../lib/slots";
import {
  pitchOrder,
  readStartPitch,
  saveStartPitch,
  type PitchRule,
  type Side,
} from "../lib/firstPitch";
import {
  BOARD_DISPLAY_ENABLED,
  RULE_29_POINTS,
  endRule,
  isConfigured,
  loadSettings,
  panelCount,
} from "../lib/settings";

const message = (failure: unknown) =>
  failure instanceof Error ? failure.message : String(failure);

/**
 * How often a loaded game is re-read.
 *
 * Two scorekeepers can work the same game from different devices, and eShoe
 * never pushes, so the panel reads the game again on a timer. Long on purpose:
 * every re-read costs a call through the eShoe proxy, and a tournament day has
 * many devices on the same page. An approved game is not re-read again; the
 * panel waits for the next game to load. A hidden tab does not re-read at
 * all; it reads straight away when it comes back to the front.
 */
const REFRESH_MS = 90_000;

/** eShoe's ringer percentage: ringers pitched over shoes pitched. */
const ringPercent = (ringers: number, shoes: number) =>
  shoes > 0 ? `${((ringers / shoes) * 100).toFixed(1)}%` : "—";

/** One scoresheet row: a cancellation frame, or the two halves of an inning. */
type SheetRow = {
  key: string;
  frames: Frame[];
  p1Ringers: string;
  p1Points: number;
  p1Score: number;
  shoes: number;
  p2Ringers: string;
  p2Points: number;
  p2Score: number;
};

/**
 * Did this half hold a call for that side?
 *
 * A call with no ringers ("1 Point") is still a call, so a mark alone is not
 * enough — points count too. Only a half with neither is the other player's.
 */
const calledFor = (frame: Frame, side: 1 | 2) => {
  const marks = side === 1 ? frame.p1Ringers : frame.p2Ringers;
  const points = side === 1 ? frame.p1Points : frame.p2Points;
  return (marks !== "-" && marks !== "") || points !== 0;
};

/**
 * Join the two frames a count-all inning arrives as.
 *
 * eShoe stamps every call as its own frame, and a count-all call credits only
 * the caller — two shoes, their ringers, their points — so an inning lands as
 * two frames, one per player. Each side's marks therefore come from the half
 * that has them, and the running scores from the later half.
 */
function mergeHalves(halves: Frame[]): SheetRow {
  const [first, second] = halves;
  const last = second ?? first;
  const side = (which: 1 | 2) => {
    const called = halves.find((half) => calledFor(half, which)) ?? first;
    const ringers = which === 1 ? called.p1Ringers : called.p2Ringers;
    const points = which === 1 ? called.p1Points : called.p2Points;
    return { ringers: ringers || "-", points };
  };
  const one = side(1);
  const two = side(2);

  return {
    key: `f${first.frameId}`,
    frames: halves,
    p1Ringers: one.ringers,
    p1Points: one.points,
    p1Score: last.p1Score,
    shoes: last.shoes,
    p2Ringers: two.ringers,
    p2Points: two.points,
    p2Score: last.p2Score,
  };
}

/**
 * What the ten buttons will do when pressed: score the selected player, or
 * replace an existing frame's call.
 */
type Target =
  | { kind: "player"; playerId: number }
  | { kind: "frame"; frameId: number; playerId: number; frameNumber: number };

/**
 * Score entry: two games side by side, each with its own picker and scoresheet
 * but only one set of the ten calls.
 *
 * To score, click the player on that panel and then the call — the buttons act
 * on the player who is selected, so twenty calls fit where forty used to. Click
 * a row of the scoresheet as well and the same buttons replace that frame.
 *
 * All arithmetic is the server's: every press sends a call and renders the game
 * that comes back.
 */
export default function Score() {
  const settings = useMemo(() => loadSettings(), []);
  const configured = isConfigured(settings);

  const [classes, setClasses] = useState<EventClass[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [scoring, setScoring] = useState<ScoringMethod>("unknown");

  useEffect(() => {
    if (!configured) return;
    let cancelled = false;
    setProblem(null);
    eventClasses(settings.eventId.trim())
      .then((list) => {
        if (!cancelled) setClasses(list);
      })
      .catch((failure) => {
        if (!cancelled) setProblem(message(failure));
      });
    return () => {
      cancelled = true;
    };
  }, [configured, settings.eventId, round]);

  // Read from eShoe's own event page: the API does not carry the scoring method.
  useEffect(() => {
    if (!configured) return;
    let cancelled = false;
    eventScoring(settings.eventId.trim())
      .then((method) => {
        if (!cancelled) setScoring(method);
      })
      .catch(() => {
        // Unreadable: the ten cancellation calls stay on screen.
      });
    return () => {
      cancelled = true;
    };
  }, [configured, settings.eventId, round]);

  if (!configured) {
    return (
      <div className="notice">
        <p>No tournament is set up yet.</p>
        <Link className="button button-primary" to="/">
          Open System Setup
        </Link>
        <p>
          <Link className="button" to="/practice">
            Practice game
          </Link>
        </p>
      </div>
    );
  }

  // Setup decides how many games are being scored: one, two, or up to four.
  // Past two, the panels keep the size they have in the two-up layout and the
  // screen scrolls, because a smaller panel is not worth scoring on.
  const panels = panelCount(settings);
  const layout =
    panels === 1
      ? "score-screen score-screen-single"
      : panels === 2
        ? "score-screen score-screen-pair"
        : "score-screen score-screen-pair score-screen-multi";

  const panel = (index: number) => (
    <GamePanel
      key={index}
      index={index}
      classes={classes}
      eventId={settings.eventId.trim()}
      scoring={scoring}
    />
  );
  const indexes = Array.from({ length: panels }, (_, index) => index);

  return (
    <div className={layout}>
      {problem ? (
        <p className="reply reply-bad score-problem">
          {problem}
          <button
            type="button"
            className="button button-tiny"
            onClick={() => setRound((current) => current + 1)}
          >
            Retry
          </button>
        </p>
      ) : null}
      {/* Past two games the panels are grouped two to a page, so each keeps the
          size it has when two are on screen and the third is a scroll away. */}
      {panels <= 2
        ? indexes.map(panel)
        : Array.from({ length: Math.ceil(panels / 2) }, (_, page) => (
            <div className="score-page" key={`page-${page}`}>
              {indexes.slice(page * 2, page * 2 + 2).map(panel)}
            </div>
          ))}
    </div>
  );
}

function GamePanel({
  index,
  classes,
  eventId,
  scoring,
}: {
  index: number;
  classes: EventClass[];
  eventId: string;
  scoring: ScoringMethod;
}) {
  const memory = useRef<Slot>(readSlots()[index] ?? { ...EMPTY_SLOT });

  const [classId, setClassId] = useState<number | null>(memory.current.classId);
  const [courts, setCourts] = useState<number[]>([]);
  const [court, setCourt] = useState<number | null>(memory.current.court);
  const [draw, setDraw] = useState<CourtGame[]>([]);
  const [gameId, setGameId] = useState<number | null>(memory.current.gameId);

  const [pair, setPair] = useState<GamePair | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  // Counts this panel's own writes, so a read that started before one of them
  // cannot put the older game back on screen when it lands.
  const wrote = useRef(0);

  // Count-all lets both players score in every inning and has no dead ringers,
  // so only the six calls that describe a real score apply. Cancellation keeps
  // all ten, the four "dead" calls included.
  const countAll = scoring === "count-all";
  const calls = countAll ? CALLED_SCORES.slice(0, 6) : CALLED_SCORES;

  // The scoresheet follows the game: the newest frame is always in view.
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const sheetPinned = useRef(true);
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const restore = () => {
      document.body.classList.remove("printing-one");
      sectionRef.current?.classList.remove("print-only");
    };
    window.addEventListener("afterprint", restore);
    return () => window.removeEventListener("afterprint", restore);
  }, []);

  // Pick up the game this panel had when the scorekeeper last left the screen —
  // including after a trip to the scoreboard and back, where the component is
  // mounted again from scratch.
  useEffect(() => {
    const stored = memory.current;
    if (!stored.gameId || !stored.gameGUID) return;
    let cancelled = false;
    setLoading(true);
    attempt(() => startGame(stored.gameId as number, stored.gameGUID as string))
      .then((game) => {
        if (cancelled) return;
        setPair(game);
        // Restoring a panel must not arm anyone either.
        setTarget(null);
      })
      .catch((failure) => {
        if (!cancelled) setError(message(failure));
      })
      .finally(() => {
        restorePending.current = false;
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // Once per panel mount; `memory` never changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The slot remembers the game this panel has loaded, and the guid goes with
  // that game only: a guid left over from the last one would be sent with the
  // next game's id and the restore would fail. A guid still being restored is
  // kept until this panel's own read answers, so the save below cannot wipe a
  // restore that is in flight.
  const restorePending = useRef(Boolean(memory.current.gameGUID));

  useEffect(() => {
    // The game that is loaded is the one this panel remembers — not whatever the
    // picker happens to be showing — so a trip to another screen and back lands
    // on it.
    if (pair) {
      saveSlot(index, { classId, court, gameId: pair.gameId, gameGUID: pair.gameGUID });
      return;
    }
    // Nothing loaded: a restore still in flight keeps the guid it is reading,
    // and a panel that was closed forgets its game along with it.
    const previous = readSlots()[index] ?? EMPTY_SLOT;
    saveSlot(index, {
      classId,
      court,
      gameId,
      gameGUID:
        restorePending.current && previous.gameId === gameId ? previous.gameGUID : null,
    });
  }, [index, classId, court, gameId, pair?.gameId, pair?.gameGUID]);

  useEffect(() => {
    if (classes.length === 0) return;
    // A remembered class that this event no longer has falls back to the first.
    setClassId((current) =>
      current !== null && classes.some((entry) => entry.eventClassId === current)
        ? current
        : classes[0].eventClassId,
    );
  }, [classes]);

  useEffect(() => {
    if (classId === null) return;
    let cancelled = false;
    setListError(null);
    classCourts(classId)
      .then((list) => {
        if (cancelled) return;
        setCourts(list);
        // Coming back to this screen keeps the court the panel had; changing
        // class moves to the first court of the new one.
        setCourt((current) =>
          current !== null && list.includes(current) ? current : (list[0] ?? null),
        );
      })
      .catch((failure) => {
        if (!cancelled) setListError(`Courts: ${message(failure)}`);
      });
    return () => {
      cancelled = true;
    };
  }, [classId, round]);

  useEffect(() => {
    if (classId === null || court === null) return;
    let cancelled = false;
    setListError(null);
    courtGames(classId, court)
      .then((list) => {
        if (cancelled) return;
        setDraw(list);
        // The game the panel had stays picked when this court still has it, so
        // a trip to another screen and back lands on the same game.
        setGameId((current) =>
          current !== null && list.some((entry) => entry.gameId === current)
            ? current
            : (list[0]?.gameId ?? null),
        );
      })
      .catch((failure) => {
        if (!cancelled) setListError(`Games: ${message(failure)}`);
      });
    return () => {
      cancelled = true;
    };
  }, [classId, court, round]);

  const load = async () => {
    const entry = draw.find((game) => game.gameId === gameId);
    if (!entry) return;
    setLoading(true);
    setError(null);
    setConfirmApprove(false);
    try {
      const game = await attempt(() => startGame(entry.gameId, entry.gameGUID));
      setPair(game);
      // Nobody is selected until the scorekeeper picks a player. Every call
      // button stays dead until then, so a stray press cannot score anyone.
      setTarget(null);
      setHint(null);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setLoading(false);
    }
  };

  const submit = async (call: (game: GamePair) => Promise<GamePair>) => {
    if (!pair) return false;
    wrote.current += 1;
    setBusy(true);
    setError(null);
    try {
      setPair(await call(pair));
      return true;
    } catch (failure) {
      setError(message(failure));
      return false;
    } finally {
      setBusy(false);
    }
  };

  // A game loaded on this panel is re-read on a timer, because another device
  // may be scoring the same game and eShoe has no way to say so. The read is
  // silent: a failure leaves the scoresheet as it stands and the next one
  // catches up, and it never runs while a call of our own is in flight.
  const pollGameId = pair?.gameId ?? null;
  const pollGUID = pair?.gameGUID ?? "";
  const pollApproved = pair?.approved === true;

  useEffect(() => {
    if (pollGameId === null || !pollGUID || pollApproved || busy || loading) return;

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
      if (running || stopped) return;
      running = true;
      const seq = wrote.current;
      try {
        const game = await startGame(pollGameId, pollGUID, controller.signal);
        if (stopped || wrote.current !== seq) return;
        // Frames can arrive empty from a hiccup; an empty answer is not a
        // reason to blank a scoresheet that has calls on it.
        setPair((current) =>
          current && !game.frames && current.frames?.length
            ? { ...game, frames: current.frames }
            : game,
        );
      } catch {
        // Not worth a message — the next read is 90 seconds away.
      } finally {
        running = false;
        schedule();
      }
    };

    // A hidden tab or a phone that was asleep does not poll: every read is a
    // proxy call. Coming back to the screen reads straight away.
    const onVisible = () => {
      if (stopped) return;
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
      if (document.visibilityState === "visible") void tick();
    };

    document.addEventListener("visibilitychange", onVisible);
    schedule();

    return () => {
      stopped = true;
      controller.abort();
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pollGameId, pollGUID, pollApproved, busy, loading]);

  const press = async (calledScore: number) => {
    if (!pair || !target || busy || pair.approved || gameOverRef.current) return;
    const chosen = target;
    const ok = await submit((game) =>
      chosen.kind === "frame"
        ? changeFrame(game, chosen.frameId, chosen.playerId, calledScore)
        : addScore(game, chosen.playerId, calledScore),
    );
    // The player is deselected after every call that lands, so the next score
    // is always a deliberate choice instead of inheriting the last one.
    if (ok) setTarget(null);
  };

  const approve = async () => {
    if (!pair) return;
    if (!confirmApprove) {
      setConfirmApprove(true);
      return;
    }
    setConfirmApprove(false);
    wrote.current += 1;
    setBusy(true);
    setError(null);
    try {
      await approveGame(pair);
      setPair({ ...pair, approved: true });
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    // Closing the panel forgets the game as well, guid and all.
    restorePending.current = false;
    setPair(null);
    setTarget(null);
    setHint(null);
    setError(null);
    setConfirmApprove(false);
  };

  const frames = useMemo(
    () => [...(pair?.frames ?? [])].sort((a, b) => a.frameId - b.frameId),
    [pair],
  );

  // A count-all inning is two frames, one per player; the sheet shows one row
  // for it. Cancellation calls describe the whole inning, so their frames are
  // already one row each.
  const sheetRows = useMemo<SheetRow[]>(() => {
    if (!countAll) {
      return frames.map((frame) => ({
        key: `f${frame.frameId}`,
        frames: [frame],
        p1Ringers: frame.p1Ringers,
        p1Points: frame.p1Points,
        p1Score: frame.p1Score,
        shoes: frame.shoes,
        p2Ringers: frame.p2Ringers,
        p2Points: frame.p2Points,
        p2Score: frame.p2Score,
      }));
    }

    const rows: SheetRow[] = [];
    for (let index = 0; index < frames.length; index += 2) {
      // eShoe's frame count is both sides' shoes, while the sheet's column is
      // the shoes one side has pitched — two for each inning it has played.
      rows.push({
        ...mergeHalves(frames.slice(index, index + 2)),
        shoes: (rows.length + 1) * 2,
      });
    }
    return rows;
  }, [countAll, frames]);

  // eShoe credits two shoes to both players for every call it receives, and a
  // count-all inning arrives as two calls, so eShoe ends up reading double the
  // shoes pitched. Correcting that is a hand edit in eShoe, and this is the
  // number to type: the shoes one side has actually pitched.
  const eshoeShoes = sheetRows.length * 2;
  const eshoeShoesMatch =
    pair !== null && pair.p1Shoes === eshoeShoes && pair.p2Shoes === eshoeShoes;

  // A game ends at the points set for its class in Setup, or at the shoes,
  // whichever comes first. Both numbers are read from the sheet rather than
  // from eShoe's counters: a count-all game has eShoe reading double the shoes
  // pitched. A level game either stands or plays extra innings, per the class.
  const config = useMemo(() => loadSettings(), []);
  const ends = useMemo(
    () => endRule(config, pair?.eventClassId),
    [config, pair?.eventClassId],
  );
  const shoesPitched = eshoeShoes;
  const p1Points = pair?.p1Points ?? 0;
  const p2Points = pair?.p2Points ?? 0;
  const leadingPoints = Math.max(p1Points, p2Points);
  const level = p1Points === p2Points;
  const endLabel = [
    ends.points === null ? null : `${ends.points} points`,
    ends.shoes === null ? null : `${ends.shoes} shoes`,
  ]
    .filter(Boolean)
    .join(" or ");
  const reachedPoints = ends.points !== null && leadingPoints >= ends.points;
  const reachedShoes = ends.shoes !== null && shoesPitched >= ends.shoes;

  // The 29-point rule: once the shoes are in with both players on 29 or more,
  // the shoe limit stops deciding the game and it plays straight on to the
  // point limit. The two-inning tiebreak does not apply there — that belongs to
  // a game that is level when the shoes run out.
  const bothOver29 = Math.min(p1Points, p2Points) >= RULE_29_POINTS;
  const shoesDropped = ends.rule29 && reachedShoes && bothOver29;
  const limitReached = reachedPoints || (reachedShoes && !shoesDropped);

  // The tiebreak: two innings counted from the inning in which a limit first
  // arrived, and only when the game was level at that inning.
  const extraStartRow = (() => {
    if (ends.points === null && ends.shoes === null) return null;
    for (let index = 0; index < sheetRows.length; index += 1) {
      const row = sheetRows[index];
      const lead = Math.max(row.p1Score, row.p2Score);
      const hit =
        (ends.points !== null && lead >= ends.points) ||
        (ends.shoes !== null && (index + 1) * 2 >= ends.shoes);
      if (hit) return index + 1;
    }
    return null;
  })();
  const limitRow = extraStartRow === null ? null : sheetRows[extraStartRow - 1];
  const tieAtLimit =
    !shoesDropped &&
    limitRow !== null &&
    limitRow.p1Score === limitRow.p2Score;
  const extraRows = tieAtLimit
    ? Math.max(0, sheetRows.length - (extraStartRow ?? 0))
    : 0;
  const inExtraInnings = extraRows > 0;
  const blockDone = !inExtraInnings || extraRows % 2 === 0;

  // A game is decided by a limit, or — once the 29 rule has lifted the shoe
  // limit — by one player leading, or by reaching the point limit. A tie only
  // stands when Ties is on and there is no tiebreak in play.
  const decided = shoesDropped
    ? !level && (ends.points === null || reachedPoints)
    : limitReached;
  const gameOver =
    decided && blockDone && (shoesDropped || !level || ends.ties);
  const needsExtraInnings = !gameOver && level && (limitReached || shoesDropped);
  const winner =
    p1Points > p2Points ? pair?.p1FullName ?? "" : pair?.p2FullName ?? "";

  // The call buttons are disabled while a game is over, and press() checks the
  // same flag: a tap that was already in flight when the last call landed must
  // not slip a point past the limit.
  const gameOverRef = useRef(gameOver);
  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  // Count-all and handicap games run alternate first pitch whichever contestant
  // scored; an ordinary game runs cancellation. Handicap is read from the
  // players themselves, since eShoe sends no flag for the game.
  const handicap =
    (pair?.p1Handicap ?? 0) > 0 || (pair?.p2Handicap ?? 0) > 0;
  const pitchRule: PitchRule =
    countAll || handicap ? "alternate" : "cancellation";

  const [startSide, setStartSide] = useState<Side>(1);

  // A game's flip is read once, when it is loaded; scoring never re-reads it.
  useEffect(() => {
    if (!pair?.gameGUID) return;
    setStartSide(readStartPitch(pair.gameGUID));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pair?.gameGUID]);

  const order = useMemo(
    () => pitchOrder(sheetRows, startSide, pitchRule),
    [sheetRows, startSide, pitchRule],
  );
  const inning = sheetRows.length + 1;
  const firstSide = order[order.length - 1];
  const firstPitcher = (firstSide === 1 ? pair?.p1FullName : pair?.p2FullName) ?? "";

  // The scoresheet is the record of what was pitched, so the opening flip is
  // the one thing that cannot be recomputed from it.
  const flipFirstPitch = () => {
    const next: Side = startSide === 1 ? 2 : 1;
    setStartSide(next);
    if (pair) saveStartPitch(pair.gameGUID, next);
  };

  // Keep the newest frame in view. The sheet stays pinned to the bottom while
  // the scorekeeper has not scrolled up, and re-flows (a picker opening, the
  // phone turning) do not push the latest frame out of sight.
  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return undefined;

    const toBottom = () => {
      sheet.scrollTop = sheet.scrollHeight;
    };
    const onScroll = () => {
      sheetPinned.current =
        sheet.scrollHeight - sheet.clientHeight - sheet.scrollTop < 24;
    };

    sheet.addEventListener("scroll", onScroll, { passive: true });

    // The address bar and the on-screen keyboard resize this element dozens of
    // times while they animate. Re-pinning on every one of those would mean a
    // layout read and write per frame, so coalesce them and skip the noise.
    let lastHeight = sheet.clientHeight;
    let queued = 0;
    const observer = new ResizeObserver(() => {
      if (queued) return;
      queued = requestAnimationFrame(() => {
        queued = 0;
        const height = sheet.clientHeight;
        if (Math.abs(height - lastHeight) < 2) return;
        lastHeight = height;
        if (sheetPinned.current) toBottom();
      });
    });
    observer.observe(sheet);

    return () => {
      if (queued) cancelAnimationFrame(queued);
      sheet.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const sheet = sheetRef.current;
    if (sheet && sheetPinned.current) sheet.scrollTop = sheet.scrollHeight;
  }, [sheetRows.length, pair?.gameId]);

  const nameOf = (playerId: number) =>
    playerId === pair?.p1PlayerId ? pair.p1FullName : (pair?.p2FullName ?? "");

  const selectFrame = (frame: Frame, frameNumber: number) => {
    if (!pair) return;
    if (countAll) {
      // A count-all row is two frames; which one to replace is ambiguous, so
      // corrections go through Undo Last Score instead of guessing.
      setHint("In count-all a row is two calls — use Undo Last Score to take one back.");
      return;
    }
    if (!target) {
      // A frame belongs to one of the two players, so replacing one needs a
      // player chosen first — guessing p1 is exactly how wrong calls happen.
      setHint("Pick a player first, then tap the frame to replace.");
      return;
    }
    setTarget({ kind: "frame", frameId: frame.frameId, playerId: target.playerId, frameNumber });
    setHint(null);
  };

  const targetText =
    hint ??
    (!target
      ? "Pick a player, then a call."
      : target.kind === "frame"
        ? `Frame ${target.frameNumber} · ${nameOf(target.playerId)} — a call replaces it.`
        : `Scoring ${nameOf(target.playerId)}`);

  // Both loaded games travel to the scoreboard, so it shows the two games being
  // scored rather than guessing at a court's current game.
  const boardHref = (() => {
    const games = loadedGames();
    if (pair?.gameGUID && !games.some((entry) => entry.gameId === pair.gameId)) {
      games.push({ gameId: pair.gameId, gameGUID: pair.gameGUID });
    }
    if (games.length === 0) return "/display";
    return `/display?${games.map((entry) => `game=${entry.gameId}:${entry.gameGUID}`).join("&")}`;
  })();

  // Printing a panel marks it so the print stylesheet can hide the other one:
  // one button, one scoresheet on paper.
  const printOnlyThis = () => {
    const panel = sectionRef.current;
    if (!panel) return;
    panel.classList.add("print-only");
    document.body.classList.add("printing-one");
    window.print();
    window.setTimeout(() => {
      document.body.classList.remove("printing-one");
      panel.classList.remove("print-only");
    }, 5000);
  };

  return (
    <section
      ref={sectionRef}
      className={pair ? "game-panel" : "game-panel game-panel-empty"}
    >
      <header className="game-head">
        <div className="game-picker">
          <Picker
            caption="Class"
            name={`Game ${index + 1} class`}
            placeholder="Class"
            value={classId === null ? "" : String(classId)}
            options={classes.map((entry) => ({
              value: String(entry.eventClassId),
              label: `${entry.classCode} — ${entry.classDescription}`,
            }))}
            onPick={(value) => {
              setClassId(Number(value));
              // Another class means another court list and another draw.
              setCourt(null);
              setCourts([]);
              setDraw([]);
              setGameId(null);
            }}
          />

          <Picker
            caption="Court"
            name={`Game ${index + 1} court`}
            placeholder="Court"
            value={court === null ? "" : String(court)}
            options={courts.map((entry) => ({
              value: String(entry),
              label: `Court ${entry}`,
            }))}
            onPick={(value) => {
              setCourt(Number(value));
              setGameId(null);
            }}
          />

          <Picker
            caption="Game"
            name={`Game ${index + 1} game`}
            placeholder="Game"
            value={gameId === null ? "" : String(gameId)}
            options={draw.map((entry) => ({
              value: String(entry.gameId),
              label: `Game ${entry.game}`,
            }))}
            onPick={(value) => setGameId(Number(value))}
          />

          <button
            type="button"
            className="button button-primary"
            onClick={() => void load()}
            disabled={loading || gameId === null}
          >
            {loading ? "Loading…" : "Load"}
          </button>

          {pair ? (
            <button type="button" className="button" onClick={close}>
              Close
            </button>
          ) : null}
        </div>

        <span className="game-summary">
          {pair
            ? `${pair.classCode} · Game ${pair.game} · Court ${pair.court}${countAll ? " · Count All" : ""}${
                pair.approved ? " · Approved" : ""
              }`
            : "Pick the class, court and game, then press Load."}
        </span>
      </header>

      {listError ? (
        <p className="reply reply-bad panel-reply">
          {listError}
          <button
            type="button"
            className="button button-tiny"
            onClick={() => setRound((current) => current + 1)}
          >
            Retry
          </button>
        </p>
      ) : null}

      {error ? (
        <p className="reply reply-bad panel-reply">
          {error}
          {pair ? " — press the call again if the score did not go through." : ""}
        </p>
      ) : null}

      {pair ? (
        <>
          <div className="first-pitch">
            <span className="fp-label">Pitches first</span>
            <span className="fp-name">{firstPitcher}</span>
            <button
              type="button"
              className="button button-tiny"
              onClick={flipFirstPitch}
              title="The flip went the other way"
            >
              Flip
            </button>
            <span className="fp-rule">
              Inning {inning} ·{" "}
              {pitchRule === "alternate"
                ? handicap
                  ? "alternate first pitch (handicap)"
                  : "alternate first pitch (count all)"
                : "scorer pitches first"}
            </span>
          </div>

          {endLabel ? (
            <p
              className={
                "game-end" +
                (gameOver
                  ? " game-end-reached"
                  : needsExtraInnings
                    ? " game-end-tied"
                    : "")
              }
            >
              {gameOver
                ? level
                  ? `Game over — tied at ${p1Points} (${endLabel}) · Undo if a call was wrong`
                  : `Game over — ${winner} wins ${leadingPoints}–${Math.min(p1Points, p2Points)} (${endLabel})`
                : shoesDropped
                  ? `${level ? `Tied at ${p1Points}` : `Ahead ${leadingPoints}–${Math.min(p1Points, p2Points)}`} — no shoe limit${ends.points === null ? "" : `, plays to ${ends.points} points`}`
                  : needsExtraInnings
                    ? `Tied at ${p1Points} — extra innings, two-inning blocks (${endLabel})`
                    : inExtraInnings && !blockDone
                      ? `Ahead ${leadingPoints}–${Math.min(p1Points, p2Points)} — finish the two-inning block`
                      : `Ends at ${endLabel} · ${leadingPoints} points, ${shoesPitched} shoes`}
            </p>
          ) : null}

          <div className="game-players">
            <PlayerButton
              name={pair.p1FullName}
              points={pair.p1Points}
              ringers={pair.p1Ringers}
              shoes={pair.p1Shoes}
              handicap={pair.p1Handicap}
              forfeit={pair.p1Forfeit}
              leading={pair.p1Points > pair.p2Points}
              active={target?.playerId === pair.p1PlayerId}
              onPick={() => {
                setHint(null);
                setTarget({ kind: "player", playerId: pair.p1PlayerId });
              }}
            />
            <PlayerButton
              name={pair.p2FullName}
              points={pair.p2Points}
              ringers={pair.p2Ringers}
              shoes={pair.p2Shoes}
              handicap={pair.p2Handicap}
              forfeit={pair.p2Forfeit}
              leading={pair.p2Points > pair.p1Points}
              active={target?.playerId === pair.p2PlayerId}
              onPick={() => {
                setHint(null);
                setTarget({ kind: "player", playerId: pair.p2PlayerId });
              }}
            />
          </div>

          <div className={countAll ? "call-grid call-grid-six" : "call-grid"}>
            {calls.map((call) => (
              <button
                key={call.value}
                type="button"
                className="call-button"
                disabled={!target || busy || pair.approved || gameOver}
                onClick={() => void press(call.value)}
              >
                {call.label}
              </button>
            ))}
          </div>

          <p
            className={
              "score-target" +
              (target ? "" : " score-target-warn") +
              // Two panels, and short screens, hide this row to save height. While
              // it carries the Cancel Edit button it is the only way back out of
              // replacing a frame, so it is shown whatever the panel size.
              (hint || target?.kind === "frame" ? " score-target-live" : "")
            }
          >
            {targetText}
            {target?.kind === "frame" ? (
              <button
                type="button"
                className="button button-tiny"
                onClick={() => setTarget({ kind: "player", playerId: target.playerId })}
              >
                Cancel Edit
              </button>
            ) : null}
          </p>

          <div className="panel-actions">
            <button
              type="button"
              className="button"
              disabled={busy || pair.approved}
              onClick={() => void submit((game) => undoLastScore(game))}
            >
              <span className="label-long">Undo Last Score</span>
              <span className="label-short">Undo</span>
            </button>
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => void submit((game) => startGame(game.gameId, game.gameGUID))}
            >
              <span className="label-long">Reload Game</span>
              <span className="label-short">Reload</span>
            </button>
            <button
              type="button"
              className={confirmApprove ? "button button-warn" : "button"}
              disabled={busy || pair.approved}
              onClick={() => void approve()}
            >
              <span className="label-long">
                {pair.approved
                  ? "Game Approved"
                  : confirmApprove
                    ? "Confirm Approve Game"
                    : "Approve Game"}
              </span>
              <span className="label-short">
                {pair.approved ? "Approved" : confirmApprove ? "Confirm" : "Approve"}
              </span>
            </button>
            <button type="button" className="button" onClick={printOnlyThis}>
              <span className="label-long">Print Scoresheet</span>
              <span className="label-short">Print</span>
            </button>

            {BOARD_DISPLAY_ENABLED ? (
              <Link className="button" to={boardHref}>
                <span className="label-long">Show On Scoreboard</span>
                <span className="label-short">Scoreboard</span>
              </Link>
            ) : null}
          </div>

          {/* Only on paper: tells the printed sheet which game it is. */}
          <div className="print-head">
            <h1>Scoresheet</h1>
            <p>
              Event {eventId} · {pair.classCode} · Game {pair.game} · Court {pair.court}
              {pair.approved ? " · Approved" : ""}
            </p>
          </div>

          {/* The Windows scoresheet: left player, the shoes they have pitched,
              then the right player. No frame numbers and no names. */}
          <div className="scoresheet">
            <div className="scoresheet-scroll" ref={sheetRef}>
              {sheetRows.length === 0 ? (
                <p className="scoresheet-empty">No frames yet.</p>
              ) : (
                <table className="sheet">
                  <thead>
                    {/* Paper only: each player's name sits over their own
                        columns — left over the left half, right over the right. */}
                    <tr className="sheet-names">
                      <th colSpan={4}>
                        {pair.p1FullName}
                        {pair.p1Handicap ? ` (Hcp ${pair.p1Handicap})` : ""}
                      </th>
                      <th colSpan={3}>
                        {pair.p2FullName}
                        {pair.p2Handicap ? ` (Hcp ${pair.p2Handicap})` : ""}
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
                    {sheetRows.map((row, rowIndex) => {
                      const selected =
                        target?.kind === "frame" &&
                        row.frames.some((frame) => frame.frameId === target.frameId);
                      const tone = rowIndex % 2 === 0 ? "sheet-peach" : "sheet-green";
                      return (
                        <tr
                          key={row.key}
                          className={selected ? `${tone} sheet-selected` : tone}
                          onClick={() => selectFrame(row.frames[0], rowIndex + 1)}
                        >
                          <td>{row.p1Ringers || "-"}</td>
                          <td>{row.p1Points}</td>
                          <td>{row.p1Score}</td>
                          <td>{row.shoes}</td>
                          <td>{row.p2Ringers || "-"}</td>
                          <td>{row.p2Points}</td>
                          <td>{row.p2Score}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {/* Paper only: the game's own ringer totals, not a recount. */}
                  <tfoot className="sheet-totals">
                    <tr>
                      <td colSpan={4}>
                        Ringers {pair.p1Ringers} · Ring %{" "}
                        {ringPercent(pair.p1Ringers, pair.p1Shoes)}
                      </td>
                      <td colSpan={3}>
                        Ringers {pair.p2Ringers} · Ring %{" "}
                        {ringPercent(pair.p2Ringers, pair.p2Shoes)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
          </div>

          {/* eShoe counts two shoes for every call rather than for every
              inning, so a count-all game has to have its shoes corrected by
              hand. It appears from the moment Approve is pressed — costing a
              row of sheet, which is why it stays away while the score is being
              kept — and goes away once eShoe agrees with the sheet. */}
          {countAll && (pair.approved || confirmApprove) && !eshoeShoesMatch ? (
            <p className="eshoe-shoes">
              eShoe shoes: enter {eshoeShoes} for both players (it reads{" "}
              {frames.length * 2}).
            </p>
          ) : null}
        </>
      ) : (
        <p className="panel-empty">
          {loading ? "Loading this game…" : "Nothing loaded in this panel yet."}
        </p>
      )}
    </section>
  );
}

type PickOption = { value: string; label: string };

/**
 * A picker drawn in the page rather than the browser's own dropdown.
 *
 * A native `<select>` only works where the platform popup is allowed to open —
 * inside an embedded preview it often is not — and it cannot be given a proper
 * tap target. This opens a list of buttons instead, so choosing a class, court
 * or game works everywhere.
 */
function Picker({
  caption,
  name,
  placeholder,
  value,
  options,
  onPick,
}: {
  caption: string;
  name: string;
  placeholder: string;
  value: string;
  options: PickOption[];
  onPick: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const chosen = options.find((option) => option.value === value);

  return (
    <div className="picker">
      <span className="picker-caption">{caption}</span>
      <button
        type="button"
        className={open ? "picker-button picker-button-open" : "picker-button"}
        aria-label={name}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="picker-value">{chosen ? chosen.label : placeholder}</span>
        <span className="picker-caret">▾</span>
      </button>

      {open ? (
        <>
          <div className="picker-backdrop" onClick={() => setOpen(false)} />
          <div className="picker-menu" role="listbox" aria-label={name}>
            {options.length === 0 ? (
              <p className="picker-empty">Nothing to choose yet.</p>
            ) : (
              options.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={option.value === value}
                  className={
                    option.value === value
                      ? "picker-item picker-item-active"
                      : "picker-item"
                  }
                  onClick={() => {
                    onPick(option.value);
                    setOpen(false);
                  }}
                >
                  {option.label}
                </button>
              ))
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

function PlayerButton({
  name,
  points,
  ringers,
  shoes,
  handicap,
  forfeit,
  leading,
  active,
  onPick,
}: {
  name: string;
  points: number;
  ringers: number;
  shoes: number;
  handicap: number;
  forfeit: boolean;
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
      <span className="gp-points">{forfeit ? "FF" : points}</span>
      <span className="gp-meta">
        Shoes {shoes} · Ringers {ringers}
        {handicap ? ` · Hcp ${handicap}` : ""}
      </span>
    </button>
  );
}
