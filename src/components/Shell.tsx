import { NavLink, useLocation } from "react-router-dom";
import { loadSettings, isConfigured } from "../lib/settings";

const LINKS = [
  { to: "/score", label: "Score Entry" },
  { to: "/display", label: "Scoreboard" },
  { to: "/leaderboard", label: "Leaderboard" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const settings = loadSettings();
  const { pathname } = useLocation();

  return (
    <div className="app">
      <header className="app-bar">
        <span className="app-name">Ringer</span>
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
        </nav>

        <span className="app-status">
          {isConfigured(settings)
            ? `Tournament ${settings.eventId.trim()}`
            : "Not configured"}
        </span>
      </header>

      {/* The display is shown full-screen, without the app bar. */}
      <div className={pathname === "/display" ? "app-body app-body-wide" : "app-body"}>
        {children}
      </div>
    </div>
  );
}
