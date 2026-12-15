// Procedural textures, drawn on canvases at runtime. Nothing is fetched from outside the site,
// so the scene stays compatible with the CSP in public/_headers.
import * as THREE from "three";

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function colorTexture(c: HTMLCanvasElement, repeat?: [number, number]) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

function dataTexture(c: HTMLCanvasElement, repeat?: [number, number]) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 16;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number, align: "left" | "right" | "center" = "left") {
  const widths = [...text].map(ch => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (text.length - 1);
  let cx = align === "left" ? x : align === "right" ? x - total : x - total / 2;
  const prev = ctx.textAlign;
  ctx.textAlign = "left";
  [...text].forEach((ch, i) => {
    ctx.fillText(ch, cx, y);
    cx += widths[i] + spacing;
  });
  ctx.textAlign = prev;
}

/** Fine dust, scuffs and faint water streaks on dark paint. */
function dust(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, amount = 1) {
  const rand = seeded(seed);
  for (let i = 0; i < 26; i++) {
    const x = rand() * w;
    const len = h * (0.2 + rand() * 0.6);
    const g = ctx.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, `rgba(160,150,140,${0.07 * amount})`);
    g.addColorStop(1, "rgba(160,150,140,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 2 + rand() * 6, len);
  }
  const bottom = ctx.createLinearGradient(0, h * 0.7, 0, h);
  bottom.addColorStop(0, "rgba(150,140,128,0)");
  bottom.addColorStop(1, `rgba(150,140,128,${0.1 * amount})`);
  ctx.fillStyle = bottom;
  ctx.fillRect(0, h * 0.7, w, h * 0.3);
  for (let i = 0; i < 5000 * amount; i++) {
    ctx.fillStyle = `rgba(200,195,190,${rand() * 0.05})`;
    ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 1.5, 1 + rand() * 1.5);
  }
}

const PAINT = "#121315";

/** Long side of the black OCD container. UVs span the corrugated panel between the corner posts. */
export function makeContainerSide() {
  const w = 2048, h = 812;
  const [c, ctx] = canvas(w, h);
  ctx.fillStyle = PAINT;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#f4f4f2";

  ctx.font = "700 62px 'Arial Narrow', Arial, Helvetica, sans-serif";
  spaced(ctx, "VSCU 000001 4", 70, 120, 6);
  ctx.font = "600 44px Arial, Helvetica, sans-serif";
  spaced(ctx, "22G1", 70, 182, 6);

  ctx.font = "800 360px Arial, Helvetica, sans-serif";
  spaced(ctx, "OCD", w / 2, 500, 6, "center");
  ctx.fillRect(w / 2 - 330, 548, 660, 6);
  ctx.font = "700 64px Arial, Helvetica, sans-serif";
  spaced(ctx, "ONE-CLICK DEPLOY", w / 2, 640, 16, "center");

  ctx.font = "800 54px Arial, Helvetica, sans-serif";
  spaced(ctx, "VAULTSCOPE", w - 70, 120, 8, "right");

  ctx.lineWidth = 4;
  ctx.strokeStyle = "#f4f4f2";
  ctx.strokeRect(70, 640, 190, 110);
  ctx.font = "700 26px Arial, sans-serif";
  ctx.fillText("CSC SAFETY", 86, 682);
  ctx.fillText("APPROVAL", 86, 718);
  ctx.font = "600 28px Arial, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("MAX GROSS  30,480 KG", w - 70, 668);
  ctx.fillText("TARE  2,200 KG", w - 70, 706);
  ctx.fillText("NET  28,280 KG", w - 70, 744);
  ctx.textAlign = "left";

  dust(ctx, w, h, 11);
  return colorTexture(c);
}

/** Door end: two leaves with markings; the bars and hardware are geometry. */
export function makeContainerDoor() {
  const w = 1024, h = 1088;
  const [c, ctx] = canvas(w, h);
  ctx.fillStyle = PAINT;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(0,0,0,.9)";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(w / 2, 0);
  ctx.lineTo(w / 2, h);
  ctx.stroke();
  ctx.fillStyle = "#f4f4f2";
  ctx.font = "700 46px Arial, Helvetica, sans-serif";
  spaced(ctx, "VSCU 000001 4", 560, 120, 4);
  ctx.font = "600 34px Arial, sans-serif";
  spaced(ctx, "22G1", 560, 172, 4);
  ctx.font = "800 64px Arial, sans-serif";
  spaced(ctx, "OCD", 100, 540, 6);
  ctx.font = "700 26px Arial, sans-serif";
  spaced(ctx, "ONE-CLICK DEPLOY", 100, 586, 6);
  ctx.font = "600 24px Arial, sans-serif";
  ["MAX GROSS 30,480 KG", "TARE 2,200 KG", "NET 28,280 KG", "CU.CAP 33.2 M³"].forEach((t, i) => ctx.fillText(t, 560, 880 + i * 36));
  dust(ctx, w, h, 17);
  return colorTexture(c);
}

export function makeTread() {
  const w = 1024, h = 128;
  const [c, ctx] = canvas(w, h);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#000";
  for (let x = 0; x < w; x += 16) {
    ctx.fillRect(x, 0, 5, h * 0.26);
    ctx.fillRect(x + 8, h * 0.74, 5, h * 0.26);
  }
  for (const y of [0.34, 0.5, 0.66]) ctx.fillRect(0, h * y - 4, w, 8);
  return dataTexture(c);
}

export function makeConcrete() {
  const s = 512;
  const [c, ctx] = canvas(s, s);
  ctx.fillStyle = "#b9b6b0";
  ctx.fillRect(0, 0, s, s);
  const rand = seeded(3);
  for (let i = 0; i < 18; i++) {
    const r = 40 + rand() * 120;
    const x = rand() * s, y = rand() * s;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rand() > 0.5 ? "90,86,80" : "220,216,210"},${0.08 + rand() * 0.08})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }
  for (let i = 0; i < 12000; i++) {
    const v = Math.round(rand() * 255);
    ctx.fillStyle = `rgba(${v},${v},${v},${rand() * 0.14})`;
    ctx.fillRect(rand() * s, rand() * s, 1.5, 1.5);
  }
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(60,58,54,${0.25 + rand() * 0.3})`;
    ctx.beginPath();
    ctx.arc(rand() * s, rand() * s, 1 + rand() * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  return colorTexture(c, [1, 1]);
}

export function makeWood() {
  const w = 512, h = 64;
  const [c, ctx] = canvas(w, h);
  ctx.fillStyle = "#8a6a46";
  ctx.fillRect(0, 0, w, h);
  const rand = seeded(19);
  for (let i = 0; i < 70; i++) {
    ctx.strokeStyle = `rgba(${rand() > 0.5 ? "60,42,24" : "170,140,100"},${0.15 + rand() * 0.25})`;
    ctx.lineWidth = 0.6 + rand() * 1.6;
    ctx.beginPath();
    const y = rand() * h;
    ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.02 + i) * 2);
    ctx.stroke();
  }
  return colorTexture(c);
}

export function makeHazard() {
  const s = 256;
  const [c, ctx] = canvas(s, s);
  ctx.fillStyle = "#161618";
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = "#f2b20c";
  for (let i = -s; i < s * 2; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 32, 0);
    ctx.lineTo(i + 32 - s, s);
    ctx.lineTo(i - s, s);
    ctx.fill();
  }
  return colorTexture(c, [1, 1]);
}

/** Banner on the counter-jib railing. */
export function makeBanner() {
  const w = 2048, h = 256;
  const [c, ctx] = canvas(w, h);
  ctx.fillStyle = "#fbfbfa";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#6d43d8";
  ctx.fillRect(0, h - 34, w, 34);
  ctx.fillStyle = "#1a1530";
  ctx.font = "800 150px Arial, Helvetica, sans-serif";
  spaced(ctx, "VAULTSCOPE", w / 2, 170, 14, "center");
  return colorTexture(c);
}

/** White lettering on the truck's grille band, transparent background. */
export function makeGrilleBadge() {
  const w = 1024, h = 128;
  const [c, ctx] = canvas(w, h);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#f6f6f4";
  ctx.font = "800 84px Arial, Helvetica, sans-serif";
  spaced(ctx, "VAULTSCOPE", w / 2, 96, 18, "center");
  return colorTexture(c);
}

/** Door lettering for the truck cab, transparent background. */
export function makeDoorBadge() {
  const w = 1024, h = 256;
  const [c, ctx] = canvas(w, h);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#f6f6f4";
  ctx.font = "800 120px Arial, Helvetica, sans-serif";
  spaced(ctx, "OCD", 40, 130, 4);
  ctx.font = "700 44px Arial, Helvetica, sans-serif";
  spaced(ctx, "ONE-CLICK DEPLOY", 44, 200, 8);
  return colorTexture(c);
}
