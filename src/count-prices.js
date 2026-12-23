// What was earned. "risol 4 20rb" is 20.000 or 80.000: a price that is known already
// decides, otherwise it is asked once for the whole note.
import { formatNumber, formatQuantity } from "./chat-receipt/format.js";

const LEAST_FOR_ONE = 500; // hardly anything is sold for less, so "risol 20 5rb" is not 250 each

export const priceKey = (key, unit) => `${key}|${unit}`;

/**
 * Gives every item its `prices`, `price` (of one, in its own unit) and `sales`.
 * @returns {{total: number, hasPrices: boolean, unpriced: object[], isWhole: boolean, lineTotal: (line: number) => number}}
 */
export function countPrices(items, context) {
  const asked = context.questions.length;
  for (const item of items) readStockPrices(item, context);
  const unpriced = [];
  const byLine = new Map();
  for (const item of items) {
    item.sales = item.of("sold").filter(({ qty }) => qty > 0).map((entry) => readSale(item, entry, context));
    if (item.isDerived) item.sales.push({ qty: Math.max(0, item.sold - soldInNotes(item)), unit: item.unit, price: null, amount: null, isDerived: true });
    for (const sale of item.sales) {
      if (sale.isAsked || sale.amount !== null) continue;
      sale.price = priceFor(item, sale.unit);
      if (sale.price !== null) sale.amount = Math.round(sale.price * sale.qty);
      else if (!unpriced.some((other) => other.key === item.key && other.unit === sale.unit)) unpriced.push({ key: item.key, name: item.name, unit: sale.unit });
    }
    item.price = priceFor(item, item.unit);
    item.amount = item.sales.reduce((total, sale) => total + (sale.amount ?? 0), 0);
    for (const { line, box, amount } of item.sales) if (box === "sold") byLine.set(line, (byLine.get(line) ?? 0) + (amount ?? 0));
  }
  const sales = items.flatMap((item) => item.sales);
  return {
    total: sales.reduce((total, sale) => total + (sale.amount ?? 0), 0),
    hasPrices: sales.some((sale) => sale.amount !== null),
    unpriced,
    isWhole: unpriced.length === 0 && context.questions.length === asked,
    lineTotal: (line) => byLine.get(line) ?? 0,
  };
}

const soldInNotes = (item) => item.of("sold").reduce((total, { count }) => total + (count ?? 0), 0);

function readStockPrices(item, context) {
  item.prices = new Map();
  for (const entry of item.of("stock")) {
    const price = readPriceOfOne(entry, item, context);
    if (price !== null && !item.prices.has(entry.unit)) item.prices.set(entry.unit, price);
  }
  for (const [key, value] of Object.entries(context.knowledge.prices)) {
    const unit = key.slice(item.key.length + 1);
    if (key === priceKey(item.key, unit) && !item.prices.has(unit)) item.prices.set(unit, value);
  }
}

function readPriceOfOne(entry, item, context) {
  const basis = readBasis(entry, item, context);
  if (basis === null) return null;
  return basis === "each" ? entry.price : entry.qty > 0 ? Math.round(entry.price / entry.qty) : null;
}

function readSale(item, entry, context) {
  const sale = { qty: entry.qty, unit: entry.unit, parts: entry.parts, line: entry.line, box: entry.box, price: null, amount: null, isDerived: false, isAsked: false };
  if (entry.price === null && !entry.question) return sale;
  const basis = readBasis(entry, item, context);
  if (basis === null) return { ...sale, isAsked: true };
  if (basis === "total") return { ...sale, amount: entry.price };
  if (!item.prices.has(entry.unit)) item.prices.set(entry.unit, entry.price);
  return { ...sale, price: entry.price, amount: Math.round(entry.price * entry.qty) };
}

// The price of one unit, also of 5 ons when a kilo has a price. A carton has a price of its own.
function priceFor(item, unit) {
  if (item.prices.has(unit)) return item.prices.get(unit);
  for (const [other, price] of item.prices) {
    const factor = item.factorOf(unit, other);
    if (factor === 1 || (unit === "ons" && factor !== null)) return price * factor;
  }
  return null;
}

// "each", "total", or null when there is no price or it had to be asked.
function readBasis(entry, item, context) {
  const { price, qty, question, basis, basisIsClear, box, source } = entry;
  if (question) {
    askAboutPrice(entry, context);
    return null;
  }
  if (price === null) return null;
  if (basisIsClear || qty === 1 || qty === 0) return basis === "total" ? "total" : "each";
  const known = priceFor(item, entry.unit);
  if (known !== null && price === known) return "each";
  if (known !== null && price === Math.round(known * qty)) return "total";
  if (price / qty < LEAST_FOR_ONE) return "each";
  // One answer for all prices in a note: people write them in one way. A price that does not fit the known one is asked alone.
  const key = known === null ? `basis|${box}` : `basis|${entry.key}`;
  if (Object.hasOwn(context.answers, key)) {
    context.usedAnswers.add(key);
    return context.answers[key].value;
  }
  if (!context.questions.some(({ id }) => id === key)) {
    const where = known === null ? (box === "stock" ? "Harga di stok awal" : "Harga di catatan laku") : `“${source}”`;
    const option = (label, value, note) => ({ label, action: { type: "answer", key, value, note: `${where}: ${note}` } });
    const many = formatQuantity(qty);
    context.questions.push({
      id: key, field: null,
      text: `“${source}”: ${formatNumber(price)} itu harga satunya, atau untuk ${many} sekaligus?${known === null ? " Jawabannya dipakai untuk harga lain di catatan yang sama." : ""}`,
      options: [option(`Harga satunya (${many} jadi ${formatNumber(Math.round(price * qty))})`, "each", "harga satunya"),
        option(`${formatNumber(price)} untuk semuanya`, "total", "untuk semuanya")],
    });
  }
  return null;
}

function askAboutPrice(entry, { questions }) {
  if (questions.some(({ id }) => id === `${entry.key}|price`)) return;
  const patch = (value) => ({ type: "patch", key: entry.key, patch: { price: value, question: null }, note: `“${entry.source}”: ${formatNumber(value)}` });
  questions.push({
    id: `${entry.key}|price`, text: `“${entry.source}”: “${entry.question.text}” itu berapa?`,
    options: entry.question.options.map((value) => ({ label: formatNumber(value), action: patch(value) })),
    field: { label: "Harganya", kind: "price", toAction: patch },
  });
}
