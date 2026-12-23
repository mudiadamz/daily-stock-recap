// Draw the recap on a canvas, on the same paper as the receipt of chat-receipt.
import { wrapText } from "./chat-receipt/wrap-text.js";

const WIDTH = 400;
const SHARPNESS = 3; // the picture is 1200 px wide
const MAX_PIXELS = 16_000_000; // iPhones refuse larger canvases
const PAPER = { left: 20, right: 372, top: 24 };
const LEFT = PAPER.left + 22;
const RIGHT = PAPER.right - 22;

const COLOR = {
  desk: "#b4e3c3", copy: "#ffe07a", paper: "#fffefa", ink: "#1d2951", soft: "#545c7d", rule: "#c4d0f0", alert: "#b3261e", accent: "#ffe07a",
};
const FAMILY = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const font = (weight, size) => `${weight} ${size}px ${FAMILY}`;

function drawRecap(canvas, recap) {
  const context = canvas.getContext("2d");
  const { steps, height } = layOut(context, recap);
  const scale = Math.min(SHARPNESS, Math.sqrt(MAX_PIXELS / (WIDTH * height)));
  canvas.width = Math.round(WIDTH * scale);
  canvas.height = Math.round(height * scale);
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.textBaseline = "alphabetic";
  drawPaper(context, height);
  for (const step of steps) step();
}

// First decide where everything goes, then draw: the height is only known at the end.
function layOut(context, recap) {
  const steps = [];
  let y = PAPER.top + 44;

  const measureWith = (style) => (text) => {
    context.font = style;
    return context.measureText(text).width;
  };
  const write = (text, x, baseline, style, color, align = "left") => steps.push(() => {
    context.font = style;
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(text, x, baseline);
  });
  const paragraph = (text, style, color, lineHeight, maxWidth) => {
    for (const line of wrapText(measureWith(style), text, maxWidth)) {
      write(line, LEFT, y, style, color);
      y += lineHeight;
    }
  };
  const rule = (color = COLOR.rule) => {
    const at = y;
    steps.push(() => {
      context.fillStyle = color;
      context.fillRect(PAPER.left, at, PAPER.right - PAPER.left, 1);
    });
  };
  // A name on the left, a number on the right, a ruled line below.
  const row = (name, value, { detail = "", color = COLOR.ink } = {}) => {
    const style = font(700, 16);
    y += 24;
    write(value, RIGHT, y, style, color, "right");
    paragraph(name, font(500, 16), COLOR.ink, 20, RIGHT - LEFT - measureWith(style)(value) - 16);
    if (detail) {
      write(detail, LEFT, y - 1, font(400, 14), COLOR.soft);
      y += 19;
    }
    y -= 9;
    rule();
  };
  const heading = (text) => {
    y += 30;
    write(text, LEFT, y, font(800, 17), COLOR.ink);
    y += 9;
    rule(COLOR.ink);
  };

  const band = (label, value, isWhole) => {
    const top = y;
    steps.push(() => {
      context.fillStyle = isWhole ? COLOR.ink : COLOR.alert;
      context.fillRect(PAPER.left, top, PAPER.right - PAPER.left, 54);
    });
    write(label, LEFT, top + 34, font(600, 16), "#ffffff");
    write(value, RIGHT, top + 36, font(800, 25), isWhole ? COLOR.accent : "#ffffff", "right");
    y += 54;
  };

  paragraph(`Rekap ${recap.shop || "hari ini"}`, font(800, 24), COLOR.ink, 29, RIGHT - LEFT);
  y -= 4;
  paragraph(recap.dateText, font(400, 14), COLOR.soft, 18, RIGHT - LEFT);
  y -= 12;

  if (recap.sales.length > 0 || recap.otherSales) {
    heading("Laku");
    for (const { name, count, price, amount, isUnpriced } of recap.sales) {
      if (amount === null) row(name, count, { detail: isUnpriced ? "belum ada harga" : "" });
      else row(name, amount, { detail: `${count}${price === null ? "" : ` x ${price}`}${isUnpriced ? ", ada yang belum ada harganya" : ""}` });
    }
    if (recap.otherSales) row(recap.otherSales.name, recap.otherSales.amount);
  }
  if (recap.total) band(recap.totalLabel, recap.total, recap.totalLabel === "Total");
  if (recap.money) {
    heading("Uang keluar");
    for (const { name, amount } of recap.money.lines) row(name, amount);
    if (recap.money.lines.length > 1) row("Total keluar", recap.money.out);
    if (recap.money.left) band(recap.money.leftLabel, recap.money.left, recap.isComplete);
  }
  for (const [title, list] of [["Masuk", recap.added], ["Rusak atau tidak dijual", recap.lost]]) {
    if (list.length === 0) continue;
    heading(title);
    for (const { name, count } of list) row(name, count);
  }
  if (recap.left.length > 0) {
    heading("Sisa stok");
    for (const { name, count, isEmpty, isOpen } of recap.left) row(name, count, { color: isEmpty || isOpen ? COLOR.alert : COLOR.ink });
  }
  y += 28;
  const isOpen = recap.openCount > 0;
  write(isOpen ? `${recap.openCount} catatan masih belum jelas.` : "dibuat dengan Sisa Berapa", (LEFT + RIGHT) / 2, y,
    font(isOpen ? 600 : 400, isOpen ? 14 : 11), isOpen ? COLOR.alert : COLOR.soft, "center");
  y += 20;
  return { steps, height: y + 28 };
}

function drawPaper(context, height) {
  const bottom = height - 28;
  context.fillStyle = COLOR.desk;
  context.fillRect(0, 0, WIDTH, height);
  drawSheet(context, 9, 9, bottom, COLOR.copy);
  drawSheet(context, 0, 0, bottom, COLOR.paper);
}

// A sheet torn from a receipt book: small bites along the top.
function drawSheet(context, dx, dy, bottom, color) {
  const { left, right, top } = PAPER;
  const bite = 4;
  const count = 22;
  const gap = (right - left) / count;
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(left + dx, bottom + dy);
  context.lineTo(left + dx, top + dy);
  for (let i = 0; i < count; i++) {
    const center = left + dx + gap * (i + 0.5);
    context.lineTo(center - bite, top + dy);
    context.arc(center, top + dy, bite, Math.PI, 0, true);
  }
  context.lineTo(right + dx, top + dy);
  context.lineTo(right + dx, bottom + dy);
  context.closePath();
  context.fill();
}

/** The recap as a PNG file, ready to share or save. */
export function recapFile(recap, name) {
  const canvas = document.createElement("canvas");
  drawRecap(canvas, recap);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(new File([blob], name, { type: "image/png" }));
      else reject(new Error("The picture could not be made"));
    }, "image/png");
  });
}
