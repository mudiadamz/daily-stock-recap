// Write a line the way people do, and make sure it reads back as the same thing.
import { formatNumber, formatQuantity } from "./chat-receipt/format.js";
import { readNotes } from "./read-notes.js";
import { nameKey } from "./similar-names.js";

const WORDS = { stock: "", added: "tambah ", sold: "laku ", lost: "rusak " };

/** @param {{kind: "stock"|"added"|"sold"|"lost", name: string, qty: number, unit?: string, price?: number|null}} item */
export function writeLine({ kind, name, qty, unit = "", price = null }) {
  // "permen 1200" could be a price, "permen 1200 biji" cannot.
  const count = `${formatQuantity(qty)}${unit ? ` ${unit}` : qty >= 1_000 ? " biji" : ""}${price === null ? "" : ` @${formatNumber(price)}`}`;
  const plainName = name.replace(/[^\p{L}\p{N} .'-]+/gu, " ").replace(/\s+/g, " ").trim();
  const forms = [name, `${name}:`, plainName, `${plainName}:`].map((start) => `${WORDS[kind]}${start} ${count}`);
  const isSame = (text) => {
    const { entries: [entry, ...others], unread } = readNotes(text, { box: "stock" });
    return others.length === 0 && unread.length === 0 && entry?.kind === kind && nameKey(entry.name) === nameKey(name)
      && entry.qty === qty && entry.unit === unit && entry.price === price;
  };
  return forms.find(isSame) ?? forms.at(-1);
}
