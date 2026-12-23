// "jual 150rb": the money of the sales, for people who do not write down the items.
import { test } from "node:test";
import assert from "node:assert/strict";
import { countDay } from "../src/count-day.js";
import { applyAction, canClose, closeDay, listAnswers, setText } from "../src/day-state.js";
import { buildRecap, recapText } from "../src/recap.js";
import { dayWith, leftOf, questionsOf, tap } from "./helpers.js";

const total = (day) => countDay(day).total;

test("alone it is the sales of the day", () => {
  for (const line of ["jual 150rb", "jualan 150rb", "omzet 150rb", "Penjualan: Rp 150.000", "omset hari ini 150.000", "jualan hari ini 150rb", "hasil jualan 150rb",
    "laku 150rb", "pendapatan 150rb", "total jualan hari ini Rp150.000", "Laku hari ini: 150rb", "uang masuk 150rb", "total 150rb", "jualan tadi pagi 150rb",
    "jual seratus lima puluh ribu", "dapat 150rb"]) {
    for (const day of [dayWith("", line), dayWith("risol 20 @5rb", line)]) {
      const { items, questions, moneyIn, hasPrices } = countDay(day);
      assert.deepEqual([total(day), moneyIn, hasPrices, questions, items.filter(({ sold }) => sold > 0)], [150_000, 150_000, true, [], []], line);
      assert.equal(canClose(day).isPossible, true, line);
    }
  }
  assert.match(recapText(buildRecap(dayWith("", "jual 150rb"), { shop: "", today: "2026-12-23" })), /\*Laku\*\nJualan = 150\.000\n\*Total: Rp 150\.000\*$/);
});

test("an unclear amount is asked", () => {
  const day = dayWith("", "jual 150");
  assert.deepEqual([total(day), questionsOf(day).length], [0, 1]);
  assert.equal(total(tap(day, /^150\.000$/)), 150_000);
});

test("with priced items it is their total, or extra money: asked", () => {
  for (const line of ["jual 150rb", "omzet 150rb", "jualan hari ini 150rb"]) {
    const day = dayWith("risol 20 @5rb", `risol 4\n${line}`);
    assert.deepEqual([questionsOf(day).length, leftOf(day), canClose(day).isPossible], [1, { risol: 16 }, false], line);
    const all = tap(day, /Rp 150\.000/);
    const extra = tap(day, /Rp 170\.000/);
    assert.deepEqual([total(all), questionsOf(all), total(extra), questionsOf(extra)], [150_000, [], 170_000, []], line);
    assert.equal(total(tap(day, /Abaikan/)), 20_000);
    assert.equal(questionsOf(applyAction(all, listAnswers(all)[0].undo)).length, 1);
    // The lines of the recap add up to its total.
    for (const answered of [all, extra]) {
      const text = recapText(buildRecap(answered, { shop: "", today: "2026-12-23" }));
      const sum = [...text.split("*Total")[0].matchAll(/= ([\d.]+)$/gm)].reduce((result, [, value]) => result + Number(value.replaceAll(".", "")), 0);
      assert.equal(sum, total(answered), text);
    }
  }
});

test("less than the items: it cannot be their total", () => {
  const day = dayWith("risol 20 @5rb", "risol 10\njual 20rb");
  assert.equal(questionsOf(day).length, 1);
  assert.ok(!countDay(day).questions[0].options.some(({ label }) => /semua/i.test(label)));
  assert.equal(total(tap(day, /Rp 70\.000/)), 70_000);
});

test("items without a price: the total covers them, or they are still missing", () => {
  const day = dayWith("risol 20\nkopi 9", "risol 4, kopi 2\nomzet 26rb");
  assert.equal(questionsOf(day).length, 1);
  const all = countDay(tap(day, /semua/i));
  assert.deepEqual([all.total, all.unpriced, all.isComplete], [26_000, [], true]);
  const extra = countDay(tap(day, /di luar/i));
  assert.deepEqual([extra.total, extra.unpriced.length, extra.isComplete], [26_000, 2, false]);
});

test("another sale after 'the total of everything': asked again", () => {
  const all = tap(dayWith("risol 20 @5rb", "risol 4\njual 150rb"), /Rp 150\.000/);
  assert.equal(questionsOf(setText(all, "sold", "risol 4\njual 150rb\nrisol 2", "2026-12-23")).length, 1);
});

test("written twice: added up, or the last one counts", () => {
  const day = dayWith("", "jual 100rb\njual 50rb");
  assert.equal(questionsOf(day).length, 1);
  assert.equal(total(tap(day, /150\.000/)), 150_000);
  assert.equal(total(tap(day, /^Pakai 50\.000/)), 50_000);
});

test("a total that agrees with the items stays a check, as before", () => {
  for (const line of ["omzet 20rb", "total 20rb", "total laku 20rb"]) {
    const day = dayWith("risol 20 @5rb", `risol 4\n${line}`);
    assert.deepEqual([total(day), questionsOf(day)], [20_000, []], line);
  }
  assert.match(questionsOf(dayWith("risol 20 @5rb", "risol 4\ntotal 25rb"))[0], /total 25\.000/);
});

test("a total below expenses is not taken for sales", () => {
  assert.ok(questionsOf(dayWith("", "beli gas 22rb\nbayar parkir 2rb\ntotal 24rb")).length > 0);
  const moved = tap(dayWith("", "beli gas 22rb\nbayar parkir 2rb\ntotal 24rb"), /semuanya/);
  assert.ok(questionsOf(moved).length > 0 || total(moved) === 0);
});

test("things for sale with such a word in the name are still things", () => {
  assert.deepEqual(leftOf(dayWith("risol 20", "jual risol 4")), { risol: 16 });
  assert.deepEqual(questionsOf(dayWith("risol 20", "jual risol 4\nlaku risol 2")), []);
});

test("closing such a day leaves an empty stock and no error", () => {
  const day = dayWith("", "jual 150rb");
  const next = closeDay(day, day.id);
  assert.deepEqual([next.id, next.stockText, next.soldText], [2, "", ""]);
});
