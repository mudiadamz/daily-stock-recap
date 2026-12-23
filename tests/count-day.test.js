// What is left, what was earned, and everything that has to be asked first.
import { test } from "node:test";
import assert from "node:assert/strict";
import { countDay } from "../src/count-day.js";
import { dayWith, fill, leftOf, questionsOf, soldOf, tap } from "./helpers.js";

const total = (day) => countDay(day).total;

test("opening stock minus what was sold", () => {
  const day = dayWith("risol 20, kopi 15", "risol 4, kopi 2");
  assert.deepEqual(leftOf(day), { risol: 16, kopi: 13 });
  assert.deepEqual(questionsOf(day), []);
  const { isSettled, hasPrices } = countDay(day);
  assert.deepEqual([isSettled, hasPrices], [true, false]);
});

test("an item that was not sold stays in the list", () => {
  assert.deepEqual(leftOf(dayWith("risol 20\nteh 5", "risol 4")), { risol: 16, teh: 5 });
});

test("sold several times, came in, broke, sold out", () => {
  assert.deepEqual(leftOf(dayWith("risol 20", "risol 4\nrisol 2\nRisol 1")), { risol: 13 });
  assert.deepEqual(leftOf(dayWith("risol 20", "risol 25\ntambah risol 10")), { risol: 5 });
  assert.deepEqual(leftOf(dayWith("risol 20", "risol 4\nrisol rusak 2")), { risol: 14 });
  const day = dayWith("risol 20", "risol habis\nrisol basi 2");
  assert.deepEqual([leftOf(day), soldOf(day)], [{ risol: 0 }, { risol: 18 }]);
});

test("kilos do not become 0,30000000000000004", () => {
  assert.deepEqual(leftOf(dayWith("telur 0,3 kg", "telur 0,1 kg")), { telur: 0.2 });
  assert.deepEqual(leftOf(dayWith("beras 50 kg", "beras 2,5 kg\nberas 5 ons")), { beras: 47 });
});

test("the total, from prices in either note", () => {
  assert.equal(total(dayWith("risol 20 @5rb\nkopi 15 @3rb", "risol 4, kopi 2")), 26_000);
  assert.equal(total(dayWith("risol 20", "risol 4 @5rb")), 20_000);
  assert.equal(total(dayWith("risol 20", "risol 4 @5rb\nrisol 2")), 30_000);
  assert.equal(total(dayWith("risol 20", "risol 4 total 18rb")), 18_000);
  assert.equal(total(dayWith("risol 20 @5rb", "risol 4 @6rb\nrisol 1")), 29_000);
  assert.equal(total(dayWith("risol 20 @5rb", "risol sisa 16")), 20_000);
  assert.equal(total(dayWith("telur 10 kg @28rb", "telur 1,5 kg")), 42_000);
});

test("a price that is missing is named, and the total says it is not whole", () => {
  const { total: value, isComplete, unpriced, hasPrices } = countDay(dayWith("risol 20 @5rb\nkopi 15", "risol 4, kopi 2"));
  assert.deepEqual([value, isComplete, unpriced.map(({ name }) => name), hasPrices], [20_000, false, ["kopi"], true]);
  // Not sold, so its price does not matter.
  assert.equal(countDay(dayWith("risol 20 @5rb\nkopi 15", "risol 4")).isComplete, true);
});

test("'risol 4 20rb': the known price tells which of the two it is", () => {
  assert.equal(total(dayWith("risol 20 @5rb", "risol 4 20rb")), 20_000);
  assert.equal(total(dayWith("risol 20 @20rb", "risol 4 20rb")), 80_000);
  // 24rb is neither 4 x 5rb nor 5rb.
  assert.equal(questionsOf(dayWith("risol 20 @5rb", "risol 4 24rb")).length, 1);
});

test("without a known price it asks once for the whole note, and counts nothing until then", () => {
  const day = dayWith("risol 20\nkopi 15", "risol 4 20rb\nkopi 2 6rb");
  assert.equal(questionsOf(day).length, 1);
  assert.match(questionsOf(day)[0], /risol 4 20rb/);
  assert.equal(total(day), 0);
  assert.equal(total(tap(day, /semua/i)), 26_000);
  assert.equal(total(tap(day, /per|satu/i)), 92_000);
  assert.deepEqual(leftOf(day), { risol: 16, kopi: 13 }); // what is left does not depend on the price
});

test("in the opening stock too, unless one of the two makes no sense", () => {
  assert.deepEqual(questionsOf(dayWith("risol 20 5rb\nkopi 15 3rb", "risol 4")), []); // 250 for one risol?
  const day = dayWith("bolu 5 40rb", "bolu 1");
  assert.equal(questionsOf(day).length, 1);
  assert.equal(total(tap(day, /per|satu/i)), 40_000);
  assert.equal(total(tap(day, /semua/i)), 8_000);
});

test("sold but not in the stock: nothing is assumed", () => {
  const day = dayWith("risol 20", "donat 4 @3rb");
  assert.match(questionsOf(day)[0], /donat/);
  assert.deepEqual(leftOf(day), { risol: 20, donat: null });
  assert.equal(countDay(day).isSettled, false);
  assert.deepEqual(leftOf(fill(day, 10)), { risol: 20, donat: 6 });
  const untracked = tap(day, /tidak pakai stok/i);
  assert.deepEqual([leftOf(untracked).donat, total(untracked), countDay(untracked).isSettled], [null, 12_000, true]);
  const ignored = tap(day, /abaikan/i);
  assert.deepEqual([leftOf(ignored), total(ignored), countDay(ignored).ignored.length], [{ risol: 20 }, 0, 1]);
});

test("'risoles' when the stock says 'risol': one tap makes them one item", () => {
  const day = dayWith("risol 20", "risoles 4");
  assert.deepEqual(leftOf(tap(day, /risol/)), { risol: 16 });
  assert.deepEqual(leftOf(dayWith("kopi susu 10, kopi hitam 5", "kopi 2")).kopi, null);
  assert.deepEqual(leftOf(tap(dayWith("kopi susu 10, kopi hitam 5", "kopi 2"), /kopi hitam/)), { "kopi susu": 10, "kopi hitam": 3 });
});

test("two spellings in the stock itself are asked once", () => {
  const day = dayWith("risol 20, risoles 10", "risol 4");
  assert.equal(questionsOf(day).length, 1);
  assert.deepEqual(leftOf(tap(day, /sama/i)), { risol: 26 });
  const apart = tap(day, /beda/i);
  assert.deepEqual([leftOf(apart), questionsOf(apart)], [{ risol: 16, risoles: 10 }, []]);
});

test("sold more than there was", () => {
  const day = dayWith("risol 20", "risol 25");
  assert.match(questionsOf(day)[0], /risol/);
  assert.match(questionsOf(day)[0], /25/);
  assert.match(questionsOf(day)[0], /20/);
  assert.equal(countDay(day).isSettled, false);
  assert.equal(leftOf(day).risol, null);
  const added = tap(day, /5/);
  assert.deepEqual([leftOf(added), questionsOf(added)], [{ risol: 0 }, []]);
  assert.match(added.soldText, /tambah risol 5/);
});

test("the shelf says 8 and the notes say 12", () => {
  const day = dayWith("risol 20 @5rb", "risol 8\nrisol sisa 8");
  assert.match(questionsOf(day)[0], /12/);
  assert.match(questionsOf(day)[0], /8/);
  const alsoSold = tap(day, /laku/i);
  assert.deepEqual([leftOf(alsoSold), total(alsoSold), questionsOf(alsoSold)], [{ risol: 8 }, 60_000, []]);
  const lost = tap(day, /hilang|rusak/i);
  assert.deepEqual([leftOf(lost), total(lost), questionsOf(lost)], [{ risol: 8 }, 40_000, []]);
  const asCounted = tap(day, /hitungan/i);
  assert.deepEqual([leftOf(asCounted), questionsOf(asCounted)], [{ risol: 12 }, []]);
  assert.deepEqual(questionsOf(dayWith("risol 20", "risol 4\nrisol sisa 16")), []);
});

test("more left than there was", () => {
  const day = dayWith("risol 20", "risol sisa 25");
  assert.equal(questionsOf(day).length, 1);
  assert.equal(leftOf(day).risol, null);
  assert.deepEqual(leftOf(tap(day, /5/)), { risol: 25 });
});

test("only what is left was written: the rest was sold, and it says how it knows", () => {
  const day = dayWith("risol 20", "risol sisa 3");
  assert.deepEqual([leftOf(day), soldOf(day)], [{ risol: 3 }, { risol: 17 }]);
  assert.equal(countDay(day).items[0].isDerived, true);
});

test("the same item twice in the opening stock", () => {
  const day = dayWith("risol 20\nrisol 10", "risol 4");
  assert.equal(questionsOf(day).length, 1);
  assert.equal(leftOf(day).risol, null);
  assert.deepEqual(leftOf(tap(day, /30/)), { risol: 26 });
  assert.deepEqual(leftOf(tap(day, /10/)), { risol: 6 });
  assert.deepEqual(leftOf(dayWith("risol 20", "risol 20 laku 4")), { risol: 16 }); // said twice, the same
});

test("a quantity that is missing or unclear", () => {
  const day = dayWith("risol 20", "risol 5rb");
  assert.equal(questionsOf(day).length, 1);
  assert.deepEqual([leftOf(day).risol, total(day)], [null, 0]);
  const known = fill(day, 3);
  assert.deepEqual([leftOf(known), total(known)], [{ risol: 17 }, 15_000]);
  const either = dayWith("permen 1200", "permen 10");
  assert.deepEqual(leftOf(tap(either, /jumlah|1\.200 permen/i)), { permen: 1_190 });
  const price = tap(either, /harga/i);
  assert.equal(questionsOf(price).length, 1);
  assert.deepEqual([leftOf(fill(price, 50)), total(fill(price, 50))], [{ permen: 40 }, 12_000]);
});

test("unread lines are asked: how many, another reading, or leave it out", () => {
  const day = dayWith("risol 20, kopi 15", "risol 4\nkopi 20-4");
  assert.match(questionsOf(day)[0], /kopi 20-4/);
  assert.equal(countDay(day).isSettled, false);
  assert.equal(countDay(tap(day, /abaikan/i)).isSettled, true);
  assert.deepEqual(leftOf(tap(dayWith("surya 12 5", "surya 12 2"), /surya 12/)), { "surya 12": 3 });
  assert.deepEqual(leftOf(fill(dayWith("risol mayo", ""), 20)), { "risol mayo": 20 });
});

test("sold or came in: both are one tap", () => {
  const day = dayWith("risol 20", "risol +10");
  assert.equal(leftOf(day).risol, null);
  assert.deepEqual(leftOf(tap(day, /masuk/i)), { risol: 30 });
  assert.deepEqual(leftOf(tap(day, /laku/i)), { risol: 10 });
});

test("an unclear price is asked", () => {
  const day = dayWith("kopi 10", "kopi 2 @cepek");
  assert.equal(questionsOf(day).length, 1);
  assert.equal(total(tap(day, /100\.000/)), 200_000);
});

test("other units: a dozen is known, a carton is asked once", () => {
  assert.deepEqual(leftOf(dayWith("donat 30", "donat 1 lusin")), { donat: 18 });
  // "indomie 5" next to "60 bungkus" is five bungkus; how many fit in a carton only the person knows.
  const day = dayWith("indomie 60 bungkus @3500", "indomie 5\ntambah indomie 1 dus");
  assert.equal(questionsOf(day).length, 1);
  assert.match(questionsOf(day)[0], /1 dus/);
  assert.deepEqual([leftOf(day), leftOf(tap(day, /40/))], [{ indomie: null }, { indomie: 95 }]);
  assert.equal(questionsOf(dayWith("kopi 15", "kopi 2 gelas")).length, 1);
  assert.equal(questionsOf(dayWith("telur 3 kg", "telur 2")).length, 1); // two eggs, or two kilos?
  const carton = dayWith("aqua 2 dus", "aqua 5 botol");
  assert.deepEqual(leftOf(tap(carton, /24/)), { aqua: 43 });
});

test("a carton has its own price", () => {
  const day = tap(dayWith("indomie 60 @3500", "indomie 1 dus"), /40/);
  assert.deepEqual([leftOf(day), countDay(day).unpriced.map(({ unit }) => unit)], [{ indomie: 20 }, ["dus"]]);
  assert.equal(total(dayWith("beras 50 kg @14rb", "beras 5 ons")), 7_000);
});

test("a total written in the note is compared with ours", () => {
  assert.deepEqual(questionsOf(dayWith("risol 20 @5rb", "risol 4\ntotal 20rb")), []);
  const day = dayWith("risol 20 @5rb", "risol 4\ntotal 25rb");
  assert.match(questionsOf(day)[0], /25\.000/);
  assert.match(questionsOf(day)[0], /20\.000/);
  assert.deepEqual(questionsOf(tap(day, /20\.000|hitungan/i)), []);
  assert.deepEqual(questionsOf(dayWith("risol 20, kopi 9", "risol 4 @5rb, kopi 2 @3rb = 26rb\nkopi 1")), []);
});

test("only the sales are typed: a total, and nothing about what is left", () => {
  const { items, total: value, hasStock, questions, isSettled } = countDay(dayWith("", "risol 4 @5rb\nkopi 2 @3rb"));
  assert.deepEqual([items.map(({ left }) => left), value, hasStock, questions, isSettled], [[null, null], 26_000, false, [], true]);
});

test("everything in one note works too", () => {
  assert.deepEqual(leftOf(dayWith("", "Stok:\nrisol 20\nkopi 15\nLaku:\nrisol 4\nkopi 2")), { risol: 16, kopi: 13 });
});

test("a new item that came in during the day", () => {
  assert.deepEqual(leftOf(dayWith("risol 20", "tambah donat 10\ndonat 3")), { risol: 20, donat: 7 });
});

test("an answer belongs to its line: other text asks again", () => {
  const day = tap(dayWith("risol 20", "risol +10"), /masuk/i);
  assert.equal(questionsOf({ ...day, soldText: "teh 1\nrisol +10" }).filter((text) => /risol/.test(text)).length, 0);
  assert.equal(questionsOf({ ...day, soldText: "risol +11" }).length, 1);
});

test("a name that is not in the stock: few answers, the note itself is right above", () => {
  const [question] = countDay(dayWith("risol 20", "risoles 3")).questions;
  assert.deepEqual(question.options.map(({ label }) => label), ["Itu “risol”", "Tidak pakai stok, hitung uangnya saja", "Abaikan"]);
  assert.equal(question.field.label, "Stok awal risoles");
  // Nothing alike to offer: then it may be a typing mistake, and the note is what has to change.
  assert.deepEqual(countDay(dayWith("risol 20", "lmpr 3")).questions[0].options.map(({ label }) => label),
    ["Tidak pakai stok, hitung uangnya saja", "Abaikan", "Ubah tulisannya"]);
});

test("the same day is counted once", () => {
  const day = dayWith("risol 20", "risol 4");
  assert.equal(countDay(day), countDay(day));
});
