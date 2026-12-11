# BugWitness demo: Pinecone Supply Co.

A small outdoor-gear shop with an AI shopping assistant and **three bugs planted on purpose**. When you hit one, the assistant asks if it may report it. If you agree, it files a real GitHub issue **in this repo** using the [BugWitness SDK](https://github.com/linghong/bugwitness).

- **Try it:** _<Vercel URL>_
- **Issues the assistant has filed:** [Issues → label `demo-report`](https://github.com/linghong/bugwitness-demo/issues?q=label%3Ademo-report)

> This is a demo, so the filed issues are public. In a real app you would send them to a private repo (see below).

## The planted bugs

| Bug | Kind | Try this |
|---|---|---|
| Checkout with gift wrap crashes (`TypeError`) | crash | Add items, tick "Gift wrap", then ask the assistant to check out. It sees the tool error and offers to report it. |
| Coupon `WINTER10` makes the total go **up** | silent logic bug | Apply the coupon and tell the assistant "the discount made it more expensive". |
| Trail Socks (3-pack) have no price | data bug | Ask the assistant about socks. It notices the missing price. |

Each issue contains an LLM-written summary, steps to reproduce, expected vs. actual behavior, the redacted tool-call trace, and the user's own words.

## How the app uses BugWitness

- `lib/witness.ts` creates one BugWitness instance with a GitHub sink, an optional Slack sink, and the OpenAI report writer.
- `lib/agent.ts` wraps the shop tools with `session.wrapTools()` and gives the agent the `report_bug` tool.
- `app/api/*/route.ts` carries the signed session trace between requests with `session.exportState()`.

## Run it yourself

```bash
npm install
cp .env.example .env.local
npm run dev                      # http://localhost:3000
npm run smoke                    # optional UI smoke test (npx playwright install chromium first)
```

| Variable | Purpose |
|---|---|
| `OPENAI_API_KEY` | Chat agent and report write-up |
| `GITHUB_REPO` | `owner/repo` that receives issues |
| `GITHUB_TOKEN` | Fine-grained token (see below) |
| `BUGWITNESS_SECRET` | Signs session evidence: `openssl rand -hex 32` |
| `NEXT_PUBLIC_REPORTS_URL` | "View reports" link in the header (optional) |
| `SLACK_WEBHOOK_URL` | Also post reports to Slack (optional) |

Without `GITHUB_TOKEN`, reports are printed to the server console instead.

## Sending the issues to your private repo

1. Create a **private** repo, or use an existing one.
2. Create a fine-grained token at github.com/settings/personal-access-tokens/new:
   - **Repository access:** Only select repositories → your private repo
   - **Permissions:** Repository → **Issues: Read and write**. Leave everything else at *No access*.
3. Set the variables in `.env.local`, or in Vercel under Project → Settings → Environment Variables:
   ```
   GITHUB_REPO=your-org/your-private-repo
   GITHUB_TOKEN=github_pat_...
   ```
4. Restart the app and trigger a bug. The issue appears in your private repo with the `demo-report` label.

No code changes are needed. The SDK only needs a token that can create issues in the target repo. The token stays on the server and never reaches the browser.

## Deploy to Vercel

Import this repo in Vercel. It's detected as Next.js automatically. Add the environment variables above and deploy.

## Abuse limits on the public demo

Each session can file at most 5 reports. Consent is required before every report, and the chat endpoint is rate-limited to 20 requests per minute per IP.

## License

MIT
