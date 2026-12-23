// The month, from one small record for every closed day: { date, in, out, isPartial? }.
// Only days that were closed are in it, and every text says so.
import { formatNumber } from "./chat-receipt/format.js";
import { countDay } from "./count-day.js";
import { rupiah } from "./rupiah.js";
import { cleanShop, longDate } from "./recap.js";

const DATE_ONLY_MONTH = 7; // "2026-12"

/** What is kept of a day when it is closed. The date is the one the notes belong to. */
export function recordDay(day, today) {
  const { moneyIn, moneyOut, isIncomeComplete } = countDay(day);
  return { date: day.date ?? today, in: moneyIn ?? 0, out: moneyOut, ...(!isIncomeComplete && { isPartial: true }) };
}

/** Every month with a closed day, the newest first: ["2027-01", "2026-12"]. */
export const listMonths = (closings) => [...new Set(closings.map(({ date }) => date.slice(0, DATE_ONLY_MONTH)))].sort().reverse();

/** "2026-12" as "Desember 2026". */
export const monthName = (month) => longDate(`${month}-01`).replace(/^\S+ \d+ /, "");

/** @param {string} month "2026-12" */
export function sumMonth(closings, month) {
  const byDate = new Map(); // a day can be closed twice
  for (const { date, in: moneyIn, out: moneyOut, isPartial = false } of closings) {
    if (!date.startsWith(month)) continue;
    const day = byDate.get(date) ?? { date, moneyIn: 0, moneyOut: 0, moneyLeft: 0, isPartial: false };
    byDate.set(date, {
      date, moneyIn: day.moneyIn + moneyIn, moneyOut: day.moneyOut + moneyOut, moneyLeft: day.moneyLeft + moneyIn - moneyOut, isPartial: day.isPartial || isPartial,
    });
  }
  const days = [...byDate.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
  const total = (field) => days.reduce((sum, day) => sum + day[field], 0);
  return {
    month, days, dayCount: days.length, partialCount: days.filter(({ isPartial }) => isPartial).length,
    moneyIn: total("moneyIn"), moneyOut: total("moneyOut"), moneyLeft: total("moneyLeft"),
  };
}

/** What a reader has to know about these numbers, as sentences. */
export function describeMonth({ dayCount, partialCount }, hasLostClosings = false) {
  return [
    `Dari ${dayCount} hari yang sudah ditutup.`,
    partialCount > 0 && `${partialCount} hari ada yang belum ada harganya, jadi uang masuknya belum lengkap.`,
    hasLostClosings && "Ada catatan hari yang rusak dan tidak ikut dihitung.",
  ].filter(Boolean);
}

/** "Rabu 23". */
export const shortDate = (date) => longDate(date).replace(/^(\S+), (\d+) .*$/, "$1 $2");

/** The month as text, with the *bold* marks of WhatsApp. */
export function monthText(month, { shop, hasLostClosings = false }) {
  const isWhole = month.partialCount === 0 && !hasLostClosings;
  const label = (text) => (isWhole ? text : `${text}, baru terhitung`);
  const days = [...month.days].reverse().map(({ date, moneyIn, moneyOut, moneyLeft, isPartial }) =>
    `${shortDate(date)}: masuk ${formatNumber(moneyIn)}, keluar ${formatNumber(moneyOut)}, sisa ${formatNumber(moneyLeft)}${isPartial ? " (belum lengkap)" : ""}`);
  return [
    [`*Rekap ${cleanShop(shop) || "bulanan"}*`, monthName(month.month)],
    [`${label("Uang masuk")}: ${rupiah(month.moneyIn)}`, `Uang keluar: ${rupiah(month.moneyOut)}`, `*${label("Sisa uang")}: ${rupiah(month.moneyLeft)}*`],
    ["*Per hari*", ...days],
    describeMonth(month, hasLostClosings),
  ].map((lines) => lines.join("\n")).join("\n\n");
}
