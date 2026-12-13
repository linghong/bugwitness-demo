"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Floating "How to test" panel for hackathon judges. Draggable by its header,
 * can be minimized, and has a "Reset demo" button. Demo only, not part of the SDK.
 */
export function JudgeGuide({
  open,
  onClose,
  onResetSession,
  reportsUrl,
}: {
  open: boolean;
  onClose: () => void;
  onResetSession: () => void;
  reportsUrl?: string;
}) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [min, setMin] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetNote, setResetNote] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    function onMove(e: PointerEvent) {
      if (!drag.current || !panelRef.current) return;
      const w = panelRef.current.offsetWidth;
      const h = panelRef.current.offsetHeight;
      const x = Math.min(Math.max(8, e.clientX - drag.current.dx), window.innerWidth - w - 8);
      const y = Math.min(Math.max(8, e.clientY - drag.current.dy), window.innerHeight - Math.min(h, 60) - 8);
      setPos({ x, y });
    }
    function onUp() {
      drag.current = null;
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [open]);

  if (!open) return null;

  function startDrag(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest("button")) return;
    const r = panelRef.current!.getBoundingClientRect();
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    setPos({ x: r.left, y: r.top });
  }

  async function reset() {
    setResetting(true);
    setResetNote(null);
    try {
      const res = await fetch("/api/reset", { method: "POST" });
      const data = (await res.json()) as { note?: string };
      setResetNote(data.note ?? "Done.");
      if (res.ok) onResetSession();
    } catch {
      setResetNote("Couldn't reset. Please try again.");
    } finally {
      setResetting(false);
      setConfirming(false);
    }
  }

  const style = pos ? { left: pos.x, top: pos.y, right: "auto", bottom: "auto" } : undefined;

  return (
    <div ref={panelRef} className={`guide ${min ? "min" : ""}`} style={style} role="dialog" aria-label="How to test this demo" data-testid="judge-guide">
      <div className="guide-head" onPointerDown={startDrag}>
        <span className="grip" aria-hidden>⠿</span>
        <b>How to test BugWitness</b>
        <button className="icon-btn" onClick={() => setMin((m) => !m)} aria-label={min ? "Expand" : "Minimize"}>{min ? "▢" : "–"}</button>
        <button className="icon-btn" onClick={onClose} aria-label="Close guide">✕</button>
      </div>

      {!min && (
        <div className="guide-body">
          <p className="guide-lead">
            This store has 3 planted bugs. Try any test below, then turn on <b>Developer view</b> in Piney&apos;s chat to see what
            BugWitness recorded and filed. Drag this panel by its title bar.
          </p>

          <ol className="guide-steps">
            <li>
              <b>A bug nobody reports</b>
              <span>Ask Piney: <q>Add the tent and apply code WINTER10</q>. The total goes <i>up</i>. Piney apologizes and quietly files a bug.</span>
            </li>
            <li>
              <b>A customer complaint</b>
              <span>Ask: <q>Why don&apos;t the trail socks have a price?</q> Piney asks permission first. Say <i>yes</i> (filed with your words) or <i>no</i> (nothing is sent).</span>
            </li>
            <li>
              <b>A crash</b>
              <span>Add any item, tick <i>Gift wrap</i>, click <i>Checkout</i>, then <i>Ask Piney for help</i>.</span>
            </li>
          </ol>

          <div className="guide-where">
            <b>Where to look</b>
            <span>
              {reportsUrl ? <a href={reportsUrl} target="_blank" rel="noreferrer">GitHub issues →</a> : "GitHub issues"}{" "}
              The sandbox verification comment appears on a new issue about 20–60 s later. Refresh the issue page.
            </span>
            <span className="guide-note">Already reported? You&apos;ll get a &ldquo;seen again&rdquo; comment instead of a new issue. That&apos;s the duplicate protection.</span>
            <span className="guide-note">
              <strong>Can&apos;t find your issue?</strong> Another tester may have clicked <i>Reset demo</i>, which closes open
              issues. Click the issue link in Developer view, or check the <strong>Closed</strong> tab on GitHub.
            </span>
          </div>

          <div className="guide-reset">
            {!confirming ? (
              <button className="btn ghost" onClick={() => setConfirming(true)} disabled={resetting} data-testid="reset-demo">
                ↺ Reset demo
              </button>
            ) : (
              <div className="guide-confirm">
                <span>Close all open demo issues and start a new chat? Other people testing right now will be affected too.</span>
                <div>
                  <button className="btn" onClick={reset} disabled={resetting}>{resetting ? "Resetting…" : "Yes, reset"}</button>
                  <button className="btn ghost" onClick={() => setConfirming(false)} disabled={resetting}>Cancel</button>
                </div>
              </div>
            )}
            {resetNote && <p className="guide-result" role="status">{resetNote}</p>}
            {!confirming && <span className="guide-note">Closes the open demo issues (nothing is deleted) so your next test files a fresh issue and a fresh sandbox check.</span>}
          </div>
        </div>
      )}
    </div>
  );
}
