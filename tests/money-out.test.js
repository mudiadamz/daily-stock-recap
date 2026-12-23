// Money that goes out: read, listed, asked about, and never mixed with the stock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { countDay } from "../src/count-day.js";
import { applyAction, canClose, listAnswers } from "../src/day-state.js";
import { dayWith, fill, leftOf, outOf, questionsOf, tap, withSpent } from "./helpers.js";

const spent = (text, stock = "", sold = "") => withSpent(dayWith(stock, sold), text);
const amounts = (text) => outOf(spent(text)).map(([, amount]) => amount);

test("every way to write an amount, on one line or several", () => {
  assert.deepEqual(outOf(spent("beli bahan 60rb, gas 22rb, parkir 2rb")), [["beli bahan", 60_000], ["gas", 22_000], ["parkir", 2_000]]);
  assert.deepEqual(outOf(spent("- beli bahan 60.000\n- gas: Rp 22.000\n\n3. parkir = 2000")), [["beli bahan", 60_000], ["gas", 22_000], ["parkir", 2_000]]);
  for (const [text, amount] of [
    ["sewa 1,5jt", 1_500_000], ["bensin goceng", 5_000], ["bensin ceban", 10_000], ["gas dua puluh ribu", 20_000], ["22rb gas", 22_000],
    ["bayar listrik rp50.000,-", 50_000], ["gas -22rb", 22_000], ["gas - 22rb", 22_000], ["gas (22rb)", 22_000], ["es batu 18k", 18_000],
    ["gas 3 kg = 22rb", 22_000], ["bayar listrik 50 ribu tadi pagi", 50_000], ["aqua 600ml 24rb", 24_000], ["buat bayar listrik 50rb", 50_000],
    ["bensin 20rb buat antar", 20_000], ["beli bahan buat tiga hari 60rb", 60_000], ["beli bahan 60rb buat 3 hari", 60_000], ["beli sabun dan sapu 30rb", 30_000], ["telur 2 kg total 56rb", 56_000], ["gas 1 22rb", 22_000],
  ]) {
    const day = spent(text);
    assert.deepEqual([outOf(day).map(([, value]) => value), questionsOf(day)], [[amount], []], text);
  }
  assert.deepEqual(amounts("gas 22rb parkir 2rb"), [22_000, 2_000]);
  assert.deepEqual(amounts("gas 22rb + parkir 2rb dan es batu 5rb"), [22_000, 2_000, 5_000]);
  assert.deepEqual(amounts("22rb gas 2rb parkir"), [22_000, 2_000]);
  assert.deepEqual(outOf(spent("gas\n22rb\nparkir 2rb")), [["gas", 22_000], ["parkir", 2_000]]);
  assert.deepEqual(outOf(spent("50rb")), [["", 50_000]]);
});

test("a heading or a date is not an expense, and its words are not lost behind a colon", () => {
  for (const heading of ["Uang keluar", "Pengeluaran:", "Pengeluaran hari ini", "Belanja:", "Uang keluar Rabu 23 Des", "*Pengeluaran*"]) {
    const day = spent(`${heading}\ngas 22rb`);
    assert.deepEqual([outOf(day), questionsOf(day)], [[["gas", 22_000]], []], heading);
  }
  assert.deepEqual(outOf(spent("Belanja: telur 28rb, gas 22rb")), [["telur", 28_000], ["gas", 22_000]]);
  assert.deepEqual(outOf(spent("belanja 60rb")), [["belanja", 60_000]]);
});

test("an expense without an amount is asked about, never dropped", () => {
  const day = spent("bayar parkir\ngas 22rb");
  assert.deepEqual([outOf(day), questionsOf(day)], [[["gas", 22_000]], ["“bayar parkir” keluar berapa?"]]);
  const filled = fill(day, 2_000);
  assert.deepEqual([outOf(filled), questionsOf(filled)], [[["bayar parkir", 2_000], ["gas", 22_000]], []]);
  assert.deepEqual(outOf(tap(day, /Abaikan/)), [["gas", 22_000]]);
  assert.equal(countDay(day).moneyOut, 22_000);
  assert.equal(canClose(withSpent(dayWith("risol 20", "risol 4"), "parkir")).isPossible, false);
  for (const text of ["makasih", "transfer", "bensin sama parkir", "listrik ya"]) assert.equal(questionsOf(spent(text)).length, 1, text);
});

test("an amount that can be read in two ways is asked", () => {
  for (const [text, label, amount] of [
    ["parkir 2", /^2\.000$/, 2_000], ["parkir 500", /^500$/, 500], ["listrik cepek", /^100\.000$/, 100_000], ["gas 25 ribuan", /^25\.000$/, 25_000],
    ["sewa 1 juta 500 ribu", /1\.500\.000/, 1_500_000], ["telur 2 kg 28rb", /semuanya/, 28_000], ["telur 2 kg 28rb", /satunya/, 56_000],
    ["gas 2 x 22rb = 40rb", /^40\.000$/, 40_000],
  ]) {
    const day = spent(text);
    assert.deepEqual([outOf(day), questionsOf(day).length], [[], 1], text);
    const answered = tap(day, label);
    assert.deepEqual([outOf(answered).map(([, value]) => value), questionsOf(answered)], [[amount], []], text);
    const [{ undo }] = listAnswers(answered);
    assert.equal(questionsOf(applyAction(answered, undo)).length, 1, text);
  }
  assert.equal(questionsOf(spent("beli bahan total 5rb + 5.000 plastik")).length, 1); // a plastik is also a unit
  assert.equal(questionsOf(spent("gas 10-20rb")).length, 1);
  assert.equal(questionsOf(spent("gas 1.500rb")).length, 1);
});

test("a count and a price: with x or @ it is multiplied, otherwise asked once for the whole note", () => {
  assert.deepEqual(amounts("gas 2 x 22rb"), [44_000]);
  assert.deepEqual(amounts("gas 2 @22rb"), [44_000]);
  assert.deepEqual(amounts("telur 2 kg 28rb/kg"), [56_000]);
  assert.deepEqual(amounts("gas 2 x 22rb = 44rb"), [44_000]);
  const day = spent("telur 2 kg 56rb\ntepung 3 kg 36rb");
  assert.equal(questionsOf(day).length, 1);
  assert.deepEqual(outOf(tap(day, /semuanya/)).map(([, value]) => value), [56_000, 36_000]);
});

test("not paid yet, given back, or money that comes in: asked before it counts", () => {
  for (const text of ["belum bayar listrik 50rb", "batal beli gas 50rb", "kembalian 50rb", "jual kopi 50rb", "jualan 50rb", "utang bu Sri 50rb", "gratis parkir 50rb"]) {
    const day = spent(text);
    assert.deepEqual([outOf(day), questionsOf(day).length], [[], 1], text);
    assert.deepEqual(outOf(tap(day, /^Ya/)).map(([, value]) => value), [50_000], text);
    assert.deepEqual(outOf(tap(day, /Abaikan/)), [], text);
  }
});

test("a total in the note is compared, not added", () => {
  assert.deepEqual([amounts("gas 22rb\nparkir 2rb\ntotal 24rb"), questionsOf(spent("gas 22rb\nparkir 2rb\ntotal 24rb"))], [[22_000, 2_000], []]);
  const wrong = spent("gas 22rb\nparkir 2rb\ntotal 30rb");
  assert.match(questionsOf(wrong)[0], /total 30\.000.*24\.000/);
  assert.deepEqual(questionsOf(tap(wrong, /Pakai hitungan/)), []);
  assert.deepEqual(amounts("total pengeluaran 84rb"), [84_000]);
});

test("an expense never changes the stock", () => {
  const before = dayWith("risol 20 @5rb, gas 5 @22rb", "risol 4");
  const after = withSpent(before, "beli risol 50rb, gas 22rb, tambah kopi 10rb");
  assert.deepEqual([leftOf(after), countDay(after).total], [leftOf(before), 20_000]);
});

test("in, out and what is left of the money", () => {
  const day = withSpent(dayWith("risol 40 @5rb", "risol 30"), "beli bahan 60rb, gas 22rb, parkir 2rb");
  const { moneyIn, moneyOut, moneyLeft, hasExpenses, isIncomeComplete } = countDay(day);
  assert.deepEqual([moneyIn, moneyOut, moneyLeft, hasExpenses, isIncomeComplete], [150_000, 84_000, 66_000, true, true]);
  assert.equal(countDay(withSpent(dayWith("risol 40 @5rb", "risol 4"), "bahan 60rb")).moneyLeft, -40_000);
  assert.equal(countDay(spent("bahan 60rb")).moneyLeft, -60_000);
  assert.equal(countDay(dayWith("risol 40 @5rb", "risol 4")).hasExpenses, false);
});

test("without prices nobody knows what came in, so nothing is said about what is left", () => {
  const { moneyIn, moneyLeft, moneyOut } = countDay(withSpent(dayWith("risol 40", "risol 4"), "gas 22rb"));
  assert.deepEqual([moneyIn, moneyLeft, moneyOut], [null, null, 22_000]);
  const some = countDay(withSpent(dayWith("risol 40 @5rb, kopi 9", "risol 4, kopi 2"), "gas 5rb"));
  assert.deepEqual([some.moneyIn, some.moneyLeft, some.isIncomeComplete], [20_000, 15_000, false]);
});

// ---- Expenses typed between the sales ----------------------------------------------

test("an expense between the sales is not a sale: one tap moves it, and that can be undone", () => {
  for (const line of ["bayar listrik 50rb", "beli gas 50rb", "sudah bayar listrik 50rb", "ongkos ojek 50rb", "gaji Sari 50rb", "parkir 50rb", "belanja 50rb", "uang keluar 50rb",
    "beli bahan Rp 50.000", "sewa lapak 50rb", "bayar iuran 50rb"]) {
    const day = dayWith("risol 20 @5rb", `risol 4\n${line}`);
    assert.deepEqual([leftOf(day), countDay(day).total, countDay(day).questions.length], [{ risol: 16 }, 20_000, 1], line);
    const moved = tap(day, /^Pindah ke Uang keluar$/);
    assert.deepEqual([moved.soldText, moved.spentText, questionsOf(moved), countDay(moved).moneyOut], ["risol 4", line, [], 50_000], line);
    const [{ label, undo }] = listAnswers(moved);
    assert.match(label, /dipindah ke Uang keluar/);
    const back = applyAction(moved, undo);
    assert.deepEqual([back.soldText, back.spentText, listAnswers(back)], [day.soldText, "", []], line);
  }
});

test("moved out of the middle of a line, and back", () => {
  const day = dayWith("risol 20, kopi 9", "risol 4, beli gas 22rb, kopi 2\nrisol 1");
  const moved = tap(day, /^Pindah ke/);
  assert.deepEqual([moved.soldText, moved.spentText, leftOf(moved)], ["risol 4, kopi 2\nrisol 1", "beli gas 22rb", { risol: 15, kopi: 7 }]);
  assert.equal(applyAction(moved, listAnswers(moved)[0].undo).soldText, day.soldText);
  // The line was changed since: the expense comes back on a line of its own, and nothing typed is lost.
  const changed = { ...moved, soldText: "risol 5, kopi 2" };
  assert.equal(applyAction(changed, listAnswers(changed)[0].undo).soldText, "risol 5, kopi 2\nbeli gas 22rb");
  // Changed in the other note: then there is nothing left to take back.
  assert.deepEqual(listAnswers({ ...moved, spentText: "beli gas 23rb" }), []);
});

test("several at once with one tap, also below a heading", () => {
  const day = dayWith("risol 20", "risol 4\nbeli gas 22rb\nbayar listrik 50rb, parkir 2rb");
  const moved = tap(day, /semuanya \(3\)/);
  assert.deepEqual([moved.soldText, moved.spentText, questionsOf(moved)], ["risol 4", "beli gas 22rb\nbayar listrik 50rb\nparkir 2rb", []]);
  let back = moved;
  while (listAnswers(back).length > 0) back = applyAction(back, listAnswers(back).at(-1).undo);
  assert.deepEqual([back.soldText.split(/[\n,]\s*/).sort(), back.spentText], [day.soldText.split(/[\n,]\s*/).sort(), ""]);
  const listed = tap(dayWith("risol 20", "risol 4\n\nUang keluar:\ntelur 28rb\nplastik 5rb"), /semuanya \(2\)/);
  assert.deepEqual([outOf(listed), leftOf(listed), questionsOf(listed)], [[["telur", 28_000], ["plastik", 5_000]], { risol: 16 }, []]);
});

test("in a numbered or decorated line it stays where it is, counted once, and undo takes it back", () => {
  for (const sold of ["1. risol 4\n2. beli gas 22rb\n3. kopi 2", "risol 4\nbeli *gas* 22rb\nkopi 2"]) {
    const day = dayWith("risol 20, kopi 9", sold);
    const moved = tap(day, /^Pindah ke/);
    assert.deepEqual([leftOf(moved), outOf(moved), questionsOf(moved), listAnswers(moved).length], [{ risol: 16, kopi: 7 }, [["beli gas", 22_000]], [], 1], sold);
    const back = applyAction(moved, listAnswers(moved)[0].undo);
    assert.deepEqual([back.soldText, back.spentText, back.answers, questionsOf(back).length], [sold, "", {}, 1], sold);
  }
});

test("it can also be a sale, or nothing", () => {
  const day = dayWith("risol 20", "risol 4\nbayar listrik 50rb");
  assert.deepEqual(questionsOf(tap(day, /Abaikan/)), []);
  const sale = tap(day, /uang masuk/i);
  assert.deepEqual([questionsOf(sale), countDay(sale).moneyOut], [[], 0]);
  assert.equal(countDay(tap(dayWith("", "beli gas 22rb"), /uang masuk/i)).total, 22_000);
});

test("words that already say something about the stock keep saying it", () => {
  // Bought for the shop, or by a customer? Asked as before, now also as an expense.
  for (const line of ["beli risol 10", "beli risol 10 30rb", "beli teh 5 30rb"]) {
    const day = dayWith("risol 20", line);
    assert.match(questionsOf(day)[0], /ini laku, atau masuk ke stok/, line);
    assert.equal(countDay(tap(day, /Masuk/)).moneyOut, 0);
  }
  assert.equal(tap(dayWith("risol 20", "beli risol 10 30rb"), /Uang keluar/).spentText, "beli risol 10 30rb");
  // In the stock it can be a sale of 22.000 as well, so that is asked too.
  const gas = dayWith("gas 5", "beli gas 22rb");
  assert.ok(countDay(gas).questions[0].options.length >= 3);
  assert.equal(tap(gas, /Uang keluar/).spentText, "beli gas 22rb");
  assert.deepEqual(leftOf(dayWith("risol 20", "keluar risol 4")), { risol: 16 });
  assert.deepEqual(leftOf(dayWith("parkir 20 @2rb, pulsa 9 @12rb", "parkir 3, pulsa 1 @12rb")), { parkir: 17, pulsa: 8 });
  assert.deepEqual(leftOf(dayWith("risol 20", "risol 4 sudah bayar")), { risol: 16 });
});

test("an amount without a count can be an expense too", () => {
  const day = dayWith("risol 20", "risol 4\nplastik 5rb");
  assert.match(questionsOf(day)[0], /laku berapa/);
  assert.deepEqual(outOf(tap(day, /Uang keluar/)), [["plastik", 5_000]]);
  assert.ok(!countDay(dayWith("risol 20", "risol 5rb")).questions[0].options.some(({ label }) => /Uang keluar/.test(label))); // it is in the stock
});

test("taking an expense out leaves the doubt about its neighbours", () => {
  const day = dayWith("risol 20, kopi 9", "tambah: risol 10\nbayar listrik 50rb\nkopi 2");
  assert.ok(questionsOf(day).some((text) => /kopi/.test(text)));
  assert.ok(questionsOf(tap(day, /^Pindah ke/)).some((text) => /kopi/.test(text)));
});

test("money out in a pasted recap does not become stock", async () => {
  const { buildRecap, recapText } = await import("../src/recap.js");
  const day = withSpent(dayWith("risol 20 @5rb\nkopi 15", "risol 4\nkopi 2 @3rb\nkopi rusak 1"), "beli bahan 60rb\ngas 3 kg = 22rb\nbayar Bu Sri 5rb");
  const pasted = dayWith(recapText(buildRecap(day, { shop: "Sari", today: "2026-12-23" })), "");
  assert.deepEqual([leftOf(pasted), questionsOf(pasted)], [{ risol: 16, kopi: 12 }, []]);
});

test("a long note stays fast", () => {
  const start = performance.now();
  countDay(spent(Array.from({ length: 1_500 }, (_, i) => `barang ${"abcdefghij"[i % 10]} ${i % 90 + 1}rb`).join(", ")));
  countDay(dayWith("", Array.from({ length: 700 }, (_, i) => `beli bahan ${"abcdefghij"[i % 10]} ${i % 90 + 1}rb`).join(", ")));
  assert.ok(performance.now() - start < 4_000, `${performance.now() - start} ms`);
});
