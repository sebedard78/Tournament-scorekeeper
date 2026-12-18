import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { renderSVG } from "uqr";
import jsQR from "jsqr";
import { eventDetails, type EventDetails } from "../lib/eshoe";
import { isConfigured, loadSettings } from "../lib/settings";
import { applyShared, readShared, shareLink } from "../lib/share";

/**
 * The tournament as a code.
 *
 * A scorekeeper sets the tournament number and token once, prints this sheet,
 * and every other device joins by pointing a camera at it — no number, no
 * token, no typos. The sheet can be scanned by the phone's own camera app,
 * which opens the link and configures it on the way in, or by this screen's
 * Scan button for a device that is already showing Ringer.
 */
export default function Share() {
  const navigate = useNavigate();
  const settings = useMemo(() => loadSettings(), []);
  const configured = isConfigured(settings);

  const link = useMemo(
    () => (configured ? shareLink(settings) : ""),
    [configured, settings],
  );
  const code = useMemo(
    () => (link ? renderSVG(link, { border: 2, ecc: "M" }) : ""),
    [link],
  );

  const [details, setDetails] = useState<EventDetails>({ name: "", director: "" });
  const [copied, setCopied] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!configured) return undefined;
    let cancelled = false;
    eventDetails(settings.eventId.trim())
      .then((found) => {
        if (!cancelled) setDetails(found);
      })
      .catch(() => {
        // No name is a smaller problem than no code.
      });
    return () => {
      cancelled = true;
    };
  }, [configured, settings.eventId]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const scanned = useCallback(
    (text: string) => {
      const shared = readShared(text);
      if (!shared) {
        setProblem("That code is not a Ringer tournament code.");
        return;
      }
      applyShared(shared);
      navigate("/score");
    },
    [navigate],
  );

  if (!configured) {
    return (
      <div className="notice">
        <p>Set the tournament number before there is a code to share.</p>
        <Link className="button button-primary" to="/">
          Open System Setup
        </Link>
      </div>
    );
  }

  return (
    <div className="qr-page">
      <section className="qr-card">
        <header className="qr-head">
          <img className="qr-logo" src="/tournament-logo.png" alt="" />
          <p className="qr-brand">Ringer · eShoe scorekeeper</p>
        </header>

        <p className="qr-event">
          {details.name || `Tournament ${settings.eventId.trim()}`}
        </p>
        <p className="qr-detail">
          Event {settings.eventId.trim()}
          {details.director ? ` · Director ${details.director}` : ""}
        </p>

        {/* The code is the link: scanning it opens this app on that device with
            the tournament already filled in. */}
        <div className="qr-code" dangerouslySetInnerHTML={{ __html: code }} />

        <p className="qr-instructions">
          Point a phone camera at this code to open Ringer on that device, set up
          for this tournament.
        </p>
        <p className="qr-link">{link}</p>
        <p className="qr-lock">
          {settings.lockHash
            ? "A device that scans this code is locked out of Setup until the setup PIN is entered."
            : "Without a setup PIN, a device that scans this code can change the tournament. Set one in System Setup to lock it."}
        </p>
      </section>

      <div className="qr-actions">
        <button type="button" className="button button-primary" onClick={() => window.print()}>
          Print
        </button>
        <button type="button" className="button" onClick={() => void copy()}>
          {copied ? "Link copied" : "Copy link"}
        </button>
        <button
          type="button"
          className="button"
          onClick={() => {
            setProblem(null);
            setScanning((current) => !current);
          }}
        >
          {scanning ? "Close scanner" : "Scan a code"}
        </button>
        <Link className="button" to="/">
          Back to setup
        </Link>
      </div>

      {scanning ? (
        <Scanner onFound={scanned} problem={problem} onProblem={setProblem} />
      ) : null}
    </div>
  );
}

/**
 * The camera, decoding whatever code it is pointed at.
 *
 * The frames are read with jsQR rather than the platform's BarcodeDetector,
 * which Safari does not have — the point of the feature is a phone belonging to
 * somebody else, and that phone may well be an iPhone.
 */
function Scanner({
  onFound,
  problem,
  onProblem,
}: {
  onFound: (text: string) => void;
  problem: string | null;
  onProblem: (text: string | null) => void;
}) {
  const video = useRef<HTMLVideoElement | null>(null);
  const [cameraProblem, setCameraProblem] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let frame = 0;
    let stopped = false;

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });

    const tick = () => {
      if (stopped) return;
      frame = requestAnimationFrame(tick);

      const element = video.current;
      if (!element || !context) return;
      if (element.readyState < element.HAVE_ENOUGH_DATA) return;
      if (!element.videoWidth || !element.videoHeight) return;

      canvas.width = element.videoWidth;
      canvas.height = element.videoHeight;
      context.drawImage(element, 0, 0);

      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      const found = jsQR(pixels.data, pixels.width, pixels.height, {
        inversionAttempts: "attemptBoth",
      });
      if (!found?.data) return;

      stopped = true;
      cancelAnimationFrame(frame);
      onProblem(null);
      onFound(found.data);
    };

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraProblem("This browser cannot open a camera. Use the phone's own camera app on the printed code instead.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
      } catch {
        setCameraProblem(
          "The camera did not open — allow it for this site, or scan the printed code with the phone's camera app instead.",
        );
        return;
      }

      const element = video.current;
      if (!element) return;
      element.srcObject = stream;
      try {
        await element.play();
      } catch {
        // Autoplay can be refused; the frames still arrive once it plays.
      }
      frame = requestAnimationFrame(tick);
    };

    void start();

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [onFound, onProblem]);

  return (
    <div className="qr-scan">
      <video ref={video} className="qr-video" muted playsInline />
      <p className="qr-scan-note">
        {cameraProblem ?? problem ?? "Point the camera at the code."}
      </p>
    </div>
  );
}
