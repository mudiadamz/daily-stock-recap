// The day on the page: two notes, the answers to questions, and what was learned about items.
// Every change gives a new day, so that the old one can come back.
import { countDay, factorKey, pairKey } from "./count-day.js";
import { priceKey } from "./count-prices.js";
import { formatQuantity } from "./chat-receipt/format.js";
import { writeLine } from "./write-notes.js";

const FIELDS = { stock: "stockText", sold: "soldText" };

export const createKnowledge = () => ({ same: {}, different: [], untracked: [], factors: {}, prices: {} });

export function createDay() {
  return {
    id: 1, date: null, confirmedOn: null, stockText: "", soldText: "", answers: {}, knowledge: createKnowledge(),
    carriedFrom: null, carriedText: "", isStockRedone: false, previous: null, later: null,
  };
}

/** @param {"stock"|"sold"} box @param {string} today "2026-12-23" */
export function setText(day, box, text, today) {
  const isFirst = text.trim() !== "" && (day.date === null || (box === "sold" && day.soldText.trim() === ""));
  return { ...day, [FIELDS[box]]: text, date: isFirst ? today : day.date };
}

/** The sales are from before today, and nobody said that this is still the same day. */
export const isFromEarlierDay = (day, today) =>
  day.soldText.trim() !== "" && day.date !== null && day.date < today && day.confirmedOn !== today;

const without = (object, key) => Object.fromEntries(Object.entries(object).filter(([other]) => other !== key));

/** Do what an answer says. See the questions in count-day.js. */
export function applyAction(day, action) {
  const { answers, knowledge } = day;
  const know = (changes) => ({ ...day, knowledge: { ...knowledge, ...changes } });
  switch (action.type) {
    case "patch": {
      const changed = Object.fromEntries((action.keys ?? [action.key])
        .map((key) => [key, { value: { ...answers[key]?.value, ...action.patch }, note: action.note }]));
      return { ...day, answers: { ...answers, ...changed } };
    }
    case "answer": return { ...day, answers: { ...answers, [action.key]: { value: action.value, note: action.note } } };
    case "same": {
      const joined = know({ same: { ...without(knowledge.same, action.to), [action.from]: action.to } });
      return action.and ? applyAction(joined, action.and) : joined;
    }
    case "different": return know({ different: [...knowledge.different, pairKey(action.a, action.b)] });
    case "untracked": return know({ untracked: [...knowledge.untracked, action.key] });
    case "factor": return know({ factors: { ...knowledge.factors, [factorKey(action.key, action.from, action.to)]: action.value } });
    case "price": {
      const key = priceKey(action.key, action.unit);
      return know({ prices: action.value === null ? without(knowledge.prices, key) : { ...knowledge.prices, [key]: action.value } });
    }
    case "append": return addLine(day, action.box, Infinity, action.text);
    case "insert": return addLine(day, action.box, action.line, action.text);
    case "forget-answer": return { ...day, answers: Object.fromEntries(Object.entries(answers).filter(([key]) => !action.keys.includes(key))) };
    case "forget": {
      const list = knowledge[action.list];
      return know({ [action.list]: Array.isArray(list) ? list.filter((key) => key !== action.key) : without(list, action.key) });
    }
    case "same-day": return { ...day, confirmedOn: action.today };
    default: return day; // "edit" only moves the cursor
  }
}

function addLine(day, box, line, text) {
  const field = FIELDS[box];
  const old = day[field].trimEnd();
  const lines = old === "" ? [] : old.split(/\r\n|[\n\r\u2028\u2029]/);
  lines.splice(line, 0, text);
  return { ...day, [field]: lines.join("\n") };
}

/** Every answer that is in use, with the action that takes it back. */
export function listAnswers(day) {
  const { knowledge, answers } = day;
  const { usedAnswers } = countDay(day);
  const list = [];
  const forget = (label, name, key) => list.push({ label, undo: { type: "forget", list: name, key } });
  for (const [from, to] of Object.entries(knowledge.same)) forget(`“${from}” sama dengan “${to}”`, "same", from);
  for (const pair of knowledge.different) forget(`“${pair.split("|").join("” dan “")}” beda barang`, "different", pair);
  for (const key of knowledge.untracked) forget(`“${key}” tidak pakai stok`, "untracked", key);
  for (const [key, value] of Object.entries(knowledge.factors)) {
    const [name, from, to] = key.split("|");
    forget(`${name}: 1 ${from || "biji"} = ${formatQuantity(value)} ${to}`.trim(), "factors", key);
  }
  const byNote = new Map(); // one answer can be about several lines
  for (const key of usedAnswers) {
    const { note } = answers[key];
    byNote.set(note, [...(byNote.get(note) ?? []), key]);
  }
  for (const [label, keys] of byNote) list.push({ label, undo: { type: "forget-answer", keys } });
  return list;
}

// ---- Closing -------------------------------------------------------------------

/** @returns {{isPossible: boolean, reason: "nothing"|"questions"|null}} */
export function canClose(day, counted = countDay(day)) {
  if (counted.questions.length > 0) return { isPossible: false, reason: "questions" };
  const isUsed = counted.items.some((item) => item.sold > 0 || item.added > 0 || item.lost > 0);
  return isUsed ? { isPossible: true, reason: null } : { isPossible: false, reason: "nothing" };
}

const alone = (day) => ({ ...day, previous: null, later: null });

/**
 * What is left becomes the opening stock, and the sales start empty.
 * @param {number} id the day the button was made for. A second tap, or one from before a reload, is for a day
 *   that is closed already, and changes nothing.
 */
export function closeDay(day, id) {
  if (id !== day.id) return day;
  const counted = countDay(day);
  if (!canClose(day, counted).isPossible) return day;
  const stockText = counted.items.filter((item) => item.isTracked && item.left !== null)
    .map(({ name, left, unit, price }) => writeLine({ kind: "stock", name, qty: left, unit, price })).join("\n");
  const { later } = day;
  return {
    ...createDay(), id: day.id + 1, stockText, carriedText: stockText, carriedFrom: day.date,
    knowledge: { ...day.knowledge, prices: rememberPrices(day, counted.items) },
    // The day was opened again to correct it: what was typed for the day after it comes back.
    ...(later && { soldText: later.soldText, date: later.date, confirmedOn: later.confirmedOn, answers: later.answers }),
    isStockRedone: Boolean(later) && later.stockText !== later.carriedText,
    previous: alone(day),
  };
}

// The price in the stock's own unit is written in the stock itself, so it can be seen and changed there.
// "@500" could also be short for 500.000, so that one is remembered too.
function rememberPrices(day, items) {
  const prices = { ...day.knowledge.prices };
  for (const item of items) {
    for (const [unit, price] of item.prices) prices[priceKey(item.key, unit)] = price;
    if (item.isTracked && item.left !== null && !(item.price < 1_000)) delete prices[priceKey(item.key, item.unit)];
  }
  return prices;
}

/** The day before is open again, as it was. What was typed since then waits until it is closed. */
export function reopenDay(day) {
  if (!day.previous) return day;
  return { ...day.previous, knowledge: { ...day.knowledge, prices: { ...day.previous.knowledge.prices, ...day.knowledge.prices } }, previous: null, later: alone(day) };
}
