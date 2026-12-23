// Connects the page to the day. All reading and counting happens in the other modules.
import { button, byId, element, openStorage, setValue } from "./chat-receipt/dom.js";
import { formatNumber } from "./chat-receipt/format.js";
import { countDay } from "./count-day.js";
import { rupiah } from "./rupiah.js";
import { applyAction, canClose, closeDay, createDay, isFromEarlierDay, listAnswers, reopenDay, setText } from "./day-state.js";
import { createItemView } from "./item-view.js";
import { showDayMoney, showMonth } from "./money-view.js";
import { listMonths, monthText, sumMonth } from "./month.js";
import { createQuestionView, questionSignature } from "./question-view.js";
import { recapFile } from "./recap-image.js";
import { buildRecap, longDate, recapFileName, recapText } from "./recap.js";
import { createSavedDay } from "./saved-day.js";

const EXAMPLE = { stock: "risol 20 @5rb\nkopi 15 @3rb\nlemper 12 @4rb", sold: "risol 4, kopi 2\nlemper habis\ntambah risol 10" };
const SHOP_KEY = "daily-stock-recap.shop";
const QUESTIONS_AT_ONCE = 3;
const FIELDS = { stock: "stockText", sold: "soldText", spent: "spentText" };

const storage = openStorage();
const savedDay = createSavedDay(storage);
const boxes = { stock: byId("stock"), sold: byId("sold"), spent: byId("spent") };
const shop = byId("shop");
const itemViews = new Map();
let questionViews = new Map();

let day = createDay();
let isExample = false; // the example is never kept
let isSaved = true;
let isDamaged = false;
let cleared = null; // what "Kosongkan" took away, to bring it back
let areButtonsReached = false;
let savedUrl = null;
let isSpentOpen = false; // asked for, also while nothing is typed in it
let pickedMonth = null; // null: the latest one

function today() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Everything that changes the day comes through here. */
function change(next) {
  if (next === day) return;
  day = next;
  if (!isExample) isSaved = savedDay.save(day);
  render();
}

// ---- Showing the day -----------------------------------------------------------

function render() {
  const counted = countDay(day);
  const hasNotes = day.stockText.trim() !== "" || isDayStarted();
  const hasMonth = renderMonth();
  const hasSheets = hasNotes || hasMonth; // the month stays in sight when the notes are empty
  for (const [box, field] of Object.entries(FIELDS)) {
    if (boxes[box].value !== day[field]) boxes[box].value = day[field];
    boxes[box].rows = Math.min(10, Math.max(3, day[field].split("\n").length));
  }
  byId("try-example").hidden = hasSheets || Boolean(day.previous);
  byId("count").hidden = !hasNotes;
  byId("recap").hidden = !hasSheets;
  byId("spent-box").hidden = !isSpentOpen && day.spentText.trim() === "";
  byId("open-spent").hidden = !byId("spent-box").hidden;
  document.body.classList.toggle("has-notes", hasSheets);
  document.body.classList.toggle("is-example", isExample);
  if (!hasSheets && !day.previous) document.body.classList.remove("is-started");
  byId("stock-hint").hidden = day.stockText.trim() !== "";
  byId("recap-body").hidden = !isDayStarted();
  renderBanner();
  renderStorageNote(hasNotes, hasSheets);
  renderStockSummary(counted);
  renderQuestions(counted.questions);
  renderItems(counted);
  showDayMoney(counted);
  renderAnswers();
  renderRecap(counted);
  renderBar(counted);
}

const hasSales = () => day.soldText.trim() !== "";
const isDayStarted = () => hasSales() || day.spentText.trim() !== "";

// Whoever has seen what the page is for gets the room for the numbers. Never while typing: the box would jump.
const makeRoom = () => document.body.classList.add("is-started");

function renderBanner() {
  const [text, choices] = describeBanner();
  byId("banner").hidden = !text;
  byId("banner-text").textContent = text ?? "";
  byId("banner-choices").replaceChildren(...(choices ?? []).map(([label, onclick]) => button(label, onclick, "choice")));
}

function describeBanner() {
  if (cleared) return [cleared.day.closings.length > 0 ? "Semua catatan dikosongkan, juga yang per bulan." : "Semua catatan dikosongkan.", [["Batalkan", undoClear]]];
  if (isFromEarlierDay(day, today())) {
    return [`Catatan ini dari ${longDate(day.date)}. Tutup dulu, supaya sisanya jadi stok awal hari ini?`,
      [["Ya, tutup", close], ["Masih hari yang sama", () => change(applyAction(day, { type: "same-day", today: today() }))]]];
  }
  if (day.later) return [`${nameDate(day.date)} dibuka lagi. Betulkan catatannya, lalu ketuk Tutup hari.`, []];
  if (day.previous) {
    const redone = day.isStockRedone ? " Stok awalnya dihitung ulang, jadi cek lagi kalau tadi kamu ubah sendiri." : "";
    const stock = day.stockText.trim() ? " Sisanya sudah jadi stok awal." : "";
    const choices = [["Kirim rekapnya", () => share(day.previous)], ["Batalkan", reopen]];
    if (!isDayStarted()) return [`${nameDate(day.previous.date)} sudah ditutup.${stock}${redone}${isExample ? " Ini masih contoh." : ""}`, choices];
    if (redone) return [redone.trim(), []];
  }
  if (isExample) return ["Ini contoh, tidak disimpan.", [["Mulai catatanku", startOwn]]];
  return [];
}

const nameDate = (date) => (date ? longDate(date) : "Hari sebelumnya");

function renderStorageNote(hasNotes, hasSheets) {
  const note = byId("storage-note");
  if (isDamaged && !hasNotes) note.textContent = "Catatan yang tersimpan rusak dan tidak bisa dibuka. Isi stok awalnya lagi, ya.";
  else if (!isSaved && hasSheets && !isExample) {
    note.textContent = hasNotes && (hasSales() || day.previous)
      ? "Di sini catatannya tidak bisa disimpan. Salin rekapnya sebelum halaman ini ditutup, lalu tempel di Stok awal besok."
      : "Di sini catatannya tidak bisa disimpan, jadi hilang kalau halaman ini ditutup.";
  } else note.textContent = "";
  note.hidden = note.textContent === "";
}

function renderStockSummary({ items }) {
  const count = items.filter((item) => item.isInStock).length;
  const from = day.carriedFrom && day.carriedText ? ", sisa sebelumnya" : "";
  byId("stock-summary").textContent = count > 0 ? `(${count} barang${from})` : "";
}

function renderQuestions(questions) {
  const shown = questions.slice(0, QUESTIONS_AT_ONCE);
  const list = byId("question-list");
  const hadFocus = list.contains(document.activeElement);
  const views = new Map(shown.map((question) => {
    const signature = questionSignature(question);
    return [signature, questionViews.get(signature) ?? createQuestionView(question, answer)];
  }));
  for (const [signature, node] of questionViews) if (!views.has(signature)) node.remove();
  [...views.values()].forEach((node, i) => {
    if (list.children[i] !== node) list.insertBefore(node, list.children[i] ?? null);
  });
  questionViews = views;
  byId("questions").hidden = questions.length === 0;
  const more = questions.length - shown.length;
  byId("questions-note").textContent = more > 0 ? `Supaya hitungannya tidak salah. Setelah ini masih ada ${more} lagi.` : "Supaya hitungannya tidak salah.";
  if (hadFocus && !list.contains(document.activeElement)) {
    (questions.length > 0 ? byId("questions-title") : byId("count-title")).focus({ preventScroll: true });
  }
}

function answer(action) {
  if (action.type === "edit") goToLine(action);
  else change(applyAction(day, action));
}

// Select the line in the note, ready to be typed over.
function goToLine({ box, line }) {
  const area = boxes[box];
  const lines = area.value.split("\n");
  const start = lines.slice(0, line).reduce((sum, text) => sum + text.length + 1, 0);
  if (box === "stock") byId("stock-box").open = true;
  area.focus();
  area.setSelectionRange(start, start + (lines[line]?.length ?? 0));
  area.scrollIntoView({ block: "center" });
}

function renderItems(counted) {
  const { items, unpriced, hasStock, hasPrices, otherSales } = counted;
  const list = byId("items");
  const keys = new Set(items.map(({ key }) => key));
  for (const [key, view] of itemViews) {
    if (keys.has(key)) continue;
    view.node.remove();
    itemViews.delete(key);
  }
  items.forEach((item, i) => {
    const { key } = item;
    if (!itemViews.has(key)) {
      itemViews.set(key, createItemView({ onprice: (unit, value) => change(applyAction(day, { type: "price", key, unit, value })) }));
    }
    const view = itemViews.get(key);
    view.update(item, { hasStock, hasPrices, unpricedUnits: unpriced.filter((other) => other.key === key).map(({ unit }) => unit) });
    if (list.children[i] !== view.node) list.insertBefore(view.node, list.children[i] ?? null);
  });
  showOtherSales(list, otherSales);
  byId("count-title").textContent = hasStock ? "Sisa stok" : "Yang laku";
  byId("count-title").hidden = list.hidden = items.length === 0 && otherSales === null;
  byId("no-stock").hidden = hasStock || items.length === 0;
}

// "jual 150rb", as the last line below the goods.
function showOtherSales(list, otherSales) {
  byId("other-sales")?.remove();
  if (otherSales === null) return;
  const { name, amount } = otherSales;
  list.append(element("li", { id: "other-sales", className: "item is-money" },
    element("div", { className: "item-line" }, element("span", { className: "name", textContent: name }), element("span", { className: "left", textContent: rupiah(amount) }))));
}

function renderAnswers() {
  const answers = listAnswers(day);
  byId("answers").hidden = answers.length === 0;
  byId("answer-count").textContent = answers.length;
  byId("answer-list").replaceChildren(...answers.map(({ label, undo }) => {
    const remove = button("Batalkan", () => change(applyAction(day, undo)), "remove");
    remove.setAttribute("aria-label", `Batalkan: ${label}`);
    return element("li", {}, element("span", { textContent: label }), remove);
  }));
}

const recapOf = (which) => buildRecap(which, { shop: shop.value, today: today() });

function renderRecap(counted) {
  const text = recapText(recapOf(day));
  // The same marks WhatsApp turns into bold.
  byId("bubble").replaceChildren(...text.split(/(\*[^*\n]+\*)/).filter(Boolean)
    .map((part) => (/^\*[^*]+\*$/.test(part) ? element("b", { textContent: part.slice(1, -1) }) : part)));
  byId("problem").textContent = describeProblem(counted);
  for (const id of ["send", "copy", "picture"]) byId(id).disabled = isNothing(counted);
  const { isPossible, reason } = canClose(day, counted);
  byId("close-day").disabled = !isPossible;
  byId("close-note").textContent = isPossible ? describeClosing(counted)
    : reason === "questions" ? "Jawab dulu yang ditanya di atas, supaya stok awal besok tidak salah." : "Tulis dulu yang laku hari ini.";
  say("");
}

const isNothing = ({ items, otherSales, hasExpenses }) => items.length === 0 && otherSales === null && !hasExpenses;

function describeClosing({ items, hasExpenses }) {
  const emptied = hasExpenses ? "catatan laku dan uang keluar mulai kosong lagi" : "catatan laku mulai kosong lagi";
  return `${items.length > 0 ? `Sisa stok jadi stok awal berikutnya, dan ${emptied}` : `Uangnya masuk ke hitungan bulan, dan ${emptied}`}. Bisa dibatalkan.`;
}

/** @returns {boolean} whether there is a month to look at */
function renderMonth() {
  const months = isExample ? [] : listMonths(day.closings).filter((month) => hasMoney(sumMonth(day.closings, month)));
  const current = today().slice(0, 7);
  const shown = months.includes(pickedMonth) ? pickedMonth : months[0];
  byId("clear-all").textContent = day.closings.length > 0 && !isExample ? "Kosongkan semua catatan, juga yang per bulan" : "Kosongkan semua catatan";
  showMonth(shown ? sumMonth(day.closings, shown) : null, {
    isCurrent: shown === current, others: months.filter((month) => month !== shown), hasLostClosings: day.hasLostClosings,
    onpick(month) {
      pickedMonth = month;
      byId("month-message").textContent = "";
      renderMonth();
      byId("month").scrollIntoView();
    },
  });
  return shown !== undefined;
}

// Whoever never writes a price has nothing to see here.
const hasMoney = ({ moneyIn, moneyOut }) => moneyIn > 0 || moneyOut > 0;

function describeProblem(counted) {
  const { questions, hasPrices, unpriced } = counted;
  if (isNothing(counted) && questions.length === 0) return "Belum ada barangnya.";
  if (questions.length > 0) return `Belum lengkap: ${questions.length} hal masih ditanya di atas.`;
  if (hasPrices && unpriced.length > 0) return `Totalnya belum lengkap: ${unpriced[0].name}${unpriced.length > 1 ? ` dan ${unpriced.length - 1} lainnya` : ""} belum ada harganya.`;
  return "";
}

function renderBar({ questions, total, hasPrices, items, hasExpenses, moneyLeft, moneyOut } = countDay(day)) {
  const isAsking = questions.length > 0;
  const sold = items.filter((item) => item.sold > 0).length;
  byId("total-bar").hidden = areButtonsReached || (!isAsking && !isDayStarted());
  byId("total-bar").classList.toggle("has-questions", isAsking);
  if (hasExpenses && !isAsking) {
    byId("bar-label").textContent = moneyLeft === null ? "Uang keluar" : "Sisa uang hari ini";
    byId("bar-total").textContent = rupiah(moneyLeft ?? moneyOut);
    byId("bar-link").textContent = "Lihat rekap";
    byId("bar-link").href = "#recap";
    return;
  }
  byId("bar-label").textContent = isAsking ? "Belum lengkap" : hasPrices ? "Laku hari ini" : "Laku";
  byId("bar-total").textContent = isAsking ? `${questions.length} ditanya` : hasPrices ? `Rp ${formatNumber(total)}` : `${sold} barang`;
  byId("bar-link").textContent = isAsking ? "Jawab" : "Lihat rekap";
  byId("bar-link").href = isAsking ? "#questions" : "#recap";
}

// ---- Closing, undoing, starting again --------------------------------------------

function close() {
  const { id } = day;
  // Another tab may have closed this day already.
  const { day: latest } = isExample ? { day: null } : savedDay.load();
  if (latest && latest.id !== id) {
    adopt(latest);
    return;
  }
  const next = closeDay(day, id, today());
  if (next === day) { // still something to answer
    byId(countDay(day).questions.length > 0 ? "questions" : "count").scrollIntoView();
    return;
  }
  pickedMonth = null;
  isSpentOpen = false;
  change(next);
  makeRoom();
  byId("stock-box").open = next.stockText.trim() === "";
  window.scrollTo(0, 0);
  boxes.sold.focus({ preventScroll: true });
}

function reopen() {
  change(reopenDay(day));
  byId("stock-box").open = true;
}

function adopt(next) {
  day = next;
  isExample = false;
  render();
}

function clearAll() {
  cleared = { day, isExample, shop: shop.value };
  day = createDay();
  isExample = false;
  isSaved = true;
  isSpentOpen = false;
  shop.value = "";
  savedDay.clear();
  saveShop();
  byId("stock-box").open = true;
  render();
  window.scrollTo(0, 0);
}

function undoClear() {
  const before = cleared;
  cleared = null;
  isExample = before.isExample;
  shop.value = before.shop;
  saveShop();
  change(before.day);
}

function startOwn() {
  isExample = false;
  day = savedDay.load().day ?? createDay(); // the example was never kept, so whatever is there is their own
  shop.value = "";
  saveShop();
  byId("stock-box").open = true;
  render();
  window.scrollTo(0, 0);
  boxes.stock.focus();
}

function saveShop() {
  try {
    if (shop.value) storage?.setItem(SHOP_KEY, shop.value);
    else storage?.removeItem(SHOP_KEY);
  } catch { /* full or blocked: the name lasts until the page closes */ }
}

function loadShop() {
  try {
    return storage?.getItem(SHOP_KEY) ?? "";
  } catch {
    return "";
  }
}

// ---- Sending ------------------------------------------------------------------------

function say(text) {
  byId("message").textContent = text;
  if (!text) byId("saved").hidden = true;
}

const share = (which) => shareText(recapText(recapOf(which)), (result) => {
  say(result);
  if (which !== day) byId("banner-text").textContent = result; // the button was in the banner, far from the message
});

function shareMonth() {
  const month = sumMonth(day.closings, [pickedMonth, ...listMonths(day.closings)].find((other) => other && hasMoney(sumMonth(day.closings, other))));
  return shareText(monthText(month, { shop: shop.value, hasLostClosings: day.hasLostClosings }), (result) => { byId("month-message").textContent = result; });
}

async function shareText(text, onresult) {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }
  await copy(text, onresult);
}

async function copy(text, onresult) {
  const done = "Teks disalin. Tinggal tempel di WhatsApp.";
  let isCopied = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    isCopied = copyOldWay(text);
  }
  onresult(isCopied ? done : "Teksnya belum bisa disalin di sini. Tekan lama teks rekapnya, lalu salin.");
}

function copyOldWay(text) {
  const area = element("textarea", { value: text, className: "offscreen", readOnly: true });
  document.body.append(area);
  area.select();
  const isCopied = document.execCommand("copy");
  area.remove();
  return isCopied;
}

async function sendPicture() {
  say("");
  const recap = recapOf(day);
  const file = await recapFile(recap, recapFileName(recap));
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }
  if (savedUrl) URL.revokeObjectURL(savedUrl);
  savedUrl = URL.createObjectURL(file);
  element("a", { href: savedUrl, download: file.name }).click();
  say("Gambar disimpan. Kalau tidak ketemu, tekan lama gambar di bawah ini.");
  byId("saved").src = savedUrl;
  byId("saved").hidden = false;
}

// ---- Start --------------------------------------------------------------------------

for (const [box, area] of Object.entries(boxes)) {
  area.addEventListener("input", () => {
    cleared = null;
    isDamaged = false;
    if (isLeftBehind()) return;
    // Whoever writes a stock without any line of the example has started their own notes.
    if (isExample && box === "stock" && area.value.trim() && !EXAMPLE.stock.split("\n").some((line) => area.value.includes(line.split(" ")[0]))) isExample = false;
    change(setText(day, box, area.value, today()));
  });
}
byId("try-example").addEventListener("click", () => {
  isExample = true;
  cleared = null;
  day = setText(setText(createDay(), "stock", EXAMPLE.stock, today()), "sold", EXAMPLE.sold, today());
  render();
  makeRoom();
});
byId("close-day").addEventListener("click", close);
byId("clear-all").addEventListener("click", clearAll);
byId("send").addEventListener("click", () => share(day));
byId("copy").addEventListener("click", () => copy(recapText(recapOf(day)), say));
byId("send-month").addEventListener("click", shareMonth);
byId("open-spent").addEventListener("click", () => {
  isSpentOpen = true;
  render();
  boxes.spent.focus();
});
byId("picture").addEventListener("click", () => sendPicture().catch(() => say("Gambarnya belum bisa dibuat di sini. Coba Salin teks, ya.")));
shop.addEventListener("input", () => {
  saveShop();
  renderRecap(countDay(day));
});

// The bar is only needed until the buttons are reached. The large margin on top
// makes everything above the screen count as seen, also after a jump.
new IntersectionObserver(([entry]) => {
  areButtonsReached = entry.isIntersecting;
  renderBar();
}, { rootMargin: "1000000px 0px 0px" }).observe(byId("actions"));

// Another tab closed this day and this one missed it: typing here would take that back, with its record.
function isLeftBehind() {
  const { day: latest } = isExample || !isSaved ? { day: null } : savedDay.load();
  if (!latest || latest.id <= day.id) return false;
  adopt(latest);
  return true;
}

// Another tab changed the notes, or the phone brings back an old page: go on with the latest.
function reload() {
  if (isExample) return;
  const { day: latest } = savedDay.load();
  if (latest && JSON.stringify(latest) !== JSON.stringify(day)) adopt(latest);
}
window.addEventListener("storage", (event) => {
  if (event.key === savedDay.key) reload();
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted) reload();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  if (isSaved) reload();
  render(); // it may be tomorrow by now
});

start();

function start() {
  setValue(shop, loadShop());
  const kept = savedDay.load();
  isDamaged = kept.isDamaged;
  try {
    if (kept.day) day = kept.day;
    render();
  } catch { // whatever is wrong with it, the page must open
    day = createDay();
    isDamaged = true;
    render();
  }
  byId("stock-box").open = !day.carriedText;
  if (document.body.classList.contains("has-notes")) makeRoom();
}
