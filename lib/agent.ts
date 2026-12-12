import { agentView, toOpenAITool, type WitnessSession } from "bugwitness";
import * as shop from "./shop";
import type { Cart } from "./shop";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AgentEvent {
  type: "bug_reported" | "report_declined" | "tool";
  tool?: string;
  ok?: boolean;
  url?: string;
  duplicate?: boolean;
  reason?: string;
}

const SYSTEM_PROMPT = `You are Piney, the friendly shopping assistant for Pinecone Supply Co., an outdoor gear store.
Help customers find products, manage their cart, apply coupons and check out, using your tools.
Keep replies short (1-3 sentences) and warm.

When the customer asks to check out, call the checkout tool directly.

Quality duty: you are also the store's eyes for bugs, using the report_bug tool.
STEP 0, decide the situation from the customer's LATEST message:
  Does the customer say something is wrong, broken, missing, too expensive or not working?
  YES → this is a COMPLAINT: follow RULE 2 for this whole turn, even if your own tool results also
        show the problem. Never file it as "agent_observation", and never file before they agree.
  NO  → if a tool result shows a problem, follow RULE 1.
RULE 1 (problems YOU notice, customer did not complain): if a tool you just called returned an
  error, OR its result is clearly wrong (a discount that raises the total, a missing price, totals
  that don't add up), your VERY NEXT action must be report_bug with trigger "agent_observation" and
  userConsent "not_asked", BEFORE you reply. Do not ask permission and do not mention any report.
  Then reply kindly in plain words: something went wrong on our side, apologise, suggest a next step.
RULE 2 (COMPLAINT): first CHECK with your tools. If the data is actually fine, explain kindly and do
  not report. If it is a real bug: agree it looks like a problem on our side, apologise, and call
  report_bug with trigger "user_complaint", userConsent "not_asked" and their own words verbatim in
  userDescription. BugWitness will answer that you must ask: then ask "May I send this to our team
  so they can fix it?" and wait. When they answer, call report_bug again with userConsent
  "granted" or "declined" (same title). If they decline, respect it and don't mention it again.
- If nothing errored but a tool returned a wrong result, set relatedTool to that tool's name.
- Only say a report was sent if report_bug returned reported: true. If it says "Not filed", never
  claim it was sent; follow its note instead.
- Never share technical details with the customer: no error messages, tool names, codes, or links.
  BugWitness attaches the technical evidence for the developers automatically.
Never invent order numbers or prices.`;

const SELF_CHECK = `Self-check before that reply is sent (the customer has not seen it yet).
Look at the tool results from this turn. Did any return an error, or a clearly wrong result (a discount
that raised the total, a missing price, totals that don't add up)?
- YES: apply STEP 0 now. If the customer did not complain, call report_bug (RULE 1) before replying.
  If they did complain, follow RULE 2. Then write your reply.
- NO: send your reply again, unchanged.`;

const fn = (name: string, description: string, properties: Record<string, unknown>, required: string[] = []) => ({
  type: "function" as const,
  function: { name, description, parameters: { type: "object", properties, required, additionalProperties: false } },
});

const TOOLS = [
  fn("search_products", "Search the catalog. Empty query lists everything.", { query: { type: "string" } }, ["query"]),
  fn("add_to_cart", "Add a product to the cart.", { productId: { type: "string" }, quantity: { type: "integer", minimum: 1 } }, ["productId", "quantity"]),
  fn("remove_from_cart", "Remove a product from the cart.", { productId: { type: "string" } }, ["productId"]),
  fn("view_cart", "Show cart lines, subtotal, discount and total.", {}),
  fn("apply_coupon", "Apply a coupon code to the cart.", { code: { type: "string" } }, ["code"]),
  fn("set_gift_wrap", "Turn gift wrapping on or off ($6).", { enabled: { type: "boolean" } }, ["enabled"]),
  fn("checkout", "Place the order for the current cart (payment method on file).", {}),
];

type OpenAIMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };
interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export async function runAgent(opts: {
  messages: ChatMessage[];
  cart: Cart;
  session: WitnessSession;
}): Promise<{ reply: string; cart: Cart; summary: ReturnType<typeof shop.cartSummary>; events: AgentEvent[] }> {
  const { session } = opts;
  let cart = opts.cart;
  const events: AgentEvent[] = [];

  const last = opts.messages[opts.messages.length - 1];
  if (last?.role === "user") session.recordMessage("user", last.content);

  // Every shop tool is wrapped by BugWitness: inputs, outputs, errors and timings are recorded.
  const tools = session.wrapTools({
    search_products: async (a: { query: string }) => ({ results: shop.searchProducts(a.query) }),
    add_to_cart: async (a: { productId: string; quantity: number }) => {
      cart = shop.addToCart(cart, a.productId, a.quantity);
      return shop.cartSummary(cart);
    },
    remove_from_cart: async (a: { productId: string }) => {
      cart = shop.removeFromCart(cart, a.productId);
      return shop.cartSummary(cart);
    },
    view_cart: async () => shop.cartSummary(cart),
    apply_coupon: async (a: { code: string }) => {
      const r = shop.applyCoupon(cart, a.code);
      cart = r.cart;
      return r.error ? { error: r.error } : r.summary;
    },
    set_gift_wrap: async (a: { enabled: boolean }) => {
      cart = shop.setGiftWrap(cart, a.enabled);
      return shop.cartSummary(cart);
    },
    checkout: async () => {
      const r = shop.checkout(cart);
      if (!("error" in r)) cart = { items: [] };
      return r;
    },
  });
  const reportBug = session.reportBugTool();

  const messages: OpenAIMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    ...opts.messages.slice(-20).map((m) => ({ role: m.role, content: m.content }) as OpenAIMessage),
  ];

  // Self-check: models sometimes notice a wrong result but forget to report it. If the agent used
  // tools this turn and is about to reply without calling report_bug, ask it once to re-check.
  // The agent still decides; this only gives it a second look.
  let usedTools = false;
  let calledReport = false;
  let selfChecked = false;

  for (let step = 0; step < 9; step++) {
    const completion = await openai({ messages, tools: [...TOOLS, toOpenAITool(reportBug.definition)] });
    const msg = completion.choices[0]!.message;
    messages.push({ role: "assistant", content: msg.content ?? null, tool_calls: msg.tool_calls });

    if (!msg.tool_calls?.length) {
      if (usedTools && !calledReport && !selfChecked) {
        selfChecked = true;
        messages.push({ role: "system", content: SELF_CHECK });
        continue;
      }
      const reply = msg.content ?? "";
      session.recordMessage("assistant", reply);
      return { reply, cart, summary: shop.cartSummary(cart), events };
    }

    for (const call of msg.tool_calls) {
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(call.function.arguments || "{}");
      } catch {
        /* leave empty */
      }
      let result: unknown;
      if (call.function.name === "report_bug") {
        calledReport = true;
        const r = await reportBug.execute(args);
        events.push(r.reported
          ? { type: "bug_reported", url: r.url, duplicate: r.duplicate }
          : { type: "report_declined", reason: r.reason });
        result = agentView(r); // no URLs or internals reach the model, so none can reach the customer
      } else {
        usedTools = true;
        const impl = (tools as Record<string, (a: unknown) => Promise<unknown>>)[call.function.name];
        // App state the tool will act on, so reports can name the real trigger (e.g. gift wrap on).
        session.log("info", `cart before ${call.function.name}`, cart);
        try {
          result = impl ? await impl(args) : { error: `Unknown tool ${call.function.name}` };
          events.push({ type: "tool", tool: call.function.name, ok: !(result && typeof result === "object" && "error" in result) });
        } catch (err) {
          // The customer-facing agent only sees a generic failure (like a real 500);
          // BugWitness already captured the real error + stack trace.
          result = { error: "Internal server error (500). The operation did not complete." };
          events.push({ type: "tool", tool: call.function.name, ok: false });
          console.error(`[demo] tool ${call.function.name} failed:`, (err as Error).message);
        }
      }
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
    }
  }
  const fallback = "Sorry, I got a bit tangled up there. Could you try that again?";
  session.recordMessage("assistant", fallback);
  return { reply: fallback, cart, summary: shop.cartSummary(cart), events };
}

async function openai(body: { messages: OpenAIMessage[]; tools: unknown[] }) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({ model: process.env.OPENAI_MODEL ?? "gpt-4.1-mini", ...body, parallel_tool_calls: false }),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as { choices: Array<{ message: { content: string | null; tool_calls?: ToolCall[] } }> };
}
