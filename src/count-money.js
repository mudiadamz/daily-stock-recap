// The money of the day: what came in, what went out and what is left of it. Never the profit: what was
// bought today can last for days. Whatever can be read in two ways is asked, as in count-day.js.
import { formatNumber } from "./chat-receipt/format.js";
import { SALES_NAMES } from "./money-words.js";
import { rupiah } from "./rupiah.js";
import { countKeys } from "./read-notes.js";
import { readExpenses, readMoney } from "./read-money.js";

const quote = (text) => `“${text.replace(/\s*\n\s*/g, " / ")}”`;
const sum = (values) => values.reduce((total, value) => total + value, 0);
const patchWith = (keys, patch, note) => ({ type: "patch", keys, patch, note });
const ignore = (entries) => ({ label: "Abaikan", action: patchWith(entries.map(({ key }) => key), { isIgnored: true }, `${entries.map(({ source }) => quote(source)).join(", ")}: tidak dihitung`) });
const edit = ({ box, line }) => ({ label: "Ubah tulisannya", action: { type: "edit", box, line } });

/** The answer that takes a piece out of the sales and writes it under the money that went out. */
export const moveOut = (pieces, label = "Pindah ke Uang keluar") => ({
  label, action: { type: "move", pieces: pieces.map(({ key, line, source }) => ({ key, line, text: source })) },
});

/**
 * @param {{outgoing: object[], sales: object[], stated: object[]}} sold what read-notes.js found
 * @param {{total: number, hasPrices: boolean, unpriced: object[]}} counted the items, see count-prices.js
 * @returns {{expenses: {key: string, name: string, amount: number}[], hasExpenses: boolean, otherSales: {name: string, amount: number}|null, total: number,
 *   hasPrices: boolean, unpriced: object[], isCovered: boolean, moneyIn: number|null, moneyOut: number, moneyLeft: number|null, isIncomeComplete: boolean, isTotalSales: boolean}} isTotalSales: "total 150rb" is not a check but the sales themselves
 */
export function countMoney(day, sold, items, counted, context) {
  const taken = askAboutOutgoing(sold.outgoing, context);
  const sales = countSales(day, sold, items, counted, taken, context);
  const { expenses, stated } = countExpenses(day.spentText, context);
  const moneyOut = sum(expenses.map(({ amount }) => amount));
  askAboutTotalOut(stated, moneyOut, context);
  const isIncomeComplete = sales.unpriced.length === 0;
  const moneyIn = sales.hasPrices || isIncomeComplete ? sales.total : null;
  return { ...sales, expenses, hasExpenses: expenses.length > 0, moneyOut, moneyIn, moneyLeft: moneyIn === null ? null : moneyIn - moneyOut, isIncomeComplete };
}

function useAnswer(key, { answers, usedAnswers }) {
  if (!Object.hasOwn(answers, key)) return undefined;
  usedAnswers.add(key);
  return answers[key].value;
}

// ---- Money out, typed between the sales ---------------------------------------------

// Returns what turned out to be money that came in.
function askAboutOutgoing(outgoing, context) {
  const income = [];
  const open = outgoing.filter((entry) => {
    const patch = useAnswer(entry.key, context);
    if (patch?.kind === "sold") income.push(readMoney(entry.source).amount ?? 0);
    return !patch?.isIgnored && patch?.kind !== "sold";
  });
  for (const entry of open) {
    const { amount } = readMoney(entry.source);
    context.questions.push({
      id: entry.key, text: `${quote(entry.source)} kelihatannya uang keluar, jadi tidak dihitung laku.`, field: null,
      options: [moveOut([entry]), ...(open.length > 1 ? [moveOut(open, `Pindahkan semuanya (${open.length})`)] : []),
        ...(amount === null ? [] : [{ label: "Itu uang masuk", action: patchWith([entry.key], { kind: "sold" }, `${quote(entry.source)}: uang masuk`) }]),
        ignore([entry]), edit(entry)],
    });
  }
  return income;
}

// ---- Sales without items ---------------------------------------------------------------

function countSales(day, sold, items, counted, income, context) {
  const { total, unpriced } = counted;
  const hasItems = items.some((item) => item.sales.some(({ qty }) => qty > 0) || item.sold === null || item.entries.some(({ kind }) => kind === null) || item.of("sold").length > 0);
  const extra = sum(income);
  const build = (amount, isCovered = false) => {
    const other = amount + extra;
    const name = !hasItems ? SALES_NAMES.alone : isCovered && extra === 0 ? SALES_NAMES.rest : SALES_NAMES.other;
    return {
      total: total + other, hasPrices: counted.hasPrices || other > 0 || isCovered, unpriced: isCovered ? [] : unpriced, isCovered, isTotalSales,
      otherSales: other > 0 ? { name, amount: other } : null,
    };
  };
  const isTotalSales = !hasItems && sold.sales.length === 0;
  const entries = [...sold.sales, ...(isTotalSales ? readTotalsAsSales(day, sold, context) : [])]
    .map((entry) => ({ ...entry, ...toAmount(useAnswer(entry.key, context)) })).filter(({ isIgnored }) => !isIgnored);
  const unclear = entries.filter(({ amount }) => amount === null);
  for (const entry of unclear) context.questions.push(askAboutAmount(entry, `${quote(entry.source)} itu berapa?`));
  if (entries.length === 0 || unclear.length > 0) return build(0);

  const value = addSales(entries, context);
  if (value === null) return build(0);
  if (!hasItems) return build(value);
  // First everything about the items: their total decides what is asked here.
  if (context.questions.some(({ id }) => !sold.outgoing.some(({ key }) => key === id))) return build(0);
  const isAllPriced = unpriced.length === 0;
  if (isAllPriced && value === total && entries.every(({ isTotal }) => isTotal)) return build(0, true); // it was only written down as a check
  const extraKey = `sales-extra|${value}`;
  if (useAnswer(extraKey, context)) return build(value);
  // Whoever adds a sale after "that is all of it" is asked again.
  const allKey = `sales-all|${value}|${total}|${sum(items.map((item) => item.sold ?? 0))}|${unpriced.length}`;
  if (useAnswer(allKey, context)) return build(value - total, true);
  context.questions.push(askAboutSales({ entries, value, total, isAllPriced, extraKey, allKey }));
  return build(0);
}

const toAmount = (patch) => (patch?.price === undefined ? { ...patch } : { amount: patch.price });

function askAboutSales({ entries, value, total, isAllPriced, extraKey, allKey }) {
  const what = entries.length === 1 ? quote(entries[0].source) : `Jualan ${formatNumber(value)}`;
  const option = (key, label, note) => ({ label, action: { type: "answer", key, value: true, note: `${what}: ${note}` } });
  const extra = option(extraKey, isAllPriced ? `Di luar itu, jadi ${rupiah(total + value)}` : "Di luar itu, harga barangnya menyusul", "di luar barang yang ditulis");
  const isPossible = value > total || (isAllPriced && value === total);
  return {
    id: allKey, field: null,
    text: isPossible ? `${what}: itu uang dari barang yang ditulis juga, atau di luar itu?` : `${what} lebih kecil dari hitungan barangnya, ${rupiah(total)}.`,
    options: [...(isPossible ? [option(allKey, `Sudah semuanya, jadi ${rupiah(value)}`, "sudah semuanya")] : []), extra, ignore(entries), edit(entries[0])],
  };
}

// "jual 100rb" and "jual 50rb": two sales, or the sum so far written down twice?
function addSales(entries, context) {
  const values = entries.map(({ amount }) => amount);
  if (values.length === 1) return values[0];
  const key = `sales|${values.join("+")}`;
  const answer = useAnswer(key, context);
  if (typeof answer === "number") return answer;
  const option = (label, value) => ({ label, action: { type: "answer", key, value, note: `Uang jualan: ${formatNumber(value)}` } });
  context.questions.push({
    id: key, text: `Uang jualan ditulis ${values.length} kali: ${values.map(formatNumber).join(" dan ")}.`, field: null,
    options: [option(`Jumlahkan jadi ${formatNumber(sum(values))}`, sum(values)), ...[...new Set(values)].map((value) => option(`Pakai ${formatNumber(value)} saja`, value))],
  });
  return null;
}

// "total 150rb" and nothing else: that is what was sold. Between expenses it can be their total.
function readTotalsAsSales(day, { stated, outgoing }, context) {
  const isUnsure = outgoing.length > 0 || day.moved.length > 0;
  return stated.filter(({ isOfLine }) => !isOfLine).flatMap(({ value, line }, i) => {
    const source = `total ${formatNumber(value)}`;
    const entry = { key: `sales-total|${i}|${value}`, box: "sold", line, source, amount: value, options: [], isTotal: true };
    if (!isUnsure || useAnswer(entry.key, context)) return [entry];
    context.questions.push({
      id: entry.key, text: `${quote(source)}: itu uang dari jualan?`, field: null,
      options: [{ label: "Ya, uang masuk", action: patchWith([entry.key], { price: value }, "uang masuk") }, ignore([entry]), edit(entry)],
    });
    return [];
  });
}

// ---- The note about money out ------------------------------------------------------------

function countExpenses(text, context) {
  const { entries, stated } = readExpenses(text, countKeys("spent"));
  const expenses = [];
  for (const entry of entries) {
    const patch = useAnswer(entry.key, context);
    if (patch?.isIgnored) continue;
    const amount = patch?.price ?? (entry.isDoubtful ? null : entry.amount ?? readForAll(entry, context));
    if (amount !== null) expenses.push({ key: entry.key, name: entry.name, amount });
    else if (entry.isDoubtful) context.questions.push(askWhetherOut(entry));
    else if (!entry.perOne) context.questions.push(askAboutAmount(entry, `${quote(entry.source)} keluar berapa?`));
  }
  return { expenses, stated };
}

function askAboutAmount(entry, text) {
  const toAction = (value) => patchWith([entry.key], { price: value }, formatNumber(value));
  return {
    id: entry.key, text, options: [...entry.options.map((value) => ({ label: formatNumber(value), action: withNote(entry, toAction(value)) })), ignore([entry]), edit(entry)],
    field: { label: "Berapa rupiah", kind: "price", toAction: (value) => withNote(entry, toAction(value)) },
  };
}

const withNote = ({ source }, action) => ({ ...action, note: `${quote(source)}: ${action.note}` });

function askWhetherOut(entry) {
  const { amount, options, perOne } = entry;
  const values = amount !== null ? [amount] : perOne ? [perOne.price, Math.round(perOne.price * perOne.qty)] : options;
  const question = askAboutAmount({ ...entry, options: [] }, `${quote(entry.source)}: uangnya sudah keluar?`);
  const yes = values.map((value) => ({ label: `Ya, keluar ${formatNumber(value)}`, action: withNote(entry, patchWith([entry.key], { price: value }, `keluar ${formatNumber(value)}`)) }));
  return { ...question, options: [...yes, ...question.options], field: values.length > 0 ? null : question.field };
}

// "telur 2 kg 56rb": people write all prices of a note in one way, so one answer is enough.
function readForAll({ perOne, source }, context) {
  if (!perOne) return null;
  const { price, qty, text } = perOne;
  const key = "basis|spent";
  const each = Math.round(price * qty);
  const answer = useAnswer(key, context);
  if (answer) return answer === "each" ? each : price;
  if (!context.questions.some(({ id }) => id === key)) {
    const option = (label, value, note) => ({ label, action: { type: "answer", key, value, note: `Harga di Uang keluar: ${note}` } });
    context.questions.push({
      id: key, field: null, text: `${quote(source)}: ${formatNumber(price)} itu untuk semuanya, atau harga satunya? Jawabannya dipakai untuk yang lain di Uang keluar.`,
      options: [option(`${formatNumber(price)} untuk semuanya`, "total", "untuk semuanya"), option(`Harga satunya (${text} jadi ${formatNumber(each)})`, "each", "harga satunya")],
    });
  }
  return null;
}

function askAboutTotalOut(stated, moneyOut, context) {
  for (const { value, line } of stated) {
    if (value === moneyOut || context.questions.some(({ id }) => id.startsWith("spent|") || id === "basis|spent")) continue;
    const key = `total-out|${value}|${moneyOut}`;
    if (useAnswer(key, context)) continue;
    context.questions.push({
      id: key, text: `Di uang keluar tertulis total ${formatNumber(value)}, hitungan di sini ${formatNumber(moneyOut)}.`, field: null,
      options: [{ label: `Pakai hitungan di sini, ${formatNumber(moneyOut)}`,
        action: { type: "answer", key, value: true, note: `Total ${formatNumber(value)} di uang keluar: tidak dipakai` } }, edit({ box: "spent", line })],
    });
  }
}
