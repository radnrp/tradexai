// Draws a share card on a canvas in the app's own look: its palette, type scale, pills and the hero gradient (globals.css), in
// the fonts the app already loaded. Canvas, not an SVG/HTML snapshot: the browser shapes Persian and orders mixed RTL/LTR text
// itself, which the server-side renderers can't do (they misplace Persian words), and it works the same in every Telegram WebView.
import mark from "@/assets/logo-gradient.svg";
import wordmark from "@/assets/logo-typo-white.svg";
import type { ShareCard, ShareLine, ShareMode, ShareTone } from "@/lib/share-card";
import { SHARE_SIZES, type ShareFormat } from "@/lib/share-image";

// mirrors @theme in app/globals.css: a canvas can't read Tailwind classes
const C = {
  surface: "#1d2022",
  foreground: "#f6f7f7",
  muted: "#a0a4a6",
  primary: "#02e949",
  primaryDark: "#0d7a39",
  warning: "#ffb648",
  destructive: "#ff6b6b",
};
const TONE: Record<ShareTone, string> = { up: C.primary, down: C.destructive, flat: C.foreground };
const alpha = (hex: string, a: number) => `${hex}${Math.round(a * 255).toString(16).padStart(2, "0")}`;
const soft = (a: number) => alpha(C.foreground, a);

/** Logical width: the picture is laid out like a 384px-wide phone screen and scaled up to 1080px. */
const W = 384;

export type DrawOptions = {
  mode: ShareMode;
  format: ShareFormat;
  rtl: boolean;
  /** "@TRADExAIAppbot" beside the call to action; empty to leave it out. */
  handle: string;
  /** Already translated: the "Shared on" caption and "Trade with XENO on Telegram". */
  sharedOnLabel: string;
  ctaText: string;
};

type Box = { x: number; y: number; w: number; pad: number };

/** The app's font stacks as next/font named them; the Persian one first in Persian, as the page does. */
function fontStack(rtl: boolean) {
  const css = getComputedStyle(document.documentElement);
  return [rtl ? css.getPropertyValue("--font-dana").trim() : "", css.getPropertyValue("--font-inter").trim(), "system-ui", "sans-serif"].filter(Boolean).join(", ");
}

async function loadFonts(stack: string, sample: string) {
  // Dana isn't preloaded (an English user never needs it); ask for every weight the card uses before drawing
  await Promise.all([400, 500, 600, 700].map((w) => document.fonts.load(`${w} 16px ${stack}`, sample).catch(() => [])));
}

const images = new Map<string, Promise<HTMLImageElement>>();
function image(src: string): Promise<HTMLImageElement> {
  let p = images.get(src);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
    images.set(src, p);
    p.catch(() => images.delete(src));
  }
  return p;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/**
 * Text placed by logical side inside a box: `at` is the distance from the box's start edge (left in English, right in Persian),
 * so one layout serves both directions. Numbers pass `ltr` so a sign or a % stays where it belongs inside Persian.
 */
class Pen {
  constructor(
    readonly ctx: CanvasRenderingContext2D,
    readonly rtl: boolean,
    private stack: string,
    readonly box: Box,
  ) {}
  get inner() {
    return this.box.w - this.box.pad * 2;
  }
  /** Canvas x of the start edge of a run `width` wide, `at` from the box's start. */
  left(at: number, width: number) {
    return this.rtl ? this.box.x + this.box.w - at - width : this.box.x + at;
  }
  font(size: number, weight: number) {
    this.ctx.font = `${weight} ${size}px ${this.stack}`;
  }
  width(text: string, size: number, weight: number) {
    this.font(size, weight);
    return this.ctx.measureText(text).width;
  }
  /** Draws at `at` from the start edge (or from the end edge with side "end"); returns the width drawn. */
  text(s: string, o: { at: number; y: number; size: number; weight: number; color: string; side?: "start" | "end"; ltr?: boolean; maxWidth?: number }) {
    let size = o.size;
    // shrink a long value to fit rather than run off the card
    while (o.maxWidth && size > 9 && this.width(s, size, o.weight) > o.maxWidth) size -= 0.5;
    this.font(size, o.weight);
    const ctx = this.ctx;
    ctx.fillStyle = o.color;
    ctx.direction = o.ltr || !this.rtl ? "ltr" : "rtl";
    ctx.textBaseline = "alphabetic";
    const fromRight = (o.side ?? "start") === "start" ? this.rtl : !this.rtl;
    ctx.textAlign = fromRight ? "right" : "left";
    ctx.fillText(s, fromRight ? this.box.x + this.box.w - o.at : this.box.x + o.at, o.y);
    return ctx.measureText(s).width;
  }
  /** Left-aligned at an absolute x, for runs laid out by hand. */
  raw(s: string, x: number, y: number, size: number, weight: number, color: string) {
    this.font(size, weight);
    Object.assign(this.ctx, { fillStyle: color, direction: "ltr", textAlign: "left", textBaseline: "alphabetic" });
    this.ctx.fillText(s, x, y);
  }
  lines(s: string, size: number, weight: number, maxWidth: number) {
    const out: string[] = [];
    let line = "";
    for (const w of s.split(" ")) {
      const next = line ? `${line} ${w}` : w;
      if (line && this.width(next, size, weight) > maxWidth) {
        out.push(line);
        line = w;
      } else line = next;
    }
    if (line) out.push(line);
    return out;
  }
}

/** The hero gradient: green for a gain, a quiet red glow for a loss so the colors never contradict the number. */
function background(ctx: CanvasRenderingContext2D, h: number, tone: ShareTone) {
  const lin = ctx.createLinearGradient(0, 0, W, h);
  const down = tone === "down";
  lin.addColorStop(0, down ? "#1d2022" : "#1d2223");
  lin.addColorStop(down ? 0.55 : 0.48, down ? "#211f21" : "#1e2b24");
  lin.addColorStop(1, down ? "#3a2426" : C.primaryDark);
  ctx.fillStyle = lin;
  ctx.fillRect(0, 0, W, h);
  const glow = ctx.createRadialGradient(W * 0.88, h * 0.3, 0, W * 0.88, h * 0.3, Math.max(W, h) * 0.42);
  const c = down ? C.destructive : C.primary;
  glow.addColorStop(0, alpha(c, down ? 0.22 : 0.36));
  glow.addColorStop(1, alpha(c, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, h);
}

/** The header: the wordmark at the start, a status Pill (dot + words on a 12% tint) at the end. 26 high. */
function header(pen: Pen, wm: HTMLImageElement, card: ShareCard, y: number) {
  const { ctx, box } = pen;
  const wmH = 22;
  const wmW = (wmH * wm.naturalWidth) / wm.naturalHeight || 97;
  ctx.drawImage(wm, pen.left(box.pad, wmW), y + 2, wmW, wmH);

  const color = card.kind === "open" ? C.warning : card.kind === "closed" ? C.muted : C.primary;
  const h = 26;
  const w = pen.width(card.status, 12, 500) + 32;
  const left = pen.rtl ? box.x + box.pad : box.x + box.w - box.pad - w;
  ctx.fillStyle = alpha(color, 0.12);
  roundRect(ctx, left, y, w, h, h / 2);
  ctx.fill();
  // the dot leads in reading order
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(pen.rtl ? left + w - 13 : left + 13, y + h / 2, 3, 0, Math.PI * 2);
  ctx.fill();
  pen.text(card.status, { at: box.pad + 10, y: y + 17.5, size: 12, weight: 500, color, side: "end" });
  return 26;
}

/** Title, result, details and dates from `y0`; returns the height used, so a dry run on a scratch canvas measures it. */
function body(pen: Pen, card: ShareCard, mode: ShareMode, dates: ShareLine[], y0: number) {
  const { ctx, box } = pen;
  const inner = pen.inner;
  const color = TONE[card.tone];
  const showAmount = mode !== "percent" && card.amount != null;
  const showRoi = mode !== "amount" && card.roi != null;
  let y = y0;

  // title and side badge, like a position card's first line
  const titleW = pen.text(card.title, { at: box.pad, y: y + 21, size: 22, weight: 700, color: C.foreground, ltr: card.kind !== "performance", maxWidth: inner - 96 });
  if (card.side) {
    const sc = card.side.tone === "down" ? C.destructive : C.primary;
    const bw = pen.width(card.side.text, 12, 600) + 14;
    ctx.fillStyle = alpha(sc, 0.14);
    roundRect(ctx, pen.left(box.pad + titleW + 10, bw), y + 4, bw, 22, 6);
    ctx.fill();
    pen.text(card.side.text, { at: box.pad + titleW + 17, y: y + 19.5, size: 12, weight: 600, color: sc });
  }
  y += 28 + 20;

  // the result: what it is, then the big figure (the amount with its unit, or the ROI), then the ROI chip under an amount
  pen.text(showAmount ? card.amountLabel : `${card.amountLabel} · ROI`, { at: box.pad, y: y + 12, size: 12, weight: 500, color: soft(0.72), maxWidth: inner });
  y += 16 + 4;
  if (showAmount) {
    // "+12.34 USDT" is one left-to-right group at the start edge, as Amount shows it in both languages
    const unitW = pen.width("USDT", 16, 500);
    let size = 46;
    while (size > 20 && pen.width(card.amount!, size, 700) + 8 + unitW > inner) size -= 1;
    const total = pen.width(card.amount!, size, 700) + 8 + unitW;
    const x = pen.left(box.pad, total);
    pen.raw(card.amount!, x, y + 42, size, 700, color);
    pen.raw("USDT", x + total - unitW, y + 42, 16, 500, soft(0.7));
  } else pen.text(card.roi!, { at: box.pad, y: y + 42, size: 46, weight: 700, color, ltr: true, maxWidth: inner });
  y += 50;
  if (showAmount && showRoi) {
    y += 10;
    const text = `ROI ${card.roi}`;
    const w = pen.width(text, 15, 600) + 24;
    ctx.fillStyle = alpha(color, 0.14);
    roundRect(ctx, pen.left(box.pad, w), y, w, 30, 15);
    ctx.fill();
    pen.text(text, { at: box.pad + 12, y: y + 20, size: 15, weight: 600, color, ltr: true });
    y += 30;
  }

  y += 20;
  ctx.fillStyle = soft(0.12);
  ctx.fillRect(box.x + box.pad, y, inner, 1);
  y += 1 + 16;

  // the position card's grid: a caption over its value
  const grid = (cells: ShareLine[], cols: number, valueSize: number) => {
    const colW = inner / cols;
    cells.forEach((c, i) => {
      const at = box.pad + colW * i;
      pen.text(c.label, { at, y: y + 11, size: 11, weight: 400, color: soft(0.6), maxWidth: colW - 8 });
      pen.text(c.value, { at, y: y + 31, size: valueSize, weight: 500, color: C.foreground, maxWidth: colW - 8 });
    });
    y += 38;
  };
  grid(card.details, 3, 14);
  y += 14;
  grid(dates, Math.max(dates.length, 2), 13);

  if (card.note) {
    y += 14;
    const lines = pen.lines(card.note, 11, 400, inner - 14);
    ctx.fillStyle = C.warning;
    ctx.beginPath();
    ctx.arc(pen.left(box.pad, 6) + 3, y + 7, 3, 0, Math.PI * 2);
    ctx.fill();
    lines.forEach((l, i) => pen.text(l, { at: box.pad + 14, y: y + 11 + i * 15, size: 11, weight: 400, color: soft(0.72) }));
    y += lines.length * 15;
  }
  return y - y0;
}

/** The card as a canvas of `opts.format`'s pixel size. */
export async function drawShareCard(card: ShareCard, opts: DrawOptions): Promise<HTMLCanvasElement> {
  const size = SHARE_SIZES[opts.format];
  const scale = size.width / W;
  const H = size.height / scale;
  const stack = fontStack(opts.rtl);
  await loadFonts(stack, [card.title, card.status, card.amountLabel, card.note ?? "", opts.ctaText, "0123456789+−%.,×"].join(" "));
  const [wm, logo] = await Promise.all([image(wordmark.src), image(mark.src)]);

  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  ctx.scale(scale, scale);
  background(ctx, H, card.tone);

  // the moment it was shared sits with the other dates
  const dates = [...card.dates, { label: opts.sharedOnLabel, value: card.sharedOn }];
  // measured on a scratch canvas first, so the body can be centred
  const scratch = document.createElement("canvas").getContext("2d")!;
  const measure = (box: Box) => body(new Pen(scratch, opts.rtl, stack, box), card, opts.mode, dates, 0);

  if (opts.format === "post") {
    const box: Box = { x: 0, y: 0, w: W, pad: 28 };
    const pen = new Pen(ctx, opts.rtl, stack, box);
    const top = 28;
    header(pen, wm, card, top);
    // footer: where to find XENO, pinned to the bottom
    const footY = H - 28;
    ctx.fillStyle = soft(0.12);
    ctx.fillRect(box.pad, footY - 26, pen.inner, 1);
    pen.text(opts.ctaText, { at: box.pad, y: footY, size: 12, weight: 600, color: C.foreground, maxWidth: pen.inner * 0.58 });
    if (opts.handle) pen.text(opts.handle, { at: box.pad, y: footY, size: 12, weight: 500, color: C.primary, side: "end", ltr: true, maxWidth: pen.inner * 0.4 });
    const from = top + 26;
    const free = footY - 26 - from;
    body(pen, card, opts.mode, dates, from + Math.max(12, (free - measure(box)) / 2));
    return canvas;
  }

  // story: the card as a panel in the middle, the mark above it and the call to action below, clear of Telegram's own bars
  const box: Box = { x: 16, y: 0, w: W - 32, pad: 22 };
  const bodyH = measure(box);
  const panelH = 22 + 26 + 24 + bodyH + 24;
  const logoW = 60;
  const logoH = (logoW * logo.naturalHeight) / logo.naturalWidth || 46;
  const ctaH = 52;
  const stackH = logoH + 24 + panelH + 24 + ctaH;
  const y0 = Math.max(96, (H - stackH) / 2);
  ctx.drawImage(logo, (W - logoW) / 2, y0, logoW, logoH);
  const py = y0 + logoH + 24;
  ctx.fillStyle = alpha(C.surface, 0.78);
  roundRect(ctx, box.x, py, box.w, panelH, 28);
  ctx.fill();
  ctx.strokeStyle = soft(0.08);
  ctx.lineWidth = 1;
  ctx.stroke();
  const pen = new Pen(ctx, opts.rtl, stack, { ...box, y: py });
  header(pen, wm, card, py + 22);
  body(pen, card, opts.mode, dates, py + 22 + 26 + 24);

  const cy = py + panelH + 24;
  const center = new Pen(ctx, false, stack, { x: 0, y: 0, w: W, pad: 0 });
  center.ctx.textAlign = "center";
  const mid = (s: string, y: number, sz: number, wt: number, color: string, ltr = false) => {
    center.font(sz, wt);
    Object.assign(ctx, { fillStyle: color, textAlign: "center", direction: ltr || !opts.rtl ? "ltr" : "rtl", textBaseline: "alphabetic" });
    ctx.fillText(s, W / 2, y);
  };
  mid(opts.ctaText, cy + 20, 17, 600, C.foreground);
  if (opts.handle) mid(opts.handle, cy + 44, 14, 500, C.primary, true);
  return canvas;
}

export function canvasBlob(canvas: HTMLCanvasElement, type: "image/png" | "image/jpeg", quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), type, quality));
}
