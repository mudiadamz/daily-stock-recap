// From two notes to what is left and what was earned. Whatever can be counted in two ways is
// not counted: it becomes a question with one-tap answers, and the item stays open until then.
import { formatNumber, formatQuantity } from "./chat-receipt/format.js";
import { countMoney, moveOut } from "./count-money.js";
import { countPrices } from "./count-prices.js";
import { HAS_BOUGHT, HAS_SOLD } from "./money-words.js";
import { readNotes } from "./read-notes.js";
import { findSimilar, isMaybeSame, nameKey } from "./similar-names.js";
import { findFactor, isAmount, isContainer, pickBaseUnit } from "./units.js";
import { writeLine } from "./write-notes.js";

const round = (value) => Math.round(value * 1_000) / 1_000;
const quote = (text) => `“${text.replace(/\s*\n\s*/g, " / ")}”`;
const amount = (qty, unit, name = "") => [formatQuantity(qty), unit, name].filter(Boolean).join(" ");
const sum = (values) => round(values.reduce((total, value) => total + value, 0));

export const pairKey = (a, b) => [a, b].sort().join("|");
export const factorKey = (key, from, to) => `${key}|${from}|${to}`;

/** The item a name stands for, after "risoles is risol". */
export function resolveKey(name, same) {
  let key = nameKey(name);
  for (const seen = new Set(); Object.hasOwn(same, key) && !seen.has(key); key = same[key]) seen.add(key);
  return key;
}

/**
 * @param {object} day see createDay in day-state.js
 * @returns {{items: object[], questions: {id: string, text: string, options: {label: string, action: object}[], field: object|null}[],
 *   total: number, hasPrices: boolean, unpriced: object[], hasStock: boolean, isSettled: boolean, isComplete: boolean,
 *   ignored: object[], usedAnswers: Set<string>, expenses: object[], otherSales: object|null, moneyIn: number|null, moneyOut: number, moneyLeft: number|null}}
 *   total: what was sold; for the money fields see count-money.js
 */
export function countDay(day) {
  if (!counted.has(day)) counted.set(day, count(day));
  return counted.get(day);
}

// A day is never changed, only replaced, and the page, the recap and closing all need the same count.
const counted = new WeakMap();

function count(day) {
  const { answers, knowledge } = day;
  const context = { answers, knowledge, questions: [], ignored: [], usedAnswers: new Set() };
  const stock = settleEntries(readNotes(day.stockText, { box: "stock" }), context);
  const known = [...stock.entries.map(({ name }) => name), ...Object.keys(knowledge.same), ...knowledge.untracked];
  const sold = settleEntries(readNotes(day.soldText, { box: "sold", known }), context);

  const items = groupItems([...stock.entries, ...sold.entries], context);
  const hasStock = items.some((item) => item.of("stock").length > 0);
  askAboutPairs(items, context);
  for (const item of items) {
    item.isTracked = hasStock && !knowledge.untracked.includes(item.key);
    item.isInStock = item.of("stock", "added").length > 0;
    convertUnits(item, context);
    if (hasStock && item.isInStock && item.of("stock").length === 0) askAboutNew(item, items, context);
    if (!hasStock || !item.isTracked) countSold(item);
    else if (!item.isInStock) askAboutUnknown(item, items, context);
    else countLeft(item, context);
  }
  const prices = countPrices(items, context);
  const { isTotalSales, ...money } = countMoney(day, sold, items, prices, context);
  askAboutTotals([...stock.stated, ...sold.stated.filter(({ isOfLine }) => isOfLine || !isTotalSales)], { ...prices, total: money.total }, context);

  const isSettled = context.questions.length === 0;
  return {
    items: items.map(({ of: _, entries, ...item }) => ({ ...item, sources: entries.map(({ source }) => source) })),
    questions: context.questions, ...money, hasStock, isSettled, isComplete: isSettled && money.unpriced.length === 0,
    ignored: context.ignored, usedAnswers: context.usedAnswers,
  };
}

// ---- One line at a time ------------------------------------------------------

function useAnswer(key, { answers, usedAnswers }) {
  if (!Object.hasOwn(answers, key)) return undefined;
  usedAnswers.add(key);
  return answers[key].value;
}

// Entries with the answers in them. The open ones stay, so that their item is known to be open.
function settleEntries({ entries, unread, stated, outgoing, sales }, context) {
  const settled = [];
  const isIgnored = (entry, patch) => patch?.isIgnored && context.ignored.push({ key: entry.key, source: entry.source });
  for (const entry of unread) {
    const patch = useAnswer(entry.key, context);
    if (isIgnored(entry, patch)) continue;
    if (patch?.name) {
      settled.push({ ...entry, hint: null, unit: "", price: null, basis: "each", basisIsClear: true, question: null, either: null, parts: null, ...patch });
    } else {
      context.questions.push(askAboutUnread(entry));
    }
  }
  const read = entries.flatMap((entry) => {
    const patch = useAnswer(entry.key, context);
    return isIgnored(entry, patch) ? [] : [{ ...entry, ...patch }];
  });
  const all = [...read, ...settled].sort((a, b) => a.line - b.line);
  for (const entry of all) {
    const others = entry.kind === null && entry.hint ? all.filter((other) => other.kind === null && other.hint === entry.hint) : [entry];
    if (others[0] !== entry) continue; // asked together with the first one
    const question = askAboutEntry(entry, others);
    if (question) context.questions.push(question);
  }
  return { entries: all, stated, outgoing, sales };
}

const patchWith = (entry, patch, note) => ({ type: "patch", key: entry.key, patch, note: `${quote(entry.source)}: ${note}` });
const ignore = (entry) => ({ label: "Abaikan", action: patchWith(entry, { isIgnored: true }, "tidak dihitung") });
const edit = (entry) => ({ label: "Ubah tulisannya", action: { type: "edit", box: entry.box, line: entry.line } });
const HOW_MANY = { stock: "ada berapa?", added: "masuk berapa?", lost: "berapa yang rusak?", left: "sisa berapa?" };
const howMany = (kind) => HOW_MANY[kind] ?? "laku berapa?";

const readingOptions = (entry) => entry.readings.map((reading) => ({
  label: `${amount(reading.qty, "", reading.name)}${reading.price ? `, harga ${formatNumber(reading.price)}` : ""}`,
  action: patchWith(entry, { price: null, ...reading, readings: [], either: null }, amount(reading.qty, "", reading.name)),
}));

const HAS_RUPIAH = /(?:rp\.?\s*\d|\d\s*(?:rb|ribu|k|jt|juta)(?!\p{L}))/iu;
// "plastik 5rb" between the sales: how many were sold, or what was it paid for?
const maybeOut = (entry) => (entry.box === "sold" && !entry.isKnown && !HAS_SOLD.test(entry.source) ? [moveOut([entry])] : []);

function askAboutUnread(entry) {
  const isName = entry.reason === "no_number" && entry.name;
  return {
    id: entry.key,
    text: isName ? `${quote(entry.source)} ${howMany(entry.kind)}` : `${quote(entry.source)} belum kebaca, jadi belum dihitung.`,
    options: [...readingOptions(entry), ...(HAS_RUPIAH.test(entry.source) ? maybeOut(entry) : []), ignore(entry), edit(entry)],
    field: isName ? { label: "Jumlahnya", kind: "quantity", toAction: (qty) => patchWith(entry, { name: entry.name, qty }, formatQuantity(qty)) } : null,
  };
}

function askAboutEntry(entry, others) {
  const { kind, name, qty, price, either, source } = entry;
  if (kind === null) {
    const list = others.map((other) => (other.qty === null ? other.name : amount(other.qty, other.unit, other.name)));
    const what = `${quote(source)}: ${list.slice(0, 3).join(", ")}${list.length > 3 ? ` dan ${list.length - 3} lainnya` : ""}`;
    const option = (label, value, note) => ({ label, action: { ...patchWith(entry, { kind: value }, note), keys: others.map(({ key }) => key) } });
    return {
      id: `${entry.key}|kind`, text: `${what} ini laku, atau ${entry.hint === "left" ? "sisanya" : "masuk ke stok"}?`, field: null,
      options: [option("Laku", "sold", "laku"), option("Masuk, tambah stok", "added", "masuk stok"), option("Rusak atau tidak dijual", "lost", "tidak dijual"),
        ...(entry.hint === "stock" ? [option("Stok awal", "stock", "stok awal")] : []),
        ...(entry.hint === "left" ? [option("Sisa", "left", "sisa")] : [])]
        .filter(({ label }) => entry.hint !== "left" || /^(?:Laku|Sisa)$/.test(label))
        .concat(entry.box === "sold" && price !== null && others.length === 1 && HAS_BOUGHT.test(source) ? [moveOut([entry])] : []),
    };
  }
  if (either !== null) {
    return {
      id: `${entry.key}|either`, text: `${quote(source)}: ${formatNumber(either)} itu jumlahnya, atau harganya?`, field: null,
      options: [
        { label: `Ada ${formatNumber(either)} ${name}`, action: patchWith(entry, { either: null, qty: either }, `jumlahnya ${formatNumber(either)}`) },
        { label: `Harganya ${formatNumber(either)}`,
          action: patchWith(entry, { either: null, price: either, basis: "each", basisIsClear: true }, `harganya ${formatNumber(either)}`) },
        ...maybeOut(entry), ignore(entry),
      ],
    };
  }
  if (qty !== null) return null;
  const isPriced = price !== null && ["stock", "sold"].includes(kind);
  const toPatch = (value) => ({ qty: value, readings: [], basis: "each", basisIsClear: true });
  return {
    id: `${entry.key}|count`,
    text: `${quote(source)} ${howMany(kind)}${isPriced ? ` ${formatNumber(price)} dihitung sebagai harga satunya.` : ""}`,
    options: [...readingOptions(entry), ...(isPriced ? maybeOut(entry) : []), ignore(entry)],
    field: { label: "Jumlahnya", kind: "quantity", toAction: (value) => patchWith(entry, toPatch(value), formatQuantity(value)) },
  };
}

// ---- One item at a time ------------------------------------------------------

function groupItems(entries, { knowledge }) {
  const items = new Map();
  for (const entry of entries.filter(({ isForAll }) => !isForAll)) {
    const key = resolveKey(entry.name, knowledge.same);
    if (!items.has(key)) items.set(key, createItem(key, entry.name));
    const item = items.get(key);
    item.entries.push(entry);
    // The name as the stock has it, not the other spelling.
    if (nameKey(item.name) !== key && nameKey(entry.name) === key) item.name = entry.name;
    if (nameKey(entry.name) !== key && !item.also.includes(nameKey(entry.name))) item.also.push(nameKey(entry.name));
  }
  const all = [...items.values()];
  for (const everything of entries.filter(({ isForAll }) => isForAll)) { // "semua habis"
    for (const item of all) if (item.of("stock", "added").length > 0) placeEntry(item.entries, everything, entries);
  }
  for (const item of all) item.isOpen = item.entries.some(({ kind, qty }) => kind === null || qty === null);
  const isInStock = (item) => item.of("stock").length > 0;
  return [...all.filter(isInStock), ...all.filter((item) => !isInStock(item))];
}

function placeEntry(list, entry, order) {
  const index = list.findIndex((other) => order.indexOf(other) > order.indexOf(entry));
  list.splice(index < 0 ? list.length : index, 0, entry);
}

function createItem(key, name) {
  const item = {
    key, name, also: [], unit: "", entries: [], opening: null, added: null, sold: null, lost: null, left: null, isTracked: true, isInStock: false,
    isOpen: false, isDerived: false,
  };
  item.of = (...kinds) => item.entries.filter((entry) => kinds.includes(entry.kind) && entry.qty !== null);
  return item;
}

function askAboutPairs(items, { knowledge, questions }) {
  const inStock = items.filter((item) => item.of("stock", "added").length > 0);
  inStock.forEach((item, i) => {
    for (const other of inStock.slice(i + 1)) {
      if (!isMaybeSame(item.key, other.key) || knowledge.different.includes(pairKey(item.key, other.key))) continue;
      questions.push({
        id: `pair|${pairKey(item.key, other.key)}`, text: `${quote(item.name)} dan ${quote(other.name)}: satu barang, atau dua?`, field: null,
        options: [
          { label: "Sama, jumlahkan", action: { type: "same", from: other.key, to: item.key, and: addTogether(item, other) } },
          { label: "Beda barang", action: { type: "different", a: item.key, b: other.key } },
        ],
      });
      item.isOpen = other.isOpen = true;
    }
  });
}

// "Sama, jumlahkan" also answers what would be asked next: the item is then written twice in the stock.
function addTogether(item, other) {
  const entries = [...item.of("stock"), ...other.of("stock")].sort((a, b) => a.line - b.line);
  if (entries.length < 2 || new Set(entries.map(({ unit }) => unit)).size > 1) return null;
  const counts = entries.map(({ qty }) => qty);
  return { type: "answer", key: twiceKey(item.key, counts), value: sum(counts), note: noteOpening(item.name, sum(counts), entries[0].unit) };
}

const twiceKey = (key, counts) => `twice|${key}|${counts.join("+")}`;
const noteOpening = (name, count, unit) => `Stok awal ${name}: ${amount(count, unit)}`;

// Every quantity in one unit. 1 lusin is 12, but only the person knows what is in a carton.
function convertUnits(item, { knowledge, questions }) {
  const counted = item.entries.filter(({ kind, qty }) => kind !== null && qty !== null && qty !== 0);
  const inOrder = [...counted.filter(({ kind }) => kind === "stock"), ...counted.filter(({ kind }) => kind !== "stock")];
  const units = [...new Set(inOrder.map(({ unit }) => unit))];
  item.unit = units.length > 0 ? pickBaseUnit(units) : item.entries[0].unit;
  item.factorOf = (from, to) => findFactor(from, to) ?? knowledge.factors[factorKey(item.key, from, to)] ?? null;
  for (const unit of units) {
    if (item.factorOf(unit, item.unit) !== null) continue;
    item.isOpen = true;
    if (item.isTracked) questions.push(askAboutUnit(item, unit, counted.find((entry) => entry.unit === unit)));
  }
  for (const entry of item.entries) {
    const factor = item.factorOf(entry.unit, item.unit);
    entry.count = entry.qty === 0 ? 0 : entry.qty === null || factor === null ? null : round(entry.qty * factor);
  }
}

function askAboutUnit(item, unit, entry) {
  const { key, name, unit: base } = item;
  const toAction = (value) => ({ type: "factor", key, from: unit, to: base, value });
  const id = `unit|${factorKey(key, unit, base)}`;
  if (unit === "") { // "telur 3 kg" in the stock, "telur 2" sold
    const same = amount(entry.qty, base);
    return {
      id, text: `${quote(entry.source)}: stoknya dihitung per ${base}. Ini ${same}?`, field: null,
      options: [{ label: `Ya, ${same}`, action: toAction(1) }, ignore(entry), edit(entry)],
    };
  }
  const field = { label: `Isi 1 ${unit}`, kind: "quantity", toAction };
  if (isContainer(unit) || isAmount(unit) || isAmount(base)) {
    const sizes = isContainer(unit) && !isAmount(base) ? [10, 12, 20, 24, 40] : [];
    return {
      id, text: `1 ${unit} ${name} itu berapa${base ? ` ${base}` : ""}?`, field,
      options: sizes.map((value) => ({ label: `1 ${unit} = ${amount(value, base)}`, action: toAction(value) })),
    };
  }
  return {
    id, text: `Stok ${name} ditulis ${base ? `per ${base}` : "tanpa satuan"}. 1 ${unit} itu 1${base ? ` ${base}` : ""} juga?`, field,
    options: [{ label: "Ya, sama saja", action: toAction(1) }],
  };
}

const countSold = (item) => {
  const counts = item.of("sold").map(({ count }) => count);
  item.sold = counts.includes(null) ? null : sum(counts);
};

function askAboutUnknown(item, items, { questions }) {
  countSold(item);
  item.isOpen = true;
  const entries = item.entries.filter(({ kind, qty }) => kind !== null && qty !== null);
  if (entries.length === 0) return; // first how many, then of what
  // "risol & kopi 2" is not one of them.
  const isSeveral = /[&+]|\s(?:dan|sama)\s/i.test(item.name);
  const names = isSeveral ? [] : items.filter((other) => other.of("stock", "added").length > 0).map((other) => other.name);
  const similar = findSimilar(item.name, names);
  const keys = item.entries.map(({ key }) => key);
  questions.push({
    id: `unknown|${item.key}`, text: `${quote(entries[0].source)}: ${item.name} tidak ada di stok awal.`,
    options: [
      ...similar.map((name) => ({ label: `Itu “${name}”`, action: { type: "same", from: item.key, to: nameKey(name) } })),
      { label: "Tidak pakai stok, hitung uangnya saja", action: { type: "untracked", key: item.key } },
      { label: "Abaikan", action: { type: "patch", key: keys[0], keys, patch: { isIgnored: true }, note: `${quote(entries[0].source)}: tidak dihitung` } },
      ...(similar.length === 0 ? [edit(entries[0])] : []),
    ],
    field: {
      label: `Stok awal ${item.name}`, kind: "quantity",
      toAction: (qty) => ({ type: "append", box: "stock", text: writeLine({ kind: "stock", name: item.name, qty, unit: item.unit }) }),
    },
  });
}

// "tambah mayo 10", and the stock has "risol mayo".
function askAboutNew(item, items, context) {
  const key = `new|${item.key}`;
  const names = items.filter((other) => other.of("stock").length > 0 && !isMaybeSame(other.key, item.key)).map(({ name }) => name);
  const similar = findSimilar(item.name, names);
  if (similar.length === 0 || useAnswer(key, context)) return;
  item.isOpen = true;
  context.questions.push({
    id: key, text: `${quote(item.of("added")[0].source)}: ${item.name} belum ada di stok awal.`, field: null,
    options: [...similar.map((name) => ({ label: `Itu “${name}”`, action: { type: "same", from: item.key, to: nameKey(name) } })),
      { label: "Barang baru", action: { type: "answer", key, value: true, note: `${item.name}: barang baru` } }],
  });
}

function countLeft(item, context) {
  item.opening = countOpening(item, context);
  const counts = (kind) => item.of(kind).map(({ count }) => count);
  if (item.isOpen || item.opening === null || item.entries.some(({ count }) => count === null)) {
    item.isOpen = true;
    countSold(item);
    return;
  }
  item.added = sum(counts("added"));
  item.lost = sum(counts("lost"));
  const hasSold = item.of("sold").length > 0;
  const written = sum(counts("sold"));
  const atTheEnd = round(item.opening + item.added - item.lost - written);

  // Follow the notes from top to bottom. What broke explains what is left, wherever it was written.
  let now = round(item.opening - item.lost);
  let derived = 0;
  for (const entry of item.entries) {
    if (entry.kind === "added") now = round(now + entry.count);
    else if (entry.kind === "sold") now = round(now - entry.count);
    else if (entry.kind === "left") {
      const missing = round(now - entry.count);
      if (missing === 0 || (hasSold && atTheEnd === entry.count)) continue;
      if (hasSold || missing < 0) {
        // Counted last, although "tambah" is written below it.
        const isLast = !hasSold && item.of("left").length === 1 && atTheEnd >= entry.count;
        if (isLast) {
          item.isDerived = true;
          item.sold = round(atTheEnd - entry.count);
          item.left = entry.count;
          return;
        }
        askAboutDifference(item, entry, { now, missing }, context);
        item.isOpen = true;
        item.sold = written;
        return;
      }
      derived = round(derived + missing);
      now = entry.count;
      item.isDerived = true;
    }
  }
  item.sold = round(written + derived);
  if (now < 0) {
    askAboutOversold(item, now, context);
    item.isOpen = true;
    return;
  }
  item.left = now;
}

function countOpening(item, context) {
  const entries = item.of("stock");
  if (entries.length === 0) return 0; // it only came in today
  const counts = entries.map(({ count }) => count);
  const isSaidAgain = counts.every((count) => count === counts[0]) && new Set(entries.map(({ box }) => box)).size === entries.length;
  if (entries.length === 1 || isSaidAgain || counts.includes(null)) return counts[0];
  const key = twiceKey(item.key, counts);
  const answer = useAnswer(key, context);
  if (typeof answer === "number") return answer;
  const option = (label, value) => ({ label, action: { type: "answer", key, value, note: noteOpening(item.name, value, item.unit) } });
  context.questions.push({
    id: key, text: `${item.name} ditulis ${counts.length} kali di stok awal: ${counts.map(formatQuantity).join(" dan ")}.`, field: null,
    options: [option(`Jumlahkan jadi ${formatQuantity(sum(counts))}`, sum(counts)),
      ...[...new Set(counts)].map((count) => option(`Pakai ${formatQuantity(count)} saja`, count))],
  });
  return null;
}

// The notes say 12, the shelf says 8.
function askAboutDifference(item, entry, { now, missing }, { questions }) {
  const { name, unit } = item;
  const difference = amount(Math.abs(missing), unit);
  const insert = (kind) => ({ type: "insert", box: entry.box, line: entry.line, text: writeLine({ kind, name, qty: Math.abs(missing), unit }) });
  const useOurs = { label: `Pakai hitungan: sisa ${amount(now, unit)}`, action: patchWith(entry, { isIgnored: true }, "tidak dipakai") };
  questions.push({
    id: `left|${entry.key}|${now}`, field: null,
    text: `${name}: hitungannya sisa ${amount(now, unit)}, kamu tulis ${entry.count === 0 ? "habis" : `sisa ${amount(entry.count, unit)}`}. `
      + `${missing > 0 ? "Kurang" : "Lebih"} ${difference}.`,
    options: missing > 0
      ? [{ label: `${difference} itu laku juga`, action: insert("sold") }, { label: `${difference} rusak atau hilang`, action: insert("lost") },
        ...(now >= 0 ? [useOurs] : [])]
      : [{ label: `Ada ${difference} yang masuk tapi belum dicatat`, action: insert("added") }, ...(now >= 0 ? [useOurs] : []), edit(entry)],
  });
}

function askAboutOversold(item, now, { questions }) {
  const { name, unit } = item;
  const missing = amount(-now, unit);
  const out = [`laku ${amount(item.sold, unit)}`, item.lost > 0 && `rusak ${amount(item.lost, unit)}`].filter(Boolean).join(" dan ");
  const last = item.of("sold", "lost").at(-1);
  questions.push({
    id: `over|${item.key}|${now}`, field: null,
    text: `${name} ${out}, padahal stoknya cuma ${amount(round(item.opening + item.added), unit)}.`,
    options: [
      { label: `Ada ${missing} yang masuk tapi belum dicatat`,
        action: { type: "append", box: "sold", text: writeLine({ kind: "added", name, qty: -now, unit }) } },
      edit(last),
    ],
  });
}

// "total 25rb" in the note, and we come to something else.
function askAboutTotals(stated, { total, lineTotal, isWhole }, context) {
  for (const { value, line, isOfLine } of stated) {
    const ours = isOfLine ? lineTotal(line) : total;
    if (!isWhole || ours === value) continue;
    const key = `total|${value}|${ours}`;
    if (useAnswer(key, context)) continue;
    context.questions.push({
      id: key, text: `Di catatan tertulis total ${formatNumber(value)}, hitungan di sini ${formatNumber(ours)}.`, field: null,
      options: [{ label: `Pakai hitungan di sini, ${formatNumber(ours)}`,
        action: { type: "answer", key, value: true, note: `Total ${formatNumber(value)} di catatan: tidak dipakai` } }, edit({ box: "sold", line })],
    });
  }
}
