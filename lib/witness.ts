import { after } from "next/server";
import { consoleSink, createBugWitness, githubSink, openAIWriter, sandcoveryVerifier, sentrySink, webhookSink, type Sink } from "bugwitness";
import { buildRepro } from "./repro";

/**
 * One BugWitness instance per server. Secrets come from environment variables
 * (Vercel → Project → Settings → Environment Variables) and never reach the browser.
 */
function buildSinks(): Sink[] {
  const sinks: Sink[] = [];
  const { GITHUB_TOKEN, GITHUB_REPO, SENTRY_DSN, SLACK_WEBHOOK_URL } = process.env;
  if (GITHUB_TOKEN && GITHUB_REPO) {
    const [owner, repo] = GITHUB_REPO.split("/");
    sinks.push(githubSink({ token: GITHUB_TOKEN, owner: owner!, repo: repo!, labels: ["demo-report"] }));
  }
  // After GitHub, so the Sentry event can link to the GitHub issue.
  if (SENTRY_DSN) sinks.push(sentrySink({ dsn: SENTRY_DSN }));
  if (SLACK_WEBHOOK_URL) sinks.push(webhookSink({ url: SLACK_WEBHOOK_URL, format: "slack" }));
  if (!sinks.length || process.env.NODE_ENV !== "production") sinks.push(consoleSink());
  return sinks;
}

export const witness = createBugWitness({
  app: { name: "Pinecone Supply Co. (BugWitness demo)", version: "1.4.2", environment: process.env.VERCEL_ENV ?? "local" },
  sinks: buildSinks(),
  writer: process.env.OPENAI_API_KEY
    ? openAIWriter({ apiKey: process.env.OPENAI_API_KEY, model: process.env.OPENAI_REPORT_MODEL ?? process.env.OPENAI_MODEL })
    : undefined,
  secret: process.env.BUGWITNESS_SECRET ?? "dev-only-secret-change-me",
  maxReportsPerSession: 5,
  // Re-run each new bug in a throwaway Sandcovery sandbox and comment the result on the issue.
  verifier: process.env.SANDCOVERY_API_KEY
    ? sandcoveryVerifier({ apiKey: process.env.SANDCOVERY_API_KEY, slug: process.env.SANDCOVERY_SLUG, recipe: buildRepro })
    : undefined,
  // Verification takes ~10 s, so it runs after the customer already has Piney's reply.
  background: (task) => after(task),
});
