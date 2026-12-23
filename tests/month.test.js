// The month: one small record for every closed day.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { closeDay, createDay, reopenDay, setText } from "../src/day-state.js";
import { countDay } from "../src/count-day.js";
import { listMonths, monthText, sumMonth } from "../src/month.js";
import { createSavedDay } from "../src/saved-day.js";
import { dayWith, fakeStorage, leftOf, questionsOf, withSpent } from "./helpers.js";

const close = (day) => closeDay(day, day.id);
const type = (day, sold, spent, today) => withSpent(setText(day, "sold", sold, today), spent, today);
const brief = ({ dayCount, moneyIn, moneyOut, moneyLeft, partialCount }) => [dayCount, moneyIn, moneyOut, moneyLeft, partialCount];

test("a closed day leaves its date, what came in and what went out", () => {
  const next = close(withSpent(dayWith("risol 40 @5rb", "risol 30"), "bahan 60rb, gas 22rb"));
  assert.deepEqual(next.closings, [{ date: "2026-12-23", in: 150_000, out: 82_000 }]);
  const month = sumMonth(next.closings, "2026-12");
  assert.deepEqual([brief(month), month.days], [[1, 150_000, 82_000, 68_000, 0], [{ date: "2026-12-23", moneyIn: 150_000, moneyOut: 82_000, moneyLeft: 68_000, isPartial: false }]]);
});

test("a second tap adds nothing", () => {
  const day = dayWith("", "jual 150rb");
  const once = close(day);
  assert.equal(closeDay(once, day.id), once);
  assert.equal(closeDay(once, once.id), once);
});

test("two closes on one date are added up, and counted as one day", () => {
  const next = close(type(close(dayWith("", "jual 150rb")), "jual 50rb", "gas 22rb", "2026-12-23"));
  const month = sumMonth(next.closings, "2026-12");
  assert.deepEqual([brief(month), month.days.length], [[1, 200_000, 22_000, 178_000, 0], 1]);
});

test("undoing takes the record back, correcting it gives a new one", () => {
  const first = close(dayWith("", "jual 150rb"));
  const second = close(type(first, "jual 50rb", "", "2026-12-24"));
  const reopened = reopenDay(second);
  assert.deepEqual(reopened.closings, first.closings);
  const again = close(setText(reopened, "sold", "jual 70rb", "2026-12-24"));
  assert.deepEqual(again.closings.map((record) => record.in), [150_000, 70_000]);
  assert.deepEqual(reopenDay(first).closings, []);
  // What was typed for the day after waits, with its expenses.
  const waiting = close(reopenDay(type(first, "jual 50rb", "gas 22rb", "2026-12-24")));
  assert.deepEqual([waiting.soldText, waiting.spentText, waiting.date, waiting.closings.length], ["jual 50rb", "gas 22rb", "2026-12-24", 1]);
});

test("the record is of the day the notes belong to, also when closed after midnight or a morning later", () => {
  const typed = setText(dayWith("", "jual 100rb", "2026-12-31"), "sold", "jual 150rb", "2027-01-01");
  const { closings } = close(typed);
  assert.deepEqual([closings[0].date, listMonths(closings)], ["2026-12-31", ["2026-12"]]);
  // Only expenses typed in the evening: that is the day too.
  assert.equal(close(setText(withSpent(createDay(), "gas 22rb", "2026-12-31"), "sold", "jual 9rb", "2027-01-01")).closings[0].date, "2026-12-31");
});

test("a new month starts at zero, and the one before can still be seen", () => {
  let day = dayWith("", "jual 100rb", "2026-12-30");
  for (const [sold, spent, date] of [["jual 200rb", "gas 50rb", "2026-12-31"], ["jual 40rb", "", "2027-01-01"]]) day = type(close(day), sold, spent, date);
  const { closings } = close(day);
  assert.deepEqual(listMonths(closings), ["2027-01", "2026-12"]);
  assert.deepEqual(brief(sumMonth(closings, "2027-01")), [1, 40_000, 0, 40_000, 0]);
  assert.deepEqual(brief(sumMonth(closings, "2026-12")), [2, 300_000, 50_000, 250_000, 0]);
  assert.deepEqual(sumMonth(closings, "2026-12").days.map(({ date }) => date), ["2026-12-31", "2026-12-30"]);
  assert.equal(sumMonth(closings, "2026-11").dayCount, 0);
});

test("a day with sales without a price is marked, also when another close of that date was complete", () => {
  const partial = close(dayWith("risol 20 @5rb, kopi 9", "risol 4, kopi 2"));
  assert.deepEqual(partial.closings, [{ date: "2026-12-23", in: 20_000, out: 0, isPartial: true }]);
  const both = sumMonth(close(type(partial, "jual 50rb", "", "2026-12-23")).closings, "2026-12");
  assert.deepEqual([brief(both), both.days[0].isPartial], [[1, 70_000, 0, 70_000, 1], true]);
  assert.match(monthText(both, { shop: "" }), /belum ada harganya/);
});

test("the month as text", () => {
  const next = close(type(close(withSpent(dayWith("", "jual 150rb"), "bahan 160rb")), "jual 50rb", "", "2026-12-24"));
  assert.equal(monthText(sumMonth(next.closings, "2026-12"), { shop: "Warung *Sari*" }), [
    "*Rekap Warung Sari*", "Desember 2026", "",
    "Uang masuk: Rp 200.000", "Uang keluar: Rp 160.000", "*Sisa uang: Rp 40.000*", "",
    "*Per hari*", "Rabu 23: masuk 150.000, keluar 160.000, sisa -10.000", "Kamis 24: masuk 50.000, keluar 0, sisa 50.000", "",
    "Dari 2 hari yang sudah ditutup.",
  ].join("\n"));
});

test("undo keeps one day, the month keeps all of them, small", () => {
  let day = dayWith("", "jual 100rb", "2026-01-01");
  const start = new Date(2026, 0, 1);
  for (let i = 1; i < 366; i++) {
    const date = new Date(start.getFullYear(), 0, 1 + i);
    day = setText(close(day), "sold", "jual 100rb", `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`);
  }
  assert.equal(day.closings.length, 365);
  assert.equal(listMonths(day.closings).length, 12);
  assert.ok(JSON.stringify(day).length < 25_000);
});

// ---- Kept on the phone ------------------------------------------------------------

const KEY = "daily-stock-recap.day";
const load = (value) => createSavedDay(fakeStorage({ [KEY]: typeof value === "string" ? value : JSON.stringify(value) })).load();

test("the notes a phone kept with v0.1.1 load unchanged, and go on", () => {
  const text = readFileSync(new URL("./data/saved-by-v0.1.1.json", import.meta.url), "utf8").trim();
  const old = JSON.parse(text);
  const { day, isDamaged } = load(text);
  assert.equal(isDamaged, false);
  for (const [field, value] of Object.entries(old)) {
    if (field !== "previous") assert.deepEqual(day[field], value, field);
    else for (const [inner, before] of Object.entries(value)) assert.deepEqual(day.previous[inner], before, `previous.${inner}`);
  }
  assert.deepEqual([leftOf(day), countDay(day).total, questionsOf(day)], [{ risol: 8, kopi: 20, lemper: 0, "es teh": null }, 38_000, []]);
  assert.deepEqual([day.spentText, day.closings], ["", []]);
  assert.deepEqual(close(day).closings, [{ date: "2026-12-23", in: 38_000, out: 0 }]);
  // That day was closed before there was a month: undoing it takes nothing else away.
  const reopened = reopenDay({ ...day, closings: [{ date: "2026-12-01", in: 5, out: 0 }] });
  assert.equal(reopened.closings.length, 1);
});

test("the month is back after a reload, also when all notes are empty", () => {
  const storage = fakeStorage();
  const next = close(withSpent(dayWith("", "jual 150rb"), "gas 22rb"));
  createSavedDay(storage).save(next);
  assert.deepEqual(createSavedDay(storage).load().day, next);
  createSavedDay(storage).save({ ...createDay(), closings: next.closings });
  assert.deepEqual(createSavedDay(storage).load().day.closings, next.closings);
  createSavedDay(storage).clear();
  assert.equal(storage.map.size, 0);
});

test("a damaged month: what is good stays, and it is said that something is missing", () => {
  const good = { date: "2026-12-23", in: 150_000, out: 22_000 };
  const day = close(dayWith("", "jual 150rb"));
  for (const bad of [null, 5, {}, { ...good, date: "x" }, { ...good, in: "5" }, { ...good, out: -1 }, { ...good, in: null }, { ...good, date: "2026-13-45" }]) {
    const loaded = load({ ...day, closings: [good, bad] }).day;
    assert.deepEqual([loaded.closings, loaded.hasLostClosings], [[good], true], JSON.stringify(bad));
    assert.equal(close(setText(loaded, "sold", "jual 1rb", "2026-12-24")).hasLostClosings, true);
  }
  assert.equal(load({ ...day, closings: "x" }).day.hasLostClosings, true);
  assert.equal(load(day).day.hasLostClosings, false);
  // The notes are gone, the month is not.
  const { day: rest, isDamaged } = load({ ...day, stockText: 5 });
  assert.deepEqual([isDamaged, rest.stockText, rest.closings], [true, "", day.closings]);
});
