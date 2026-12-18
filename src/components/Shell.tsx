import { NavLink, useLocation } from "react-router-dom";
import {
  BOARD_DISPLAY_ENABLED,
  LEADERBOARD_ENABLED,
  loadSettings,
  isConfigured,
} from "../lib/settings";

const LINKS = [
  { to: "/score", label: "Score Entry" },
  ...(BOARD_DISPLAY_ENABLED ? [{ to: "/display", label: "Scoreboard" }] : []),
  ...(LEADERBOARD_ENABLED ? [{ to: "/leaderboard", label: "Leaderboard" }] : []),
  { to: "/games", label: "Games" },
  { to: "/practice", label: "Practice" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const settings = loadSettings();
  const { pathname } = useLocation();
  // The scoreboard and the next-up board are wall displays: they get the whole
  // screen, with no app bar above them, and their own bar for popping out and
  // getting back.
  const board =
    BOARD_DISPLAY_ENABLED && (pathname === "/display" || pathname === "/games/next");

  return (
    <div className="app">
      {board ? null : (
        <header className="app-bar">
          {/* The Tournament Scorekeeper logo stands where the app name used to. */}
          <img
            className="app-logo"
            src="/tournament-logo.png"
            alt="Tournament Scorekeeper"
          />
          <span className="app-sub">eShoe scorekeeper</span>

          <nav className="app-nav">
            {LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  isActive ? "nav-link nav-link-active" : "nav-link"
                }
              >
                {link.label}
              </NavLink>
            ))}
            <NavLink
              to="/"
              className={({ isActive }) =>
                isActive ? "nav-link nav-link-active" : "nav-link"
              }
            >
              Setup
            </NavLink>
            <NavLink
              to="/help"
              className={({ isActive }) =>
                isActive ? "nav-link nav-link-active" : "nav-link"
              }
            >
              Help
            </NavLink>
          </nav>

          <span className="app-status">
            {isConfigured(settings)
              ? `Tournament ${settings.eventId.trim()}`
              : "Not configured"}
          </span>
        </header>
      )}

      <div className={board ? "app-body app-body-wide" : "app-body"}>{children}</div>
    </div>
  );
}
