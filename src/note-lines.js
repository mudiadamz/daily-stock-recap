// The lines of a note, and taking one piece out of a line.
import { cleanLine } from "./chat-receipt/order-tokens.js";
import { parseOrder } from "./chat-receipt/parse-order.js";

const LINE_END = /\r\n|[\n\r\u2028\u2029]/;
const LIST_NUMBER = /^(\d{1,3})\s*[.)](?:\s*(?=\p{L})|\s+(?=\d))/u;
const LOOKS_COPIED = /^\[?\d{1,4}[/.:-]\d/; // "[23/12 20.15] Sari: "

/** The lines as they were typed. */
export const splitLines = (text) => text.split(LINE_END);

/** Lines without the sender and the list number in front; empty ones stay, they end a block. */
export function readLines(text) {
  let expected = 1;
  return splitLines(text).map((raw, line) => {
    let clean = cleanLine(raw).replace(/\(belum ada harga\)/gi, "").trim();
    const [sender] = LOOKS_COPIED.test(clean) ? parseOrder(clean).senders : [];
    if (sender) clean = clean.slice(clean.indexOf(`${sender}:`) + sender.length + 1).trim();
    const numbered = LIST_NUMBER.exec(clean);
    if (numbered && (Number(numbered[1]) === 1 || Number(numbered[1]) === expected)) {
      expected = Number(numbered[1]) + 1;
      clean = clean.slice(numbered[0].length);
    }
    return { text: clean, line };
  });
}

const MARK = "(?:[,;|+&]|(?:dan|sama)(?!\\p{L}))";
const MARK_AFTER = new RegExp(`^\\s*${MARK}\\s*`, "iu");
const MARK_BEFORE = new RegExp(`(?:\\s*[,;|+&]|\\s(?:dan|sama))?\\s*$`, "iu");

/** "risol 4, gas 22rb, kopi 2" without the gas: "risol 4, kopi 2". Null when the piece is not in it as it is written here. */
export function cutPiece(line, piece) {
  const index = line.indexOf(piece);
  if (index < 0) return null;
  const before = line.slice(0, index);
  const after = line.slice(index + piece.length);
  return MARK_AFTER.test(after) ? before + after.replace(MARK_AFTER, "") : before.replace(MARK_BEFORE, "") + after;
}
