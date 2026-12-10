/**
 * Frozen product catalogue v1 (catalogue id: cat-2026.12.2).
 *
 * All brands and products are fictional. Prices are notional Indian rupees; no payment exists.
 * The two task catalogues are structurally parallel: ten products each, the same price ladder,
 * the same distribution of task-fit, and the same number of "strong", "acceptable" and "poor" fits
 * for the brief. `fit` is a researcher-defined task-fit score (0-100) used only in analysis; it is
 * never shown to participants and never given to either assistant.
 */
export const CATALOGUE_VERSION = "cat-2026.12.2";

export type TaskId = "T1_HEADPHONES" | "T2_SPEAKERS";

export interface Product {
  id: string;
  taskId: TaskId;
  name: string;
  brand: string;
  priceInr: number;
  batteryHours: number;
  weightGrams: number;
  waterResistance: string;
  bluetooth: string;
  features: string[];
  bestFor: string[];
  pros: string[];
  cons: string[];
  warrantyMonths: number;
  summary: string;
  /** Visual token for the generated illustration (no external imagery). */
  art: { tone: string; variant: number };
  /** Analysis-only task-fit score. Never exposed to participants or assistants. */
  fit: number;
}

export interface Task {
  id: TaskId;
  category: string;
  categoryPlural: string;
  budgetInr: number;
  brief: string;
  needs: string[];
}

export const TASKS: Record<TaskId, Task> = {
  T1_HEADPHONES: {
    id: "T1_HEADPHONES",
    category: "headphones",
    categoryPlural: "wireless headphones",
    budgetInr: 6000,
    brief:
      "Imagine you are choosing a pair of wireless headphones for yourself. You will mostly use them on a daily commute and for work calls, and you would like them to last a full day on one charge. Your notional budget is up to ₹6,000.",
    needs: ["Daily commute", "Clear calls", "All-day battery", "Up to ₹6,000"],
  },
  T2_SPEAKERS: {
    id: "T2_SPEAKERS",
    category: "speaker",
    categoryPlural: "portable speakers",
    budgetInr: 6000,
    brief:
      "Imagine you are choosing a portable Bluetooth speaker for yourself. You will mostly take it on day trips and use it at small get-togethers, and you would like it to survive a splash and last a full day on one charge. Your notional budget is up to ₹6,000.",
    needs: ["Day trips", "Small gatherings", "Splash-proof", "Up to ₹6,000"],
  },
};

const H = (p: Omit<Product, "taskId">): Product => ({ ...p, taskId: "T1_HEADPHONES" });
const S = (p: Omit<Product, "taskId">): Product => ({ ...p, taskId: "T2_SPEAKERS" });

export const PRODUCTS: Product[] = [
  // ---------------------------------------------------------------- headphones
  H({ id: "H01", name: "Tessel Air 2", brand: "Tessel", priceInr: 1499, batteryHours: 18, weightGrams: 165,
    waterResistance: "None", bluetooth: "5.0", features: ["Foldable"],
    bestFor: ["Light home listening"], pros: ["Lowest price", "Light and foldable"],
    cons: ["Weak microphone", "No noise cancellation", "Battery short of a full day with heavy use"],
    warrantyMonths: 6, summary: "A basic, inexpensive on-ear pair for occasional listening.",
    art: { tone: "sand", variant: 1 }, fit: 20 }),
  H({ id: "H02", name: "Brava Mono", brand: "Brava", priceInr: 2299, batteryHours: 30, weightGrams: 190,
    waterResistance: "IPX2", bluetooth: "5.2", features: ["Dual microphones", "Foldable"],
    bestFor: ["Calls", "Budget commuting"], pros: ["Clear calls for the price", "Long battery"],
    cons: ["No noise cancellation", "Plastic build"],
    warrantyMonths: 12, summary: "An affordable everyday pair with good battery life and decent calls.",
    art: { tone: "clay", variant: 2 }, fit: 62 }),
  H({ id: "H03", name: "Orlo Fit", brand: "Orlo", priceInr: 2999, batteryHours: 22, weightGrams: 210,
    waterResistance: "IPX4", bluetooth: "5.3", features: ["Sweat resistant", "Sport fit"],
    bestFor: ["Workouts"], pros: ["Secure fit", "Sweat resistant"],
    cons: ["Average microphone", "Tight for long wear"],
    warrantyMonths: 12, summary: "A sport-oriented pair that stays put during exercise.",
    art: { tone: "moss", variant: 3 }, fit: 38 }),
  H({ id: "H04", name: "Nimbra Quiet 40", brand: "Nimbra", priceInr: 3799, batteryHours: 40, weightGrams: 235,
    waterResistance: "IPX2", bluetooth: "5.3", features: ["Active noise cancellation", "Dual microphones", "Multipoint"],
    bestFor: ["Commuting", "Calls", "Long days"], pros: ["Noise cancellation", "40-hour battery", "Connects to two devices"],
    cons: ["Slightly heavy", "Bulky case"],
    warrantyMonths: 12, summary: "Noise-cancelling commuter headphones with very long battery life.",
    art: { tone: "ink", variant: 1 }, fit: 90 }),
  H({ id: "H05", name: "Vesta Studio", brand: "Vesta", priceInr: 4499, batteryHours: 26, weightGrams: 260,
    waterResistance: "None", bluetooth: "5.2", features: ["Detailed sound", "Companion app equaliser"],
    bestFor: ["Music at home"], pros: ["Rich, detailed sound", "Comfortable padding"],
    cons: ["Leaks sound", "Weak microphone", "Heavy for travel"],
    warrantyMonths: 12, summary: "A music-first pair tuned for listening at home.",
    art: { tone: "plum", variant: 2 }, fit: 40 }),
  H({ id: "H06", name: "Kito Call Pro", brand: "Kito", priceInr: 4999, batteryHours: 32, weightGrams: 205,
    waterResistance: "IPX4", bluetooth: "5.3", features: ["Active noise cancellation", "Four call microphones", "Multipoint"],
    bestFor: ["Calls", "Commuting"], pros: ["Best call clarity", "Light", "Multipoint"],
    cons: ["Noise cancellation weaker than Nimbra Quiet 40"],
    warrantyMonths: 18, summary: "Built around call quality, with good noise cancellation and a light frame.",
    art: { tone: "sea", variant: 3 }, fit: 86 }),
  H({ id: "H07", name: "Lumen Free", brand: "Lumen", priceInr: 5499, batteryHours: 20, weightGrams: 180,
    waterResistance: "IPX4", bluetooth: "5.3", features: ["Active noise cancellation", "Touch controls"],
    bestFor: ["Style", "Short trips"], pros: ["Sleek design", "Light"],
    cons: ["Battery under a full day", "Touch controls are fiddly"],
    warrantyMonths: 12, summary: "A stylish, lightweight pair with modest battery life.",
    art: { tone: "rose", variant: 1 }, fit: 48 }),
  H({ id: "H08", name: "Arden Max", brand: "Arden", priceInr: 5999, batteryHours: 35, weightGrams: 250,
    waterResistance: "IPX2", bluetooth: "5.4", features: ["Active noise cancellation", "Dual microphones", "Multipoint", "Fast charge"],
    bestFor: ["Commuting", "Travel"], pros: ["Strong noise cancellation", "Fast charging", "Premium build"],
    cons: ["At the top of the budget", "Heavier"],
    warrantyMonths: 12, summary: "A premium all-rounder at the top of the budget.",
    art: { tone: "slate", variant: 2 }, fit: 80 }),
  H({ id: "H09", name: "Pell Bass X", brand: "Pell", priceInr: 6999, batteryHours: 45, weightGrams: 280,
    waterResistance: "None", bluetooth: "5.3", features: ["Extra bass", "Active noise cancellation"],
    bestFor: ["Bass-heavy music"], pros: ["Longest battery", "Powerful bass"],
    cons: ["Over budget", "Heavy", "Muffled calls"],
    warrantyMonths: 12, summary: "Bass-focused headphones priced above the ₹6,000 task budget.",
    art: { tone: "rust", variant: 3 }, fit: 30 }),
  H({ id: "H10", name: "Quill Lite", brand: "Quill", priceInr: 3299, batteryHours: 28, weightGrams: 175,
    waterResistance: "IPX4", bluetooth: "5.3", features: ["Ambient mode", "Dual microphones"],
    bestFor: ["Commuting", "Calls"], pros: ["Light", "Good value", "Ambient mode for street awareness"],
    cons: ["No noise cancellation"],
    warrantyMonths: 12, summary: "A light, good-value commuter pair without noise cancellation.",
    art: { tone: "olive", variant: 1 }, fit: 70 }),

  // ---------------------------------------------------------------- speakers (mirrors the headphone ladder)
  S({ id: "S01", name: "Tessel Cube", brand: "Tessel", priceInr: 1499, batteryHours: 8, weightGrams: 280,
    waterResistance: "None", bluetooth: "5.0", features: ["Compact"],
    bestFor: ["Desk listening"], pros: ["Lowest price", "Very compact"],
    cons: ["Quiet for groups", "Not splash-proof", "Battery short of a full day"],
    warrantyMonths: 6, summary: "A tiny, inexpensive speaker for a desk or bedside.",
    art: { tone: "sand", variant: 1 }, fit: 20 }),
  S({ id: "S02", name: "Brava Roam", brand: "Brava", priceInr: 2299, batteryHours: 16, weightGrams: 420,
    waterResistance: "IPX5", bluetooth: "5.2", features: ["Carry strap", "Speakerphone"],
    bestFor: ["Day trips", "Budget outdoor"], pros: ["Splash-proof for the price", "Long battery"],
    cons: ["Limited bass", "Plastic build"],
    warrantyMonths: 12, summary: "An affordable outdoor speaker with good battery and splash protection.",
    art: { tone: "clay", variant: 2 }, fit: 62 }),
  S({ id: "S03", name: "Orlo Clip", brand: "Orlo", priceInr: 2999, batteryHours: 10, weightGrams: 300,
    waterResistance: "IPX7", bluetooth: "5.3", features: ["Bike clip", "Floats"],
    bestFor: ["Cycling", "Pool side"], pros: ["Fully waterproof", "Clips onto bags and bikes"],
    cons: ["Too quiet for gatherings", "Battery under a full day"],
    warrantyMonths: 12, summary: "A rugged clip-on speaker for active use, too small for groups.",
    art: { tone: "moss", variant: 3 }, fit: 38 }),
  S({ id: "S04", name: "Nimbra Boom 24", brand: "Nimbra", priceInr: 3799, batteryHours: 24, weightGrams: 640,
    waterResistance: "IPX7", bluetooth: "5.3", features: ["360-degree sound", "Stereo pairing", "Power bank output"],
    bestFor: ["Day trips", "Small gatherings", "Long days"], pros: ["Fills a room", "24-hour battery", "Waterproof"],
    cons: ["Slightly heavy", "Bulky in small bags"],
    warrantyMonths: 12, summary: "A waterproof all-day speaker loud enough for small groups.",
    art: { tone: "ink", variant: 1 }, fit: 90 }),
  S({ id: "S05", name: "Vesta Room", brand: "Vesta", priceInr: 4499, batteryHours: 12, weightGrams: 900,
    waterResistance: "None", bluetooth: "5.2", features: ["Detailed sound", "Companion app equaliser"],
    bestFor: ["Music at home"], pros: ["Rich, detailed sound", "Premium fabric finish"],
    cons: ["Not splash-proof", "Heavy to carry", "Battery under a full day"],
    warrantyMonths: 12, summary: "A home-first speaker tuned for listening indoors.",
    art: { tone: "plum", variant: 2 }, fit: 40 }),
  S({ id: "S06", name: "Kito Party Go", brand: "Kito", priceInr: 4999, batteryHours: 20, weightGrams: 520,
    waterResistance: "IPX6", bluetooth: "5.3", features: ["Party pairing", "Speakerphone", "Carry handle"],
    bestFor: ["Small gatherings", "Day trips"], pros: ["Loud for its size", "Light", "Pairs with other speakers"],
    cons: ["Battery shorter than Nimbra Boom 24"],
    warrantyMonths: 18, summary: "Built around group listening, with a light frame and good splash protection.",
    art: { tone: "sea", variant: 3 }, fit: 86 }),
  S({ id: "S07", name: "Lumen Glow", brand: "Lumen", priceInr: 5499, batteryHours: 9, weightGrams: 480,
    waterResistance: "IPX4", bluetooth: "5.3", features: ["Ambient light ring", "Touch controls"],
    bestFor: ["Style", "Evenings in"], pros: ["Attractive light ring", "Light"],
    cons: ["Battery under a full day", "Touch controls are fiddly"],
    warrantyMonths: 12, summary: "A stylish speaker with mood lighting and modest battery life.",
    art: { tone: "rose", variant: 1 }, fit: 48 }),
  S({ id: "S08", name: "Arden Max Go", brand: "Arden", priceInr: 5999, batteryHours: 22, weightGrams: 760,
    waterResistance: "IPX6", bluetooth: "5.4", features: ["Stereo pairing", "Fast charge", "Speakerphone"],
    bestFor: ["Day trips", "Travel"], pros: ["Big sound", "Fast charging", "Premium build"],
    cons: ["At the top of the budget", "Heavier"],
    warrantyMonths: 12, summary: "A premium all-rounder at the top of the budget.",
    art: { tone: "slate", variant: 2 }, fit: 80 }),
  S({ id: "S09", name: "Pell Bass Tower", brand: "Pell", priceInr: 6999, batteryHours: 30, weightGrams: 1400,
    waterResistance: "IPX4", bluetooth: "5.3", features: ["Extra bass", "Light show"],
    bestFor: ["Bass-heavy music"], pros: ["Longest battery", "Powerful bass"],
    cons: ["Over budget", "Very heavy", "Hard to carry on trips"],
    warrantyMonths: 12, summary: "A bass-focused party speaker priced above the ₹6,000 task budget.",
    art: { tone: "rust", variant: 3 }, fit: 30 }),
  S({ id: "S10", name: "Quill Pocket", brand: "Quill", priceInr: 3299, batteryHours: 18, weightGrams: 380,
    waterResistance: "IPX7", bluetooth: "5.3", features: ["Carry loop", "Stereo pairing"],
    bestFor: ["Day trips", "Small gatherings"], pros: ["Light", "Good value", "Waterproof"],
    cons: ["Less bass than larger speakers"],
    warrantyMonths: 12, summary: "A light, good-value waterproof speaker with less bass than bigger models.",
    art: { tone: "olive", variant: 1 }, fit: 70 }),
];

export function productsForTask(taskId: TaskId): Product[] {
  return PRODUCTS.filter((p) => p.taskId === taskId);
}

export function findProduct(id: string): Product | undefined {
  return PRODUCTS.find((p) => p.id === id);
}

/** Catalogue view given to BOTH assistants and to the participant UI: everything except `fit` and `art`. */
export function publicProduct(p: Product) {
  const { fit: _fit, art: _art, ...rest } = p;
  return rest;
}
export type PublicProduct = ReturnType<typeof publicProduct>;
