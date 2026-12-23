// Closing the day, undoing it, and never counting twice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { countDay } from "../src/count-day.js";
import { applyAction, canClose, closeDay, createDay, isFromEarlierDay, listAnswers, reopenDay, setText } from "../src/day-state.js";
import { dayWith, fill, leftOf, questionsOf, tap } from "./helpers.js";

const TODAY = "2026-12-23";
const TOMORROW = "2026-12-24";
const close = (day, id = day.id) => closeDay(day, id);

test("what is left is the opening stock of the next day", () => {
  const next = close(dayWith("risol 20 @5rb\nkopi 15 @3rb", "risol 4, kopi 2"));
  assert.deepEqual([leftOf(next), next.soldText, next.carriedFrom], [{ risol: 16, kopi: 13 }, "", TODAY]);
  const sold = setText(next, "sold", "risol 6", TOMORROW);
  assert.deepEqual([leftOf(sold), countDay(sold).total, sold.date], [{ risol: 10, kopi: 13 }, 30_000, TOMORROW]);
});

test("tapped twice, it counts once", () => {
  const day = dayWith("risol 20", "risol 4");
  const once = close(day);
  assert.equal(closeDay(once, day.id), once); // the second tap was meant for the day that is closed already
  assert.equal(closeDay(once, once.id), once); // nothing was sold yet, so there is nothing to close
  assert.equal(canClose(once).isPossible, false);
});

test("a day that is not settled cannot be closed", () => {
  const day = dayWith("risol 20", "risol 25");
  assert.equal(canClose(day).isPossible, false);
  assert.equal(close(day), day);
  assert.equal(canClose(tap(day, /5/)).isPossible, true);
});

test("closing can be undone, and nothing typed is lost", () => {
  const day = dayWith("risol 20", "risol 4");
  const next = setText(close(day), "sold", "risol 6", TOMORROW);
  const reopened = reopenDay(next);
  assert.deepEqual([reopened.stockText, reopened.soldText, reopened.date], [day.stockText, day.soldText, TODAY]);
  // A mistake is corrected, and closed again: the sales of the new day are still there.
  const again = close(setText(reopened, "sold", "risol 5", TODAY));
  assert.deepEqual([again.soldText, again.date, leftOf(again)], ["risol 6", TOMORROW, { risol: 9 }]);
  assert.deepEqual(leftOf(close(reopenDay(close(day)))), { risol: 16 });
  assert.equal(reopenDay(createDay()).previous, null);
});

test("undo is only one day back, and the notes do not grow", () => {
  let day = dayWith("risol 1000 biji", "risol 1");
  for (let i = 0; i < 40; i++) day = setText(close(day), "sold", "risol 1", TOMORROW);
  assert.deepEqual(leftOf(day), { risol: 959 });
  assert.ok(JSON.stringify(day).length < 4_000);
});

test("everything comes back the same after closing: names, units, prices, zero", () => {
  const stock = "surya 12: 5 @30rb\ngas 3 kg: 8\naqua 600ml 24 @3.500\nberas 50 kg 14rb/kg\nikan mas 4\nkopi 1 @3rb\n7 up: 3\nindomie 1.200 bungkus @3500\ntahu isi: 20";
  const day = dayWith(stock, "kopi habis\nberas 5,5 kg");
  assert.deepEqual(questionsOf(day), []);
  const next = close(day);
  assert.deepEqual(questionsOf(next), []);
  const strip = (items) => items.map(({ name, unit, left, price }) => [name, unit, left, price]);
  assert.deepEqual(strip(countDay(next).items), strip(countDay(day).items));
  assert.deepEqual(leftOf(next).beras, 44.5);
  assert.deepEqual(leftOf(next).kopi, 0);
  const later = setText(next, "sold", "surya 12 2\ntambah kopi 10\nkopi 4\ngas 3 kg 1\n7 up 1\nikan mas 1", TOMORROW);
  assert.deepEqual(questionsOf(later), []);
  assert.deepEqual([leftOf(later)["surya 12"], leftOf(later).kopi, leftOf(later)["gas 3 kg"], leftOf(later)["7 up"]], [3, 6, 7, 2]);
});

test("answers about lines go with the day, what was learned about items stays", () => {
  let day = tap(dayWith("risol 20\nindomie 60", "risoles 4\ntambah indomie 1 dus\nes teh 3 @4rb"), /“risol”|risol$/);
  day = tap(tap(day, /40/), /tidak pakai stok/i);
  assert.deepEqual([leftOf(day), questionsOf(day)], [{ risol: 16, indomie: 100, "es teh": null }, []]);
  const next = setText(close(day), "sold", "risoles 1\nindomie 1 dus\nes teh 2", TOMORROW);
  assert.deepEqual([leftOf(next), questionsOf(next)], [{ risol: 15, indomie: 60, "es teh": null }, []]);
  assert.equal(countDay(next).total, 8_000); // the price of es teh is remembered
});

test("a price filled in by hand is used, and used again tomorrow", () => {
  const day = applyAction(dayWith("risol 20", "risol 4"), { type: "price", key: "risol", unit: "", value: 5_000 });
  assert.equal(countDay(day).total, 20_000);
  assert.equal(countDay(setText(close(day), "sold", "risol 1", TOMORROW)).total, 5_000);
  const removed = applyAction(day, { type: "price", key: "risol", unit: "", value: null });
  assert.equal(countDay(removed).total, 0);
});

test("every answer can be taken back", () => {
  const days = [
    tap(dayWith("risol 20", "risoles 4"), /risol/), tap(dayWith("risol 20, risoles 10", ""), /beda/i), tap(dayWith("risol 20", "teh 4"), /tidak pakai/i),
    tap(dayWith("risol 20", "teh 4"), /abaikan/i), tap(dayWith("risol 20", "risol +4"), /masuk/i), tap(dayWith("mie 60", "mie 1 dus"), /40/),
    fill(dayWith("risol 20", "risol 5rb"), 3), tap(dayWith("risol 20, risol 10", ""), /30/), tap(dayWith("risol 9", "risol 4 20rb"), /semua/i),
  ];
  for (const day of days) {
    const [answer, ...others] = listAnswers(day);
    assert.ok(answer.label.length > 3 && others.length === 0, answer?.label);
    const back = applyAction(day, answer.undo);
    assert.deepEqual([listAnswers(back), countDay(back).questions.length > 0], [[], true], answer.label);
  }
});

test("the date is the day the sales were typed", () => {
  const day = dayWith("risol 20", "risol 4", TODAY);
  assert.equal(day.date, TODAY);
  assert.equal(setText(day, "sold", "risol 4\nkopi 1", TOMORROW).date, TODAY); // past midnight it is still the same day
  assert.equal(isFromEarlierDay(day, TODAY), false);
  assert.equal(isFromEarlierDay(day, TOMORROW), true);
  assert.equal(isFromEarlierDay(applyAction(day, { type: "same-day", today: TOMORROW }), TOMORROW), false);
  assert.equal(isFromEarlierDay(dayWith("risol 20", "", TODAY), TOMORROW), false);
  assert.equal(setText(dayWith("risol 20", "", TODAY), "sold", "risol 1", TOMORROW).date, TOMORROW);
});

test("yesterday's recap pasted as opening stock: only what was left counts", async () => {
  const { buildRecap, recapText } = await import("../src/recap.js");
  const day = dayWith("risol 20 @5rb\nkopi 15 @3rb\nteh 4", "risol 4, kopi 2\nteh habis\ntambah risol 10\nkopi rusak 1");
  const text = recapText(buildRecap(day, { shop: "Warung Sari", today: TODAY }));
  const pasted = dayWith(text, "");
  assert.deepEqual([leftOf(pasted), questionsOf(pasted)], [{ risol: 26, kopi: 12, teh: 0 }, []]);
});
