// "risol" and "risoles" may be one item, "surya 12" and "surya 16" never are.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findSimilar, isMaybeSame, nameKey } from "../src/similar-names.js";

test("spellings that may be one item", () => {
  for (const [a, b] of [["risol", "risoles"], ["Risol", "risoll"], ["es teh", "esteh"], ["es-teh", "es teh"], ["bakwan", "bakwn"], ["aqua", "akua"],
    ["pisang goreng", "goreng pisang"], ["nasgor", "nasi goreng"], ["kopi susu", "kopsus"], ["mie ayam", "mi ayam"], ["lemper", "lempar"],
    ["rsiol", "risol"], ["kpoi", "kopi"]]) {
    assert.ok(isMaybeSame(a, b), `${a} / ${b}`);
    assert.ok(isMaybeSame(b, a), `${b} / ${a}`);
  }
});

test("different items", () => {
  for (const [a, b] of [["surya 12", "surya 16"], ["aqua 600ml", "aqua 1500ml"], ["kopi", "kopi susu"], ["risol mayo", "risol ayam"], ["kopi", "teh"],
    ["es teh", "es jeruk"], ["tahu", "tempe"], ["donat", "bolu"], ["mie goreng", "mie rebus"], ["es", "eh"]]) {
    assert.ok(!isMaybeSame(a, b), `${a} / ${b}`);
  }
});

test("one key for one name", () => {
  assert.equal(nameKey("  Es   Teh "), "es teh");
  assert.equal(nameKey("Kopi (panas)"), nameKey("kopi (panas)"));
});

test("suggestions: the same spelling first, then names that share words", () => {
  assert.deepEqual(findSimilar("risoles", ["kopi", "risol", "risol mayo"]).slice(0, 1), ["risol"]);
  assert.deepEqual(findSimilar("kopi", ["teh", "kopi susu", "kopi hitam"]), ["kopi susu", "kopi hitam"]);
  assert.deepEqual(findSimilar("donat", ["teh", "kopi"]), []);
  assert.ok(findSimilar("kopi", ["kopi a", "kopi b", "kopi c", "kopi d", "kopi e"]).length <= 3);
  assert.deepEqual(findSimilar("surya", ["surya 12", "surya 16"]), ["surya 12", "surya 16"]);
});
