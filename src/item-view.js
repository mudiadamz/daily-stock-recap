// One item on the page: what is left, how it came to that, and what it earned.
import { button, element, setValue } from "./chat-receipt/dom.js";
import { formatNumber, formatQuantity, readPrice } from "./chat-receipt/format.js";

const withUnit = (qty, unit) => `${formatQuantity(qty)}${unit ? ` ${unit}` : ""}`;

/** @param {{onprice: (unit: string, value: number|null) => void}} handlers */
export function createItemView({ onprice }) {
  const name = element("span", { className: "name" });
  const left = element("span", { className: "left" });
  const story = element("p", { className: "story" });
  const money = element("p", { className: "money" });
  const prices = element("div", {});
  const node = element("li", { className: "item" }, element("div", { className: "item-line" }, name, left), story, money, prices);
  const fields = new Map();

  function update(item, { hasStock, unpricedUnits }) {
    name.textContent = item.name;
    showLeft(item, hasStock);
    story.textContent = describeStory(item, hasStock);
    story.hidden = story.textContent === "";
    money.textContent = describeMoney(item);
    money.hidden = money.textContent === "";
    updatePrices(item, item.isOpen ? [] : unpricedUnits); // first what is asked, then its price
  }

  function showLeft(item, hasStock) {
    const isTracked = hasStock && item.isTracked;
    node.classList.toggle("is-empty", isTracked && item.left === 0);
    node.classList.toggle("is-open", isTracked && item.left === null);
    node.classList.toggle("is-untracked", !isTracked);
    if (!isTracked) left.textContent = item.sold === null ? "" : `laku ${withUnit(item.sold, item.unit)}`;
    else if (item.left === null) left.textContent = "belum jelas";
    else if (item.left === 0) left.textContent = "habis";
    else left.replaceChildren(formatQuantity(item.left), ...(item.unit ? [element("small", { textContent: ` ${item.unit}` })] : []));
  }

  // Prices that are missing, and those that were filled in here before.
  function updatePrices(item, unpricedUnits) {
    const typed = item.typedUnits.filter((unit) => item.sales.some((sale) => sale.unit === unit));
    const units = [...new Set([...unpricedUnits, ...typed, ...[...fields.keys()].filter((unit) => fields.get(unit).isBusy())])];
    for (const [unit, field] of fields) {
      if (units.includes(unit)) continue;
      field.node.remove();
      fields.delete(unit);
    }
    for (const unit of units) {
      if (!fields.has(unit)) {
        fields.set(unit, createPriceField(item, unit, (value) => onprice(unit, value)));
        prices.append(fields.get(unit).node);
      }
      fields.get(unit).update(item.prices.get(unit) ?? null);
    }
  }

  return { node, update };
}

function describeStory(item, hasStock) {
  const sold = item.sold > 0 && `${formatQuantity(item.sold)} laku${describeParts(item)}`;
  const also = item.also.length > 0 && `termasuk “${item.also.join("”, “")}”`;
  if (!hasStock || !item.isTracked) return [hasStock && "Tidak pakai stok", describeParts(item).trim(), also].filter(Boolean).join(", ");
  if (item.opening === null) return also || "";
  const parts = [`${formatQuantity(item.opening)} awal`, item.added > 0 && `${formatQuantity(item.added)} masuk`, sold,
    item.lost > 0 && `${formatQuantity(item.lost)} rusak atau tidak dijual`, also];
  const told = parts.filter(Boolean);
  return told.length > 1 ? told.join(", ") : ""; // "26 awal" says nothing new next to 26
}

// "7 laku (4 + 2 + 1)", or how it is known when only what is left was written.
function describeParts({ isDerived, sales, unit }) {
  if (isDerived) return " (dihitung dari sisanya)";
  const counts = sales.flatMap((sale) => (sale.parts ?? [sale.qty]).map((qty) => (sale.unit === unit ? formatQuantity(qty) : withUnit(qty, sale.unit || "biji"))));
  return counts.length > 1 || sales.some((sale) => sale.unit !== unit) ? ` (${counts.join(" + ")})` : "";
}

function describeMoney({ sales, amount }) {
  const priced = sales.filter((sale) => sale.amount !== null);
  if (priced.length === 0) return "";
  const terms = new Map(); // 4 x 5.000 + 2 x 4.000
  for (const { price, qty, unit, amount: value } of priced) {
    if (price === null) terms.set(`total ${terms.size}`, { text: formatNumber(value) });
    else terms.set(`${price}|${unit}`, { price, unit, qty: (terms.get(`${price}|${unit}`)?.qty ?? 0) + qty });
  }
  const text = [...terms.values()].map(({ text: total, price, unit, qty }) =>
    total ?? `${withUnit(Math.round(qty * 1_000) / 1_000, unit)} x ${formatNumber(price)}`).join(" + ");
  return text === formatNumber(amount) ? `Rp ${text}` : `${text} = Rp ${formatNumber(amount)}`;
}

function createPriceField(item, unit, onprice) {
  const id = `price-${item.key}-${unit}`;
  const input = element("input", { id, type: "text", inputMode: "numeric", maxLength: 16, autocomplete: "off", enterKeyHint: "done", placeholder: "boleh kosong" });
  const choices = element("div", { className: "choices", hidden: true });
  const node = element("div", { className: "price-line" },
    element("label", { htmlFor: id, textContent: `Harga 1 ${unit ? `${unit} ` : ""}${item.name}` }), input, choices);
  const pick = (value) => {
    input.value = formatNumber(value);
    choices.hidden = true;
    onprice(value);
  };
  input.addEventListener("input", () => {
    const { value, options } = readPrice(input.value);
    choices.hidden = value !== null || options.length === 0;
    choices.replaceChildren(...options.map((option) => button(formatNumber(option), () => pick(option), "choice")));
    onprice(value);
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") input.blur();
  });
  return {
    node,
    isBusy: () => document.activeElement === input,
    update(value) {
      if (value !== null) setValue(input, formatNumber(value));
    },
  };
}
