import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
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

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Shell>
        <Routes>
          <Route path="/" element={<Setup />} />
          <Route path="/score" element={<Score />} />
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/games" element={<Games />} />
          <Route path="/games/next" element={<NextUp />} />
          <Route path="/display" element={<Display />} />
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
