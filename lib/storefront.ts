/** Presentation-only data for the storefront (photos, ratings, badges). Shop logic lives in shop.ts. */
export const PRODUCT_UI: Record<string, { image: string; rating: number; reviews: number; badge?: string }> = {
  "tent-2p": { image: "/products/tent-2p.jpg", rating: 4.8, reviews: 214, badge: "Bestseller" },
  "bag-20f": { image: "/products/bag-20f.jpg", rating: 4.6, reviews: 98 },
  "pack-45": { image: "/products/pack-45.jpg", rating: 4.7, reviews: 156, badge: "New" },
  "boots-m": { image: "/products/boots-m.jpg", rating: 4.9, reviews: 342, badge: "Top rated" },
  stove: { image: "/products/stove.jpg", rating: 4.5, reviews: 77 },
  lamp: { image: "/products/lamp.jpg", rating: 4.4, reviews: 63 },
  "socks-3": { image: "/products/socks-3.jpg", rating: 4.7, reviews: 128, badge: "Winter pick" },
  hammock: { image: "/products/hammock.jpg", rating: 4.6, reviews: 88 },
  "storm-shell": { image: "/products/storm-shell.jpg", rating: 4.8, reviews: 191, badge: "Bestseller" },
  "trail-rain": { image: "/products/trail-rain.jpg", rating: 4.7, reviews: 104 },
  beanie: { image: "/products/beanie.jpg", rating: 4.9, reviews: 233, badge: "Handmade" },
  gloves: { image: "/products/gloves.jpg", rating: 4.5, reviews: 71 },
  chair: { image: "/products/chair.jpg", rating: 4.6, reviews: 142 },
  lantern: { image: "/products/lantern.jpg", rating: 4.7, reviews: 95 },
  bottle: { image: "/products/bottle.jpg", rating: 4.3, reviews: 52 },
  mug: { image: "/products/mug.jpg", rating: 4.8, reviews: 310 },
  cup: { image: "/products/cup.jpg", rating: 4.6, reviews: 67 },
  compass: { image: "/products/compass.jpg", rating: 4.8, reviews: 119, badge: "New" },
  atlas: { image: "/products/atlas.jpg", rating: 4.4, reviews: 38 },
  drybag: { image: "/products/drybag.jpg", rating: 4.5, reviews: 84 },
};

export const PAGE_SIZE = 8;

export const CATEGORIES = [
  { id: "all", label: "All gear" },
  { id: "camping", label: "Camping" },
  { id: "hiking", label: "Hiking" },
  { id: "clothing", label: "Clothing" },
] as const;

/** One-click prompts so visitors can try the assistant without knowing what to type. */
export const SUGGESTIONS = [
  "Apply code WINTER10",
  "Check out my cart",
  "Tell me about the trail socks",
  "My total looks wrong",
];
