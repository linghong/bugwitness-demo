import { NextResponse } from "next/server";

/**
 * "Reset demo" for judges: closes the open demo issues so the next test files a
 * fresh issue (BugWitness only treats a bug as known while its issue is open)
 * and runs a fresh sandbox check. Closed issues stay visible on GitHub.
 *
 * Only touches open issues labelled "demo-report" in GITHUB_REPO, using the same
 * Issues-only token the demo already has. Nothing is deleted.
 */
export const maxDuration = 30;

const COOLDOWN_MS = 60_000;
let lastReset = 0; // best effort: per server instance

export async function POST() {
  const { GITHUB_TOKEN, GITHUB_REPO } = process.env;
  if (!GITHUB_TOKEN || !GITHUB_REPO) {
    return NextResponse.json({ closed: 0, note: "GitHub is not configured on this server, so there is nothing to reset." });
  }
  const wait = lastReset + COOLDOWN_MS - Date.now();
  if (wait > 0) {
    return NextResponse.json(
      { closed: 0, note: `The demo was just reset. Try again in ${Math.ceil(wait / 1000)} s.` },
      { status: 429 },
    );
  }
  lastReset = Date.now();

  const api = `https://api.github.com/repos/${GITHUB_REPO}`;
  const headers = {
    authorization: `Bearer ${GITHUB_TOKEN}`,
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": "bugwitness-demo",
  };

  try {
    const res = await fetch(`${api}/issues?state=open&labels=demo-report&per_page=50`, { headers, cache: "no-store" });
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    const issues = ((await res.json()) as Array<{ number: number; pull_request?: unknown }>).filter((i) => !i.pull_request);

    const results = await Promise.allSettled(
      issues.map((i) =>
        fetch(`${api}/issues/${i.number}`, {
          method: "PATCH",
          headers: { ...headers, "content-type": "application/json" },
          body: JSON.stringify({ state: "closed", state_reason: "completed" }),
        }).then((r) => {
          if (!r.ok) throw new Error(`GitHub ${r.status}`);
        }),
      ),
    );
    const closed = results.filter((r) => r.status === "fulfilled").length;
    return NextResponse.json({
      closed,
      note: closed
        ? `Closed ${closed} demo issue${closed === 1 ? "" : "s"}. Your next test will file a fresh one.`
        : "No open demo issues. You're ready to test.",
    });
  } catch {
    lastReset = 0;
    return NextResponse.json({ closed: 0, note: "Couldn't reach GitHub. Please try again in a moment." }, { status: 502 });
  }
}
