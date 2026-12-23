// Notes that were read wrong, or asked about more than needed, when the first version, with all
// its tests green, was tried on made-up but realistic notes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { countDay } from "../src/count-day.js";
import { dayWith, leftOf, questionsOf, soldOf, tap } from "./helpers.js";

test("one line without a quantity is one question, not two", () => {
  assert.equal(questionsOf(dayWith("risol 20 @5rb", "risol 4\nbensin 20rb")).length, 1);
  const day = dayWith("Tahu isi 20", "tahu isi 15");
  assert.deepEqual(leftOf(tap(day, /20 Tahu isi/)), { "Tahu isi": 5 });
});

test("a category is a heading, not an item", () => {
  const day = dayWith("Snack:\nrisol 10\nMinuman:\nkopi 12", "risol 2\nkopi 3");
  assert.deepEqual([leftOf(day), questionsOf(day)], [{ risol: 8, kopi: 9 }, []]);
});

test("'total laku 20rb' is the total", () => {
  for (const line of ["total laku 20rb", "total penjualan 20rb", "omzet 20rb", "total hari ini Rp 20.000"]) {
    assert.deepEqual(questionsOf(dayWith("risol 20 @5rb", `risol 4\n${line}`)), [], line);
    assert.equal(questionsOf(dayWith("risol 20 @5rb", `risol 3\n${line}`)).length, 1, line);
  }
});

test("brackets and dashes do not make another item", () => {
  const day = dayWith("risol (mayo) 20\nes-teh 10", "risol mayo 4\nes teh 2");
  assert.deepEqual([leftOf(day), questionsOf(day)], [{ "risol (mayo)": 16, "es-teh": 8 }, []]);
});

test("a line that is not certain still offers what it probably says", () => {
  const stock = tap(dayWith("hijab segi empat 24", ""), /24 hijab segi empat/);
  assert.deepEqual(leftOf(stock), { "hijab segi empat": 24 });
  const day = tap(dayWith("sabun lantai: 10", "pel lantai 2 15rb"), /2 pel lantai/);
  assert.match(questionsOf(day)[0], /tidak ada di stok/);
  assert.deepEqual(countDay(dayWith("risol 20", "laku 4")).questions[0].options.map(({ label }) => label), ["Abaikan", "Ubah tulisannya"]);
});

test("'semua habis' was ignored without a word", () => {
  for (const line of ["semua habis", "habis semua", "Alhamdulillah semuanya habis", "laku semua", "ludes semua"]) {
    const day = dayWith("risol 20, kopi 15", line);
    assert.deepEqual([leftOf(day), soldOf(day), questionsOf(day)], [{ risol: 0, kopi: 0 }, { risol: 20, kopi: 15 }, []], line);
  }
  assert.deepEqual(leftOf(dayWith("risol 20, kopi 15", "Habis:\nrisol\nkopi")), { risol: 0, kopi: 0 });
  assert.deepEqual(leftOf(dayWith("risol 20, kopi 15", "risol dan kopi habis")), { risol: 0, kopi: 0 });
  assert.equal(questionsOf(dayWith("risol 20, kopi 15", "risol 4\nhabis")).length, 1); // what is?
});

test("'belum laku' and 'tersisa' are what is left", () => {
  assert.deepEqual(leftOf(dayWith("kopi 15", "yang belum laku kopi 3")), { kopi: 3 });
  assert.deepEqual(leftOf(dayWith("risol 20", "risol tersisa 4")), { risol: 4 });
  assert.deepEqual(leftOf(dayWith("risol 20", "risol masih 4")), { risol: 4 });
});

test("when it was sold, or that it was paid, is not part of the name", () => {
  for (const text of ["risol 10 pagi\nrisol 5 sore", "pagi risol 10, sore risol 5", "risol 10 lunas, risol 5 cash", "risol 10 (lunas)\nrisol 5 qris"]) {
    const day = dayWith("risol 20", text);
    assert.deepEqual([leftOf(day), questionsOf(day)], [{ risol: 5 }, []], text);
  }
  assert.deepEqual(leftOf(dayWith("nasi pagi 10", "nasi pagi 4")), { "nasi pagi": 6 });
  assert.equal(countDay(dayWith("risol 20", "risol 4 total 20rb lunas")).total, 20_000);
  assert.equal(questionsOf(dayWith("risol 20", "risol 4\nqris 20rb")).length, 1);
});

test("given away", () => {
  assert.deepEqual(leftOf(dayWith("risol 20", "risol 4, kasih tester risol 1")), { risol: 15 });
});

test("'1 risol 20' in a numbered list without dots: twenty, or one for 20.000?", () => {
  const day = dayWith("1 risol 20\n2 kopi 15", "");
  assert.deepEqual(leftOf(day), { risol: null, kopi: null });
  assert.deepEqual(leftOf(tap(day, /^20 risol$/)).risol, 20);
  assert.deepEqual(leftOf(tap(day, /1 risol, harga 20\.000/)).risol, 1);
});

test("cancelled is not sold, and nothing suggests that it is", () => {
  for (const line of ["gak jadi risol 2", "batal risol 2"]) {
    assert.deepEqual(countDay(dayWith("risol 20", line)).questions[0].options.map(({ label }) => label), ["Abaikan", "Ubah tulisannya"], line);
  }
});

test("litres sold by the bottle", () => {
  const day = dayWith("bensin 20 liter @12rb", "bensin 3 liter\nbensin 2 botol");
  assert.match(questionsOf(day)[0], /1 botol bensin itu berapa liter/);
});

test("a name on one line and its number on the next", () => {
  assert.deepEqual(leftOf(dayWith("risol\n20\nkopi\n15 pcs", "Laku\nrisol\n4")), { risol: 16, kopi: 15 });
});

test("a name with a dash, a dot or a plus does not break it", () => {
  for (const name of ["es-teh", "so-klin", "a.b.c", "kopi+", "c/d", "[x]", "teh $5", "\\d", "50% off", "it's"]) {
    assert.doesNotThrow(() => countDay(dayWith(`${name}: 20\n${name} 20`, `${name} 4`)), name);
  }
  assert.deepEqual(leftOf(dayWith("so-klin 20", "so-klin 4")), { "so-klin": 16 });
});
