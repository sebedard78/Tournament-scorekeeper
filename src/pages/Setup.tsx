import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  eventClasses,
  eventScoring,
  testConnection,
  type ScoringMethod,
} from "../lib/eshoe";
import { readLogo } from "../lib/sponsor";
import {
  DEFAULT_SETTINGS,
  PANEL_CHOICES,
  SCOREBOARD_MODES,
  isConfigured,
  loadSettings,
  saveSettings,
  type RingerSettings,
} from "../lib/settings";

type Result = { ok: boolean; message: string } | null;

/**
 * The Windows client's System Setup dialog: the tournament number and its API
 * token, a button that asks eShoe whether the pair is accepted, and the
 * display options it needs to render a scoreboard.
 */
export default function Setup() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState<RingerSettings>(() => loadSettings());
  const [result, setResult] = useState<Result>(null);
  const [classes, setClasses] = useState<number | null>(null);
  const [scoring, setScoring] = useState<ScoringMethod | null>(null);
  const [checking, setChecking] = useState(false);
  const [saved, setSaved] = useState(false);
  const [logoProblem, setLogoProblem] = useState<string | null>(null);

  const update = (patch: Partial<RingerSettings>) => {
    setSettings((current) => ({ ...current, ...patch }));
    setSaved(false);
  };

  // The scoring method is published on the event page, not by the API, and it
  // does not need the token — so it is read whenever there is an event number.
  useEffect(() => {
    if (!isConfigured(settings)) return;
    let cancelled = false;
    eventScoring(settings.eventId.trim())
      .then((method) => {
        if (!cancelled) setScoring(method);
      })
      .catch(() => {
        // Unreadable: the score screen keeps all ten calls.
      });
    return () => {
      cancelled = true;
    };
  }, [settings.eventId, settings.token]);

  const check = async () => {
    setChecking(true);
    setResult(null);
    setClasses(null);
    try {
      const answer = await testConnection(
        settings.eventId.trim(),
        settings.token.trim(),
      );
      setResult(answer);
      if (answer.ok) {
        const list = await eventClasses(settings.eventId.trim());
        setClasses(list.length);
      }
    } catch (failure) {
      setResult({
        ok: false,
        message: failure instanceof Error ? failure.message : String(failure),
      });
    } finally {
      setChecking(false);
    }
  };

  // The logo is shrunk to a leaderboard-sized image before it is kept, so a
  // photograph out of a camera roll cannot fill the settings key.
  const pickLogo = async (file: File | null | undefined) => {
    if (!file) return;
    setLogoProblem(null);
    try {
      update({ sponsorLogo: await readLogo(file) });
    } catch (failure) {
      setLogoProblem(failure instanceof Error ? failure.message : String(failure));
    }
  };

  const save = () => {
    saveSettings({ ...settings, eventId: settings.eventId.trim(), token: settings.token.trim() });
    setSaved(true);
  };

  const saveAndScore = () => {
    save();
    navigate("/score");
  };

  return (
    <div className="dialog">
      <div className="dialog-title">System Setup</div>

      <div className="dialog-body">
        <div className="tabs">
          <span className="tab tab-active">URL options</span>
        </div>

        <div className="field-row">
          <label htmlFor="eventId">Tournament #</label>
          <div className="field-control">
            <input
              id="eventId"
              inputMode="numeric"
              value={settings.eventId}
              onChange={(event) => update({ eventId: event.target.value })}
              placeholder="e.g. 1326027"
            />
            <button
              type="button"
              className="button"
              onClick={check}
              disabled={checking || !isConfigured(settings)}
            >
              {checking ? "Checking…" : "Check eShoe Connection"}
            </button>
          </div>
        </div>

        <div className="field-row">
          <label htmlFor="token">Token</label>
          <div className="field-control">
            <input
              id="token"
              value={settings.token}
              onChange={(event) => update({ token: event.target.value })}
              placeholder="Event API token"
              autoComplete="off"
              spellCheck={false}
            />
          </div>
        </div>

        {result ? (
          <p className={result.ok ? "reply reply-ok" : "reply reply-bad"}>
            {result.message}
            {result.ok && classes !== null
              ? ` — ${classes} class${classes === 1 ? "" : "es"} found on this event.`
              : ""}
          </p>
        ) : null}

        {scoring ? (
          <p className="hint">
            eShoe scores this event by{" "}
            {scoring === "count-all"
              ? "count-all: both players keep the points they pitch each inning, so six calls are shown."
              : scoring === "cancellation"
                ? "cancellation: only the higher score counts each inning, so all ten calls are shown."
                : "a method this page could not read, so all ten calls are shown."}
          </p>
        ) : null}

        <div className="field-row">
          <label htmlFor="scorekeeper">Scorekeeper</label>
          <div className="field-control">
            <input
              id="scorekeeper"
              value={settings.scorekeeper}
              onChange={(event) => update({ scorekeeper: event.target.value })}
              placeholder="Your name, shown on the display"
            />
          </div>
        </div>

        <div className="field-row">
          <label htmlFor="sponsorLogo">Sponsor logo</label>
          <div className="field-control">
            <input
              id="sponsorLogo"
              type="file"
              accept="image/*"
              className="input-file"
              onChange={(event) => {
                void pickLogo(event.target.files?.[0]);
                // The same file can be chosen again after a change on disk.
                event.target.value = "";
              }}
            />
            {settings.sponsorLogo ? (
              <>
                <img
                  className="sponsor-preview"
                  src={settings.sponsorLogo}
                  alt="Sponsor logo as it will appear on the leaderboard"
                />
                <button
                  type="button"
                  className="button"
                  onClick={() => update({ sponsorLogo: "" })}
                >
                  Remove
                </button>
              </>
            ) : null}
            <span className="hint">
              {logoProblem ??
                "Drawn on the leaderboard, under the event heading. It is kept on this device with the rest of the setup."}
            </span>
          </div>
        </div>

        <div className="field-row">
          <label htmlFor="mode">Mode</label>
          <div className="field-control">
            <select
              id="mode"
              value={settings.mode}
              onChange={(event) => update({ mode: event.target.value })}
            >
              {SCOREBOARD_MODES.map((mode) => (
                <option key={mode.id} value={mode.id}>
                  {mode.label}
                </option>
              ))}
            </select>
            <span className="hint">
              {settings.mode === "2"
                ? "The board is drawn upside down, for a screen read from the far side."
                : settings.mode === "3"
                  ? "Two boards, one above the other, the lower one upside down."
                  : settings.mode === "4"
                    ? "Two boards side by side, the right-hand one upside down."
                    : "One board, the right way up."}
            </span>
          </div>
        </div>

        <div className="field-row">
          <label htmlFor="panels">Games Being Scored</label>
          <div className="field-control" id="panels">
            {PANEL_CHOICES.map((choice) => (
              <button
                key={choice.id}
                type="button"
                className={
                  settings.panels === choice.id
                    ? "button button-primary"
                    : "button"
                }
                aria-pressed={settings.panels === choice.id}
                onClick={() => update({ panels: choice.id })}
              >
                {choice.label}
              </button>
            ))}
            <span className="hint">
              {settings.panels === "1"
                ? "One panel with one set of calls."
                : settings.panels === "2"
                  ? "Two panels, one set of calls each."
                  : "The panels keep their size and the screen scrolls to the rest."}
            </span>
          </div>
        </div>

        <div className="field-row">
          <label htmlFor="panelSize">Score Panel Size</label>
          <div className="field-control">
            <input
              id="panelSize"
              inputMode="numeric"
              value={settings.panelSize}
              onChange={(event) => update({ panelSize: event.target.value })}
              className="input-short"
            />
            <span className="hint">
              20 to 80 — the share of each column the two scores take, with the
              names and shoe line sharing the rest; 60 is the Windows board's
              split, 40 gives every row the same height
            </span>
          </div>
        </div>

        <div className="field-row">
          <label htmlFor="fontSize">Panel Font Size</label>
          <div className="field-control">
            <input
              id="fontSize"
              inputMode="numeric"
              value={settings.fontSize}
              onChange={(event) => update({ fontSize: event.target.value })}
              className="input-short"
            />
            <span className="hint">
              The board already fills each box on any screen; this scales that
              fit back down. 30 keeps it filling the panel
            </span>
          </div>
        </div>

        <p className="dialog-note">
          The token is only used for the connection check; eShoe authorises
          scoring with each game's GUID. It is stored on this device only.
        </p>
      </div>

      <div className="dialog-buttons">
        <button type="button" className="button button-primary" onClick={saveAndScore} disabled={!isConfigured(settings)}>
          OK
        </button>
        <button
          type="button"
          className="button"
          onClick={() => {
            save();
            navigate("/qr");
          }}
          disabled={!isConfigured(settings)}
          title="Print a code other devices can scan instead of typing the number and token"
        >
          QR code
        </button>
        <button
          type="button"
          className="button"
          onClick={() => {
            setSettings({ ...DEFAULT_SETTINGS });
            setResult(null);
            setClasses(null);
            setSaved(false);
          }}
        >
          Cancel
        </button>
        <span className="dialog-saved">
          {saved ? "Saved on this device." : ""}
        </span>
      </div>
    </div>
  );
}
