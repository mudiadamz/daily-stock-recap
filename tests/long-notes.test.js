// A long note, or everything on one line, must stay quick to read: it is read again at every key press.
import { test } from "node:test";
import assert from "node:assert/strict";
import { countDay } from "../src/count-day.js";
import { readNotes } from "../src/read-notes.js";
import { dayWith } from "./helpers.js";

// When every item reads the whole line again, a note eight times as long is 64 times the work. Counted, not timed, the way
// chat-receipt does it: the letters handed to the functions that always go through all of them. The same on every
// computer, busy or not.
function countLettersRead(run) {
  let letters = 0;
  const patched = [[String.prototype, "split"], [String.prototype, "replace"], [String.prototype, "matchAll"],
    [String.prototype, "replaceAll"], [String.prototype, "toLowerCase"], [RegExp.prototype, "test"]].map(([owner, name]) => {
    const original = owner[name];
    owner[name] = function count(...args) {
      letters += name === "test" ? String(args[0]).length : this.length;
      return original.apply(this, args);
    };
    return () => { owner[name] = original; };
  });
  try {
    run();
  } finally {
    for (const restore of patched) restore();
  }
  return letters;
}

const SHORT = 25;
const LONG = 8 * SHORT;
// 200 names that are not alike, or the page would rightly ask whether two of them are one item.
const FOODS = ["risol", "kopi", "lemper", "donat", "bakwan", "pastel", "tempe", "cireng", "martabak", "gorengan"];
const KINDS = ["", "mayo", "keju", "sosis", "ubi", "wortel", "bihun", "abon", "nangka", "durian", "matcha", "stroberi", "vanila", "kacang", "wijen",
  "jumbo", "krispi", "rendang", "sambal", "melon"];
const nameAt = (i) => `${FOODS[i % 10]} ${KINDS[Math.floor(i / 10)]}`.trim();
const repeat = (times, piece) => Array.from({ length: times }, (_, i) => piece(nameAt(i)));

test("a long one-line note is not read again for every item in it", () => {
  const pieces = [() => "risol 2", (name) => `${name} 2`, (name) => `${name} 20 @5rb`, (name) => `${name} 4+2`, (name) => `${name} laku 2`,
    (name) => `${name} habis`, (name) => `${name}: 8`, (name) => `${name} 3 kg: 8`, () => "Bandung 40100"];
  for (const box of ["stock", "sold"]) {
    for (const piece of pieces) {
      const [short, long] = [SHORT, LONG].map((times) => {
        const note = repeat(times, piece).join(", ");
        return countLettersRead(() => readNotes(note, { box })) / note.length;
      });
      assert.ok(long < 1.25 * short, `${box}, ${piece("risol")}: each letter is read ${(long / short).toFixed(1)} times as often in the long note`);
    }
  }
});

test("a long one-line note is read right", () => {
  const day = dayWith(repeat(LONG, (name) => `${name} 20 @5rb`).join(", "), repeat(LONG, (name) => `${name} 2`).join(", "));
  const { items, questions, total } = countDay(day);
  assert.deepEqual([items.length, questions.length, total], [LONG, 0, LONG * 2 * 5_000]);
  assert.ok(items.every(({ left, sold }) => left === 18 && sold === 2));
});

test("sums are put back as they were typed", () => {
  for (const line of ["kopi 4+2 @5rb sisa 4+2", "risol 4+6 @10", "risol 4+2, kopi 3"]) {
    assert.deepEqual([...new Set(readNotes(line, { box: "sold" }).entries.map(({ source }) => source))].join(", "), line);
  }
});
