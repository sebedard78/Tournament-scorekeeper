import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { Shell } from "./components/Shell";
import Setup from "./pages/Setup";
import Score from "./pages/Score";
import Leaderboard from "./pages/Leaderboard";
import Display from "./pages/Display";
import Games from "./pages/Games";
import NextUp from "./pages/NextUp";
import Practice from "./pages/Practice";
import Share from "./pages/Share";
import Help from "./pages/Help";
import { applyLinkFromAddress } from "./lib/share";
import { BOARD_DISPLAY_ENABLED, LEADERBOARD_ENABLED } from "./lib/settings";
import "./styles.css";

// The offline shell. Scores always come live from eShoe; this only keeps the
// app itself available when the network is not.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").catch(() => {
      // Without it the app still works, just not offline.
    });
  });
}

// A link carrying a tournament — a printed code scanned with the phone's own
// camera — is applied before the first screen is drawn, and taken back out of
// the address bar so the token is not left in the history.
applyLinkFromAddress();

/** Shown in place of the leaderboard while the leaderboard is off. */
function LeaderboardOff() {
  return (
    <div className="notice">
      <p>The leaderboard is off for now.</p>
      <Link className="button" to="/score">
        Score Entry
      </Link>
    </div>
  );
}

/** Shown in place of a wall board while board display is off. */
function BoardOff() {
  return (
    <div className="notice">
      <p>The board display is off for now.</p>
      <Link className="button" to="/score">
        Score Entry
      </Link>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Shell>
        <Routes>
          <Route path="/" element={<Setup />} />
          <Route path="/score" element={<Score />} />
          <Route
            path="/leaderboard"
            element={LEADERBOARD_ENABLED ? <Leaderboard /> : <LeaderboardOff />}
          />
          <Route path="/games" element={<Games />} />
          <Route
            path="/games/next"
            element={BOARD_DISPLAY_ENABLED ? <NextUp /> : <BoardOff />}
          />
          <Route
            path="/display"
            element={BOARD_DISPLAY_ENABLED ? <Display /> : <BoardOff />}
          />
          <Route path="/practice" element={<Practice />} />
          <Route path="/qr" element={<Share />} />
          <Route path="/help" element={<Help />} />
          <Route
            path="*"
            element={
              <div className="notice">
                <p>That screen does not exist.</p>
                <a className="button" href="/">
                  Back to setup
                </a>
              </div>
            }
          />
        </Routes>
      </Shell>
    </BrowserRouter>
  </StrictMode>,
);
