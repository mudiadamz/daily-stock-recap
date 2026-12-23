// The text for WhatsApp and the picture come from the same data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRecap, recapFileName, recapText } from "../src/recap.js";
import { closeDay } from "../src/day-state.js";
import { dayWith, leftOf, tap, withSpent } from "./helpers.js";

const TODAY = "2026-12-23";
const text = (day, shop = "") => recapText(buildRecap(day, { shop, today: TODAY }));

test("a full day as text", () => {
  const day = dayWith("risol 20 @5rb\nkopi 15 @3rb\nteh 4 @4rb\nlemper 6", "risol 4, kopi 2\nteh habis\ntambah risol 10\nkopi rusak 1");
  assert.equal(text(day, "Warung Sari"), [
    "*Rekap Warung Sari*", "Rabu, 23 Desember 2026", "",
    "*Laku*", "risol 4 x 5.000 = 20.000", "kopi 2 x 3.000 = 6.000", "teh 4 x 4.000 = 16.000", "*Total: Rp 42.000*", "",
    "*Masuk*", "risol 10", "",
    "*Rusak atau tidak dijual*", "kopi 1", "",
    "*Sisa stok*", "risol 26", "kopi 12", "teh habis", "lemper 6",
  ].join("\n"));
});

test("without prices there is no total", () => {
  assert.equal(text(dayWith("risol 20", "risol 4")), [
    "*Rekap hari ini*", "Rabu, 23 Desember 2026", "", "*Laku*", "risol 4", "", "*Sisa stok*", "risol 16",
  ].join("\n"));
});

test("what is missing is said in the text itself", () => {
  assert.match(text(dayWith("risol 20 @5rb, kopi 15", "risol 4, kopi 2")), /kopi 2 \(belum ada harga\)\n\*Baru terhitung: Rp 20\.000\*/);
  assert.match(text(dayWith("risol 20", "risol 25")), /belum cocok|belum jelas/i);
  const noStock = text(dayWith("", "risol 4 @5rb"));
  assert.doesNotMatch(noStock, /Sisa/);
  assert.match(noStock, /Total: Rp 20\.000/);
});

test("several prices of one item, kilos, and an item without stock", () => {
  assert.match(text(dayWith("risol 20", "risol 4 @5rb\nrisol 2 @4rb")), /risol 6 = 28\.000/);
  assert.match(text(dayWith("telur 10 kg @28rb", "telur 1,5 kg")), /telur 1,5 kg x 28\.000 = 42\.000[\s\S]*telur 8,5 kg/);
  const day = tap(dayWith("risol 20", "es teh 3 @4rb"), /tidak pakai stok/i);
  assert.match(text(day), /es teh 3 x 4\.000 = 12\.000/);
  assert.doesNotMatch(text(day).split("*Sisa stok*")[1], /es teh/);
});

test("nothing sold yet: only the stock, with today's date", () => {
  assert.equal(text(dayWith("risol 20", "")), "*Rekap hari ini*\nRabu, 23 Desember 2026\n\n*Sisa stok*\nrisol 20");
});

test("a name that ends in a number is set apart from the count, and still reads back", () => {
  const recap = text(dayWith("surya 12: 10 @30rb", "surya 12 2\ntambah surya 12: 5"));
  assert.match(recap, /\nsurya 12: 2 x 30\.000 = 60\.000\n/);
  assert.match(recap, /\*Masuk\*\nsurya 12: 5\n/);
  assert.match(recap, /\*Sisa stok\*\nsurya 12: 13$/);
  assert.deepEqual(leftOf(dayWith(recap, "")), { "surya 12": 13 });
});

test("the recap of a closed day can still be made", () => {
  const day = dayWith("risol 20", "risol 4");
  assert.equal(text(closeDay(day, day.id).previous), text(day));
});

test("marks that WhatsApp would read as bold do not come from a name", () => {
  assert.doesNotMatch(text(dayWith("", ""), "*Sari*\n_x_").split("\n")[0], /\*\*|_/);
});

test("the name of the picture", () => {
  assert.equal(recapFileName(buildRecap(dayWith("a 1", ""), { shop: "Warung Bu Sari!", today: TODAY })), "rekap-warung-bu-sari-2026-12-23.png");
});

test("money out and what is left of the money, only when there is any", () => {
  const day = dayWith("risol 40 @5rb", "risol 30");
  assert.doesNotMatch(text(day), /uang/i);
  assert.equal(text(withSpent(day, "beli bahan 60rb, gas 3 kg = 22rb\n2rb")), [
    "*Rekap hari ini*", "Rabu, 23 Desember 2026", "",
    "*Laku*", "risol 30 x 5.000 = 150.000", "*Total: Rp 150.000*", "",
    "*Uang keluar*", "beli bahan = 60.000", "gas 3 kg = 22.000", "tanpa keterangan = 2.000", "*Total keluar: Rp 84.000*", "",
    "*Sisa uang hari ini: Rp 66.000*", "",
    "*Sisa stok*", "risol 10",
  ].join("\n"));
});

test("more went out than came in", () => {
  const recap = text(withSpent(dayWith("", "jual 50rb"), "bahan 60rb"));
  assert.match(recap, /\*Sisa uang hari ini: -Rp 10\.000\*/);
  assert.doesNotMatch(recap, /rugi|laba|untung/i);
});

test("what is left of the money says so when something is missing", () => {
  assert.match(text(withSpent(dayWith("risol 20 @5rb, kopi 9", "risol 4, kopi 2"), "gas 5rb")), /\*Sisa uang, baru terhitung: Rp 15\.000\*/);
  assert.match(text(withSpent(dayWith("risol 20 @5rb", "risol 4"), "gas 5rb, parkir")), /\*Sisa uang, baru terhitung: Rp 15\.000\*[\s\S]*Belum lengkap: 1/);
  const unpriced = text(withSpent(dayWith("risol 20", "risol 4"), "gas 5rb"));
  assert.match(unpriced, /\*Total keluar: Rp 5\.000\*/);
  assert.doesNotMatch(unpriced, /Sisa uang/);
});
