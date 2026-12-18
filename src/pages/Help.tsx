import { Link } from "react-router-dom";

/**
 * The directions, inside the app.
 *
 * The same two audiences the printed handout serves: the director running a
 * tournament, and the player reading a board. Reachable from the app bar, and
 * printable — the print rules in styles.css drop the app bar, keep the page
 * whole, and start the player's part on a sheet of its own.
 */
export default function Help() {
  return (
    <div className="help">
      <div className="help-inner">
        <header className="help-head">
          <div>
            {/* The app bar carries the logo on screen; a printed sheet has no
                app bar, so the page brings its own. */}
            <img className="help-logo" src="/tournament-logo.png" alt="" />
            <h1 className="help-title">Directions</h1>
            <p className="help-sub">
              Ringer replaces the eShoe scorekeeper. Every call goes to eShoe, so
              eShoe stays the record; Ringer keeps no scores of its own.
            </p>
          </div>
          <div className="help-actions">
            <button
              type="button"
              className="button button-primary"
              onClick={() => window.print()}
            >
              Print directions
            </button>
            <Link className="button" to="/score">
              Score Entry
            </Link>
          </div>
        </header>

        <h2>On the day</h2>
        <p>
          Set up the tournament → set the PIN → print the code → scan it on each
          device → <span className="help-key">Load</span> a game → tap player, tap
          call → Approve when the game ends → next game.
        </p>

        <div className="help-part">
          <h2>For the tournament director</h2>

          <h3>1. What you need before the first game</h3>
          <ul>
            <li>
              The eShoe <strong>tournament number</strong> for this event (for
              example 1326027).
            </li>
            <li>
              That event's <strong>API token</strong> from eShoe.
            </li>
            <li>One device for you at the desk, and one per court you are scoring.</li>
            <li>Internet on each of them.</li>
          </ul>

          <h3>2. Set the tournament up</h3>
          <p>
            Open <Link to="/">Setup</Link> — it is what a new device lands on.
          </p>
          <table className="help-table">
            <thead>
              <tr>
                <th>Field</th>
                <th>What to put in it</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <strong>Tournament #</strong>
                </td>
                <td>The eShoe event number — digits only.</td>
              </tr>
              <tr>
                <td>
                  <strong>Token</strong>
                </td>
                <td>The event's API token.</td>
              </tr>
              <tr>
                <td>
                  <strong>Setup PIN</strong>
                </td>
                <td>4–8 digits — see step 3.</td>
              </tr>
              <tr>
                <td>
                  <strong>Scorekeeper</strong>
                </td>
                <td>Your name, kept with this device's setup.</td>
              </tr>
              <tr>
                <td>
                  <strong>Sponsor logo</strong>
                </td>
                <td>Optional, drawn on the leaderboard. Resized automatically.</td>
              </tr>
              <tr>
                <td>
                  <strong>Mode</strong>
                </td>
                <td>How the wall scoreboard is turned — see step 4.</td>
              </tr>
              <tr>
                <td>
                  <strong>Games Being Scored</strong>
                </td>
                <td>One to four panels on Score Entry. Two is the normal.</td>
              </tr>
              <tr>
                <td>
                  <strong>Score Panel Size</strong>
                </td>
                <td>20–80. 60 is the Windows split; 40 gives every row the same height.</td>
              </tr>
              <tr>
                <td>
                  <strong>Panel Font Size</strong>
                </td>
                <td>30 fills the panel; lower scales it down.</td>
              </tr>
              <tr>
                <td>
                  <strong>Game Ends At</strong>
                </td>
                <td>
                  One row per class, because classes end differently. Points,
                  shoes, or both — whichever comes first. Score Entry stops
                  taking calls at the limit; Undo still works. <strong>Ties</strong>{" "}
                  lets a level game stand. <strong>29</strong> is the 29-point rule:
                  once the shoes are in with both players on 29 or more, the shoe
                  limit stops deciding the game and it plays straight on to the
                  points limit. The two-inning tiebreak is only for a game that is
                  level when a limit arrives; with the 29 rule in play that tie no
                  longer applies.
                </td>
              </tr>
            </tbody>
          </table>
          <p>
            Press <span className="help-key">Check eShoe Connection</span>. A green
            line means it works and names how many classes it found — “12 classes
            found on this event”.
          </p>
          <p>
            The same screen tells you <strong>how eShoe scores this event</strong>:
            cancellation or count-all. You do not choose it; it decides whether
            Score Entry offers ten calls or six.
          </p>
          <p>
            <span className="help-key">OK</span> saves the setup and opens Score
            Entry. Settings live on each device, in that browser — another device
            does not inherit them.
          </p>

          <h3>3. Lock the setup before you hand devices out</h3>
          <p>
            Type 4–8 digits in <strong>Setup PIN</strong> and press{" "}
            <span className="help-key">Set PIN</span>. Any device that joined by
            scanning this event's code then <strong>cannot open Setup</strong>{" "}
            without that PIN. It still scores normally: the PIN guards only the
            tournament number, token and display options.
          </p>
          <ul>
            <li>
              <strong>Write the PIN down.</strong> It is not printed on the code, and
              it is stored only as a hash.
            </li>
            <li>
              Lost it? On your own device — never locked — press{" "}
              <span className="help-key">Change PIN</span>, or{" "}
              <span className="help-key">Remove PIN</span> and print a fresh code.
            </li>
          </ul>

          <h3>4. Screen options worth setting once</h3>
          <ul>
            <li>
              <strong>Mode</strong> — 1 faces the laptop, 2 faces away (the same board
              the right way up, for a screen standing on the far side of the desk), 3
              is back-to-back stacked, 4 is back-to-back side by side. Set it to how
              the board hangs.
            </li>
            <li>
              <strong>Games Being Scored</strong> — three or four keep the same panel
              size and the screen scrolls to the rest.
            </li>
          </ul>

          <h3>5. Put the tournament on the other devices</h3>
          <p>
            In Setup press <span className="help-key">QR code</span>. That screen
            carries the event name and director read from eShoe, a single Letter
            page with the code, and the link in plain text.
          </p>
          <ol>
            <li>
              <span className="help-key">Print</span> the sheet and take it with you,
            </li>
            <li>
              <span className="help-key">Copy link</span> and send it in a message,
            </li>
            <li>
              or on a device already running Ringer,{" "}
              <span className="help-key">Scan a code</span>.
            </li>
          </ol>
          <p>
            On a new device, point the <strong>phone's own camera</strong> at the
            code and open the link. Ringer opens on <strong>Score Entry</strong>, already
            set up for this tournament, and — if a PIN is set — with Setup locked.
          </p>
          <div className="help-note help-note-warn">
            <p>
              <strong>The code is the keys to the tournament.</strong> Anyone who
              scans it can score this event. Hand it to scorekeepers — and to the
              players on a court with no scorekeeper, who keep their own sheet — but
              only to people who should be scoring.
            </p>
          </div>

          <h3>6. Score a game</h3>
          <ol>
            <li>Open <Link to="/score">Score Entry</Link>. Each panel is one game.</li>
            <li>
              Pick <strong>Class</strong>, then <strong>Court</strong>, then{" "}
              <strong>Game</strong>, and press <span className="help-key">Load</span>.
            </li>
            <li>
              The header confirms what you loaded — CLASS · Game 3 · Court 2 — plus{" "}
              <em>Count All</em> if it is one, and <em>Approved</em> when it is signed
              off.
            </li>
            <li>
              <strong>Pitches first</strong> names who throws first this inning and
              why: “scorer pitches first”, or “alternate first pitch” in a count-all
              or handicap game. If the flip went the other way, press{" "}
              <span className="help-key">Flip</span>.
            </li>
            <li>
              <strong>To record a call: tap the player, then tap the call.</strong>{" "}
              The player releases after each call, so the next call is never
              inherited by accident.
            </li>
          </ol>

          <ul className="help-calls">
            <li>No Score</li>
            <li>1 Point</li>
            <li>2 Points</li>
            <li>1 Ringer 3</li>
            <li>1 Ringer 4</li>
            <li>2 Ringers 6</li>
            <li>2 Dead</li>
            <li>2 Dead 1</li>
            <li>2 Dead 3</li>
            <li>4 Dead</li>
          </ul>
          <p>
            A <strong>count-all</strong> event shows only the first six, because a
            dead ringer does not exist there.
          </p>

          <h4>Two devices on the same game</h4>
          <p>
            A panel reads its game once when you press <strong>Load</strong>, and once
            when you come back to the screen with a game still open. It does not read
            again while you score, to save eShoe calls. If another device is scoring
            the same game, press <span className="help-key">Reload Game</span> to see
            its calls. Agree who approves the game.
          </p>

          <h4>Fixing a wrong call</h4>
          <ul>
            <li>
              <strong>Last call:</strong>{" "}
              <span className="help-key">Undo Last Score</span>.
            </li>
            <li>
              <strong>An earlier call:</strong> tap the player, tap that row on the
              scoresheet, then tap the correct call.{" "}
              <span className="help-key">Cancel Edit</span> backs out.
            </li>
            <li>
              <strong>Count-all:</strong> a row on the sheet is two calls, so
              corrections go through{" "}
              <span className="help-key">Undo Last Score</span>.
            </li>
          </ul>

          <h4>Finishing a game</h4>
          <ul>
            <li>
              <span className="help-key">Reload Game</span> re-reads the game from
              eShoe if you think the screen is behind.
            </li>
            <li>
              <span className="help-key">Approve Game</span> asks first: it becomes{" "}
              <span className="help-key">Confirm Approve Game</span> — press again.{" "}
              <strong>eShoe has no un-approve</strong>, so check the sheet before you
              confirm. Scoring stops once a game is approved.
            </li>
            <li>
              <strong>Game end:</strong> when the class's limit from Setup is reached
              the panel says “Game over — Regina Bedard wins 59–57” and the calls
              stop taking scores; Undo still works. A game level when a limit
              arrives is called at the end of a two-inning block, or may stand
              when Ties is on; with 29 on it carries on to the point limit instead.
            </li>
            <li>
              <span className="help-key">Print Scoresheet</span> prints that panel's
              sheet on its own.
            </li>
            <li>
              <strong>Count-all shoes:</strong> after you approve, the panel may read
              “eShoe shoes: enter 36 for both players (it reads 72)”. eShoe adds two
              shoes per call instead of two per inning — type that number for both
              players in eShoe, and the note goes away once they match.
            </li>
            <li>
              A red message after a call means eShoe's edge failed. Press the call
              again: the app checks whether it landed before retrying, so nothing is
              recorded twice.
            </li>
          </ul>

          <h3>7. The wall scoreboard</h3>
          <p>
            The wall scoreboard is off for now. When it is on, press{" "}
            <span className="help-key">Scoreboard</span> on a panel, or the{" "}
            <strong>Scoreboard</strong> tab: the games loaded on Score Entry, both
            names (team names in doubles), the scores big, and the court / shoes /
            ringers line beneath them.
          </p>
          <ul>
            <li>
              In a handicap game, the name of whoever pitches first in the inning
              now being pitched is filled in amber — the same answer as{" "}
              <strong>Pitches first</strong> on Score Entry. An ordinary game is
              left plain.
            </li>
            <li>It refreshes itself every 45 seconds while the screen is in front.</li>
            <li>It only reads — leaving it on a TV all day cannot change a score.</li>
            <li>
              <span className="help-key">Pop Out</span> gives it its own window for a
              second screen.
            </li>
            <li>
              <em>Updated hh:mm:ss</em> is the last successful read;{" "}
              <em>Reconnecting</em> means eShoe is not answering and it is still
              trying.
            </li>
          </ul>

          <h3>8. The leaderboard</h3>
          <p>
            The <Link to="/leaderboard">Leaderboard</Link> shows standings for each
            class — place, player or team, state, won, lost, ringer % — with your
            sponsor logo under the heading. It reads eShoe when you open it and when
            you come back to it.
          </p>
          <p>
            The classes sit side by side. The screen shows one, two or three classes
            across, as many as fit without squeezing the names. When the classes are
            taller than the screen, the board scrolls slowly on its own, like a
            marquee, so a TV needs no one to scroll it. If a name still does not fit,
            it shows as the first initial and last name (J. Rossi).
          </p>
          <p>
            When a game is approved, the scoring device sends a short ping and the
            leaderboard reads eShoe again about 2 seconds later. For the ping, sign
            in with Freebuff on the computer that shows the leaderboard. Without
            sign-in, reload the page or come back to it to see new standings. “No
            standings have been posted” means eShoe has nothing for the event yet: no
            approved games, or the results are not posted there.
          </p>

          <h3>9. Order of operations on the day</h3>
          <ol>
            <li>Set up the tournament, set the PIN, print the code.</li>
            <li>Hand out devices; each one scans the code once.</li>
            <li>
              Per court: class, court, game,{" "}
              <span className="help-key">Load</span>.
            </li>
            <li>
              Score; <span className="help-key">Approve</span> each game when it is
              over.
            </li>
            <li>
              Leaderboard near the desk; sign in with Freebuff there for live
              refresh after each approved game.
            </li>
            <li>
              Next game: choose it in the <strong>Game</strong> picker and press{" "}
              <span className="help-key">Load</span>.
            </li>
            <li>
              A device that was reloaded or restarted comes back to the games it had
              loaded.
            </li>
          </ol>

          <h3>10. If something looks wrong</h3>
          <table className="help-table">
            <thead>
              <tr>
                <th>What you see</th>
                <th>What it means</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <em>Error Invalid API Token for Event</em>
                </td>
                <td>The token belongs to a different event, or was mistyped.</td>
              </tr>
              <tr>
                <td>
                  <em>eShoe answered 500…</em>
                </td>
                <td>eShoe's edge failing at random. Press again; reads retry on their own.</td>
              </tr>
              <tr>
                <td>
                  <em>This game came back without a GUID</em>
                </td>
                <td>
                  Press <span className="help-key">Reload Game</span>, or pick the
                  game again and <span className="help-key">Load</span>.
                </td>
              </tr>
              <tr>
                <td>Setup asks for a PIN on a device you handed out</td>
                <td>
                  Working as intended. Enter the PIN, or set up from your own device
                  and print a new code.
                </td>
              </tr>
              <tr>
                <td>A picker is empty</td>
                <td>
                  Press <span className="help-key">Retry</span>; the app falls back to
                  the last list it read.
                </td>
              </tr>
              <tr>
                <td>The Game picker has nothing in it</td>
                <td>Wrong class or court — check the draw in eShoe.</td>
              </tr>
              <tr>
                <td>The board shows names but no score</td>
                <td>No calls yet, or the game has not been started in eShoe.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="help-two">
          <h2>For the player</h2>
          <p>
            You do not need Ringer to play. But where there is no spare scorekeeper,
            your phone can keep the sheet: Ringer writes to eShoe, so the record is
            the same one the director sees. Equally, it is a scoreboard you can read
            from your own phone.
          </p>

          <h3>Following your game</h3>
          <ul>
            <li>
              <strong>Scoreboard</strong> — off for now.
            </li>
            <li>
              <strong>Leaderboard</strong> — your class: place, won, lost and ringer
              percentage, read when you open the page and after each approved game
              when live refresh is on.
            </li>
          </ul>
          <p>
            Ringers are counted from the calls on the sheet, not by the app.{" "}
            <strong>If something looks wrong, say so before the game is approved</strong>{" "}
            — once a game is approved in eShoe it cannot be un-approved.
          </p>

          <h3>Scoring your own game</h3>
          <p>
            Most courts cannot spare a scorekeeper, so the two players can keep the
            sheet between them. The device writes to the real tournament in eShoe, so
            it has to carry the tournament before it will do anything.
          </p>
          <ol>
            <li>
              Get the tournament onto your phone: scan the director's code, or open
              the link they send. (The number and token work too, if the director
              gives you both.) A device that joined from the code has Setup locked —
              that is correct, and scoring does not need the PIN.
            </li>
            <li>
              Open <Link to="/score">Score Entry</Link>, choose the{" "}
              <strong>Class</strong>, <strong>Court</strong> and <strong>Game</strong>{" "}
              you were put on, and press <span className="help-key">Load</span>.
            </li>
            <li>
              Check the two names, and that <strong>Pitches first</strong> is you or
              your opponent. If the flip went the other way, press{" "}
              <span className="help-key">Flip</span>.
            </li>
            <li>
              Tap your name, then tap the call you just pitched. The call buttons
              release after every call, so each score is a deliberate tap. One device
              on the table records both sides the same way.
            </li>
            <li>
              A device each? You score your own calls and your opponent scores
              theirs. Each panel reads the game only when it loads, so press{" "}
              <span className="help-key">Reload Game</span> now and then to see your
              opponent's calls.
            </li>
            <li>
              Pressed the wrong call?{" "}
              <span className="help-key">Undo Last Score</span> for the last one; for an
              earlier one, tap your name, tap that row of the scoresheet, then the
              correct call.
            </li>
            <li>
              When the game is over, agree the count with your opponent, then press{" "}
              <span className="help-key">Approve Game</span> and{" "}
              <span className="help-key">Confirm Approve Game</span>. eShoe cannot
              un-approve a game, so never approve a sheet the two of you have not
              agreed.
            </li>
          </ol>
          <p>
            If nobody has given you a code and you only want to try the scoring
            buttons, use <Link to="/practice">Practice</Link> instead — it sends
            nothing anywhere.
          </p>

          <h3>Practice a game on your own</h3>
          <p>
            <Link to="/practice">Practice</Link> is a full scoresheet with no
            tournament behind it. Nothing is sent to eShoe and nothing is official —
            it is for warming up, teaching somebody, or settling an argument.
          </p>
          <ol>
            <li>
              Choose <strong>Singles</strong> or <strong>Doubles</strong>, type the
              names (and partners), and a handicap if there is one.
            </li>
            <li>
              Choose <strong>Cancellation</strong> or <strong>Count all</strong>.
            </li>
            <li>
              Say where the game ends: <strong>Points</strong> (e.g. 40) and/or{" "}
              <strong>Shoes a side</strong> (e.g. 50). Either one ends it, whichever
              comes first; leave a box blank to leave that limit off.
            </li>
            <li>
              <span className="help-key">Start game</span>, then tap a side and tap a
              call. In count-all both sides call each inning.
            </li>
          </ol>
          <p>
            <span className="help-key">Undo Last Score</span> takes back the last call,
            the game is still there if you leave the page, and{" "}
            <span className="help-key">New Game</span> clears it — press twice.
          </p>

          <h3>Two things to avoid</h3>
          <ul>
            <li>
              Do not open <strong>Setup</strong> on a device that joined from the code
              and change the tournament — that sends your calls somewhere else.
            </li>
            <li>
              Do not score a game that is not yours, and do not approve one the two of
              you have not agreed. Everything entered here goes straight into eShoe.
            </li>
          </ul>

          <h3>Quick answers</h3>
          <table className="help-table">
            <thead>
              <tr>
                <th>Question</th>
                <th>Answer</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Does it work offline?</td>
                <td>
                  The app opens without a connection, but scores cannot be read or
                  sent until the internet is back.
                </td>
              </tr>
              <tr>
                <td>Can two people score the same game?</td>
                <td>
                  Yes. A panel reads the game when you load it. Press{" "}
                  <span className="help-key">Reload Game</span> to see the other
                  device's calls. Agree between you who approves it.
                </td>
              </tr>
              <tr>
                <td>Can a wrong score be undone after approval?</td>
                <td>
                  Not in eShoe. Correct it in eShoe's own pages, or ask the director
                  before approving.
                </td>
              </tr>
              <tr>
                <td>Where are the settings kept?</td>
                <td>
                  In each device's browser, on that device only. Clearing site data
                  means scanning the code again.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
