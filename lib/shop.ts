/**
 * Pinecone Supply Co. — a tiny fictional outdoor store.
 *
 * ⚠️ This file contains INTENTIONAL bugs for the BugWitness demo:
 *   BUG 1 (crash):  checkout() with gift wrap enabled throws a TypeError
 *                   (looks up the add-on by the wrong key).
 *   BUG 2 (silent): applyCoupon() ADDS the discount instead of subtracting it,
 *                   so WINTER10 makes the total go UP. Nothing throws — only an
 *                   attentive agent notices.
 *   BUG 3 (data):   the "Trail Socks (3-pack)" has no price in the catalog,
 *                   so its price shows up as null.
 */

export interface Product {
  id: string;
  name: string;
  price: number | null;
  category: string;
  emoji: string;
  description: string;
}

export interface CartItem {
  productId: string;
  quantity: number;
}

export interface Cart {
  items: CartItem[];
  coupon?: string | null;
  giftWrap?: boolean;
}

export const CATALOG: Product[] = [
  { id: "tent-2p", name: "Ridgeline 2-Person Tent", price: 249, category: "camping", emoji: "⛺", description: "Lightweight 3-season tent, 2.1 kg." },
  { id: "bag-20f", name: "Ember 20°F Sleeping Bag", price: 129, category: "camping", emoji: "🛌", description: "Synthetic fill, packs to 6 L." },
  { id: "pack-45", name: "Summit 45L Backpack", price: 159, category: "hiking", emoji: "🎒", description: "Ventilated back panel, rain cover included." },
  { id: "boots-m", name: "Granite Hiking Boots", price: 189, category: "hiking", emoji: "🥾", description: "Waterproof leather, Vibram sole." },
  { id: "stove", name: "Flicker Camp Stove", price: 49, category: "camping", emoji: "🔥", description: "Boils 1 L in 3.5 minutes." },
  { id: "lamp", name: "Glow Headlamp", price: 35, category: "hiking", emoji: "🔦", description: "400 lumens, USB-C rechargeable." },
  // BUG 3: price missing from the catalog import
  { id: "socks-3", name: "Trail Socks (3-pack)", price: null, category: "hiking", emoji: "🧦", description: "Merino wool blend." },
  { id: "hammock", name: "Drift Hammock & Tarp", price: 89, category: "camping", emoji: "🌳", description: "Ripstop hammock with rain tarp, 1.2 kg." },
  { id: "storm-shell", name: "Storm Shell Rain Jacket", price: 139, category: "clothing", emoji: "🧥", description: "Waterproof, breathable, pit zips." },
  { id: "trail-rain", name: "Women's Trail Rain Jacket", price: 129, category: "clothing", emoji: "🧥", description: "Packs into its own pocket." },
  { id: "beanie", name: "Ridge Merino Beanie", price: 29, category: "clothing", emoji: "🧢", description: "Hand-knit merino, one size." },
  { id: "gloves", name: "Summit Insulated Gloves", price: 45, category: "clothing", emoji: "🧤", description: "Touchscreen fingertips, warm to −10°C." },
  { id: "chair", name: "Basecamp Folding Chair", price: 69, category: "camping", emoji: "🪑", description: "Folds to 40 cm, holds 120 kg." },
  { id: "lantern", name: "Heritage Camp Lantern", price: 39, category: "camping", emoji: "🏮", description: "Warm dimmable LED, 30-hour battery." },
  { id: "bottle", name: "Clearwater Glass Bottle 1L", price: 24, category: "hiking", emoji: "🍶", description: "Borosilicate glass, swing-top lid." },
  { id: "mug", name: "Teepee Enamel Mug", price: 16, category: "camping", emoji: "☕", description: "Classic enamel, 350 ml." },
  { id: "cup", name: "Ember Steel Camp Cup", price: 19, category: "camping", emoji: "☕", description: "Stainless steel, safe over the fire." },
  { id: "compass", name: "Baseplate Compass", price: 32, category: "hiking", emoji: "🧭", description: "Declination adjust, glow-in-the-dark." },
  { id: "atlas", name: "Trail Atlas & Map Pack", price: 27, category: "hiking", emoji: "🗺️", description: "Waterproof maps of 40 classic trails." },
  { id: "drybag", name: "Riverside 20L Dry Bag", price: 34, category: "camping", emoji: "🎒", description: "Roll-top, fully waterproof." },
];

const COUPONS: Record<string, number> = { WINTER10: 0.1, HIKE20: 0.2 };

const ADD_ONS = { gift_wrap: { label: "Gift wrap", price: 6 } } as Record<string, { label: string; price: number }>;

export function findProduct(id: string) {
  return CATALOG.find((p) => p.id === id);
}

export function searchProducts(query: string) {
  const q = query.toLowerCase().trim();
  const hits = CATALOG.filter((p) => !q || `${p.name} ${p.category} ${p.description}`.toLowerCase().includes(q));
  return hits.map(({ id, name, price, category, description }) => ({ id, name, price, category, description }));
}

export function addToCart(cart: Cart, productId: string, quantity = 1): Cart {
  if (!findProduct(productId)) throw new Error(`Unknown product: ${productId}`);
  const items = cart.items.map((i) => ({ ...i }));
  const line = items.find((i) => i.productId === productId);
  if (line) line.quantity += quantity;
  else items.push({ productId, quantity });
  return { ...cart, items };
}

export function removeFromCart(cart: Cart, productId: string): Cart {
  return { ...cart, items: cart.items.filter((i) => i.productId !== productId) };
}

export function setGiftWrap(cart: Cart, enabled: boolean): Cart {
  return { ...cart, giftWrap: enabled };
}

const giftWrapCost = (cart: Cart) => (cart.giftWrap ? ADD_ONS["gift_wrap"]!.price : 0);

const round = (n: number) => Math.round(n * 100) / 100;

export function cartSummary(cart: Cart) {
  const lines = cart.items.map((i) => {
    const p = findProduct(i.productId)!;
    return { productId: i.productId, name: p.name, unitPrice: p.price, quantity: i.quantity, lineTotal: round((p.price ?? 0) * i.quantity) };
  });
  const subtotal = round(lines.reduce((s, l) => s + l.lineTotal, 0));
  const rate = cart.coupon ? COUPONS[cart.coupon] ?? 0 : 0;
  const discount = round(subtotal * rate);
  const giftWrapPrice = cart.giftWrap ? ADD_ONS["gift_wrap"]!.price : 0;
  // BUG 2: should be `subtotal - discount`
  const total = round(subtotal + discount + giftWrapPrice);
  return {
    lines,
    subtotal,
    coupon: cart.coupon ?? null,
    discountPercent: rate * 100,
    discount,
    giftWrap: !!cart.giftWrap,
    total,
    currency: "USD",
  };
}

export function applyCoupon(cart: Cart, code: string) {
  const normalized = code.trim().toUpperCase();
  if (!(normalized in COUPONS)) return { cart, error: `Coupon ${normalized} is not valid.` };
  const next = { ...cart, coupon: normalized };
  return { cart: next, summary: cartSummary(next) };
}

export function checkout(cart: Cart) {
  if (!cart.items.length) return { error: "Cart is empty." };
  const summary = cartSummary(cart);
  let total = summary.total;
  if (cart.giftWrap) {
    // Re-validate the add-on price at checkout.
    // BUG 1: the add-on key is "gift_wrap", not "giftWrap" → TypeError
    total = total - giftWrapCost(cart) + ADD_ONS["giftWrap"]!.price;
  }
  return {
    orderId: `PSC-${Math.floor(100000 + Math.random() * 900000)}`,
    status: "confirmed",
    charged: round(total),
    currency: "USD",
    estimatedDelivery: "3-5 business days",
  };
}
