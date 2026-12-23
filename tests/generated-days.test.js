// Days made up by a program, written in many styles, where the right answer is known.
// Asking is fine. A number that is wrong without a question never is.
import { test } from "node:test";
import assert from "node:assert/strict";
import { countDay } from "../src/count-day.js";
import { canClose, closeDay, createDay, setText } from "../src/day-state.js";
import { listMonths, sumMonth } from "../src/month.js";
import { nameKey } from "../src/similar-names.js";
import { dayWith, withSpent } from "./helpers.js";

const NAMES = ["risol", "kopi", "lemper", "es teh", "es jeruk", "tahu isi", "pisang goreng", "indomie kuah", "onde-onde", "roti bakar", "teh botol",
  "susu kotak", "aqua 600ml", "aqua gelas", "surya 12", "surya 16", "djarum 76", "gas 3 kg", "sabun lantai", "ikan mas", "ayam potong", "kopi sachet",
  "7 up", "you c 1000", "nasi box", "paket hemat", "paket a", "kaos hitam L", "kaos hitam XL", "hijab segi empat", "lampu 10 watt", "tolak angin", "permen",
  "coklat batang", "dimsum isi 4", "beng beng", "good day", "kue ulang tahun", "jus mangga"];
const NEEDS_COLON = /\d|segi empat|sabun lantai|tahu isi/; // "surya 12 5" is asked, "surya 12: 5" is not
const PRICES = [500, 1_000, 1_500, 2_500, 5_000, 7_500, 12_000, 25_000, 35_000];

// Always the same days for the same seed.
function createRandom(seed) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
  const int = (min, max) => min + Math.floor(next() * (max - min + 1));
  return { int, chance: (part) => next() < part, pick: (list) => list[int(0, list.length - 1)] };
}

function writePrice({ pick }, value) {
  const dots = String(value).replace(/\B(?=(?:\d{3})+$)/g, ".");
  return pick([String(value), dots, `Rp ${dots}`, ...(value % 1_000 === 0 ? [`${value / 1_000}rb`, `${value / 1_000}k`] : [])]);
}

function writeStock(random, { name, opening, price }) {
  const { pick, chance } = random;
  const shown = chance(0.2) ? name[0].toUpperCase() + name.slice(1) : name;
  const count = `${opening}${pick(["", "", " pcs", " biji"])}`;
  const line = NEEDS_COLON.test(name) ? `${shown}: ${count}`
    : pick([`${shown} ${count}`, `${shown}: ${count}`, `${shown} = ${opening}`, `${opening} ${name}`, `${shown} ada ${opening}`]);
  return price === null ? line : line + pick([" @", " @ ", " harga "]) + writePrice(random, price);
}

function writeSale(random, { name, price }, qty) {
  const line = random.pick([`${name} ${qty}`, `${name} ${qty} pcs`, `${name}: ${qty}`, `${name} laku ${qty}`, `laku ${name} ${qty}`, `${qty} ${name}`, `${name} x${qty}`]);
  if (price === null || !random.chance(0.25)) return line;
  return line + random.pick([` @${writePrice(random, price)}`, ...[" ", " = ", " total "].map((sign) => sign + writePrice(random, price * qty))]);
}

function createItem(random, name) {
  const { int, chance, pick } = random;
  const item = { name, opening: int(5, 60), price: chance(0.7) ? pick(PRICES) : null, sold: 0, left: 0, lines: [] };
  const added = chance(0.2) ? int(1, 20) : 0;
  const lost = chance(0.15) ? int(1, 3) : 0;
  if (added) item.lines.push(pick([`tambah ${name} ${added}`, `${name} masuk ${added}`, `restock ${name}: ${added}`]));
  if (lost) item.lines.push(pick([`${name} rusak ${lost}`, `rusak ${name} ${lost}`, `${name} basi ${lost}`]));
  const available = item.opening + added - lost;
  item.left = available;
  if (chance(0.12)) {
    item.left = 0;
    item.lines.push(pick([`${name} habis`, `${name} ludes`]));
  } else if (chance(0.12)) {
    item.left = int(0, available);
    item.lines.push(pick([`${name} sisa ${item.left}`, `sisa ${name} ${item.left}`, `${name} tinggal ${item.left}`]));
  } else {
    for (let times = int(0, 3); times > 0 && item.left > 0; times--) {
      const qty = int(1, Math.min(item.left, 12));
      item.left -= qty;
      item.lines.push(writeSale(random, item, qty));
    }
  }
  item.sold = available - item.left;
  return item;
}

test("400 days: right, or a question, and the next day starts with what was left", () => {
  const random = createRandom(23);
  let answered = 0;
  for (let i = 0; i < 400; i++) {
    const names = new Set(Array.from({ length: random.int(2, 6) }, () => random.pick(NAMES)));
    const items = [...names].map((name) => createItem(random, name));
    const day = dayWith(items.map((item) => writeStock(random, item)).join(random.pick(["\n", "\n", ", "])),
      items.flatMap(({ lines }) => lines).join(random.pick(["\n", "\n", ", "])));
    const counted = countDay(day);
    if (counted.questions.length > 0) continue;
    answered++;
    const notes = `${day.stockText}\n--\n${day.soldText}`;
    const byName = (list) => Object.fromEntries(list.map(({ name, sold, left }) => [nameKey(name), [sold, left]]));
    assert.deepEqual(byName(counted.items), byName(items), notes);
    assert.equal(counted.total, items.reduce((total, { price, sold }) => total + (price ?? 0) * sold, 0), notes);
    if (!canClose(day).isPossible) continue;
    const next = countDay(closeDay(day, day.id));
    assert.deepEqual([next.items.map(({ left, price }) => [left, price]), next.questions], [counted.items.map(({ left, price }) => [left, price]), []], notes);
  }
  assert.ok(answered > 200, `only ${answered} days without a question`);
});

// ---- Money that goes out ------------------------------------------------------------

const EXPENSES = ["gas", "gas 3 kg", "bahan", "beli bahan", "bayar listrik", "parkir", "ongkos ojek", "gaji Sari", "plastik", "es batu", "beli telur", "minyak goreng",
  "sewa lapak", "iuran", "bensin", "aqua 600ml", "beli gula sama kopi", "token listrik", "bayar Bu Sri", "tisu", "galon", "7 up"];
const COSTS = [1_000, 2_000, 5_000, 7_500, 12_000, 22_000, 50_000, 60_000, 125_000, 1_500_000];

function writeExpense(random, { name, amount }) {
  const { pick } = random;
  const written = amount === 1_500_000 && pick([true, false]) ? pick(["1,5jt", "1,5 juta"]) : writePrice(random, amount);
  return pick([`${name} ${written}`, `${name}: ${written}`, `${name} = ${written}`, `${name} -${written}`, `${written} ${name}`, `${name} total ${written}`]);
}

const sumOf = (list) => list.reduce((total, { amount }) => total + amount, 0);
const createExpenses = (random, least, most) => Array.from({ length: random.int(least, most) }, () => ({ name: random.pick(EXPENSES), amount: random.pick(COSTS) }));

test("600 days with expenses: every one is listed right or asked about, and the stock does not notice", () => {
  const random = createRandom(24);
  let answered = 0;
  for (let i = 0; i < 600; i++) {
    const before = dayWith("risol 40 @5rb\nkopi 30 @3rb", `risol ${random.int(1, 40)}\nkopi ${random.int(1, 30)}`);
    const expenses = createExpenses(random, 1, 6);
    const day = withSpent(before, expenses.map((expense) => writeExpense(random, expense)).join(random.pick(["\n", "\n", ", ", " + "])));
    const [was, now] = [countDay(before), countDay(day)];
    const goods = ({ items, total }) => [total, ...items.map(({ name, opening, added, sold, lost, left, amount }) => [name, opening, added, sold, lost, left, amount])];
    assert.deepEqual(goods(now), goods(was), day.spentText);
    // Nothing disappears: listed, or in a question.
    assert.ok(now.questions.length > 0 || now.expenses.length === expenses.length, day.spentText);
    if (now.questions.length > 0) continue;
    answered++;
    assert.deepEqual(now.expenses.map(({ amount }) => amount), expenses.map(({ amount }) => amount), day.spentText);
    assert.deepEqual([now.moneyOut, now.moneyLeft], [sumOf(expenses), was.total - sumOf(expenses)], day.spentText);
  }
  assert.ok(answered > 350, `only ${answered} days without a question`);
});

test("400 notes with an expense between the sales: never a wrong sum without a question", () => {
  const random = createRandom(25);
  for (let i = 0; i < 400; i++) {
    const sold = random.int(1, 40);
    const lines = [`risol ${sold}`, ...createExpenses(random, 1, 3).map((expense) => writeExpense(random, expense))];
    if (random.chance(0.5)) lines.reverse();
    const day = dayWith("risol 40 @5rb", lines.join(random.pick(["\n", ", "])));
    const { questions, total, moneyOut } = countDay(day);
    assert.ok(questions.length > 0 || (total === sold * 5_000 && moneyOut > 0), day.soldText);
  }
});

test("three months of days, closed one after the other: the totals of every month", () => {
  const random = createRandom(26);
  const expected = new Map();
  let day = createDay();
  let closed = 0;
  for (let i = 0; i < 92; i++) {
    if (random.chance(0.15)) continue; // closed, no notes
    const date = new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10);
    for (let times = random.chance(0.1) ? 2 : 1; times > 0; times--) { // some dates are closed twice
      const income = random.int(1, 900) * 1_000;
      const expenses = random.chance(0.7) ? createExpenses(random, 1, 4).map((expense) => ({ ...expense, name: "bahan" })) : [];
      day = setText(day, "sold", `${random.pick(["jual", "jualan", "omzet", "penjualan hari ini"])} ${writePrice(random, income)}`, date);
      day = setText(day, "spent", expenses.map(({ name, amount }) => `${name} ${amount}`).join("\n"), date);
      const next = closeDay(day, day.id);
      assert.notEqual(next, day, `${day.soldText}\n--\n${day.spentText}`);
      day = next;
      closed++;
      const month = expected.get(date.slice(0, 7)) ?? { dates: new Set(), in: 0, out: 0 };
      month.dates.add(date);
      month.in += income;
      month.out += sumOf(expenses);
      expected.set(date.slice(0, 7), month);
    }
  }
  assert.equal(day.closings.length, closed);
  assert.deepEqual(listMonths(day.closings), [...expected.keys()].reverse());
  for (const [month, { dates, in: moneyIn, out: moneyOut }] of expected) {
    const sum = sumMonth(day.closings, month);
    assert.deepEqual([sum.dayCount, sum.moneyIn, sum.moneyOut, sum.moneyLeft], [dates.size, moneyIn, moneyOut, moneyIn - moneyOut], month);
    assert.equal(sum.days.reduce((total, { moneyLeft }) => total + moneyLeft, 0), sum.moneyLeft);
  }
});
