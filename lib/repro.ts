import type { BugReport, ReproRecipe, ToolCallEvent, TraceEvent } from "bugwitness";
import { SHOP_SOURCE } from "./shop-source.generated";

/**
 * Builds a sandbox replay for a report: the real shop code, plus a script that re-runs the
 * failing shop action with the cart and arguments recorded in the trace, then checks the
 * result (a crash, a missing price, or a total that doesn't add up).
 */
export function buildRepro(report: BugReport): ReproRecipe | null {
  const events = report.evidence.events;
  const calls = events
    .map((e, i) => ({ e, i }))
    .filter((x): x is { e: ToolCallEvent; i: number } => x.e.type === "tool_call");
  if (!calls.length) return null;

  const failed = calls.filter((c) => !c.e.ok).at(-1);
  const related = report.input.relatedTool ? calls.filter((c) => c.e.tool === report.input.relatedTool).at(-1) : undefined;
  const target = failed ?? related ?? calls.at(-1)!;
  const cart = cartBefore(events, target.i) ?? { items: [] };

  const replay = `import * as shop from "./shop.ts";
const tool = ${JSON.stringify(target.e.tool)};
const cart = ${JSON.stringify(cart)};
const args = ${JSON.stringify(target.e.input ?? {})};
const done = (reproduced, detail) => console.log("BUGWITNESS_RESULT " + JSON.stringify({ reproduced, detail }));
const usd = (n) => "$" + n.toFixed(2);
function checkSummary(s) {
  const missing = s.lines.filter((l) => l.unitPrice == null).map((l) => l.name);
  if (missing.length) return "No price for: " + missing.join(", ");
  const expected = Math.round((s.subtotal - s.discount + (s.giftWrap ? 6 : 0)) * 100) / 100;
  if (Math.abs(s.total - expected) > 0.005)
    return "Total is " + usd(s.total) + " but subtotal " + usd(s.subtotal) + " − discount " + usd(s.discount) + (s.giftWrap ? " + gift wrap $6.00" : "") + " = " + usd(expected);
  return null;
}
console.log("Replaying " + tool + " with cart " + JSON.stringify(cart) + " and args " + JSON.stringify(args));
try {
  let summary;
  switch (tool) {
    case "checkout": {
      const r = shop.checkout(cart);
      console.log("checkout returned " + JSON.stringify(r));
      summary = shop.cartSummary(cart);
      break;
    }
    case "apply_coupon": {
      const r = shop.applyCoupon(cart, args.code ?? "");
      if (r.error) { done(false, "Coupon was rejected: " + r.error); process.exit(0); }
      summary = r.summary;
      break;
    }
    case "add_to_cart": summary = shop.cartSummary(shop.addToCart(cart, args.productId, args.quantity ?? 1)); break;
    case "remove_from_cart": summary = shop.cartSummary(shop.removeFromCart(cart, args.productId)); break;
    case "set_gift_wrap": summary = shop.cartSummary(shop.setGiftWrap(cart, !!args.enabled)); break;
    case "search_products": {
      const missing = shop.searchProducts(args.query ?? "").filter((p) => p.price == null).map((p) => p.name);
      done(missing.length > 0, missing.length ? "No price for: " + missing.join(", ") : "All matching products have prices");
      process.exit(0);
    }
    default: summary = shop.cartSummary(cart);
  }
  console.log("summary " + JSON.stringify(summary));
  const problem = checkSummary(summary);
  done(!!problem, problem ?? "Replay completed and the totals add up");
} catch (err) {
  done(true, err.name + ": " + err.message);
}
`;
  return {
    files: { "shop.ts": SHOP_SOURCE, "replay.ts": replay },
    command: "node --experimental-strip-types --no-warnings replay.ts",
  };
}

/** The cart recorded right before the target call ("cart before <tool>" log events). */
function cartBefore(events: readonly TraceEvent[], index: number) {
  for (let i = index; i >= 0; i--) {
    const e = events[i]!;
    if (e.type === "log" && e.message.startsWith("cart before")) return e.data;
  }
  return undefined;
}
