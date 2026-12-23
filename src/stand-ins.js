// The copied chat parser knows orders, not stock notes. So the words it would misread are
// swapped for made-up words it takes as part of a name, and put back after it has read the line.
import { COUNT_UNITS } from "./chat-receipt/order-words.js";
import { NOT_YET, PHRASES } from "./stock-words.js";

const KIND_LETTERS = { stock: "s", sold: "t", added: "p", lost: "r", left: "l", empty: "h", emptyCount: "j", unsure: "v", zero: "z", paid: "k" };
const LETTER_KINDS = new Map(Object.entries(KIND_LETTERS).map(([kind, letter]) => [letter, kind]));
const STAND_IN = /qz(?:m[a-z][bcdfghjk]+|n[bcdfghjk]+)/g;

const WORD_BEFORE = "(^|[^\\p{L}\\p{N}])"; // no lookbehind: older iPhones cannot load it
const WORD_AFTER = "(?![\\p{L}\\p{N}])";
const MARKERS = PHRASES.map(([kind, phrases]) => [kind, new RegExp(`${WORD_BEFORE}(${phrases})${WORD_AFTER}`, "giu")]);
const ENDS_WITH_NOT_YET = new RegExp(`${WORD_BEFORE}(?:${NOT_YET})\\s*$`, "iu");

/** A number as letters the parser never changes, all of one length so that none is the start of another. */
function letters(index) {
  return index.toString(8).padStart(5, "0").replace(/\d/g, (digit) => "bcdfghjk"[digit]);
}

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"); // no "\\-": the u flag refuses it

/** One pattern for all names already in the stock, the longest first. */
export function createNamePattern(names) {
  const usable = [...new Set(names.map((name) => name.trim()))].filter((name) => /\p{L}/u.test(name) && !COUNT_UNITS.has(name.toLowerCase()));
  if (usable.length === 0) return null;
  const sources = usable.sort((a, b) => b.length - a.length).map((name) => name.split(/\s+/).map(escapeRegex).join("\\s+"));
  return new RegExp(`${WORD_BEFORE}(${sources.join("|")})${WORD_AFTER}(?![.,]\\d)`, "giu");
}

/** A line with its stand-ins, and the way back. */
export function createStandIns() {
  const originals = new Map();

  const add = (prefix, original, after = "") => {
    const word = `${prefix}${letters(originals.size)}`;
    originals.set(word, { original, after });
    return word + after;
  };

  return {
    hideNames: (text, pattern) => (pattern ? text.replace(pattern, (_, before, name) => before + add("qzn", name)) : text),
    hideName: (name) => add("qzn", name),
    hideMarkers(text) {
      let result = text;
      for (const [kind, pattern] of MARKERS) {
        result = result.replace(pattern, (whole, before, phrase, offset, all) => {
          if (kind === "empty" && ENDS_WITH_NOT_YET.test(all.slice(0, offset) + before)) return whole;
          if (/^gratis$/i.test(phrase) && /^\s*ong/i.test(all.slice(offset + whole.length))) return whole; // free delivery
          const hasCount = kind === "empty" && /^\s*:?\s*\d/.test(all.slice(offset + whole.length)); // "habis 20"
          // Sold out has no number; the parser needs one to see an item.
          return before + add(`qzm${KIND_LETTERS[hasCount ? "emptyCount" : kind]}`, phrase, kind === "empty" && !hasCount ? " 1" : "");
        });
      }
      return result;
    },
    hideMarker: (kind, original, after = "") => add(`qzm${KIND_LETTERS[kind]}`, original, after),
    /** The text as it was written. */
    restore(text) {
      let result = text;
      for (const [word, { original, after }] of [...originals].reverse()) {
        result = result.replaceAll(word + after, () => original).replaceAll(word, () => original);
      }
      return result;
    },
    /** What the marker words in a text say, and the text without them. */
    takeMarkers(text) {
      const kinds = [];
      const rest = text.replace(STAND_IN, (word) => {
        if (!originals.has(word) || word[2] !== "m") return word;
        kinds.push(LETTER_KINDS.get(word[3]));
        return " ";
      }).replace(/\s+/g, " ").trim();
      return { kinds, rest };
    },
  };
}
