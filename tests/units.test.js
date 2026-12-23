import { test } from "node:test";
import assert from "node:assert/strict";
import { findFactor, pickBaseUnit, unitKey } from "../src/units.js";

test("one spelling per unit, and pieces have none", () => {
  assert.deepEqual(["pcs", "biji", "buah", ""].map(unitKey), ["", "", "", ""]);
  assert.deepEqual(["kilo", "bks", "karton", "btl"].map(unitKey), ["kg", "bungkus", "dus", "botol"]);
  assert.notEqual(unitKey("dus"), unitKey("kotak")); // a carton of milk holds many small boxes
});

test("what is counted: the smallest unit in the notes", () => {
  assert.equal(pickBaseUnit(["dus", "bungkus"]), "bungkus");
  assert.equal(pickBaseUnit(["", "dus"]), "");
  assert.equal(pickBaseUnit(["kg", "butir"]), "butir");
  assert.equal(pickBaseUnit(["", "gelas"]), "");
  assert.equal(pickBaseUnit(["dus"]), "dus");
  assert.equal(pickBaseUnit(["ons", "kg"]), "kg");
});

test("only what is always true is known, the rest is asked", () => {
  assert.equal(findFactor("lusin", ""), 12);
  assert.equal(findFactor("lusin", "botol"), 12);
  assert.equal(findFactor("kodi", ""), 20);
  assert.equal(findFactor("ons", "kg"), 0.1);
  assert.equal(findFactor("kg", "kg"), 1);
  assert.equal(findFactor("dus", "bungkus"), null);
  assert.equal(findFactor("lusin", "kg"), null);
  assert.equal(findFactor("gelas", ""), null);
});
