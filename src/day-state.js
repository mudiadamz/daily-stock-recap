// The day on the page: the notes, the answers to questions, and what was learned about items.
// Every change gives a new day, so that the old one can come back.
import { countDay, factorKey, pairKey } from "./count-day.js";
import { recordDay } from "./month.js";
import { cutPiece, splitLines } from "./note-lines.js";
import { priceKey } from "./count-prices.js";
import { formatQuantity } from "./chat-receipt/format.js";
import { writeLine } from "./write-notes.js";

const FIELDS = { stock: "stockText", sold: "soldText", spent: "spentText" };

export const createKnowledge = () => ({ same: {}, different: [], untracked: [], factors: {}, prices: {} });

export function createDay() {
  return {
    id: 1, date: null, confirmedOn: null, stockText: "", soldText: "", answers: {}, knowledge: createKnowledge(),
    carriedFrom: null, carriedText: "", isStockRedone: false, previous: null, later: null,
    spentText: "", moved: [], // moved: what was taken out of the sales, to put it back
    closings: [], isRecorded: false, hasLostClosings: false, // one record for every closed day; isRecorded: the last one is of `previous`
  };
}

const hasActivity = (day) => day.soldText.trim() !== "" || day.spentText.trim() !== "";

/** @param {"stock"|"sold"|"spent"} box @param {string} today "2026-12-23" */
export function setText(day, box, text, today) {
  const isFirst = text.trim() !== "" && (day.date === null || (box !== "stock" && !hasActivity(day)));
  return { ...day, [FIELDS[box]]: text, date: isFirst ? today : day.date };
}

/** The sales or expenses are from before today, and nobody said that this is still the same day. */
export const isFromEarlierDay = (day, today) =>
  hasActivity(day) && day.date !== null && day.date < today && day.confirmedOn !== today;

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
    case "move": return moveOut(day, action.pieces);
    case "move-back": return moveBack(day, action.index);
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
  const lines = old === "" ? [] : splitLines(old);
  lines.splice(line, 0, text);
  return { ...day, [field]: lines.join("\n") };
}

const IS_NUMBERED = /^\W*\d{1,3}\s*[.)]/;

/** Pieces of the sales go to the note about money out. The line is remembered as it was. */
function moveOut(day, pieces) {
  let next = day;
  let gone = 0; // lines that are not there any more
  for (const { key, line: index, text } of pieces) {
    const lines = splitLines(next.soldText);
    const line = index - gone;
    const before = lines[line] ?? "";
    const rest = IS_NUMBERED.test(before) ? null : cutPiece(before, text);
    if (rest === null) { // it stays where it is and is not counted there: the numbers of the lines below still have to follow
      next = applyAction(next, { type: "patch", key, patch: { isIgnored: true }, note: `“${text}”: tidak dihitung laku` });
      next = { ...next, moved: [...next.moved, { text, line, before, after: before, key }] };
    } else {
      const after = /[\p{L}\p{N}]/u.test(rest) ? rest : null;
      lines.splice(line, 1, ...(after === null ? [] : [after]));
      if (after === null) gone++;
      next = { ...next, soldText: lines.join("\n"), moved: [...next.moved, { text, line, before, after }] };
    }
    next = addLine(next, "spent", Infinity, text);
  }
  return next;
}

const isStillOut = (day, { text }) => splitLines(day.spentText).includes(text);

function moveBack(day, index) {
  const piece = day.moved[index];
  if (!piece || !isStillOut(day, piece)) return day;
  const { text, line, before, after, key } = piece;
  const spent = splitLines(day.spentText);
  spent.splice(spent.indexOf(text), 1);
  const sold = day.soldText === "" ? [] : splitLines(day.soldText);
  const place = sold[line] === after ? line : sold.indexOf(after);
  if (after === null) sold.splice(line, 0, before);
  else if (place >= 0) sold[place] = before;
  else sold.push(text); // the line was changed since
  const answers = without(day.answers, key);
  return { ...day, answers, soldText: sold.join("\n"), spentText: spent.join("\n"), moved: day.moved.filter((_, i) => i !== index) };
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
    if (day.moved.some((piece) => piece.key === key && isStillOut(day, piece))) continue; // listed below
    const { note } = answers[key];
    byNote.set(note, [...(byNote.get(note) ?? []), key]);
  }
  for (const [label, keys] of byNote) list.push({ label, undo: { type: "forget-answer", keys } });
  day.moved.forEach((piece, index) => {
    if (isStillOut(day, piece)) list.push({ label: `“${piece.text}” dipindah ke Uang keluar`, undo: { type: "move-back", index } });
  });
  return list;
}

// ---- Closing -------------------------------------------------------------------

/** @returns {{isPossible: boolean, reason: "nothing"|"questions"|null}} */
export function canClose(day, counted = countDay(day)) {
  if (counted.questions.length > 0) return { isPossible: false, reason: "questions" };
  const isUsed = counted.items.some((item) => item.sold > 0 || item.added > 0 || item.lost > 0) || counted.otherSales !== null || counted.hasExpenses;
  return isUsed ? { isPossible: true, reason: null } : { isPossible: false, reason: "nothing" };
}

const alone = ({ closings: _, isRecorded: __, hasLostClosings: ___, ...day }) => ({ ...day, previous: null, later: null });

/**
 * What is left becomes the opening stock, and the sales start empty.
 * @param {number} id the day the button was made for. A second tap, or one from before a reload, is for a day
 *   that is closed already, and changes nothing.
 * @param {string} [today] for a day without a date
 */
export function closeDay(day, id, today = null) {
  if (id !== day.id) return day;
  const counted = countDay(day);
  if (!canClose(day, counted).isPossible) return day;
  const stockText = counted.items.filter((item) => item.isTracked && item.left !== null)
    .map(({ name, left, unit, price }) => writeLine({ kind: "stock", name, qty: left, unit, price })).join("\n");
  const { later } = day;
  const record = recordDay(day, today);
  return {
    ...createDay(), id: day.id + 1, stockText, carriedText: stockText, carriedFrom: day.date,
    knowledge: { ...day.knowledge, prices: rememberPrices(day, counted.items) },
    // The day was opened again to correct it: what was typed for the day after it comes back.
    ...(later && { soldText: later.soldText, date: later.date, confirmedOn: later.confirmedOn, answers: later.answers,
      spentText: later.spentText, moved: later.moved }),
    isStockRedone: Boolean(later) && later.stockText !== later.carriedText,
    previous: alone(day),
    closings: record.date ? [...day.closings, record] : day.closings, isRecorded: Boolean(record.date), hasLostClosings: day.hasLostClosings,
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

/** The day before is open again, as it was, and its record is gone. What was typed since then waits until it is closed. */
export function reopenDay(day) {
  if (!day.previous) return day;
  const { closings, isRecorded, hasLostClosings } = day;
  return {
    ...day.previous, closings: isRecorded ? closings.slice(0, -1) : closings, isRecorded: false, hasLostClosings, knowledge: { ...day.knowledge, prices: { ...day.previous.knowledge.prices, ...day.knowledge.prices } }, previous: null, later: alone(day),
  };
}
