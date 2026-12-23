// Notes that were read wrong, or asked about more than needed, when the first version, with all
// its tests green, was tried on made-up but realistic notes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { countDay } from "../src/count-day.js";
import { closeDay, setText } from "../src/day-state.js";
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

// ---- Found with generated days, where the right answer is known (see generated-days.test.js) ----

test("'tambah risol 10, kopi 2, teh 1' on one line: did the others come in too? One question for all of them", () => {
  const day = dayWith("risol 20, kopi 15, teh 9", "tambah risol 10, kopi 2, teh 1");
  assert.equal(questionsOf(day).length, 1);
  assert.deepEqual(leftOf(tap(day, /laku/i)), { risol: 30, kopi: 13, teh: 8 });
  assert.deepEqual(leftOf(tap(day, /masuk/i)), { risol: 30, kopi: 17, teh: 10 });
});

test("'sisa risol 3, kopi 5': five are left, or five were sold?", () => {
  const day = dayWith("risol 20, kopi 15", "sisa risol 3, kopi 5");
  assert.equal(questionsOf(day).length, 1);
  assert.deepEqual(leftOf(tap(day, /sisa/i)), { risol: 3, kopi: 5 });
  assert.deepEqual(leftOf(tap(day, /laku/i)), { risol: 3, kopi: 10 });
});

test("'36 paket hemat' is 36 times 'paket hemat', in any order", () => {
  assert.deepEqual(leftOf(dayWith("36 paket hemat, 14 paket a", "paket hemat 6\n2 paket a")), { "paket hemat": 30, "paket a": 12 });
});

test("'lemper ada 10' is ten lemper, not 'lemper ada'", () => {
  assert.deepEqual(leftOf(dayWith("lemper ada 10\nkopi ready 5", "lemper 6\ntambah lemper 16")), { lemper: 20, kopi: 5 });
});

test("a new item that looks like one in the stock is asked, another one is not", () => {
  const day = dayWith("risol mayo 20", "tambah mayo 10");
  assert.equal(questionsOf(day).length, 1);
  assert.deepEqual(leftOf(tap(day, /risol mayo/)), { "risol mayo": 30 });
  assert.deepEqual(leftOf(tap(day, /baru/i)), { "risol mayo": 20, mayo: 10 });
  assert.deepEqual(questionsOf(dayWith("risol 20", "tambah donat 10")), []);
});

test("a price that is exactly the known price times the quantity is not multiplied again", () => {
  const day = dayWith("jus 21 @3rb", "jus 7x 21.000");
  assert.equal(questionsOf(day).length, 1);
  assert.equal(countDay(tap(day, /untuk semuanya/)).total, 21_000);
  assert.deepEqual(questionsOf(dayWith("jus 21 @3rb", "jus 7 @2500")), []);
});

test("'harga' in the opening stock is the price of one", () => {
  const day = dayWith("bubur ayam 27 harga 25.000\nsayur sop = 38 harga 1rb\nkopi 9 harga: 3rb", "bubur ayam 1\nsayur sop 1\nkopi 1");
  assert.deepEqual([questionsOf(day), countDay(day).total], [[], 29_000]);
});

test("'@500' is asked once for all of them, and not again tomorrow", () => {
  let day = dayWith("permen 50 @500\nkerupuk 30 @ 500", "permen 4\nkerupuk 2");
  assert.equal(questionsOf(day).length, 1);
  day = tap(day, /^500$/);
  assert.deepEqual([questionsOf(day), countDay(day).total], [[], 3_000]);
  const next = setText(closeDay(day, day.id), "sold", "permen 1", "2026-12-24");
  assert.deepEqual([questionsOf(next), countDay(next).total], [[], 500]);
});

test("a place with its postcode is shown as not read, never counted as an item", () => {
  for (const line of ["Bandung 40100", "Kota Bandung 40100", "Bandung, 40100", "Garut 44100", "Jakarta Selatan 12100", "kode pos 40100"]) {
    const day = dayWith("risol 20 @5rb", `risol 4\n${line}`);
    assert.deepEqual([leftOf(day), countDay(day).total], [{ risol: 16 }, 20_000], line);
    const { questions } = countDay(day);
    assert.equal(questions.length, 1, line);
    assert.ok(questions[0].text.includes(line), questions[0].text);
    assert.ok(questions[0].options.every(({ label }) => !/Ada|Harganya/.test(label)), line);
    assert.deepEqual(questionsOf(tap(day, /Abaikan/)), [], line);
    assert.deepEqual(leftOf(dayWith(`risol 20\n${line}`, "")), { risol: 20 }, line);
  }
});

test("goods with a place in the name stay goods", () => {
  assert.deepEqual(leftOf(dayWith("nasi padang 20 @25000\nkopi aceh 15\nBandung 12", "nasi padang 3, kopi aceh 5, Bandung 2")),
    { "nasi padang": 17, "kopi aceh": 10, Bandung: 10 });
  assert.match(questionsOf(dayWith("kopi aceh 40100", ""))[0], /jumlahnya, atau harganya/);
  assert.match(questionsOf(dayWith("Bandung 20", "Bandung 40100"))[0], /jumlahnya, atau harganya/); // an item here, the stock says so
});

test("something unread on the line does not make 'sisa 16' right behind its item unsure", () => {
  for (const other of ["Bandung 40100", "bayar listrik 50rb"]) {
    for (const line of [`risol 4 sisa 16, ${other}`, `${other}, risol 4 sisa 16`]) {
      const day = dayWith("risol 20 @5rb", line);
      assert.deepEqual([leftOf(day), soldOf(day), questionsOf(day).length], [{ risol: 16 }, { risol: 4 }, 1], line);
    }
    // Apart from it, it can be about what was not read.
    assert.ok(questionsOf(dayWith("risol 20 @5rb", `risol 4, ${other}, sisa 9`)).some((text) => text.includes("“sisa 9”")), other);
  }
  assert.deepEqual(leftOf(dayWith("gas 3 kg habis, Bandung 40100", "")), { gas: 0 });
});
