// The notes, everything answered and the records of the closed days, kept on this phone only: phones close pages in the background.
import { createDay, createKnowledge } from "./day-state.js";

const STORAGE_KEY = "daily-stock-recap.day";

/** @param {Storage} [storage] without it, or when it is blocked or full, the notes last until the page closes */
export function createSavedDay(storage) {
  function clear() {
    try {
      storage?.removeItem(STORAGE_KEY);
    } catch { /* blocked: then nothing was saved either */ }
  }

  return {
    key: STORAGE_KEY,
    /** @returns {boolean} false when the phone cannot keep it. An older note stays: it is better than none. */
    save(day) {
      if (!storage) return false;
      if (isEmpty(day)) {
        clear();
        return true;
      }
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(day));
        return true;
      } catch {
        return false;
      }
    },
    /** @returns {{day: object|null, isDamaged: boolean}} */
    load() {
      let text = null;
      try {
        text = storage?.getItem(STORAGE_KEY) ?? null;
      } catch { /* blocked */ }
      if (text === null || text === "null") return { day: null, isDamaged: false };
      try {
        const kept = JSON.parse(text);
        const day = unpack(kept, true);
        const month = unpackClosings(kept);
        if (day) return { day: { ...day, ...month }, isDamaged: false };
        return { day: month.closings.length > 0 ? { ...createDay(), ...month } : null, isDamaged: true };
      } catch {
        return { day: null, isDamaged: true };
      }
    },
    clear,
  };
}

function isEmpty({ stockText, soldText, spentText, previous, later, knowledge, closings, hasLostClosings }) {
  const hasLearned = Object.values(knowledge).some((list) => Object.keys(list).length > 0);
  return !stockText.trim() && !soldText.trim() && !spentText.trim() && closings.length === 0 && !hasLostClosings && !previous && !later && !hasLearned;
}

// ---- What comes back from the phone is not trusted: the notes must be there, the rest may be left out ----

const isText = (value) => typeof value === "string";
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isDate = (value) => isText(value) && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isOver0 = (value) => Number.isFinite(value) && value > 0;
const isPrice = (value) => Number.isFinite(value) && value >= 0;
const pick = (object, isGood) => Object.fromEntries(Object.entries(isObject(object) ? object : {}).filter(([, value]) => isGood(value)));
const texts = (list) => (Array.isArray(list) ? list.filter(isText) : []);

const isRecord = (record) => isObject(record) && isRealDate(record.date) && isPrice(record.in) && isPrice(record.out);
const isRealDate = (value) => isDate(value) && new Date(`${value}T00:00:00Z`).toJSON()?.startsWith(value) === true;

// Before v0.2.0 there were none. A record that cannot be read is left out, and the month then says that one is missing.
function unpackClosings(kept) {
  if (!isObject(kept)) return { closings: [], isRecorded: false, hasLostClosings: false };
  const list = Array.isArray(kept.closings) ? kept.closings : [];
  const closings = list.filter(isRecord).map(({ date, in: moneyIn, out, isPartial }) => ({ date, in: moneyIn, out, ...(isPartial === true && { isPartial }) }));
  const isLost = closings.length < list.length || (kept.closings !== undefined && !Array.isArray(kept.closings));
  return { closings, isRecorded: kept.isRecorded === true && isRecord(list.at(-1)), hasLostClosings: isLost || kept.hasLostClosings === true };
}

const isMoved = (piece) => isObject(piece) && isText(piece.text) && Number.isSafeInteger(piece.line) && piece.line >= 0 && isText(piece.before)
  && (piece.after === null || isText(piece.after))
  && (piece.key === undefined || isText(piece.key));

function unpack(kept, hasNeighbours) {
  if (!isObject(kept) || !isText(kept.stockText) || !isText(kept.soldText)) return null;
  const known = isObject(kept.knowledge) ? kept.knowledge : createKnowledge();
  const { closings: _, isRecorded: __, hasLostClosings: ___, ...empty } = createDay(); // these are not kept twice
  return {
    ...empty,
    id: Number.isSafeInteger(kept.id) && kept.id > 0 ? kept.id : 1,
    date: isDate(kept.date) ? kept.date : null,
    confirmedOn: isDate(kept.confirmedOn) ? kept.confirmedOn : null,
    stockText: kept.stockText, soldText: kept.soldText,
    spentText: isText(kept.spentText) ? kept.spentText : "",
    moved: Array.isArray(kept.moved) ? kept.moved.filter(isMoved) : [],
    answers: pick(kept.answers, isAnswer),
    knowledge: {
      same: pick(known.same, isText), different: texts(known.different), untracked: texts(known.untracked),
      factors: pick(known.factors, isOver0), prices: pick(known.prices, isPrice),
    },
    carriedFrom: isDate(kept.carriedFrom) ? kept.carriedFrom : null,
    carriedText: isText(kept.carriedText) ? kept.carriedText : "",
    isStockRedone: kept.isStockRedone === true,
    previous: hasNeighbours ? unpack(kept.previous, false) : null,
    later: hasNeighbours ? unpack(kept.later, false) : null,
  };
}

const KINDS = ["stock", "sold", "added", "lost", "left"];
const PATCH = {
  isIgnored: (value) => value === true, name: (value) => isText(value) && value !== "", unit: isText, qty: isPrice, kind: (value) => KINDS.includes(value),
  price: (value) => value === null || isPrice(value), either: (value) => value === null || isPrice(value), question: (value) => value === null,
  basis: (value) => value === "each" || value === "total", basisIsClear: (value) => typeof value === "boolean",
  readings: (value) => Array.isArray(value) && value.length === 0,
};

function isAnswer(answer) {
  if (!isObject(answer) || !isText(answer.note)) return false;
  const { value } = answer;
  if (!isObject(value)) return value === true || value === "each" || value === "total" || isPrice(value);
  return Object.entries(value).every(([field, content]) => Object.hasOwn(PATCH, field) && PATCH[field](content));
}
