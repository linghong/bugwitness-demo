# BugWitness demo: Pinecone Supply Co.

A small outdoor-gear shop with an AI shopping assistant and **three bugs planted on purpose**. When the assistant notices a bug, it quietly files a real GitHub issue **in this repo** using the [BugWitness SDK](https://github.com/linghong/bugwitness). When *you* complain about one, it asks your permission first.

- **Try it:** **[bugwitness-demo.vercel.app](https://bugwitness-demo.vercel.app)**
- **Issues the assistant has filed:** [Issues → label `demo-report`](https://github.com/linghong/bugwitness-demo/issues?q=label%3Ademo-report)

> This is a demo, so the filed issues are public. Personal data is redacted, but in a real app you would send them to a private repo (see below).

## The planted bugs

| Bug | Kind | Try this | What happens |
|---|---|---|---|
| Checkout with gift wrap crashes (`TypeError`) | crash | Add items, tick "Gift wrap", ask Piney to check out | Piney apologises in plain words and **files the issue quietly** |
| Coupon `WINTER10` makes the total go **up** | silent logic bug | Ask Piney to apply `WINTER10` | Piney notices the total is wrong and **files quietly** |
| Coupon or socks problem you complain about | user complaint | "I applied WINTER10 and my total went up, that's broken!" | Piney checks, then **asks permission**. Say yes and it files the issue; say no and nothing is sent. |
| Trail Socks (3-pack) have no price | data bug | Ask Piney about socks, then complain | Same as above |

Customers never see error messages, tool names or issue links. Piney only learns that the team was notified. To see what BugWitness captured and filed, turn on the **Developer view** switch at the top of the chat. That panel is part of the demo, not the SDK.

About 20 seconds after an issue is filed, a **🧪 Sandbox verification** comment appears. BugWitness replayed the failing action in a throwaway [Sandcovery](https://www.sandcovery.com) sandbox, using the real shop code and the recorded cart, and confirms the bug: *"✅ Reproduced: Total is $273.90 but subtotal $249.00 − discount $24.90 = $224.10"*.

Each issue contains an LLM-written summary, steps to reproduce, expected vs. actual behavior, the redacted tool-call trace, and the chat and the user's own words only if the user agreed. Quiet reports contain technical evidence only.

## How the app uses BugWitness

- `lib/witness.ts` creates one BugWitness instance with a GitHub sink, optional Sentry and Slack sinks, and the OpenAI report writer.
- `lib/agent.ts` wraps the shop tools with `session.wrapTools()`, gives the agent the `report_bug` tool, and passes only `agentView(result)` back to the model.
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
| `SANDCOVERY_API_KEY` | Replay each new bug in a [Sandcovery](https://www.sandcovery.com) sandbox and comment the result (optional) |
| `SANDCOVERY_SLUG` | Sandbox size, e.g. `sandcovery/2x4:cheapest` |
| `SENTRY_DSN` | Also send reports to Sentry (optional; Project Settings → Client Keys) |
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

Product photos are from [Unsplash](https://unsplash.com) (Unsplash License).
