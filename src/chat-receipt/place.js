// "Bandung 40100" on its own is a place and its postcode, not a Bandung of Rp 40.100.
import { isFiller } from "./order-tokens.js";
import { AROUND_A_PLACE, CITIES, ISLANDS, MORE_CITIES, PROVINCES, SIDES } from "./order-words.js";

const KNOWN = [CITIES, MORE_CITIES, PROVINCES];

/**
 * True when there is nothing but known places and five digits. One word more ("kopi aceh 40100"), a dot ("40.100"),
 * a unit or a quantity, and it can be an item.
 * @param {{type: string, text: string, unit?: string}[]} tokens
 */
export function isPlaceWithPostcode(tokens) {
  const codes = tokens.filter((token) => token.type !== "word");
  if (codes.length === 0 || !codes.every((token) => token.type === "number" && /^\d{5}$/.test(token.text))) return false;
  const words = tokens.filter((token) => token.type === "word" && !isFiller(token))
    .flatMap((token) => token.text.toLowerCase().split(/[^\p{L}]+/u)); // "Kab.Bandung" is one token
  const name = words.join(" ");
  if (/(?:^| )kode ?pos(?: |$)/.test(name)) return true;
  const isRegion = words.some((word, i) => ISLANDS.has(word) && SIDES.has(words[i + 1])) || name.includes("nusa tenggara");
  return (isRegion || words.some((word) => KNOWN.some((list) => list.has(word))))
    && words.every((word) => [...KNOWN, ISLANDS, SIDES, AROUND_A_PLACE].some((list) => list.has(word)));
}
