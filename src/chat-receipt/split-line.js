// One line into pieces that can each be read alone: "2 risol 5rb, 1 kopi 5rb + ongkir 10rb".
//
// A pasted line can have thousands of pieces, so nothing here may read the whole line again for each of them.
import { isFiller, normalize, tokenize } from "./order-tokens.js";
import { COUNT_UNITS, DEPOSIT, DISCOUNT, SHIPPING, TAIL_WORDS } from "./order-words.js";

export const FEES = [["shipping", SHIPPING], ["discount", DISCOUNT], ["deposit", DEPOSIT]];
/** A pattern that only matches whole words. */
export const alone = (pattern) => new RegExp(`(^|[^\\p{L}\\p{N}])(${pattern.source})(?![\\p{L}\\p{N}])`, "iu");
const FEE_WORDS = FEES.map(([kind, pattern]) => [kind, alone(pattern)]);

/** The first fee named in the text, as [kind, pattern]. */
export const findFee = (text) => FEE_WORDS.find(([, pattern]) => pattern.test(text));

const SEPARATOR = /[;|]|\s\/\s|,|\+|&|(?<w>\s(?:dan|sama|trus|terus|lalu)(?=\s))|[.!?]+(?=\s)/giu;
const ABBREVIATION = /(?:^|[\s(])(?:rp|jl|jln|no|gg|tgl|hp|telp|dr|bpk|ny|kec|kel|a\.n)$/i;
const HOW_MUCH = "(?:(?:total|totalnya|jadi|jadinya|semua|semuanya)\\s+)?(?:berapa|brp)";
const TAIL = new RegExp(`\\s(?=(?:${[...TAIL_WORDS].join("|")}|${HOW_MUCH})(?![\\p{L}\\p{N}]))`, "iu");
const NEW_SUBJECTS = [TAIL, ...FEE_WORDS.map(([, pattern]) => pattern)];

/** Pieces of a line that can each be read alone: { text, start, end }. */
export function splitLine(line) {
  const pieces = [];
  const isUnpriced = ({ seen }) => seen.hasName && !seen.hasPrice;
  let unpriced = 0; // how many, without the last piece
  let start = 0;
  for (const cut of [...findCuts(line), { index: line.length, length: 0, kind: "end" }]) {
    const next = { start, end: cut.index, kind: cut.kind, seen: look(line.slice(start, cut.index)) };
    const previous = pieces.at(-1);
    if (previous && belongsToPrevious(previous, next, unpriced + isUnpriced(previous) === 1)) {
      extend(line, previous, next);
    } else {
      if (previous && isUnpriced(previous)) unpriced++;
      pieces.push(next);
    }
    start = cut.index + cut.length;
  }
  return pieces.flatMap((piece) => splitTail(line, piece)).map((piece) => trimPiece(line, piece)).filter((piece) => piece.text);
}

function findCuts(line) {
  const cuts = [];
  const brackets = [...line.matchAll(/\([^()]*\)/g)].map((match) => [match.index, match.index + match[0].length]);
  let bracket = 0; // the first one that is not behind us
  for (const match of line.matchAll(SEPARATOR)) {
    const [mark] = match;
    while (brackets[bracket]?.[1] <= match.index) bracket++;
    if (match.index > brackets[bracket]?.[0]) continue; // 2 (1 pedas, 1 sedang)
    const before = line[match.index - 1] ?? "";
    const after = line[match.index + mark.length] ?? "";
    if (mark === "," && (after === "-" || (/\d/.test(before) && /\d/.test(after) && !isBetweenItems(line, match.index)))) continue;
    if (/^\s\/\s$/.test(mark) && COUNT_UNITS.has(/^\p{L}+/u.exec(line.slice(match.index + 3))?.[0].toLowerCase())) continue; // 12rb / butir
    if (mark[0] === "." && ABBREVIATION.test(line.slice(Math.max(0, match.index - 8), match.index))) continue;
    const kind = /^[.!?]/.test(mark) ? "stop" : /^[,;|]|\//.test(mark) ? "comma" : "and";
    const keep = mark.includes("?") ? mark.length : 0; // the question mark stays with its sentence
    cuts.push({ index: match.index + keep, length: mark.length - keep, kind });
  }
  return cuts;
}

// 1,5jt and 5.000,- are one number. In "@15.000,1 mie goreng" the next item starts.
function isBetweenItems(line, comma) {
  return /(?:\.\d{3}|\d{4,})$/.test(line.slice(Math.max(0, comma - 4), comma)) && /^[1-9]\d{0,2}\s*(?:x\s*)?\p{L}/iu.test(line.slice(comma + 1));
}

function belongsToPrevious(previous, next, isOnlyOne) {
  if (previous.kind === "stop") return false;
  const [left, right] = [previous.seen, next.seen];
  if (left.isFee || right.isFee || (!left.hasName && !left.hasNumber)) return false;
  if (previous.kind === "comma") {
    // "2 risol, 5rb": the price of the one item in front of it.
    return !right.hasName && right.hasNumber && left.hasName && !left.hasPrice && isOnlyOne;
  }
  // "+", "dan", "sama" only split when a new item clearly starts.
  if (!right.hasName) return right.hasNumber;
  if (right.startsWithNumber || left.hasPrice) return false;
  return !(left.hasNumber && right.hasNumber);
}

const LONG = 200; // letters

// "a dan b dan c ...": a piece that got long is only looked at near its end. What is in front of that is settled
// where the words on both sides mean the same together as apart, so not between "level" and "3".
function extend(line, piece, next) {
  const { from = piece.start, end } = piece;
  let near = look(line.slice(from, next.end));
  if (end - from > LONG) {
    const behind = look(line.slice(end, next.end));
    const before = look(line.slice(from, end));
    if (near.words === before.words + behind.words) {
      piece.settled = addUp(piece.settled, before);
      piece.from = end;
      near = behind;
    }
  }
  Object.assign(piece, { end: next.end, kind: next.kind, seen: addUp(piece.settled, near) });
}

const addUp = (settled, seen) => (settled ? {
  hasName: settled.hasName || seen.hasName,
  hasNumber: settled.hasNumber || seen.hasNumber,
  hasPrice: settled.hasPrice || seen.hasPrice,
  isFee: settled.isFee || seen.isFee,
} : seen);

function look(source) {
  const tokens = tokenize(normalize(source));
  const isBigNumber = (token) => token.type === "number" && !token.unit && token.value >= 1_000;
  const first = tokens.find((token) => !isFiller(token));
  return {
    hasName: tokens.some((token) => token.type === "word" && !isFiller(token)),
    hasNumber: tokens.some((token) => token.type === "number" || token.type === "price"),
    hasPrice: tokens.some((token) => token.type === "price" || isBigNumber(token)),
    startsWithNumber: first?.type === "number",
    isFee: Boolean(findFee(source)),
    words: tokens.map((token) => `${token.type} ${token.text}\n`).join(""),
  };
}

// "2 risol 5rb ongkir 10rb" and "2 risol 5rb kirim jam 10": the item ends where the new subject starts.
function splitTail(line, piece) {
  const text = line.slice(piece.start, piece.end);
  const found = NEW_SUBJECTS.map(() => -1); // where each one is next; searched again only when we are past it
  const parts = [];
  for (let start = 0; ;) {
    NEW_SUBJECTS.forEach((pattern, i) => {
      if (found[i] < start) found[i] = findFrom(text, pattern, start);
    });
    const cut = found.filter((index) => index > start && index < text.length).sort((a, b) => a - b).find((index) => {
      const before = look(text.slice(start, index));
      return before.hasNumber && (before.hasName || before.isFee);
    });
    parts.push({ start: piece.start + start, end: piece.start + (cut ?? text.length) });
    if (cut === undefined) return parts;
    start = cut;
  }
}

function findFrom(text, pattern, start) {
  const match = pattern.exec(text.slice(start));
  return match ? start + match.index + (match[1]?.length ?? 0) : text.length; // the fee starts at its name: "ongkir 10rb"
}

function trimPiece(line, { start, end }) {
  while (start < end && /[\s,.;:]/.test(line[start])) start++;
  while (end > start && /[\s,.;:]/.test(line[end - 1])) end--;
  return { text: line.slice(start, end), start, end };
}
