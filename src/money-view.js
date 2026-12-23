// The money on the page: the day with its expenses, and the month.
import { button, byId, element } from "./chat-receipt/dom.js";
import { formatNumber } from "./chat-receipt/format.js";
import { describeMonth, monthName, shortDate } from "./month.js";
import { rupiah } from "./rupiah.js";

const line = (name, value, className = "") => element("div", { className }, element("dt", { textContent: name }), element("dd", { textContent: value }));

/** Only shown when something went out. */
export function showDayMoney({ hasExpenses, expenses, moneyIn, moneyOut, moneyLeft, isComplete, items, otherSales }) {
  byId("money").hidden = !hasExpenses;
  if (!hasExpenses) return;
  const isUnknown = moneyIn === null;
  byId("money-lines").replaceChildren(
    line("Uang masuk", isUnknown ? "belum ada harganya" : rupiah(moneyIn), isUnknown ? "is-open" : ""),
    line("Uang keluar", rupiah(moneyOut)),
    ...expenses.map(({ name, amount }) => line(name || "tanpa keterangan", formatNumber(amount), "is-part")),
    ...(isUnknown ? [] : [line(isComplete ? "Sisa uang hari ini" : "Sisa uang, baru terhitung", rupiah(moneyLeft), "is-sum")]),
  );
  const hasSales = otherSales !== null || items.some(({ sold }) => sold > 0);
  byId("money-note").textContent = isUnknown ? "Isi harga barangnya, supaya sisa uangnya bisa dihitung."
    : !hasSales ? "Belum ada yang laku dicatat, jadi baru uang keluarnya yang kelihatan."
      : moneyLeft < 0 ? "Hari ini lebih banyak yang keluar. Belum tentu rugi, karena belanjaannya bisa dipakai beberapa hari."
        : "Ini uang yang tersisa, belum tentu untung. Belanjaannya bisa dipakai beberapa hari.";
}

/**
 * @param {object|null} month see sumMonth in month.js
 * @param {{isCurrent: boolean, others: string[], hasLostClosings: boolean, onpick: (month: string) => void}} details others: months that can be shown instead
 */
export function showMonth(month, { isCurrent, others, hasLostClosings, onpick }) {
  byId("month").hidden = month === null;
  if (month === null) return;
  const { moneyIn, moneyOut, moneyLeft, partialCount, days } = month;
  const isWhole = partialCount === 0 && !hasLostClosings;
  byId("month-title").textContent = isCurrent ? "Bulan ini" : monthName(month.month);
  byId("month-name").textContent = isCurrent ? monthName(month.month) : "";
  byId("month-lines").replaceChildren(
    line(isWhole ? "Uang masuk" : "Uang masuk, baru terhitung", rupiah(moneyIn)), line("Uang keluar", rupiah(moneyOut)),
    line(isWhole ? "Sisa uang" : "Sisa uang, baru terhitung", rupiah(moneyLeft), "is-sum"),
  );
  byId("month-note").textContent = `${describeMonth(month, hasLostClosings).join(" ")} Yang belum ditutup tidak ikut.`;
  byId("day-list").replaceChildren(...days.map((day) => element("li", {},
    element("p", { className: "day-line" }, element("b", { textContent: shortDate(day.date) }), element("b", { textContent: rupiah(day.moneyLeft) })),
    element("p", { className: "day-story", textContent: `${formatNumber(day.moneyIn)} masuk, ${formatNumber(day.moneyOut)} keluar${day.isPartial ? ", ada yang belum ada harganya" : ""}` }))));
  byId("month-choices").replaceChildren(...others.map((other) => button(monthName(other), () => onpick(other), "choice")));
}
