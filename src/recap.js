// The recap as plain data. The text for WhatsApp and the picture are both made from it,
// so they can never show different numbers.
import { formatDate, formatNumber, formatQuantity } from "./chat-receipt/format.js";
import { countDay } from "./count-day.js";

const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

/** "2026-12-23" as "Rabu, 23 Desember 2026". */
export function longDate(date) {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(year, month - 1, day);
  return `${DAYS[value.getDay()]}, ${formatDate(value)}`;
}

export const withUnit = (qty, unit) => `${formatQuantity(qty)}${unit ? ` ${unit}` : ""}`;

/** @param {{shop: string, today: string}} details today: for a day without a date yet */
export function buildRecap(day, { shop, today }) {
  const { items, questions, total, hasPrices, unpriced, hasStock, isComplete, isSettled } = countDay(day);
  const list = (field) => items.filter((item) => item[field] > 0).map((item) => ({ name: item.name, count: withUnit(item[field], item.unit) }));
  const date = day.date ?? today;
  return {
    // WhatsApp would read these marks as bold or italic.
    shop: shop.replace(/[*_~`]/g, " ").replace(/\s+/g, " ").trim(), date, dateText: longDate(date), isSettled,
    openCount: questions.length,
    sales: items.flatMap((item) => describeSales(item, hasPrices)),
    totalLabel: isComplete ? "Total" : "Baru terhitung",
    total: hasPrices ? `Rp ${formatNumber(total)}` : null,
    unpricedCount: hasPrices ? unpriced.length : 0,
    added: list("added"), lost: list("lost"),
    left: !hasStock ? [] : items.filter((item) => item.isTracked).map((item) => ({
      name: item.name, count: item.left === null ? "belum cocok" : item.left === 0 ? "habis" : withUnit(item.left, item.unit),
      isEmpty: item.left === 0, isOpen: item.left === null,
    })),
  };
}

// One line per item and unit: { name, count, detail, amount }.
function describeSales(item, hasPrices) {
  const units = [...new Set(item.sales.map(({ unit }) => unit))];
  return units.map((unit) => {
    const sales = item.sales.filter((sale) => sale.unit === unit && sale.qty > 0);
    const count = withUnit(Math.round(sales.reduce((sum, { qty }) => sum + qty, 0) * 1_000) / 1_000, unit);
    const amount = sales.reduce((sum, sale) => sum + (sale.amount ?? 0), 0);
    const isPriced = sales.every((sale) => sale.amount !== null);
    const isOnePrice = isPriced && sales.every((sale) => sale.price !== null && sale.price === sales[0].price);
    return {
      name: item.name, count, price: isOnePrice ? formatNumber(sales[0].price) : null,
      amount: hasPrices && (isPriced || amount > 0) ? formatNumber(amount) : null, isUnpriced: hasPrices && !isPriced, isEmpty: sales.length === 0,
    };
  }).filter((sale) => !sale.isEmpty);
}

/** The recap as text, with the *bold* marks of WhatsApp. */
export function recapText(recap) {
  const { sales, added, lost, left, total, totalLabel, openCount } = recap;
  const simple = ({ name, count }) => `${apart(name)} ${count}`;
  const blocks = [
    [`*Rekap ${recap.shop || "hari ini"}*`, recap.dateText],
    sales.length > 0 && ["*Laku*", ...sales.map(saleText), total && `*${totalLabel}: ${total}*`],
    added.length > 0 && ["*Masuk*", ...added.map(simple)],
    lost.length > 0 && ["*Rusak atau tidak dijual*", ...lost.map(simple)],
    left.length > 0 && ["*Sisa stok*", ...left.map((item) => (item.isOpen ? `${item.name} (${item.count})` : simple(item)))],
    openCount > 0 && [`Belum lengkap: ${openCount} catatan masih belum jelas.`],
  ];
  return blocks.filter(Boolean).map((lines) => lines.filter(Boolean).join("\n")).join("\n\n");
}

// "surya 12: 2", not "surya 12 2".
const apart = (name) => (/\d$/.test(name) ? `${name}:` : name);

function saleText({ name, count, price, amount, isUnpriced }) {
  const missing = isUnpriced ? " (belum ada harga)" : "";
  if (amount === null) return `${apart(name)} ${count}${missing}`;
  return `${apart(name)} ${count}${price === null ? "" : ` x ${price}`} = ${amount}${missing}`;
}

export function recapFileName({ shop, date }) {
  const name = shop.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return `${["rekap", name, date].filter(Boolean).join("-")}.png`;
}
