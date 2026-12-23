// What one line of a stock note means: which item, how many, and whether it was sold, came in, broke or is left.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readNotes } from "../src/read-notes.js";

const sold = (text, known = []) => readNotes(text, { box: "sold", known });
const stock = (text, known = []) => readNotes(text, { box: "stock", known });
const short = ({ entries }) => entries.map(({ kind, name, qty, unit }) => [kind, name, qty, ...(unit ? [unit] : [])]);
const texts = ({ unread }) => unread.map((entry) => entry.source);

function same(read, table) {
  for (const [text, ...expected] of table) {
    const result = read(text);
    assert.deepEqual([short(result), texts(result)], [expected, []], text);
  }
}

test("the note as people write it: one or several items on a line", () => {
  same(sold, [
    ["risol 4, kopi 2", ["sold", "risol", 4], ["sold", "kopi", 2]],
    ["risol 4 kopi 2", ["sold", "risol", 4], ["sold", "kopi", 2]],
    ["risol 4\nkopi 2", ["sold", "risol", 4], ["sold", "kopi", 2]],
    ["4 risol, 2 kopi", ["sold", "risol", 4], ["sold", "kopi", 2]],
    ["- risol: 4\n- kopi: 2", ["sold", "risol", 4], ["sold", "kopi", 2]],
    ["1. risol 4\n2. kopi 2", ["sold", "risol", 4], ["sold", "kopi", 2]],
    ["risol = 4", ["sold", "risol", 4]],
    ["risol empat", ["sold", "risol", 4]],
    ["telur 2,5 kg", ["sold", "telur", 2.5, "kg"]],
  ]);
  same(stock, [
    ["risol 20, kopi 15", ["stock", "risol", 20], ["stock", "kopi", 15]],
    ["stok risol 20", ["stock", "risol", 20]],
    ["stok awal risol 20, kopi 15", ["stock", "risol", 20], ["stock", "kopi", 15]],
  ]);
});

test("words that say what happened win over the box they are in", () => {
  same(sold, [
    ["laku risol 4, kopi 2", ["sold", "risol", 4], ["sold", "kopi", 2]],
    ["risol laku 4", ["sold", "risol", 4]],
    ["risol terjual 4 pcs", ["sold", "risol", 4]],
    ["tambah risol 10", ["added", "risol", 10]],
    ["risol tambah 10", ["added", "risol", 10]],
    ["risol masuk 10", ["added", "risol", 10]],
    ["restock: risol 10, kopi 5", ["added", "risol", 10], ["added", "kopi", 5]],
    ["barang masuk risol 10", ["added", "risol", 10]],
    ["bikin lagi risol 10", ["added", "risol", 10]],
    ["risol rusak 2", ["lost", "risol", 2]],
    ["basi 3 risol", ["lost", "risol", 3]],
    ["dimakan sendiri 2 risol", ["lost", "risol", 2]],
    ["gratis 1 kopi", ["lost", "kopi", 1]],
    ["risol sisa 16", ["left", "risol", 16]],
    ["sisa: risol 16, kopi 13", ["left", "risol", 16], ["left", "kopi", 13]],
    ["risol 4 sisa 16, kopi 2 sisa 13", ["sold", "risol", 4], ["left", "risol", 16], ["sold", "kopi", 2], ["left", "kopi", 13]],
    ["risol tinggal 3", ["left", "risol", 3]],
    ["stok risol 20", ["stock", "risol", 20]],
  ]);
  same(stock, [["tambah risol 10", ["added", "risol", 10]]]);
});

test("sold out means nothing is left", () => {
  same(sold, [
    ["risol habis", ["left", "risol", 0]],
    ["risol habis, kopi abis", ["left", "risol", 0], ["left", "kopi", 0]],
    ["habis risol", ["left", "risol", 0]],
    ["risol sold out", ["left", "risol", 0]],
    ["risol laku semua", ["left", "risol", 0]],
    ["risol 20 habis", ["sold", "risol", 20], ["left", "risol", 0]],
  ]);
  same(stock, [["kopi habis", ["stock", "kopi", 0]]]);
});

test("'belum habis' is not sold out", () => {
  for (const text of ["risol belum habis", "risol hampir habis", "risol gak habis"]) {
    const result = sold(text);
    assert.deepEqual([short(result), result.unread.length], [[], 1], text);
  }
});

test("zero is a number too", () => {
  same(sold, [["risol 0, kopi 2", ["sold", "risol", 0], ["sold", "kopi", 2]], ["risol sisa 0", ["left", "risol", 0]]]);
  same(stock, [["kopi 0", ["stock", "kopi", 0]], ["kopi 0 pcs", ["stock", "kopi", 0]]]);
});

test("a whole story on one line", () => {
  same(sold, [
    ["risol 20 laku 4 sisa 16", ["stock", "risol", 20], ["sold", "risol", 4], ["left", "risol", 16]],
    ["risol stok 20 laku 4", ["stock", "risol", 20], ["sold", "risol", 4]],
    ["risol 4 sisa 16", ["sold", "risol", 4], ["left", "risol", 16]],
    ["risol laku 4, sisa 16", ["sold", "risol", 4], ["left", "risol", 16]],
  ]);
});

test("a heading gives its meaning to the lines below it", () => {
  same(sold, [
    ["Stok awal:\nrisol 20\nkopi 15\n\nLaku:\nrisol 4\nkopi 2",
      ["stock", "risol", 20], ["stock", "kopi", 15], ["sold", "risol", 4], ["sold", "kopi", 2]],
    ["*LAKU HARI INI*\nrisol 4\n*SISA STOK*\nrisol 16", ["sold", "risol", 4], ["left", "risol", 16]],
    ["Barang masuk\nrisol 10", ["added", "risol", 10]],
    ["Stok: risol 20, kopi 15\nLaku: risol 4, kopi 2",
      ["stock", "risol", 20], ["stock", "kopi", 15], ["sold", "risol", 4], ["sold", "kopi", 2]],
  ]);
});

test("titles, dates and small talk are not items", () => {
  for (const text of ["Rabu, 23 Desember 2026", "23/12/2026", "Rekap 23 des", "Laporan penjualan tgl 23 Desember", "Rekap Warung Sari",
    "Penjualan hari ini", "makasih ya", "selamat malam"]) {
    const result = sold(text);
    assert.deepEqual([short(result), texts(result)], [[], []], text);
  }
  same(sold, [["Laku Rabu 23 Des\nrisol 4", ["sold", "risol", 4]]]);
});

test("when it can be sold or bought, the kind stays open", () => {
  for (const text of ["risol +10", "+10 risol", "beli risol 10", "belanja telur 10", "retur risol 10"]) {
    assert.deepEqual(sold(text).entries.map(({ kind, qty }) => [kind, qty]), [[null, 10]], text);
  }
  same(stock, [["risol +10", ["added", "risol", 10]], ["beli risol 10", ["added", "risol", 10]]]);
  // "masuk" and "sisa" were only said about the first one
  for (const text of ["risol sisa 16, kopi 5", "sisa risol 16, kopi 5"]) {
    assert.deepEqual(short(sold(text)), [["left", "risol", 16], [null, "kopi", 5]], text);
  }
  for (const text of ["risol masuk 10, kopi 5", "tambah risol 10, kopi 5"]) {
    assert.deepEqual(short(sold(text)), [["added", "risol", 10], [null, "kopi", 5]], text);
  }
  assert.deepEqual(short(sold("tambah: risol 10\nkopi 2")), [["added", "risol", 10], [null, "kopi", 2]]);
});

test("several sales added up on one line", () => {
  const { entries } = sold("risol 4+2+1, kopi 1 + 1");
  assert.deepEqual(entries.map(({ name, qty, parts }) => [name, qty, parts]), [["risol", 7, [4, 2, 1]], ["kopi", 2, [1, 1]]]);
  assert.deepEqual(short(sold("risol 4 + 2 kopi")), [["sold", "risol", 4], ["sold", "kopi", 2]]);
  assert.deepEqual(sold("risol 4+2 @5rb").entries.map(({ qty, price }) => [qty, price]), [[6, 5_000]]);
});

test("prices: each, for all, or not clear", () => {
  const price = (text) => sold(text).entries.map(({ qty, price: value, basis, basisIsClear }) => [qty, value, basisIsClear ? basis : null]);
  assert.deepEqual(price("risol 4 @5rb"), [[4, 5_000, "each"]]);
  assert.deepEqual(price("risol 4 x 5.000 = 20.000"), [[4, 5_000, "each"]]);
  assert.deepEqual(price("risol 4 total 20rb"), [[4, 20_000, "total"]]);
  assert.deepEqual(price("risol 4 20rb"), [[4, 20_000, null]]);
  assert.deepEqual(price("telur 3 kg 28rb"), [[3, 28_000, null]]);
  assert.deepEqual(sold("risol 4").entries.map(({ qty, price: value }) => [qty, value]), [[4, null]]);
});

test("without a quantity it asks how many, also when the parser would say one", () => {
  for (const text of ["risol 5rb", "- risol", "* risol goreng"]) {
    assert.deepEqual(sold(text).entries.map(({ qty }) => qty), [null], text);
  }
  assert.deepEqual(sold("risol 1 5rb").entries[0].qty, 1);
  assert.deepEqual(sold("sebungkus kopi").entries[0].qty, 1);
  const { unread } = sold("risol mayo");
  assert.deepEqual(unread.map(({ source, name }) => [source, name]), [["risol mayo", "risol mayo"]]);
});

test("a bare number of 1.000 or more can be a price or a quantity", () => {
  for (const read of [sold, stock]) {
    const [entry] = read("permen 1200").entries;
    assert.deepEqual([entry.name, entry.qty, entry.price, entry.either], ["permen", null, null, 1_200]);
  }
  assert.deepEqual(short(stock("permen 1200 biji")), [["stock", "permen", 1_200]]);
  assert.deepEqual(short(stock("permen 1000 500")).length + stock("permen 1000 500").unread.length, 1);
  assert.equal(stock("permen 1000 500").entries[0]?.qty ?? null, null);
  assert.deepEqual(sold("risol 4 5000").entries.map(({ qty, price }) => [qty, price]), [[4, 5_000]]);
});

test("a number that belongs to the name", () => {
  same(stock, [["surya 12: 5", ["stock", "surya 12", 5]], ["gas 3 kg: 8", ["stock", "gas 3 kg", 8]], ["aqua 600ml 24", ["stock", "aqua 600ml", 24]]]);
  // two bare numbers: both readings are offered
  const [entry] = stock("surya 12 5").unread;
  assert.deepEqual(entry.readings, [{ name: "surya 12", qty: 5 }]);
  // "tahu isi 20": twenty of them, or "isi 20"?
  const [filled] = stock("tahu isi 20").entries;
  assert.deepEqual([filled.qty, filled.readings], [null, [{ name: "tahu isi", qty: 20 }]]);
});

test("names from the stock are recognised whole", () => {
  const known = ["surya 12", "sabun lantai", "ikan mas", "kopi", "tahu isi", "7 up"];
  same((text) => sold(text, known), [
    ["surya 12 2", ["sold", "surya 12", 2]],
    ["2 surya 12", ["sold", "surya 12", 2]],
    ["Surya 12 laku 2, kopi 3", ["sold", "Surya 12", 2], ["sold", "kopi", 3]],
    ["sabun lantai 5", ["sold", "sabun lantai", 5]],
    ["ikan mas 2", ["sold", "ikan mas", 2]],
    ["tahu isi 20", ["sold", "tahu isi", 20]],
    ["7 up 3", ["sold", "7 up", 3]],
    ["kopi susu 2", ["sold", "kopi susu", 2]],
    ["es kopi 2 kopi 3", ["sold", "es kopi", 2], ["sold", "kopi", 3]],
    ["kopi habis", ["left", "kopi", 0]],
  ]);
  // Known, but nobody said how many.
  const { unread } = sold("surya 12", known);
  assert.deepEqual(unread.map(({ name }) => name), ["surya 12"]);
});

test("anything else with a number is shown, never dropped", () => {
  for (const text of ["risol 20-4", "risol 20/4", "risol4", "hutang bu tini 2 kopi", "laku 4", "ongkir 10rb", "diskon 5rb", "10:30 risol"]) {
    const result = sold(text);
    assert.equal(result.entries.length, 0, text);
    assert.deepEqual(texts(result), [text], text);
  }
  assert.deepEqual(texts(sold("risol 4, kopi 20-4")), ["kopi 20-4"]);
});

test("a total written in the note is kept to compare with", () => {
  assert.deepEqual(sold("risol 4 @5rb\ntotal 20rb").stated, [{ value: 20_000, line: 1, isOfLine: false }]);
  assert.deepEqual(sold("risol 4 @5rb, kopi 2 @3rb = 26rb").stated, [{ value: 26_000, line: 0, isOfLine: true }]);
});

test("lines copied from WhatsApp", () => {
  same(sold, [["[23/12 20.15] Sari: risol 4, kopi 2\n[23/12 20.16] Sari: tambah risol 10",
    ["sold", "risol", 4], ["sold", "kopi", 2], ["added", "risol", 10]]]);
});

test("every entry has its own key, that does not change when other lines do", () => {
  const before = sold("risol 4\nrisol 4\nkopi 2").entries.map(({ key }) => key);
  assert.equal(new Set(before).size, 3);
  const after = sold("teh 1\nrisol 4\nrisol 4\nkopi 2").entries.map(({ key }) => key);
  assert.deepEqual(after.slice(1), before);
});

test("empty, very long and strange text does not break it", () => {
  for (const text of ["", "   \n\n", null, undefined, "😀😀", "🙏 2 risol 🙏", ":", "= 5", "@", "+", "+ +", "((((", "qzma qzka 4", "0"]) {
    assert.ok(Array.isArray(sold(text).entries), String(text));
  }
  const start = performance.now();
  sold("risol 4, kopi 2\n".repeat(1_000), ["risol", "kopi", "surya 12"]);
  assert.ok(performance.now() - start < 3_000);
});
