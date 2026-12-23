// The notes stay on the phone. A phone that cannot keep them must still show the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { closeDay, createDay } from "../src/day-state.js";
import { createSavedDay } from "../src/saved-day.js";
import { dayWith, leftOf } from "./helpers.js";

function fakeStorage(entries = {}) {
  const map = new Map(Object.entries(entries));
  return {
    map, getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key),
  };
}

test("the day is back after a reload, also a closed one", () => {
  const storage = fakeStorage();
  const day = dayWith("risol 20", "risol 4");
  assert.equal(createSavedDay(storage).save(day), true);
  assert.deepEqual(createSavedDay(storage).load(), { day, isDamaged: false });
  const next = closeDay(day, day.id);
  createSavedDay(storage).save(next);
  const { day: loaded } = createSavedDay(storage).load();
  assert.deepEqual([leftOf(loaded), loaded.previous.soldText], [{ risol: 16 }, "risol 4"]);
  assert.equal(closeDay(loaded, day.id), loaded); // a tap from before the reload
});

test("nothing saved, or nothing worth saving", () => {
  assert.deepEqual(createSavedDay(fakeStorage()).load(), { day: null, isDamaged: false });
  const storage = fakeStorage();
  createSavedDay(storage).save(dayWith("risol 20", ""));
  createSavedDay(storage).save(createDay());
  assert.equal(storage.map.size, 0);
});

test("missing, blocked or full storage: false, and no error", () => {
  const blocked = () => { throw new Error("blocked"); };
  for (const storage of [null, undefined, { getItem: blocked, setItem: blocked, removeItem: blocked }]) {
    const saved = createSavedDay(storage);
    assert.equal(saved.load().day, null);
    assert.equal(saved.save(dayWith("risol 20", "risol 4")), false);
    saved.clear();
  }
  // Full: the older note stays, it is better than none.
  const storage = fakeStorage();
  const saved = createSavedDay(storage);
  saved.save(dayWith("risol 20", ""));
  storage.setItem = blocked;
  assert.equal(saved.save(dayWith("risol 20", "risol 4")), false);
  assert.equal(saved.load().day.stockText, "risol 20");
});

test("damaged data never stops the page, and it says so", () => {
  const storage = fakeStorage();
  createSavedDay(storage).save(closeDay(dayWith("risol 20", "risol 4"), 1));
  const [[key, text]] = storage.map;
  for (const damaged of ["{", "null", "[]", "5", '"text"', "{}", '{"stockText":5}', text.slice(0, 80)]) {
    const { day, isDamaged } = createSavedDay(fakeStorage({ [key]: damaged })).load();
    assert.deepEqual([day, isDamaged], [null, damaged !== "null"], damaged);
  }
  // Whatever is broken around the two notes is left out.
  const whole = JSON.parse(text);
  for (const field of Object.keys(whole)) {
    for (const value of [null, 5, "x", [], [null], {}, { a: null }, { same: { a: 5 }, prices: { a: "b" }, factors: { a: -1 }, different: 5 }]) {
      const { day } = createSavedDay(fakeStorage({ [key]: JSON.stringify({ ...whole, [field]: value }) })).load();
      if (day) assert.doesNotThrow(() => closeDay(day, day.id), `${field}: ${JSON.stringify(value)}`);
    }
  }
});
