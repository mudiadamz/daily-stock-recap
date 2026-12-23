import { formatNumber } from "./chat-receipt/format.js";

/** "Rp 66.000", and "-Rp 10.000" when more went out than came in. */
export const rupiah = (value) => `${value < 0 ? "-" : ""}Rp ${formatNumber(Math.abs(value))}`;
