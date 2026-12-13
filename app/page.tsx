"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { JudgeGuide } from "./JudgeGuide";
import { CATALOG, type Cart } from "@/lib/shop";
import { CATEGORIES, PAGE_SIZE, PRODUCT_UI, SUGGESTIONS } from "@/lib/storefront";

type Summary = {
  lines: { productId: string; name: string; unitPrice: number | null; quantity: number; lineTotal: number }[];
  subtotal: number;
  coupon: string | null;
  discountPercent: number;
  discount: number;
  giftWrap: boolean;
  total: number;
};

type ChatItem = { kind: "msg"; role: "user" | "assistant"; content: string };
type FiledReport = { url?: string; duplicate?: boolean };
type Dialog = { kind: "ok" | "err"; title: string; text: string };

type TraceEvent = { type: string; tool?: string; ok?: boolean; role?: string; content?: string; caller?: string; message?: string; error?: { message: string } };

const REPORTS_URL = process.env.NEXT_PUBLIC_REPORTS_URL;
const SDK_URL = "https://github.com/linghong/bugwitness";
const money = (n: number | null | undefined) => (n == null || Number.isNaN(n) ? "—" : `$${n.toFixed(2)}`);

/** Reads (but cannot forge) the signed BugWitness state just to show what is captured. */
function decodeTrace(state: string | null): TraceEvent[] {
  if (!state) return [];
  try {
    const body = state.split(".")[0]!.replace(/-/g, "+").replace(/_/g, "/");
    const json = new TextDecoder().decode(Uint8Array.from(atob(body), (c) => c.charCodeAt(0)));
    return JSON.parse(json).events ?? [];
  } catch {
    return [];
  }
}

/* ---------- small inline icons ---------- */
const Icon = {
  cart: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="9" cy="20" r="1.4" /><circle cx="18" cy="20" r="1.4" /><path d="M2.5 3h3l2.6 12.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21.5 8H6.4" />
    </svg>
  ),
  send: (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  ),
  tree: (
    <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden>
      <path d="M16 3 7 15h5l-6 8h8v6h4v-6h8l-6-8h5z" fill="currentColor" />
    </svg>
  ),
  close: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  ),
};

function Stars({ rating }: { rating: number }) {
  return (
    <span className="stars" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} viewBox="0 0 20 20" width="13" height="13" aria-hidden>
          <path d="M10 1.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L10 14.8l-5.2 2.8 1-5.8L1.5 7.7l5.9-.8z" fill={rating >= i - 0.25 ? "currentColor" : "#e6e1d6"} />
        </svg>
      ))}
    </span>
  );
}

export default function Home() {
  const [cart, setCart] = useState<Cart>({ items: [] });
  const [summary, setSummary] = useState<Summary | null>(null);
  const [witnessState, setWitnessState] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [coupon, setCoupon] = useState("");
  const [busy, setBusy] = useState(false);
  const [category, setCategory] = useState<string>("all");
  const [page, setPage] = useState(1);
  const gridRef = useRef<HTMLElement>(null);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(true);
  const [devView, setDevView] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const [chat, setChat] = useState<ChatItem[]>([
    { kind: "msg", role: "assistant", content: "Hi, I'm Piney 🌲 I can help you find gear, apply coupons and check out. What are you shopping for today?" },
  ]);
  const [filed, setFiled] = useState<FiledReport[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const msgsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    msgsRef.current?.scrollTo({ top: msgsRef.current.scrollHeight, behavior: "smooth" });
  }, [chat, thinking]);

  const trace = useMemo(() => decodeTrace(witnessState), [witnessState]);
  const itemCount = cart.items.reduce((n, i) => n + i.quantity, 0);
  const products = CATALOG.filter((p) => category === "all" || p.category === category);
  const pageCount = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const pageProducts = products.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function resetSession() {
    setCart({ items: [] });
    setSummary(null);
    setWitnessState(null);
    setFiled([]);
    setCoupon("");
    setInput("");
    setChat([{ kind: "msg", role: "assistant", content: "Hi, I'm Piney 🌲 I can help you find gear, apply coupons and check out. What are you shopping for today?" }]);
  }

  function chooseCategory(id: string) {
    setCategory(id);
    setPage(1);
  }
  function goToPage(n: number) {
    setPage(n);
    gridRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function shopAction(action: string, args: Record<string, unknown> = {}) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/shop", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, args, cart, witnessState }),
      });
      const data = await res.json();
      if (data.witnessState) setWitnessState(data.witnessState);
      const failed = !res.ok ? (data.error ?? "Something went wrong.") : data.result?.error;
      if (failed) {
        if (action === "checkout") setDialog({ kind: "err", title: "We couldn't place your order", text: failed });
        else setNotice(failed);
        return;
      }
      const r = data.result;
      if (action === "checkout") {
        setCart({ items: [] });
        setSummary(null);
        setDialog({ kind: "ok", title: "Order confirmed 🎉", text: `Order ${r.orderId} is on its way. You were charged ${money(r.charged)}.` });
      } else {
        setCart(r.cart);
        setSummary(r.summary);
        if (action === "add_to_cart") {
          setJustAdded(String(args.productId));
          setTimeout(() => setJustAdded(null), 1200);
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function send(text: string) {
    if (!text.trim() || thinking) return;
    const next: ChatItem[] = [...chat, { kind: "msg", role: "user", content: text.trim() }];
    setChat(next);
    setInput("");
    setThinking(true);
    try {
      const messages = next.map(({ role, content }) => ({ role, content }));
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages, cart, witnessState }),
      });
      const data = await res.json();
      if (data.witnessState) setWitnessState(data.witnessState);
      if (!res.ok) {
        setChat((c) => [...c, { kind: "msg", role: "assistant", content: data.error ?? "Sorry, something went wrong." }]);
        return;
      }
      // Reports are shown only in the developer view; the customer never sees them.
      const newReports: FiledReport[] = (data.events ?? [])
        .filter((e: { type: string }) => e.type === "bug_reported")
        .map((e: FiledReport) => ({ url: e.url, duplicate: e.duplicate }));
      if (newReports.length) setFiled((f) => [...f, ...newReports]);
      setChat((c) => [...c, { kind: "msg", role: "assistant", content: data.reply }]);
      setCart(data.cart);
      setSummary(data.summary?.lines?.length ? data.summary : null);
    } finally {
      setThinking(false);
    }
  }

  return (
    <>
      <div className="promo">
        <span>❄️ Winter Sale: 10% off everything with code <b>WINTER10</b></span>
        <span className="promo-sep">·</span>
        <span>Free shipping over $75</span>
      </div>

      <div className="shell">
        <main>
          <header className="top">
            <a className="logo" href="#">
              <span className="logo-mark">{Icon.tree}</span>
              <span className="logo-text">
                Pinecone <em>Supply Co.</em>
              </span>
            </a>
            <nav className="nav">
              {CATEGORIES.map((c) => (
                <button key={c.id} className={category === c.id ? "active" : ""} onClick={() => chooseCategory(c.id)}>
                  {c.label}
                </button>
              ))}
            </nav>
            <button className="guide-btn" onClick={() => setGuideOpen(true)} data-testid="open-guide">🧪 How to test</button>
            <a className="cart-btn" href="#cart" aria-label={`Cart, ${itemCount} items`}>
              {Icon.cart}
              {itemCount > 0 && <span className="count">{itemCount}</span>}
            </a>
          </header>

          {showHint && (
            <div className="hint">
              <div>
                <b>This is a demo store with 3 hidden bugs.</b> Shop as usual or ask Piney for help. When something breaks,
                Piney uses <a href={SDK_URL} target="_blank" rel="noreferrer">BugWitness</a> to report it to the developers.
                {REPORTS_URL && (
                  <> See <a href={REPORTS_URL} target="_blank" rel="noreferrer">the reports on GitHub</a><span className="sep" aria-hidden="true">|</span></>
                )}
                <button className="linkish" onClick={() => setGuideOpen(true)}>Judges: how to test</button>
              </div>
              <button className="icon-btn" aria-label="Dismiss" onClick={() => setShowHint(false)}>{Icon.close}</button>
            </div>
          )}

          <section className="hero">
            <Image src="/hero.jpg" alt="Glowing tent in a pine forest at night" fill priority sizes="(max-width: 960px) 100vw, 900px" />
            <div className="hero-copy">
              <span className="eyebrow">Winter collection</span>
              <h1>Gear up for cold, quiet trails.</h1>
              <p>Tents, layers and light for long winter nights. Tested in the Sierra, built to last.</p>
              <div className="hero-actions">
                <a className="btn" href="#shop">Shop the collection</a>
                <span className="code-chip">Code <b>WINTER10</b> · 10% off</span>
              </div>
            </div>
          </section>

          <div className="store" id="shop">
            <section ref={gridRef} className="catalog">
              <div className="section-head">
                <h2>{CATEGORIES.find((c) => c.id === category)?.label}</h2>
                <span className="muted">
                  {products.length > PAGE_SIZE
                    ? `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, products.length)} of ${products.length}`
                    : `${products.length} products`}
                </span>
              </div>
              <div className="grid">
                {pageProducts.map((p) => {
                  const ui = PRODUCT_UI[p.id]!;
                  return (
                    <article className="card" key={p.id} data-testid={`product-${p.id}`}>
                      <div className="photo">
                        <Image src={ui.image} alt={p.name} fill sizes="(max-width: 960px) 50vw, 260px" />
                        {ui.badge && <span className="badge">{ui.badge}</span>}
                      </div>
                      <div className="card-body">
                        <span className="cat">{p.category}</span>
                        <h3>{p.name}</h3>
                        <p className="desc">{p.description}</p>
                        <div className="rating">
                          <Stars rating={ui.rating} /> <span>{ui.rating.toFixed(1)}</span> <span className="muted">({ui.reviews})</span>
                        </div>
                        <div className="row">
                          <span className={`price ${p.price == null ? "missing" : ""}`}>{money(p.price)}</span>
                          <button className="btn small" disabled={busy} onClick={() => shopAction("add_to_cart", { productId: p.id })} aria-label={`Add ${p.name}`}>
                            {justAdded === p.id ? "Added ✓" : "Add"}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
              {pageCount > 1 && (
                <nav className="pager" aria-label="Product pages">
                  <button disabled={page === 1} onClick={() => goToPage(page - 1)} aria-label="Previous page">‹ Prev</button>
                  {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
                    <button key={n} className={n === page ? "current" : ""} aria-current={n === page ? "page" : undefined} onClick={() => goToPage(n)}>
                      {n}
                    </button>
                  ))}
                  <button disabled={page === pageCount} onClick={() => goToPage(page + 1)} aria-label="Next page">Next ›</button>
                </nav>
              )}
            </section>

            <aside className="cart" id="cart" data-testid="cart">
              <h2>Your cart {itemCount > 0 && <span className="muted">({itemCount})</span>}</h2>
              {!summary || !summary.lines.length ? (
                <div className="empty">
                  <span>{Icon.cart}</span>
                  <p>Your cart is empty.<br />Add some gear, or ask Piney for ideas.</p>
                </div>
              ) : (
                <>
                  <ul className="lines">
                    {summary.lines.map((l) => (
                      <li key={l.productId}>
                        <div className="thumb">
                          <Image src={PRODUCT_UI[l.productId]?.image ?? "/hero.jpg"} alt="" fill sizes="48px" />
                        </div>
                        <div className="line-info">
                          <span className="line-name">{l.name}</span>
                          <span className="muted">Qty {l.quantity}</span>
                        </div>
                        <span className="line-total">{money(l.lineTotal)}</span>
                        <button className="icon-btn" aria-label={`Remove ${l.name}`} onClick={() => shopAction("remove_from_cart", { productId: l.productId })}>{Icon.close}</button>
                      </li>
                    ))}
                  </ul>

                  <div className="coupon">
                    <input type="text" placeholder="Coupon code" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} />
                    <button className="btn ghost" disabled={busy || !coupon} onClick={() => shopAction("apply_coupon", { code: coupon })}>Apply</button>
                  </div>
                  <label className="giftwrap">
                    <input type="checkbox" checked={!!cart.giftWrap} onChange={(e) => shopAction("set_gift_wrap", { enabled: e.target.checked })} />
                    <span>Gift wrap (+$6)</span>
                  </label>

                  <dl className="totals">
                    <dt>Subtotal</dt><dd>{money(summary.subtotal)}</dd>
                    {summary.coupon && (<><dt>Coupon {summary.coupon} (−{summary.discountPercent}%)</dt><dd className="discount">−{money(summary.discount)}</dd></>)}
                    {summary.giftWrap && (<><dt>Gift wrap</dt><dd>{money(6)}</dd></>)}
                    <dt>Shipping</dt><dd>{summary.subtotal >= 75 ? "Free" : "At checkout"}</dd>
                    <dt className="grand">Total</dt><dd className="grand" data-testid="total">{money(summary.total)}</dd>
                  </dl>
                  <button className="btn block" disabled={busy} onClick={() => shopAction("checkout")} data-testid="checkout">
                    Checkout
                  </button>
                  <p className="secure">🔒 Secure checkout · 30-day returns</p>
                </>
              )}
              {notice && <div className="notice" role="alert">{notice}</div>}
            </aside>
          </div>

          <footer className="foot">
            <span>Pinecone Supply Co. is a fictional store built to demo <a href={SDK_URL} target="_blank" rel="noreferrer">BugWitness</a>.</span>
            <span>Photos: Unsplash</span>
          </footer>
        </main>

        <aside className="chat" id="chat" aria-label="Chat with Piney">
          <div className="chat-head">
            <div className="avatar">{Icon.tree}</div>
            <div className="who">
              <b>Piney</b>
              <span className="status"><i /> Shopping assistant · online</span>
            </div>
            <button className={`dev-toggle ${devView ? "on" : ""}`} onClick={() => setDevView((v) => !v)} aria-pressed={devView}>
              <span className="switch" /> Developer view
            </button>
          </div>

          <div className="msgs" ref={msgsRef} data-testid="messages">
            {chat.map((c, i) => (
              <div key={i} className={`msg-row ${c.role}`}>
                {c.role === "assistant" && <div className="avatar sm">{Icon.tree}</div>}
                <div className={`msg ${c.role}`}>{c.content}</div>
              </div>
            ))}
            {thinking && (
              <div className="msg-row assistant">
                <div className="avatar sm">{Icon.tree}</div>
                <div className="msg assistant typing" aria-label="Piney is typing"><span /><span /><span /></div>
              </div>
            )}
          </div>

          {devView && (
            <div className="evidence" data-testid="dev-view">
              <div className="evidence-head">
                <b>Developer view</b>
                <span>demo only · {trace.length} events · {filed.length} reports</span>
              </div>
              {filed.map((r, i) => (
                <div key={i} className="bugcard" data-testid="bugcard">
                  🐞 {r.duplicate ? "Added to an existing" : "Filed a new"} bug report
                  {r.url ? <> · <a href={r.url} target="_blank" rel="noreferrer">{r.url.replace(/^https:\/\/github.com\//, "")}</a></> : " (server console)"}
                </div>
              ))}
              <ol>
                {trace.map((e, i) => (
                  <li key={i} className={(e.type === "tool_call" && !e.ok) || e.type === "error" ? "fail" : ""}>
                    {e.type === "message" ? `${e.role}: ${(e.content ?? "").slice(0, 70)}` :
                      e.type === "tool_call" ? `${e.ok ? "✓" : "✗"} ${e.caller}:${e.tool}${e.error ? ` — ${e.error.message}` : ""}` :
                      e.type === "error" ? `error: ${e.error?.message}` : `${e.type}: ${e.message ?? ""}`}
                  </li>
                ))}
              </ol>
            </div>
          )}

          <div className="suggestions">
            {SUGGESTIONS.map((s) => (
              <button key={s} disabled={thinking} onClick={() => send(s)}>{s}</button>
            ))}
          </div>
          <form className="composer" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <input data-testid="chat-input" placeholder="Ask Piney anything…" value={input} onChange={(e) => setInput(e.target.value)} />
            <button className="send" disabled={thinking || !input.trim()} aria-label="Send">{Icon.send}</button>
          </form>
        </aside>
      </div>

      <a className="ask-fab" href="#chat">💬 Ask Piney</a>

      <JudgeGuide open={guideOpen} onClose={() => setGuideOpen(false)} onResetSession={resetSession} reportsUrl={REPORTS_URL} />

      {dialog && (
        <div className="overlay" role="dialog" aria-modal="true" onClick={() => setDialog(null)}>
          <div className={`dialog ${dialog.kind}`} onClick={(e) => e.stopPropagation()}>
            <div className="dialog-icon">{dialog.kind === "ok" ? "✓" : "!"}</div>
            <h3>{dialog.title}</h3>
            <p data-testid="notice">{dialog.text}</p>
            <div className="dialog-actions">
              {dialog.kind === "err" && (
                <button className="btn ghost" onClick={() => { setDialog(null); send("I couldn't check out, it said something went wrong."); }}>
                  Ask Piney for help
                </button>
              )}
              <button className="btn" onClick={() => setDialog(null)}>{dialog.kind === "ok" ? "Keep shopping" : "Close"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
