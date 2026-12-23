import { countDay } from "../src/count-day.js";
import { applyAction, createDay, setText } from "../src/day-state.js";

/** A day with these two notes. */
export const dayWith = (stockText, soldText, today = "2026-12-23") =>
  setText(setText(createDay(), "stock", stockText, today), "sold", soldText, today);

/** The same day with a third note: the money that went out. */
export const withSpent = (day, spentText, today = "2026-12-23") => setText(day, "spent", spentText, today);

/** What went out: [["gas", 22000]]. */
export const outOf = (day) => countDay(day).expenses.map(({ name, amount }) => [name, amount]);

/** What is left of everything: { risol: 16 }. */
export const leftOf = (day) => Object.fromEntries(countDay(day).items.map(({ name, left }) => [name, left]));
export const soldOf = (day) => Object.fromEntries(countDay(day).items.map(({ name, sold }) => [name, sold]));
export const questionsOf = (day) => countDay(day).questions.map(({ text }) => text);

/** Tap the first answer that matches, in any open question. */
export function tap(day, label) {
  const options = countDay(day).questions.flatMap((question) => question.options);
  const option = options.find((other) => label.test(other.label));
  if (!option) throw new Error(`No answer ${label} in: ${options.map((other) => other.label).join(" | ")}`);
  return applyAction(day, option.action);
}

/** Type a number in the field of the first question that has one. */
export function fill(day, value) {
  const question = countDay(day).questions.find(({ field }) => field);
  return applyAction(day, question.field.toAction(value));
}

export function fakeStorage(entries = {}) {
  const map = new Map(Object.entries(entries));
  return {
    map, getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key),
  };
}
