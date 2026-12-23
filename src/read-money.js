// Read money in a note: how much an expense was, and sales that are written without items.
// Every amount comes from the parser of chat-receipt. One that can be read in two ways gets `options` instead.
import { askPrice } from "./chat-receipt/order-item.js";
import { isFiller, normalize, tokenize } from "./chat-receipt/order-tokens.js";
import { DAY_WORDS } from "./chat-receipt/order-words.js";
import { splitLine } from "./chat-receipt/split-line.js";
import { DAY_SALES, HAS_STOCK_WORD, NOT_SURELY_OUT, OUT_TITLE, OUT_TITLE_FIRST, PAYS_DEBT, RECAP_MONEY, SALES, SALES_AROUND, SHOPPING_TITLE_FIRST, STARTS_BOUGHT, STARTS_PAID, TOTALS,
  TOTAL_OUT, TOTAL_OUT_AROUND, WAYS_TO_PAY } from "./money-words.js";
import { cutPiece, readLines } from "./note-lines.js";
import { nameKey } from "./similar-names.js";
import { DATES, HEADING_WORDS } from "./stock-words.js";

const BULLET = /^[-–—•·*>\s]+/;
const ANY_LIST_NUMBER = /^\d{1,3}\s*[.)]\s*(?=\p{L})/u;
const DASH_BEFORE_MONEY = /(^|[^\d\s])(\s*)[-–—]\s*(?=(?:rp\.?\s*)?\d)/giu; // "gas -22rb" and "gas - 22rb", but not "10-20rb"

const isBig = (token) => token.type === "number" && !token.unit && token.value >= 1_000;
const isMoney = (token) => token.type === "price" || isBig(token);
const isWord = (token) => token.type === "word" && /\p{L}/u.test(token.text);
const low = (token) => token.text.toLowerCase();

// "beli bahan buat 3 hari 60rb": not three of them.
const isDuration = (text, { start, end }) => /(?:^|\s)(?:buat|untuk|utk)\s+$/i.test(text.slice(Math.max(0, start - 8), start)) && /^\s+(?:hari|minggu|bulan)(?!\p{L})/iu.test(text.slice(end, end + 10));

function readTokens(source) {
  const text = normalize(source.replace(DASH_BEFORE_MONEY, "$1$2 "));
  return { text, tokens: tokenize(text) };
}

/**
 * How much money a piece of a note is about.
 * @returns {{amount: number|null, options: number[], perOne: {price: number, qty: number, text: string}|null, name: string, words: string[],
 *   hasMoney: boolean, count: number|null}} perOne: a price that is for one or for all of them
 */
export function readMoney(source) {
  const { text, tokens } = readTokens(source);
  const money = tokens.filter(isMoney);
  const counts = tokens.filter((token) => token.type === "number" && !isBig(token) && !isDuration(text, token));
  const words = tokens.filter((token) => isWord(token) || (token.type === "equals" && token.word));
  const base = {
    amount: null, options: [], perOne: null, name: nameOf(text, money), words: words.map(low), hasMoney: money.length > 0, count: counts[0]?.value ?? null,
  };
  // "5.000 plastik": five thousand bags, or bags for 5.000?
  const many = counts.filter((token) => token.value >= 1_000);
  if (many.length > 0) return { ...base, options: money.length === 0 && counts.length === 1 ? [many[0].value] : [] };
  const isOdd = tokens.some((token) => token.type === "bad" || token.type === "percent");
  if (money.length === 0) {
    const [count] = counts;
    return counts.length === 1 && !count.unit && count.value > 0 && !isOdd ? { ...base, options: askPrice({ ...count, checks: ["bare"] }).options, name: nameOf(text, counts) } : base;
  }
  const [first, second] = money;
  if (money.some((token) => !isClear(token)) || money.length > 2) return { ...base, options: money.length === 1 ? askPrice(first).options : addNeighbours(text, money) };
  const isTimes = tokens.some(({ type }) => type === "times" || type === "at");
  const per = tokens.find(({ type }) => type === "per");
  const product = counts.length === 1 && Math.round(counts[0].value * first.value);
  if (money.length === 2) { // "2 x 22rb = 44rb"
    if (isTimes && product && !isOdd) return product === second.value ? { ...base, amount: product, name: nameOf(text, [second]) } : { ...base, options: [second.value, product] };
    return { ...base, options: addNeighbours(text, money) };
  }
  const { value } = first;
  if (isOdd || counts.length > 1 || (per && (counts.length === 0 || (counts[0].unit ?? "") !== (per.unit ?? "")))) return { ...base, options: [value] };
  if (counts.length === 0) return isTimes && tokens.some(({ type }) => type === "times") ? { ...base, options: [value] } : { ...base, amount: value };
  if (isTimes || per) return { ...base, amount: product };
  const isSum = /[:=]\s*$/.test(text.slice(0, first.start)) || tokens[tokens.indexOf(first) - 1]?.type === "equals";
  if (isSum || counts[0].value === 1) return { ...base, amount: value };
  return { ...base, perOne: { price: value, qty: counts[0].value, text: counts[0].text } };
}

const isClear = (token) => token.value !== null && (token.checks ?? []).every((check) => check === "unclear_k"); // "gas 22k" is no gold here

// "1 juta 500 ribu" is one amount, or two.
function addNeighbours(text, money) {
  const isRow = money.every((token, i) => token.value !== null && (i === 0 || /^\s*$/.test(text.slice(money[i - 1].end, token.start))));
  return isRow ? [money.reduce((sum, { value }) => sum + value, 0)] : [];
}

// The words around the amount.
function nameOf(text, amounts) {
  const rest = amounts.length > 0 ? text.slice(0, amounts[0].start) + text.slice(amounts.at(-1).end) : text;
  return rest.replace(/\(\s*\)/g, " ").replace(/\s+/g, " ").trim()
    .replace(/\s*(?:[-–—:=@,+]|\s(?:x|total|totalnya|jadi|seharga|harga|harganya|habis|rp)\.?)+$/iu, "").replace(/^(?:[-–—:=@,.+]|x\s)+\s*/iu, "").trim();
}

// ---- Pieces of a line -----------------------------------------------------------

// The pieces of the copied parser. It starts a new one at "buat" or "jam", which here says more about the same money.
function splitPieces(line) {
  const pieces = [];
  for (const piece of splitLine(line)) {
    const last = pieces.at(-1);
    const isBehind = last && /^\s*$/.test(line.slice(last.end, piece.start)) && !readTokens(piece.text).tokens.some(isMoney);
    if (isBehind) Object.assign(last, { end: piece.end, text: line.slice(last.start, piece.end) });
    else pieces.push({ ...piece });
  }
  return pieces;
}

// "gas 22rb parkir 2rb" and "22rb gas 2rb parkir" are two.
function splitAmounts(source) {
  const { text, tokens } = readTokens(source);
  const money = tokens.filter(isMoney);
  if (money.length < 2) return [source];
  const isInFront = isMoney(tokens[0]);
  const cuts = isInFront ? money.slice(1).map(({ start }) => start) : money.slice(0, -1).map(({ end }) => end);
  const parts = [0, ...cuts].map((start, i) => text.slice(start, cuts[i] ?? text.length).trim());
  const isWhole = (part) => readTokens(part).tokens.some((token) => isWord(token) && !isFiller(token));
  return parts.every(isWhole) ? parts : [source];
}

const wordsOf = (text) => text.toLowerCase().split(/[^\p{L}']+/u).filter(Boolean);

/** "Uang keluar", "Pengeluaran hari ini:", "Rabu 23 Des". */
function isTitle(text) {
  const withoutDate = text.replace(DATES, " ");
  if (/\d/.test(withoutDate)) return false;
  const isNamed = OUT_TITLE.test(withoutDate) || (/:\s*$/.test(text) && SHOPPING_TITLE_FIRST.test(text));
  if (!isNamed && withoutDate === text && !wordsOf(text).some((word) => DAY_WORDS.has(word))) return false;
  return wordsOf(withoutDate).every((word) => HEADING_WORDS.has(word) || DAY_WORDS.has(word) || TOTAL_OUT_AROUND.has(word) || ["catatan", "rekap", "daftar"].includes(word));
}

const isOutTitle = (text) => OUT_TITLE.test(text) && isTitle(text);

// ---- The note about money out ----------------------------------------------------

/**
 * @param {string} text
 * @returns {{entries: object[], stated: {value: number, line: number}[]}} entry: { key, box, line, source, name, amount, options, perOne, isDoubtful }
 */
export function readExpenses(text, uniqueKey) {
  const entries = [];
  const stated = [];
  const lines = readLines(text).map(({ text: clean, line }) => ({ line, text: clean.replace(BULLET, "").replace(ANY_LIST_NUMBER, "") }));
  for (let i = 0; i < lines.length; i++) {
    let { text: content } = lines[i];
    const { line } = lines[i];
    if (!/[\p{L}\p{N}]/u.test(content) || isTitle(content)) continue;
    for (const title of [OUT_TITLE_FIRST, SHOPPING_TITLE_FIRST]) {
      const rest = content.replace(title, "");
      if (/\p{L}{3}/u.test(rest)) content = rest; // "Belanja: 60rb" keeps its only name
    }
    const next = lines[i + 1]?.text ?? "";
    if (!/\d/.test(content) && !readMoney(content).hasMoney && isOnlyMoney(next)) { // "gas", and "22rb" on the next line
      content = `${content} ${next}`;
      i++;
    }
    for (const source of splitPieces(content).flatMap(({ text: piece }) => splitAmounts(piece))) {
      const money = readMoney(source);
      if (isStatedTotal(money)) stated.push({ value: money.amount, line, source });
      else entries.push(createExpense(source, money, line, uniqueKey));
    }
  }
  if (entries.length > 0) return { entries, stated };
  return { entries: stated.map(({ source, line }) => createExpense(source, readMoney(source), line, uniqueKey)), stated: [] }; // the total is all there is
}

const isOnlyMoney = (text) => {
  const { hasMoney, words } = readMoney(text);
  return hasMoney && words.length === 0;
};

const isStatedTotal = ({ amount, words }) => amount !== null && words.some((word) => TOTAL_OUT.has(word)) && words.every((word) => TOTAL_OUT_AROUND.has(word));

const createExpense = (source, { amount, options, perOne, name }, line, uniqueKey) => ({
  key: uniqueKey(source), box: "spent", line, source, name, amount, options, perOne, isDoubtful: NOT_SURELY_OUT.test(source) && !PAYS_DEBT.test(source),
});

// ---- Money between the sales ------------------------------------------------------

/** Takes what is about money out of the lines of a stock note, before it is read for items. */
export function createMoneyReader({ box, known, namePattern, uniqueKey }) {
  let isBelowTitle = false;
  const found = { outgoing: [], sales: [] };
  const isKnown = (text) => namePattern !== null && text.search(namePattern) >= 0;
  const startsKnown = (text) => [...known].some((name) => nameKey(text).startsWith(name));

  // "bayar listrik 50rb" is one, "beli risol 10" says something about the stock.
  function isExpense(text) {
    const paid = STARTS_PAID.exec(text);
    if (!paid && !STARTS_BOUGHT.test(text)) return false;
    const { hasMoney, count, words } = readMoney(text);
    if (!paid) return hasMoney && count === null && !isKnown(text);
    if (HAS_STOCK_WORD.test(text) || (!hasMoney && count === null)) return false;
    const isBill = /^(?:bayar|byr|bayarin)$/i.test(paid[1]);
    if (!isBill && !hasMoney && !/^(?:ongkos|biaya|gaji|upah)$/i.test(paid[1])) return false; // "parkir 5" can be five of something
    if (!isBill) return !startsKnown(text.slice(paid.index + paid[0].length - paid[1].length));
    return !isKnown(text) && words.some((word) => !WAYS_TO_PAY.has(word) && !isFiller({ type: "word", text: word }));
  }

  function isJustMoney(text) {
    const { hasMoney, count, words } = readMoney(text);
    return hasMoney && count === null && !isKnown(text) && !words.some((word) => SALES.has(word) || TOTALS.has(word));
  }

  // "risol 4, laku 20rb" is the price of the risol, "risol 4 @5rb, jual 150rb" is not.
  function readSales(text, previous) {
    const { amount, options, words, hasMoney, count } = readMoney(text);
    const isSales = words.some((word) => SALES.has(word)) || (words.includes("masuk") && /(?:uang|duit)/.test(words.join(" ")));
    if (!isSales || !words.every((word) => SALES.has(word) || SALES_AROUND.has(word) || isFiller({ type: "word", text: word }))) return null;
    if (amount === null && options.length === 0) return null;
    if (previous !== null && !words.some((word) => DAY_SALES.has(word)) && !readMoney(previous).hasMoney) return null;
    if (!hasMoney && (previous !== null || count < 50)) return null; // "jual 5" is no money
    return { amount, options, isTotal: words.some((word) => TOTALS.has(word)) };
  }

  /** @returns {{text: string, hasGap: boolean}|null} the line without its money, or null when nothing is left of it */
  function takeFrom({ text, line }) {
    if (!text) isBelowTitle = false;
    if (!text || !/\p{L}/u.test(text)) return { text, hasGap: false };
    if (isOutTitle(text)) {
      isBelowTitle = true;
      return null;
    }
    const behindTitle = text.replace(OUT_TITLE_FIRST, "");
    const isOut = isBelowTitle || (behindTitle !== text && /\p{L}{3}/u.test(behindTitle));
    const add = (source) => found.outgoing.push({ key: uniqueKey(source), box, line, source });
    if (isOut) {
      for (const { text: piece } of splitPieces(behindTitle.replace(BULLET, ""))) add(piece);
      return null;
    }
    if (box === "stock") { // only what a recap of this page has in it
      if (!RECAP_MONEY.test(text)) return { text, hasGap: false };
      add(text);
      return null;
    }
    let rest = text;
    let previous = null;
    let isAnyTaken = false;
    for (const { text: piece } of splitPieces(text)) {
      const source = piece.replace(BULLET, "");
      // "beli bahan 60rb, gas 22rb": what comes after an expense is probably one as well.
      const isPaid = isExpense(source) || (previous === null && isAnyTaken && isJustMoney(source));
      const sales = isPaid ? null : readSales(source, previous);
      if (!isPaid) previous = source;
      if (!isPaid && !sales) continue;
      if (isPaid) add(source);
      else found.sales.push({ key: uniqueKey(source), box, line, source, ...sales });
      isAnyTaken = true;
      rest = cutPiece(rest, piece) ?? rest;
    }
    if (!isAnyTaken) return { text, hasGap: false };
    return /[\p{L}\p{N}]/u.test(rest) ? { text: rest, hasGap: true } : null;
  }

  return { found, takeFrom, endTitle: () => { isBelowTitle = false; } };
}
