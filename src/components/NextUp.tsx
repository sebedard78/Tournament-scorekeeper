import { Link } from "react-router-dom";
import { seatGame, type CourtSeat } from "../lib/games";

const average = (value: number) =>
  Number.isFinite(value) ? `${value.toFixed(2)}%` : "—";

/**
 * Who is up next on each court.
 *
 * The draw is read court by court, and every court stands at the game that has
 * not been started yet — the one the players are waiting to hear. Played games
 * are behind it, so the board needs no scrolling and no order beyond the draw.
 *
 * The same board is drawn inside the Games screen and in its own window, so a
 * second screen can stand where the players can see it.
 */
export function NextUpBoard({
  seats,
  loading = false,
  error = null,
  onPopOut,
  link = false,
}: {
  seats: CourtSeat[];
  loading?: boolean;
  error?: string | null;
  /** Opens the board in its own window; left off in a window already. */
  onPopOut?: () => void;
  /** The Games screen is behind a PIN, so a wall board links back to it. */
  link?: boolean;
}) {
  const waiting = seats.filter((seat) => seatGame(seat) !== null).length;

  return (
    <div className="display nextup">
      <div className="display-bar">
        <span className="display-title">Next Up</span>
        <span className="display-status">
          {error
            ? "Reconnecting"
            : loading && seats.length === 0
              ? "Reading the draw…"
              : waiting === 0
                ? "Nothing on deck"
                : `${waiting} court${waiting === 1 ? "" : "s"} waiting`}
        </span>
        {onPopOut ? (
          <button type="button" className="display-pop" onClick={onPopOut}>
            Pop Out
          </button>
        ) : null}
        {link ? (
          <Link className="display-link" to="/games">
            Games
          </Link>
        ) : null}
      </div>

      {error ? <p className="display-error">{error}</p> : null}

      <div className="nextup-courts">
        {seats.map((seat) => (
          <NextUpCard
            key={`${seat.classId}-${seat.court}`}
            seat={seat}
          />
        ))}
        {seats.length === 0 ? (
          <p className="display-waiting">
            {loading ? "Reading the draw…" : "No games have been drawn yet."}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** One court: the game standing in front of it, and the two waiting players. */
function NextUpCard({ seat }: { seat: CourtSeat }) {
  const game = seatGame(seat);
  const pair = game?.pair ?? null;

  return (
    <article className={game ? "nextup-card" : "nextup-card nextup-card-done"}>
      <div className="nextup-head">
        <span className="nextup-court">Court {seat.court}</span>
        <span className="nextup-class" title={seat.classDescription}>
          {seat.classCode}
        </span>
      </div>

      {game ? (
        <>
          <span className="nextup-game">Game {game.game}</span>
          {pair ? (
            <ul className="nextup-players">
              {[
                { name: pair.p1FullName, seed: pair.p1Number, avg: pair.p1EntryAvg },
                { name: pair.p2FullName, seed: pair.p2Number, avg: pair.p2EntryAvg },
              ].map((player, index) => (
                <li className="nextup-player" key={`${player.name}-${index}`}>
                  <span className="nextup-name">{player.name}</span>
                  <span className="nextup-seed">#{player.seed}</span>
                  <span className="nextup-avg">{average(player.avg)}</span>
                </li>
              ))}
            </ul>
          ) : (
            // A failed read is tried again on the next pass; the board says
            // it is still reading rather than printing eShoe's error at the
            // players.
            <p className="nextup-none" title={game.problem ?? undefined}>
              Reading this game…
            </p>
          )}
        </>
      ) : (
        <p className="nextup-none">No games left to start.</p>
      )}
    </article>
  );
}
