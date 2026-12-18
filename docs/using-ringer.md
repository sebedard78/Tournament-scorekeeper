# Ringer — how to use it

Ringer is the browser replacement for the NHPA Windows scorekeeper (`HSSeS.exe`). It talks to eShoe directly, so **eShoe stays the record**: Ringer reads the tournament and sends every call to eShoe; it keeps no scores of its own.

It runs in any modern browser — laptop, tablet or phone — with nothing to install, at:

**https://eshoe-scoring-app.freebuff.page**

It needs an internet connection. The app itself will open without one, but no scores move.

---

# Part 1 — For the tournament director

## 1. What you need before the first game

- The eShoe **tournament number** for this event (e.g. `1326027`).
- That event's **API token** from eShoe.
- One device for you (the laptop at the desk), plus one device per court you are scoring.
- Internet on each of them.

## 2. Set the tournament up

Open the address. You land on **System Setup**.

| Field | What to put in it |
| --- | --- |
| **Tournament #** | The eShoe event number, digits only. |
| **Token** | The event's API token. |
| **Setup PIN** | 4–8 digits — see step 3. |
| **Scorekeeper** | Your name, kept with this device's setup. |
| **Sponsor logo** | Optional; drawn on the leaderboard. Any image, resized automatically. |
| **Mode** | How the wall scoreboard is turned — see step 4. |
| **Games Being Scored** | One, Two, Three or Four panels on Score Entry. Two is the normal. |
| **Score Panel Size** | 20–80. 60 is the Windows split; 40 gives every row the same height. |
| **Panel Font Size** | 30 fills the panel; lower scales it down. |
| **Game Ends At** | One row per class, because classes end differently: points, shoes, and a **Ties** and **29** switch. |

Then press **Check eShoe Connection**. A green line means it works and tells you how many classes it found, for example *“… — 12 classes found on this event.”*

That same screen also tells you **how eShoe scores this event** — cancellation or count-all. You do not choose it; it decides whether Score Entry offers ten calls or six (see step 6).

**OK** saves the setup and opens Score Entry.

> Settings live on each device, in that browser. Another device does not inherit them — that is what the QR code in step 5 is for.

## 3. Lock the setup before you hand devices out

In **Setup PIN**, type 4–8 digits and press **Set PIN**.

From then on, any device that joined by scanning this event's code **cannot open Setup** without that PIN. It can still score normally — the PIN only guards the tournament number, token and display options.

- **Write the PIN down.** It is not printed on the code and it is stored only as a hash.
- Lost it? On your own device (which is never locked) press **Change PIN**, or **Remove PIN** and print a fresh code.
- Changing the PIN later means printing a new code for any device that has not joined yet.

## 4. Screen options worth setting once

- **Mode** — 1 faces towards the laptop, 2 faces away (the same board the right way up, for a screen standing on the far side of the desk), 3 is back-to-back stacked, 4 is back-to-back side by side. Set this to how your board actually hangs.
- **Games Being Scored** — two games side by side is what the Windows client did. Three or four keep the same panel size and the screen scrolls to the rest.
- **Game Ends At** — a row for every class in the event, because classes do not all end the same way: 40 points for class A, 35 points or 50 shoes for class B. Whichever limit is reached first ends the game, and the panel says who won — **Game over — Regina Bedard wins 59–57 (30 points)**. Calls stop taking scores at that point, so nothing can be entered past the end; **Undo** still works if a call was wrong. **Ties** lets a level game stand as a tie; with it off, a tied game keeps going. **29** is the 29-point rule: once the shoe limit arrives with both players on 29 or more, that limit stops deciding the game and it plays straight on to the point limit — or, with no points set, until someone leads. No tiebreak applies there. The two-inning blocks are only for a game that is level when a limit arrives, and such a game is called at the end of a block. Leave a box blank to ignore that half.

## 5. Put the tournament on the other devices

On your device: Setup → **QR code**. That screen carries the event name and director read from eShoe, a single Letter-sized page with the code, and the link in plain text.

1. Press **Print** and take the sheet with you, or
2. Press **Copy link** and send it in a message, or
3. On a device that already has Ringer open, press **Scan a code**.

On a new device, point the **phone's own camera** at the printed code and open the link. Ringer opens on **Score Entry**, already set up for this tournament, and — if a PIN is set — with Setup locked.

> **The code is the keys to the tournament.** Anyone who scans it can score this event. Hand it to scorekeepers — and to the players on a court with no scorekeeper, who keep their own sheet — but only to people who should be scoring.

## 6. Score a game

Open **Score Entry**. Each panel is one game.

1. Pick **Class**, then **Court**, then **Game** with the three pickers, and press **Load**.
2. The header confirms what you loaded: `CLASS · Game 3 · Court 2`, plus `Count All` if it is one, plus `Approved` when it is signed off.
3. **Pitches first** names who throws first this inning and why — *scorer pitches first*, or *alternate first pitch* in a count-all or handicap game. If the coin flip went the other way, press **Flip**.
4. **To record a call: tap the player, then tap the call.** The player highlights, then releases after each call, so the next call is never inherited by accident.

The ten calls are No Score, 1 Point, 2 Points, 1 Ringer 3, 1 Ringer 4, 2 Ringers 6, 2 Dead, 2 Dead 1, 2 Dead 3, 4 Dead. A **count-all** event shows only the first six, because a dead ringer does not exist there.

### Two devices on the same game

A panel reads its game once when you press **Load**, and once when you come back to the screen with a game still open. It does not read again while you score, to save eShoe calls. If another device is scoring the same game, press **Reload Game** to see its calls. Agree who approves the game.

### Fixing a wrong call

- **Last call:** **Undo Last Score**.
- **An earlier call:** tap the player, tap that row on the scoresheet, then tap the correct call. **Cancel Edit** backs out.
- **Count-all:** a row on the sheet is two calls, so corrections go through **Undo Last Score**.

### Finishing a game

- **Reload Game** re-reads the game from eShoe if you think the screen is behind.
- **Approve Game** asks first: the button becomes **Confirm Approve Game**; press again. **eShoe has no un-approve**, so check the sheet before you confirm. Scoring stops once a game is approved.
- **Game end:** when the class's limit from Setup is reached, the panel says *“Game over — Regina Bedard wins 59–57”* and the calls stop taking scores; Undo still works. A game level when a limit arrives is called at the end of a two-inning block, or may stand when **Ties** is on; with **29** on it carries straight on to the point limit instead.
- **Print Scoresheet** prints that panel's sheet on its own.
- **Count-all shoes:** after you approve, the panel may show *“eShoe shoes: enter 36 for both players (it reads 72).”* eShoe adds two shoes per call instead of two per inning. Open the game in eShoe, type that number for both players, and the note goes away once they match.
- A red message after a call means eShoe's edge failed. Press the call again — the app checks whether the call already landed before it retries, so nothing is recorded twice.

## 7. The wall scoreboard

Press **Scoreboard** on a panel, or the **Scoreboard** tab. It shows the games loaded on Score Entry: both names (team names in doubles), the scores big, and the court / shoes / ringers line under them.

- In a handicap game, the name of whoever pitches first in the inning now being pitched is filled in amber — the same answer as **Pitches first** on Score Entry. An ordinary game is left plain.
- It refreshes itself every 45 seconds.
- It only reads — leaving it running on a TV all day cannot change a score.
- **Pop Out** gives it its own window for a second screen.
- *Updated hh:mm:ss* is the last successful read; *Reconnecting* means eShoe is not answering and it is still trying.

## 8. The leaderboard

**Leaderboard** tab: standings for each class — place, player or team, state, won, lost, ringer % — with your sponsor logo under the heading. It reads eShoe when you open it and when you come back to it.

The classes sit side by side. The screen shows one, two or three classes across, as many as fit without squeezing the names. When the classes are taller than the screen, the board scrolls slowly on its own, like a marquee, so a TV needs no one to scroll it. If a name still does not fit, it shows as the first initial and last name (J. Rossi).

When a game is approved, the scoring device sends a short ping and the leaderboard reads eShoe again about 2 seconds later. For the ping, sign in with Freebuff on the computer that shows the leaderboard. Without sign-in, reload the page or come back to it to see new standings.

“No standings have been posted” means eShoe has nothing for the event yet: no approved games, or the results have not been posted there.

## 9. Order of operations on the day

1. Set up the tournament, set the PIN, print the code.
2. Hand out devices; each one scans the code once.
3. Per court: class, court, game, **Load**.
4. Score; **Approve** each game when it is over.
5. Leaderboard on a screen near the desk; sign in with Freebuff there for live refresh after each approved game.
6. Next game: choose it in the **Game** picker and press **Load**.
7. A device that was reloaded or restarted comes back to the games it had loaded.

## 10. If something looks wrong

| What you see | What it means |
| --- | --- |
| *Error Invalid API Token for Event* | The token belongs to a different event, or was mistyped. |
| *eShoe answered 500…* | eShoe's edge failing at random. Press again; reads retry on their own. |
| *This game came back without a GUID* | Press **Reload Game**, or pick the game again and **Load**. |
| Setup asks for a PIN on a device you hand out | Working as intended. Enter the PIN, or set up from your own device and print a new code. |
| A picker is empty | Press **Retry**. The app falls back to the last list it read. |
| The Game picker has nothing in it | Wrong class or court — check the draw in eShoe. |
| The board shows names but no score | No calls yet, or the game has not been started in eShoe. |

---

# Part 2 — For the player

You do not need Ringer to play, but where there is no spare scorekeeper your phone can keep the sheet: Ringer writes to eShoe, so the record is the same one the director sees. It is also a scoreboard you can read from your own phone.

## Following your game

Open **https://eshoe-scoring-app.freebuff.page** on your phone. (If the director hands you a link or a printed code, open that instead — it sets the tournament for you.)

- **Scoreboard** — the games being scored right now: both names, the score, the court, and how many shoes and ringers each side has. It updates itself every 45 seconds; there is nothing to refresh.
- **Leaderboard** — your class: place, won, lost, and ringer percentage, read when you open the page, and after each approved game when live refresh is on.

Ringers are counted from the calls on the sheet, not by the app. **If something looks wrong, say so before the game is approved** — once a game is approved in eShoe it cannot be un-approved.

## Scoring your own game

Most courts cannot spare a scorekeeper, so the two players can keep the sheet between them. The device writes to the real tournament in eShoe, so it has to carry the tournament before it will do anything.

1. Get the tournament onto your phone: scan the director's code, or open the link they send. (The number and token work too, if the director gives you both.) A device that joined from the code has Setup locked — that is correct, and scoring does not need the PIN.
2. Open **Score Entry**, choose the **Class**, **Court** and **Game** you were put on, and press **Load**.
3. Check the two names, and that **Pitches first** is you or your opponent. If the flip went the other way, press **Flip**.
4. Tap your name, then tap the call you just pitched. The call buttons release after every call, so each score is a deliberate tap. One device on the table records both sides the same way.
5. A device each? You score your own calls and your opponent scores theirs. Each panel reads the game only when it loads, so press **Reload Game** now and then to see your opponent's calls.
6. Pressed the wrong call? **Undo Last Score** for the last one; for an earlier one, tap your name, tap that row of the scoresheet, then the correct call.
7. When the game is over, agree the count with your opponent, then press **Approve Game** and **Confirm Approve Game**. eShoe cannot un-approve a game, so never approve a sheet the two of you have not agreed.
8. When the class's limit is reached the panel says **Game over** and the calls stop taking scores. If a call was wrong, ask for an **Undo** rather than entering it again.

## Practice a game on your own

The **Practice** tab is a full scoresheet with no tournament behind it. Nothing is sent to eShoe and nothing is official — it is for warming up, teaching somebody, or settling an argument.

1. Choose **Singles** or **Doubles**, type the names (and partners), and a handicap if there is one.
2. Choose **Cancellation** or **Count all**.
3. Say where the game ends: **Points** (e.g. 40) and/or **Shoes a side** (e.g. 50). Either one ends it, whichever comes first; leave a box blank to leave that limit off.
4. **Start game**, then tap a side and tap a call. In count-all both sides call each inning.

**Undo Last Score** takes back the last call, the game is still there if you leave the page, and **New Game** clears it (press twice).

## Two things to avoid

- Do not open **Setup** on a device that joined from the code and change the tournament — that sends your calls somewhere else.
- Do not score a game that is not yours, and do not approve one the two of you have not agreed. Everything entered here goes straight into eShoe.

---

## Questions

**Does it work offline?** The app opens without a connection, but scores cannot be read or sent until the internet is back.

**Can two people score the same game?** Yes. A panel reads the game when you load it. Press **Reload Game** to see the other device's calls. Agree between you who approves it.

**Can a wrong score be undone after approval?** Not in eShoe. Correct it in eShoe's own admin pages, or ask the director before approving.

**Where are the settings kept?** In each device's browser, on that device only. Clearing site data on a device means scanning the code again.
