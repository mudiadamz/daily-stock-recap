import { countDay } from "../src/count-day.js";
import { applyAction, createDay, setText } from "../src/day-state.js";

/** A day with these two notes. */
export const dayWith = (stockText, soldText, today = "2026-12-23") =>
  setText(setText(createDay(), "stock", stockText, today), "sold", soldText, today);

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
