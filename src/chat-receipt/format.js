// Numbers and dates the way people in Indonesia write them, and reading what is typed in a field.
import { askPrice } from "./order-item.js";
import { normalize, readValue, tokenize } from "./order-tokens.js";

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober",
  "November", "Desember"];

export function formatNumber(value) {
  const digits = String(Math.abs(value)).replace(/\B(?=(?:\d{3})+$)/g, ".");
  return value < 0 ? `-${digits}` : digits;
}

export function formatQuantity(value) {
  return String(value).replace(".", ",");
}

export function formatDate(date) {
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/** A price typed in a field: { value, options }. `options` are the possible prices when it is unclear. */
export function readPrice(text) {
  const unread = { value: null, options: [] };
  const tokens = tokenize(normalize(text.trim()));
  if (tokens.length !== 1) return unread;
  const [token] = tokens;
  if (token.type === "price") {
    const checks = token.checks.filter((check) => check !== "unclear_k");
    return checks.length === 0 ? { value: token.value, options: [] } : { value: null, options: askPrice(token).options };
  }
  if (token.type !== "number" || token.unit) return unread;
  // The seller types the price, so 500 is 500. But "5" is more likely short for 5.000.
  if (Number.isInteger(token.value) && (token.value === 0 || token.value >= 100)) return { value: token.value, options: [] };
  return { value: null, options: askPrice({ ...token, checks: ["bare"] }).options };
}

/** A quantity typed in a field, or null. */
export function readQuantity(text) {
  const { value } = readValue(normalize(text.trim()));
  return value > 0 ? value : null;
}
