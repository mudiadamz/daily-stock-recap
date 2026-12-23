// Units in a stock: which spellings are one unit, what is counted, and what fits into what.
import { PLAIN_UNITS, SAME_UNIT, SOLD_BY_AMOUNT } from "./chat-receipt/order-words.js";

const CONTAINERS = new Set(["lusin", "kodi", "box", "dus", "pack", "rim", "slop", "tray", "sisir", "tandan", "ikat", "kantong",
  "plastik", "toples", "loyang", "set", "paket", "buket", "jar", "renceng", "roll"]);

/** One spelling per unit; "" for pieces ("3 pcs" is "3"). */
export function unitKey(unit) {
  const low = (unit ?? "").toLowerCase();
  if (PLAIN_UNITS.has(low)) return "";
  // An order means the same with "dus" and "kotak". In a stock, a carton of milk holds many boxes.
  if (low === "dus" || low === "karton") return "dus";
  if (low === "renteng") return "renceng";
  return SAME_UNIT.get(low) ?? low;
}

// These hold an amount: a bottle of petrol from a stock in litres. An egg from a kilo of eggs is a piece.
const HOLDERS = new Set(["", "botol", "gelas", "bungkus", "kaleng", "pouch", "sachet", "porsi", "piring", "mangkok"]);

const isAmount = (unit) => SOLD_BY_AMOUNT.has(unit);
const rank = (unit) => (CONTAINERS.has(unit) ? 3 : unit === "ons" ? 2 : isAmount(unit) ? 1 : 0);

/** What an item is counted in: the smallest unit used for it, the first one when there are several. */
export function pickBaseUnit(units) {
  // "telur 3 kg" in the stock and "telur 2" sold: no unit is not a smaller unit.
  const candidates = isAmount(units[0]) ? units.filter((unit) => !HOLDERS.has(unit)) : units;
  return candidates.reduce((best, unit) => (rank(unit) < rank(best) ? unit : best), candidates[0] ?? "");
}

/** How many `to` are in one `from`, or null when only the person knows. */
export function findFactor(from, to) {
  if (from === to) return 1;
  if (from === "" && rank(to) === 0) return 1; // "indomie 60 bungkus", then "indomie 5"
  if (from === "lusin" && rank(to) === 0) return 12;
  if (from === "kodi" && rank(to) === 0) return 20;
  if (from === "ons" && to === "kg") return 0.1;
  return null;
}

export { isAmount };
export const isContainer = (unit) => CONTAINERS.has(unit);
