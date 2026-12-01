import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  eventClasses,
  eventScoring,
  testConnection,
  type EventClass,
  type ScoringMethod,
} from "../lib/eshoe";
import { PIN_PATTERN, hashPin, pinMatches } from "../lib/lock";
import { readLogo } from "../lib/sponsor";
import {
  DEFAULT_CLASS_RULE,
  DEFAULT_SETTINGS,
  PANEL_CHOICES,
  SCOREBOARD_MODES,
  isConfigured,
  loadSettings,
  saveSettings,
  type ClassRule,
  type RingerSettings,
} from "../lib/settings";

type Result = { ok: boolean; message: string } | null;

const digits = (value: string) => value.replace(/[^0-9]/g, "");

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
  const [classList, setClassList] = useState<EventClass[]>([]);
  const [scoring, setScoring] = useState<ScoringMethod | null>(null);
  const [checking, setChecking] = useState(false);
  const [saved, setSaved] = useState(false);
  const [logoProblem, setLogoProblem] = useState<string | null>(null);
  const [pinDraft, setPinDraft] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [unlockProblem, setUnlockProblem] = useState<string | null>(null);
  // Unlocking lasts for this visit: a reload asks again.
  const [unlocked, setUnlocked] = useState(false);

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

  // The class list needs no token, so it is read as soon as there is a
  // tournament number — the per-class end rules are set against it.
  useEffect(() => {
    if (!isConfigured(settings)) {
      setClassList([]);
      return undefined;
    }
    let cancelled = false;
    eventClasses(settings.eventId.trim())
      .then((list) => {
        if (!cancelled) setClassList(list);
      })
      .catch(() => {
        // Unreadable: whatever rules are already stored stay as they are.
      });
    return () => {
      cancelled = true;
    };
  }, [settings.eventId, settings.token]);

  const setClassRule = (eventClassId: number, patch: Partial<ClassRule>) => {
    const key = String(eventClassId);
    setSettings((current) => ({
      ...current,
      classRules: {
        ...current.classRules,
        [key]: { ...(current.classRules[key] ?? DEFAULT_CLASS_RULE), ...patch },
      },
    }));
    setSaved(false);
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

  const setPin = async () => {
    const pin = digits(pinDraft);
    if (!PIN_PATTERN.test(pin)) return;
    update({ lockHash: await hashPin(pin), locked: false });
    setPinDraft("");
  };

  const clearPin = () => {
    update({ lockHash: "", locked: false });
    setPinDraft("");
  };

  const unlock = async () => {
    setUnlocking(true);
    setUnlockProblem(null);
    try {
      if (await pinMatches(pinDraft, settings.lockHash)) {
        setUnlocked(true);
        setPinDraft("");
      } else {
        setUnlockProblem("That PIN does not match.");
      }
    } finally {
      setUnlocking(false);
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

  // A device that joined by scanning a code keeps the tournament it was given.
  if (settings.locked && settings.lockHash && !unlocked) {
    return (
      <div className="dialog setup-locked">
        <div className="dialog-title">System Setup</div>

        <div className="dialog-body">
          <h1 className="locked-title">Setup is locked on this device</h1>
          <p className="locked-note">
            This device was set up by scanning a tournament code, so the
            tournament number, token and display options stay as they were.
            Enter the setup PIN to change them.
          </p>

          <label className="locked-field" htmlFor="unlockPin">
            <span>Setup PIN</span>
            <input
              id="unlockPin"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              value={pinDraft}
              onChange={(event) => {
                setPinDraft(digits(event.target.value));
                setUnlockProblem(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") void unlock();
              }}
            />
          </label>

          {unlockProblem ? <p className="reply reply-bad">{unlockProblem}</p> : null}
        </div>

        <div className="dialog-buttons">
          <button
            type="button"
            className="button button-primary"
            onClick={() => void unlock()}
            disabled={unlocking || !PIN_PATTERN.test(pinDraft)}
          >
            {unlocking ? "Checking…" : "Unlock"}
          </button>
          <Link className="button" to="/score">
            Score Entry
          </Link>
        </div>
      </div>
    );
  }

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
          <label>Game Ends At</label>
          <div className="field-control">
            {classList.length === 0 ? (
              <span className="hint">
                A tournament number brings this event's classes here, so each
                one can end its games differently.
              </span>
            ) : (
              classList.map((item) => {
                const rule =
                  settings.classRules[String(item.eventClassId)] ?? DEFAULT_CLASS_RULE;
                return (
                  <div className="class-rule" key={item.eventClassId}>
                    <span className="class-rule-code">{item.classCode}</span>
                    <input
                      inputMode="numeric"
                      className="input-short"
                      value={rule.points}
                      onChange={(event) =>
                        setClassRule(item.eventClassId, { points: digits(event.target.value) })
                      }
                      placeholder="points"
                      aria-label={`${item.classCode}: points that end a game`}
                    />
                    <span className="hint hint-inline">points or</span>
                    <input
                      inputMode="numeric"
                      className="input-short"
                      value={rule.shoes}
                      onChange={(event) =>
                        setClassRule(item.eventClassId, { shoes: digits(event.target.value) })
                      }
                      placeholder="shoes"
                      aria-label={`${item.classCode}: shoes that end a game`}
                    />
                    <span className="hint hint-inline">shoes</span>
                    <button
                      type="button"
                      className={rule.ties ? "button button-tiny button-primary" : "button button-tiny"}
                      aria-pressed={rule.ties}
                      onClick={() => setClassRule(item.eventClassId, { ties: !rule.ties })}
                      title="A game may finish level instead of playing extra innings"
                    >
                      Ties
                    </button>
                    <button
                      type="button"
                      className={rule.rule29 ? "button button-tiny button-primary" : "button button-tiny"}
                      aria-pressed={rule.rule29}
                      onClick={() => setClassRule(item.eventClassId, { rule29: !rule.rule29 })}
                      title="Level at 29 or more when the shoes run out: drop the shoe limit and play on in two-inning blocks"
                    >
                      29
                    </button>
                  </div>
                );
              })
            )}
            <span className="hint">
              Whichever comes first. Score Entry stops taking calls when the game
              reaches either one — Undo still works if a call was wrong. Blank
              boxes ignore that half. Ties: a level game may stand. 29: a game
              level at 29 or more when the shoes run out loses its shoe limit and
              plays on. Both kinds of extra play run in two-inning blocks, and a
              game is only called at the end of a block.
            </span>
          </div>
        </div>

        <div className="field-row">
          <label htmlFor="setupPin">Setup PIN</label>
          <div className="field-control">
            <input
              id="setupPin"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              className="input-short"
              value={pinDraft}
              onChange={(event) => setPinDraft(digits(event.target.value))}
              placeholder={settings.lockHash ? "set" : "none"}
            />
            <button
              type="button"
              className="button"
              onClick={() => void setPin()}
              disabled={!PIN_PATTERN.test(pinDraft)}
            >
              {settings.lockHash ? "Change PIN" : "Set PIN"}
            </button>
            {settings.lockHash ? (
              <button type="button" className="button" onClick={clearPin}>
                Remove PIN
              </button>
            ) : null}
            <span className="hint">
              {settings.lockHash
                ? "Devices that scan this event's code are locked out of Setup until this PIN is entered. It is not printed."
                : "4 to 8 digits. With a PIN set, devices that scan this event's code cannot open Setup without it."}
            </span>
          </div>
        </div>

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
                ? "The board stays the right way up, for a screen standing on the far side of the desk."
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
