// "Risol mayo" on one line and "2 x 5.000" on the next are one item. They are only
// joined when both are clear; otherwise the lines stay as they are, for a person to read.
import { isFiller, normalize, tokenize } from "./order-tokens.js";
import {
  CITIES, DAY_WORDS, NEVER_IN_A_NAME, NEVER_STARTS_A_NAME, NOT_AN_ITEM, NUMBER_BELONGS_AFTER, ORDER_VERBS, PEOPLE, PLACE_WORDS,
  PRONOUNS, TAIL_WORDS,
} from "./order-words.js";

const LAUGHTER = /^(?:(?:wk)+w?|(?:h[aeiou]h?){2,})$/;
const LONGEST_NAME = 6; // words; anything longer is a sentence
const ANYWHERE = [NOT_AN_ITEM, NEVER_IN_A_NAME, PLACE_WORDS, TAIL_WORDS];
const AT_THE_START = [NEVER_STARTS_A_NAME, CITIES, NUMBER_BELONGS_AFTER]; // "Depok", "isi 5"

/**
 * Every pair becomes one line that has its `item`; all other lines stay as they are.
 * @param {{text: string, sender: string|null, isAfterBlank: boolean, isNumbered: boolean, isUnclear: boolean}[]} lines
 * @param {(line: object) => object} read reads one line into an empty order
 */
export function joinTwoLines(lines, read) {
  const joined = [];
  let last = null; // the line before, when it was not joined
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const before = last && isSameBlock(last, line) ? last : null;
    // "2 x 5.000 / Risol mayo / 3 x 4.000": the amounts come first here, so the next one is not of the risol.
    const isAfterNameless = Boolean(before?.isNameless);
    const item = !isAfterNameless && lines[i + 1] ? joinPair(line, lines[i + 1], read) : null;
    if (item) {
      joined.push({ ...line, item });
      last = null;
      i++;
      continue;
    }
    joined.push(line);
    const isNameless = isAmount(line.text) && !before?.couldBeName;
    last = { ...line, isNameless, couldBeName: !isAfterNameless && !isAmount(line.text) && couldBeName(line, read) };
  }
  return joined;
}

const isSameBlock = (line, next) => line.sender === next.sender && !next.isAfterBlank;

function joinPair(line, next, read) {
  if (!isSameBlock(line, next) || line.isUnclear || next.isUnclear || next.isNumbered) return null;
  if (!isAmount(next.text) || !isName(line.text) || !onlyItem(read({ ...line, isListed: true }))) return null;
  // Read apart, so that "Tahu isi" and "10 x 2.000" do not become "isi 10".
  const named = onlyItem(read({ ...line, text: `1 pcs ${line.text.replace(/[\s.,:;–—-]+$/, "")}` }));
  const priced = onlyItem(read({ ...next, text: `barang ${next.text}` }));
  if (!named || priced?.name !== "barang" || (priced.price === null && !priced.question)) return null;
  return { ...priced, name: named.name, source: `${line.text}\n${next.text}` };
}

function onlyItem({ items, unread, statedTotals, shipping, discount, deposit }) {
  const hasMore = unread.length > 0 || statedTotals.length > 0 || shipping || discount || deposit;
  return items.length === 1 && !hasMore ? items[0] : null;
}

// Not clear enough to join, but the amount below it is probably its own: "Lontong sayur, telur".
function couldBeName(line, read) {
  const { items, unread } = read(line);
  return !isPerson(wordsOf(line.text)) && (unread.length > 0 || items.at(-1)?.price === null);
}

// Only a quantity and a price: "2 x 5.000", "2 pcs @5000", "5.000 x 2 ya kak".
function isAmount(text) {
  const tokens = tokenize(normalize(text));
  const amounts = tokens.filter((token) => token.type === "number" || token.type === "price");
  return amounts.length >= 2
    && amounts.some((token) => token.type === "price" || (!token.unit && token.value >= 1_000))
    && tokens.every((token) => amounts.includes(token) || isFiller(token) || ["times", "at", "per"].includes(token.type)
      || (token.type === "equals" && !token.word));
}

// Only words, and none that belong to talk, a person or an address.
function isName(text) {
  const tokens = tokenize(normalize(text));
  if (text.includes("?") || tokens.some((token) => token.type !== "word")) return false;
  const words = tokens.map((token) => token.text.toLowerCase());
  const names = tokens.filter((token) => !isFiller(token)).map((token) => token.text.toLowerCase().split(" ")[0]); // "level 3" is one token
  if (names.length === 0 || names.length > LONGEST_NAME || names.every((word) => DAY_WORDS.has(word))) return false;
  return !AT_THE_START.some((list) => list.has(names[0])) && !isPerson(words)
    && !words.some((word) => LAUGHTER.test(word) || ANYWHERE.some((list) => list.has(word)));
}

const wordsOf = (text) => tokenize(normalize(text)).map((token) => token.text.toLowerCase());

// "Kak Rina" and "aku kangen", but not "kak mau risol mayo".
function isPerson(words) {
  return !words.some((word) => ORDER_VERBS.has(word)) && (PEOPLE.has(words[0]) || words.some((word) => PRONOUNS.has(word)));
}
