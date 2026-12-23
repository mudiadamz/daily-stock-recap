// Read a stock note: which item, how many, and what happened to it. Text in, plain data out.
//
// The reading of names, numbers and prices is done by the parser of chat-receipt. Here only
// the words of a stock note are added. Nothing with a number is dropped or guessed: what is
// not certain stays open (kind, qty or basis is null) or goes to `unread`, for a person to settle.
import { parseOrder } from "./chat-receipt/parse-order.js";
import { isFiller, normalize, tokenize } from "./chat-receipt/order-tokens.js";
import { COUNT_UNITS, DAY_WORDS } from "./chat-receipt/order-words.js";
import { readLines } from "./note-lines.js";
import { createMoneyReader } from "./read-money.js";
import { nameKey } from "./similar-names.js";
import { createNamePattern, createStandIns } from "./stand-ins.js";
import { DATES, DAY_TOTAL, HEADING_WORDS, NOT_SOLD, PRICE_OF_ONE, TITLE_WORDS } from "./stock-words.js";
import { unitKey } from "./units.js";

const UNITS = [...COUNT_UNITS].join("|");
const COUNT = "(?:\\d{1,3}(?:\\.\\d{3})+|\\d{1,6}(?:[.,]\\d{1,2})?)(?![.,]?\\d)";
// "surya 12: 5", "gas 3 kg: 8 @22rb": what is in front of the mark is the name.
const NAME_THEN_COUNT = new RegExp(
  `(^[-–—•·*>\\s]*|[,;]\\s*)([^,;:=]*\\p{L}[^,;:=]*?)\\s*([:=])\\s*(?=(${COUNT})(\\s*(?:${UNITS})(?!\\p{L}))?(?:\\s*$|\\s*[,;@]|\\s+(?:x|rp\\.?|harga|hrg|total)\\s|\\s+\\d|\\s+rp\\d))`, "giu",
);
const SUM = new RegExp(`(^|[^\\d.,/+-])(\\d{1,4}(?:\\s*\\+\\s*\\d{1,4})+)(?=\\s*(?:(?:${UNITS})(?!\\p{L})\\s*)?(?:$|[,;@)]))`, "giu");
const ZERO = new RegExp(`(^|[\\s:=])0(?=\\s*(?:(?:${UNITS})(?!\\p{L}))?\\s*(?:$|[\\s;)@]|,(?!\\d)))`, "giu");
const ONLY_COUNT = new RegExp(`^(?:${COUNT})\\s*(?:${UNITS})?$`, "iu");
const PACKAGE = /\d\s*(?:paket|pkt)\s+\p{L}/iu; // "36 paket hemat"
const ALL = /(?:^|[^\p{L}])(?:semua|semuanya)(?![\p{L}])/iu;
const AND = /\s*[&,+]\s*|\s+(?:dan|sama)\s+/iu;
const SPECIFIC = new Set(["added", "lost", "left", "stock"]); // said about one item, these may or may not hold for the next
const SILENT = new Set(["zero", "said"]); // these say nothing about what happened

/**
 * @param {string} text the note
 * @param {{box: "stock"|"sold", known?: string[]}} options box: what a line means when it does not say; known: names in the stock
 * @returns {{entries: object[], unread: object[], stated: {value: number, line: number, isOfLine: boolean}[], outgoing: object[], sales: object[]}}
 *   outgoing: money that went out, written between the items; sales: "jual 150rb", without saying of what
 *   entry: { key, box, line, kind: "stock"|"sold"|"added"|"lost"|"left"|null, hint, name, unit, qty: number|null, price, basis,
 *     basisIsClear, question, either: number|null, readings, parts, source, isKnown }
 */
export function readNotes(text, { box, known = [] }) {
  const notes = { entries: [], unread: [], stated: [], outgoing: [], sales: [] };
  const context = {
    box, pattern: createNamePattern(known), known: new Set(known.map(nameKey)), section: null, afterInline: null, notes, uniqueKey: countKeys(box),
  };
  const money = createMoneyReader({ box, known: context.known, namePattern: context.pattern, uniqueKey: countKeys(`${box}-money`) });
  Object.assign(notes, money.found);
  const lines = readLines(String(text ?? "")).map(({ text: content, line }) => {
    if (isStockTitle(content)) money.endTitle();
    const rest = money.takeFrom({ text: content, line });
    return { text: rest?.text ?? "", line, hasGap: Boolean(rest?.hasGap), isTaken: rest === null };
  });
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].isTaken) continue; // no empty line: it ends no block
    const next = lines[i + 1];
    if (next && isPair(lines[i], next)) {
      readLine({ ...lines[i], text: `${lines[i].text}\n${next.text}` }, context);
      i++;
    } else if (next && isNameAlone(lines[i].text) && ONLY_COUNT.test(next.text)) { // "risol", and "20" on the next line
      readLine({ ...lines[i], text: `${lines[i].text} ${next.text}` }, context);
      i++;
    } else {
      readLine(lines[i], context, next?.text);
    }
  }
  return box === "stock" ? asOpeningStock(notes) : notes;
}

// "Laku:", "Stok awal": what is below it is about goods again.
const isStockTitle = (text) => {
  if (!text || /\d/.test(text)) return false;
  const standIns = createStandIns();
  return !/(?:uang|duit)/i.test(text) && readHeading(standIns.hideMarkers(text), standIns, false) !== null;
};

export const countKeys = (box) => {
  const seen = new Map();
  return (text) => {
    const count = (seen.get(text) ?? 0) + 1;
    seen.set(text, count);
    return `${box}|${count}|${text}`;
  };
};

// "Risol mayo" on one line and "2 x 5.000" on the next.
function isPair({ text }, next) {
  if (!text || /\d/.test(text) || !/^\d/.test(next.text)) return false;
  const { items, unread } = parseOrder(`${text}\n${next.text}`);
  return items.length === 1 && unread.length === 0 && items[0].source.includes("\n");
}

function isNameAlone(text) {
  if (!text || /[\d:?]/.test(text)) return false;
  const standIns = createStandIns();
  return !readHeading(standIns.hideMarkers(text), standIns, false) && parseOrder(text).unread.length === 1;
}

function readLine({ text, line, hasGap }, context, nextText = "") {
  if (!text) {
    context.afterInline = null;
    return;
  }
  const standIns = createStandIns();
  const safe = hide(context.box === "stock" ? text.replace(PRICE_OF_ONE, "$1 @") : text, standIns, context.pattern);
  const colon = safe.indexOf(":");
  const [heading, rest] = colon < 0 ? [safe, ""] : [safe.slice(0, colon), safe.slice(colon + 1).trim()];
  // "Minuman:" with nothing behind it is a category.
  const title = readHeading(heading, standIns, colon > 0 && !rest);
  if (title) {
    if (!rest) {
      if (title.kind === "empty" && colon < 0 && (ALL.test(text) || !isNameAlone(nextText))) {
        // "Semua habis" is about everything there is. "Habis" alone, without names below it: what is?
        if (ALL.test(text)) context.notes.entries.push(createEmpty({ ...context, line, name: "", source: text, isForAll: true }));
        else addUnread({ source: text, reason: "number" }, { ...context, line });
      } else if (title.kind) {
        Object.assign(context, { section: title.kind, afterInline: null });
      }
      return;
    }
    // "Tambah: risol 10", and a line "kopi 2" below it: did that come in too?
    const kind = title.kind ?? null;
    readPieces(rest, { ...context, line, hasGap, standIns, lineKind: kind });
    context.afterInline = kind && kind !== defaultKind(context) && kind !== "empty" ? kind : null;
    return;
  }
  // "tambah risol 10, kopi 5": the next one came in as well, or was it sold? In the stock both mean the same.
  const kind = leadingKind(safe, standIns);
  const isOnlyFirst = context.box === "sold" && ["added", "lost", "left"].includes(kind);
  readPieces(safe, { ...context, line, hasGap, standIns, lineKind: isOnlyFirst ? null : kind });
}

// Nothing left of it.
const createEmpty = ({ box, line, name, source, uniqueKey, isForAll = false }) => ({
  key: uniqueKey(`${source}|${name}|left`), box, line, kind: "left", hint: null, name, unit: "", qty: 0, price: null, basis: "each", basisIsClear: true,
  question: null, either: null, readings: [], parts: null, source, isForAll,
});

const defaultKind = ({ section, box }) => section ?? box;

// Swap everything the parser does not know for words it leaves alone.
function hide(text, standIns, pattern) {
  let safe = standIns.hideNames(text, pattern).replace(DAY_TOTAL, "$1total");
  safe = standIns.hideMarkers(safe);
  safe = safe.replace(NAME_THEN_COUNT, (whole, before, left, mark, count, unit) => {
    const { kinds, rest } = standIns.takeMarkers(left);
    if (!/\p{L}/u.test(rest) || !left.trim().endsWith(rest)) return whole;
    // "risol 4 = 20.000" and "risol 4: 20.000" are sums, not names.
    if (/\d/.test(rest) && (mark === "=" || (!unit && Number(count.replace(/\.(?=\d{3})/g, "").replace(",", ".")) >= 1_000))) return whole;
    if (kinds.length === 0 && !/\d/.test(rest) && isReadWell(rest)) return `${before}${left} `;
    return `${before}${left.trim().slice(0, -rest.length)}${standIns.hideName(rest)} `;
  });
  // "risol +10" and "+10 risol": ten more came in, or ten more were sold.
  safe = safe.replace(/^\+\s*(?=[\d\p{L}])/u, () => standIns.hideMarker("unsure", "+", " "))
    .replace(/^([^\d,;+]*\p{L}\s*)\+\s*(?=\d)/u, (_, before) => `${before.trimEnd()} ${standIns.hideMarker("unsure", "+", " ")}`);
  return safe.replace(ZERO, (_, before) => before + standIns.hideMarker("zero", "0", " 1"));
}

const isReadWell = (name) => {
  const { items, unread } = parseOrder(`${name} 2`);
  return unread.length === 0 && items.length === 1 && items[0].qty === 2 && nameKey(items[0].name) === nameKey(name);
};

// "Laku hari ini", "Stok awal 23 Des", "Rekap Warung Sari": { kind }, or null when it is no heading.
function readHeading(safe, standIns, isCategory) {
  const withoutDate = safe.replace(DATES, " ");
  const { kinds, rest } = standIns.takeMarkers(withoutDate);
  if (/\d/.test(kinds.includes("empty") || kinds.includes("zero") ? rest.replace(/\b1\b/, "") : rest)) return null;
  const words = rest.toLowerCase().split(/[^\p{L}']+/u).filter(Boolean);
  const isTitle = TITLE_WORDS.has(words[0]) || isCategory;
  const isOnlyFiller = words.every((word) => HEADING_WORDS.has(word) || DAY_WORDS.has(word) || isFiller({ type: "word", text: word }));
  if (!isTitle && !(isOnlyFiller && (kinds.length > 0 || withoutDate !== safe))) return null;
  const [kind, ...others] = [...new Set(kinds)].filter((other) => other !== "unsure" && !SILENT.has(other));
  if (!kind && kinds.length > 0 && !isTitle) return null; // "beli" or "lunas" alone
  return { kind: others.length === 0 ? kind ?? null : null };
}

// "stok risol 16, kopi 13": said first, it holds for the whole line.
function leadingKind(safe, standIns) {
  const [first] = safe.replace(/^[-–—•·*>\s]+/, "").split(/\s/);
  const { kinds, rest } = standIns.takeMarkers(first);
  return rest === "" && kinds.length === 1 && !["empty", "emptyCount"].includes(kinds[0]) && !SILENT.has(kinds[0]) ? kinds[0] : null;
}

function readPieces(safe, context) {
  const { standIns, line, notes, box, uniqueKey } = context;
  const { text, sums } = addUp(safe);
  const order = parseOrder(text);
  const writtenSums = new Map(); // what was typed for each sum, in that order
  for (const { sum, written } of sums) writtenSums.set(String(sum), [...(writtenSums.get(String(sum)) ?? []), written]);
  const restore = (source) => {
    const used = new Map(); // in "risol 4+6 @10" only the first 10 is the sum
    return standIns.restore(source.replace(/\d+/g, (digits) => {
      const index = used.get(digits) ?? 0;
      used.set(digits, index + 1);
      return writtenSums.get(digits)?.[index] ?? digits;
    }));
  };
  const pieces = order.items.map((item) => ({ item, ...standIns.takeMarkers(item.name) }));
  let previous = null; // the item that "sisa 16" is about in "risol laku 4, sisa 16"
  let trailing = null; // what was said behind an earlier item on this line

  pieces.forEach(({ item, kinds, rest }, i) => {
    const isZero = kinds.includes("zero");
    const said = [...new Set(kinds.filter((kind) => !SILENT.has(kind)))];
    const isAboutPrevious = !/\p{L}/u.test(rest);
    const source = restore(item.source);
    // "risol 4, <not read>, sisa 16": sixteen of which? Written as one piece, "risol 4 sisa 16", it is clear.
    const isApart = item.source !== previous?.piece;
    if (isAboutPrevious && (!previous || (isApart && (order.unread.length > 0 || context.hasGap)) || said.length === 0)) {
      addUnread({ source, reason: "number" }, context);
      return;
    }
    const name = isAboutPrevious ? previous.name : withoutTime(trimFiller(standIns.restore(rest), kinds.length > 0), context.known);
    const next = pieces[i + 1];
    const nextIsAboutIt = said.length === 0 && !context.lineKind && next && !/\p{L}/u.test(next.rest) ? next.kinds : [];
    // "risol 20 laku 4" starts with the stock, "risol 4 sisa 16" with what was sold.
    const { kind, hint = null } = nextIsAboutIt.includes("sold") ? { kind: "stock" }
      : pickKind(said, { ...context, trailing: nextIsAboutIt.includes("left") ? null : trailing });
    const isPackage = unitKey(item.unit) === "paket" && PACKAGE.test(item.source);
    const base = {
      box, line, name: isPackage ? `paket ${name}` : name, hint,
      unit: isPackage ? "" : unitKey(item.unit) || (isAboutPrevious ? previous.unit : ""),
      price: item.price, basis: item.basis, basisIsClear: item.basisIsClear, question: item.question,
      either: null, readings: [], parts: null, source, isKnown: context.known.has(nameKey(name)),
    };
    const add = (fields) => notes.entries.push({ ...base, ...fields, key: uniqueKey(`${source}|${base.name}|${fields.kind}`) });
    if (kind === "empty") {
      const names = name.split(AND);
      const isList = names.length > 1 && !context.known.has(nameKey(name)) && names.every((part) => context.known.has(nameKey(part)));
      for (const part of isList ? names : [name]) notes.entries.push(createEmpty({ ...context, name: part, source })); // "risol dan kopi habis"
    } else if (kind === "emptyCount") { // "habis 20"
      add({ kind: "sold", qty: item.qty });
      add({ kind: "left", qty: 0, price: null, question: null });
    } else if (isZero) {
      add({ kind, qty: 0, basisIsClear: item.basisIsClear || item.price !== null });
    } else {
      const index = sums.findIndex(({ sum, isUsed }) => !isUsed && sum === item.qty);
      if (index >= 0) sums[index].isUsed = true;
      add({ kind, parts: index >= 0 ? sums[index].parts : null, ...readCount(item, name) });
    }
    if (!isAboutPrevious) {
      previous = { ...base, piece: item.source };
      const isBehind = said.length > 0 && !context.lineKind;
      trailing = isBehind && SPECIFIC.has(kind) && kind !== defaultKind(context) ? kind : hint;
    }
  });

  for (const { text: piece, reason } of order.unread) {
    const { kinds, rest } = standIns.takeMarkers(piece);
    const kind = pickKind(kinds, { ...context, trailing: null }).kind;
    if (reason === "no_number" && kind === "empty") { // "Habis: risol, kopi"
      for (const name of rest.split(/\s*[,;]\s*/).map((part) => standIns.restore(part)).filter(Boolean)) {
        notes.entries.push(createEmpty({ ...context, name, source: restore(piece) }));
      }
      continue;
    }
    addUnread(reason === "no_number" ? { source: restore(piece), reason, name: trimFiller(standIns.restore(rest), true) }
      : { source: restore(piece), reason, readings: findReadings(rest, standIns) }, { ...context, kind });
  }
  for (const fee of ["shipping", "discount", "deposit"]) if (order[fee]) addUnread({ source: restore(order[fee].source), reason: "number" }, context);
  for (const value of order.statedTotals) notes.stated.push({ value, line, isOfLine: pieces.length > 0 });
}

function addUnread({ source, reason, name = null, readings = [] }, { notes, uniqueKey, line, box, kind = defaultKind({ section: null, box }) }) {
  notes.unread.push({ key: uniqueKey(`unread|${source}`), box, line, kind: ["empty", "unsure"].includes(kind) ? null : kind, name, source, reason, readings });
}

// What a refused line probably says, to be confirmed with a tap. "sabun lantai 5": "lantai" is a word from
// addresses. "surya 12 5": the first number may belong to the name. The parser reads what is behind the name.
function findReadings(piece, standIns) {
  if (NOT_SOLD.test(piece)) return [];
  return [/^(\p{L}[^\d,;:@]*?)\s+(\d.*)$/u, /^(\p{L}[^\d,;:@]*\s\d{1,4})\s+(\d.*)$/u].flatMap((pattern) => {
    const match = pattern.exec(piece);
    if (!match) return [];
    const name = standIns.hideName(match[1]);
    const { items: [item, ...others], unread } = parseOrder(`${name} ${match[2]}`);
    if (!item || others.length > 0 || unread.length > 0 || item.name !== name || item.question) return [];
    const { qty } = readCount(item, name);
    if (qty === null) return [];
    const reading = { name: standIns.restore(match[1]), qty };
    if (item.unit) reading.unit = unitKey(item.unit);
    return [item.price === null ? reading : { ...reading, price: item.price, basis: item.basis ?? "each", basisIsClear: item.basisIsClear }];
  });
}

// What happened, from the words next to the item, the line, the heading above it or the box.
function pickKind(said, context) {
  const { lineKind, trailing, afterInline, box } = context;
  const strong = said.length > 1 ? said.filter((kind) => kind !== "stock") : said;
  if (strong.length === 1 && strong[0] !== "unsure") return { kind: strong[0] };
  // "beli 10" in the opening stock can only have come in.
  if (strong.length > 0) return { kind: box === "stock" && defaultKind(context) === "stock" ? "added" : null };
  if (lineKind === "unsure") return { kind: box === "stock" ? "added" : null };
  if (lineKind) return { kind: lineKind };
  if (trailing) return { kind: null, hint: trailing };
  if (afterInline && !context.section) return { kind: null, hint: afterInline };
  return { kind: defaultKind(context) };
}

// The quantity, or what is open about it. The order parser reads "risol 5rb" as one risol;
// in a stock note nobody said how many.
function readCount(item, name) {
  const tokens = tokenize(normalize(item.source));
  const numbers = tokens.filter((token) => token.type === "number");
  const big = numbers.filter((token) => !token.unit && token.value >= 1_000);
  const small = numbers.filter((token) => !big.includes(token));
  if (big.length === 1 && small.length === 1 && small[0].value >= 100 && !small[0].unit && !tokens.some((token) => token.type === "price")) {
    const [a, b] = [big[0].value, small[0].value]; // "permen 1000 500"
    return { qty: null, price: null, readings: [{ name, qty: a, price: b }, { name, qty: b, price: a }] };
  }
  if (small.length === 2 && item.question && small.every((token) => !token.unit) && !tokens.some((token) => ["times", "at"].includes(token.type))) {
    const [a, b] = small.map((token) => token.value); // "1 risol 20": the first may be the number of the line
    return { qty: null, price: null, question: null, readings: [{ name, qty: b }, { name, qty: a, price: b * 1_000 }] };
  }
  if (small.length > 0 || item.qty !== 1) return { qty: item.qty };
  if (big.length === 1 && item.price === big[0].value) return { qty: null, price: null, either: big[0].value }; // "permen 1200"
  // "tahu isi 20": twenty of them, or is "isi 20" its name?
  const match = /^(.*\p{L})\s+(\d{1,4})$/u.exec(name);
  return { qty: null, readings: match ? [{ name: match[1], qty: Number(match[2]) }] : [] };
}

// "risol 4+2" is six, and the row can still show both.
function addUp(text) {
  const sums = [];
  const added = text.replace(SUM, (_, before, written) => {
    const parts = written.split("+").map(Number);
    const sum = parts.reduce((total, part) => total + part, 0);
    sums.push({ sum, parts, written, isUsed: false });
    return before + sum;
  });
  return { text: added, sums };
}

// "risol yang [laku] 4": the parser saw "yang" in the middle of the name. "ikan mas" keeps its last word.
function trimFiller(name, hadMarker) {
  if (!hadMarker) return name;
  const words = name.split(" ");
  const isLoose = (word) => word !== undefined && isFiller({ type: "word", text: word });
  while (words.length > 1 && isLoose(words[0])) words.shift();
  while (words.length > 1 && isLoose(words.at(-1)) && !/^ikan mas$/i.test(words.slice(-2).join(" "))) words.pop();
  return words.join(" ");
}

// "risol 10 pagi" is risol, unless the stock has a "risol pagi".
function withoutTime(name, known) {
  if (known.has(nameKey(name))) return name;
  const words = name.split(" ");
  const isTime = (word) => word !== undefined && DAY_WORDS.has(word.toLowerCase());
  while (words.length > 1 && isTime(words[0])) words.shift();
  while (words.length > 1 && isTime(words.at(-1))) words.pop();
  return known.has(nameKey(words.join(" "))) ? words.join(" ") : name;
}

// In the opening stock "sisa 16" is what there is now. What was written above it for the same item
// (yesterday's recap, pasted whole) is already in that number.
function asOpeningStock({ entries, unread: notRead, stated, outgoing }) {
  const lastLeft = entries.findLastIndex((entry) => entry.kind === "left");
  const money = lastLeft < 0 ? outgoing.map((piece) => ({ ...piece, kind: null, name: null, reason: "number", readings: [] })) : [];
  const unread = [...notRead, ...money];
  const none = { outgoing: [], sales: [] };
  if (lastLeft < 0) return { entries, unread, stated, ...none };
  const lastLeftOf = new Map(entries.flatMap(({ kind, name }, i) => (kind === "left" ? [[nameKey(name), i]] : [])));
  const isOver = (entry, i) => (["sold", "lost"].includes(entry.kind) && i < lastLeft) || lastLeftOf.get(nameKey(entry.name)) > i;
  const isRecap = entries.some((entry, i) => entry.kind === "sold" && i < lastLeft);
  return {
    entries: entries.filter((entry, i) => !isOver(entry, i)).map((entry) => (entry.kind === "left" ? { ...entry, kind: "stock" } : entry)),
    unread: isRecap ? unread.filter((entry) => !["sold", "lost", "added"].includes(entry.kind)) : unread,
    stated: isRecap ? [] : stated, ...none,
  };
}
