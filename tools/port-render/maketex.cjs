// Draws the lettering/branding textures used by the Blender scene and writes them as PNGs.
const { chromium } = require("D:/Projects/VS/VaultScope/node_modules/playwright-core");
const fs = require("fs");
const path = require("path");
const outDir = path.join(__dirname, "tex");
fs.mkdirSync(outDir, { recursive: true });

const draw = async (logoUrl) => {
  const logo = new Image();
  logo.src = logoUrl;
  await logo.decode();
  const out = {};
  const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };
  const F = "'Arial', 'Helvetica', sans-serif";

  // Container long side, 6.058 x 2.591 m -> 4096 x 1752. White lettering on transparent.
  {
    const [c, g] = mk(4096, 1752);
    const px = 4096 / 6.058; // pixels per metre
    g.fillStyle = "#fff";
    g.textBaseline = "alphabetic";
    // owner / serial top right
    g.font = `bold ${0.1 * px}px ${F}`;
    g.textAlign = "right";
    g.fillText("VSCU 000001 4", 4096 - 0.42 * px, 0.36 * px);
    g.font = `bold ${0.075 * px}px ${F}`;
    g.fillText("22G1", 4096 - 0.42 * px, 0.5 * px);
    // big OCD mark
    g.textAlign = "left";
    g.font = `900 ${0.98 * px}px 'Arial Black', ${F}`;
    g.fillText("OCD", 0.62 * px, 1.62 * px);
    g.font = `bold ${0.21 * px}px ${F}`;
    g.fillText("ONE-CLICK DEPLOY", 0.66 * px, 1.98 * px);
    g.fillRect(0.66 * px, 2.08 * px, 2.08 * px, 0.025 * px);
    g.font = `bold ${0.11 * px}px ${F}`;
    g.fillText("BY VAULTSCOPE", 0.66 * px, 2.26 * px);
    out.side = c.toDataURL("image/png");
  }

  // Door end, 2.438 x 2.591 m -> 1536 x 1632 (doors open at the middle). As on real containers, every
  // marking sits in a clear panel between the four locking bars (bars at 0.45, 0.95, 1.52, 2.02 m from
  // the left as seen from outside); text is measured and fitted to its panel, never squeezed.
  {
    const [c, g] = mk(1536, 1632);
    const px = 1536 / 2.438;
    g.fillStyle = "#fff";
    g.textAlign = "left";
    const fit = (text, weight, family, maxW, maxH) => {
      let size = maxH * px;
      g.font = `${weight} ${size}px ${family}`;
      const w = g.measureText(text).width;
      if (w > maxW * px) size *= (maxW * px) / w;
      g.font = `${weight} ${size}px ${family}`;
      return size / px;
    };
    // left door, panel 0.50..0.91 m: OCD mark and subtitle
    const L = 0.505, LW = 0.4;
    const h1 = fit("OCD", 900, `'Arial Black', ${F}`, LW, 0.3);
    g.fillText("OCD", L * px, (0.3 + h1 * 0.74) * px);
    const y1 = 0.3 + h1 * 0.74;
    fit("ONE-CLICK DEPLOY", "bold", F, LW, 0.06);
    g.fillText("ONE-CLICK DEPLOY", L * px, (y1 + 0.085) * px);
    fit("BY VAULTSCOPE", "bold", F, LW * 0.62, 0.045);
    g.fillText("BY VAULTSCOPE", L * px, (y1 + 0.15) * px);
    // right door, panel 1.58..1.99 m: owner code, size/type, weights
    const R = 1.58, RW = 0.4;
    fit("VSCU", "bold", F, RW, 0.1);
    g.fillText("VSCU", R * px, 0.36 * px);
    fit("000001 4", "bold", F, RW, 0.1);
    g.fillText("000001 4", R * px, 0.48 * px);
    fit("22G1", "bold", F, RW, 0.075);
    g.fillText("22G1", R * px, 0.6 * px);
    const rows = [["MAX.GROSS", "30,480 KG"], ["TARE", "2,200 KG"], ["MAX.CARGO", "28,280 KG"], ["CU.CAP.", "33.2 CU.M"]];
    g.font = `bold ${0.034 * px}px ${F}`;
    rows.forEach((r, i) => {
      const y = (0.74 + i * 0.05) * px;
      g.fillText(r[0], R * px, y);
      g.fillText(r[1], (R + 0.21) * px, y);
    });
    out.door = c.toDataURL("image/png");
  }

  // Counter-jib banner, 7 x 0.95 m mesh: the official VaultScope lockup (light-background version).
  {
    const [c, g] = mk(3500, 475);
    g.fillStyle = "#f5f5f3"; g.fillRect(0, 0, 3500, 475);
    // lockup artwork spans x 70..1640, y 60..310 of the 1705 x 370 source
    const sx = 70, sy = 60, sw = 1570, sh = 250;
    const h = 300, w = (sw / sh) * h;
    g.drawImage(logo, sx, sy, sw, sh, (3500 - w) / 2, (475 - h) / 2, w, h);
    out.banner = c.toDataURL("image/png");
  }

  // Truck cab door decal: white on transparent.
  {
    const [c, g] = mk(1600, 800);
    g.fillStyle = "#fff"; g.textAlign = "left"; g.textBaseline = "alphabetic";
    g.font = `900 250px 'Arial Black', ${F}`;
    g.fillText("OCD", 40, 330);
    g.font = `bold 92px ${F}`;
    g.fillText("ONE-CLICK DEPLOY", 48, 470);
    g.font = `bold 64px ${F}`;
    g.fillText("vaultscope.dev", 48, 590);
    out.cab = c.toDataURL("image/png");
  }
  return out;
};

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent("<html><body></body></html>");
  const logoUrl = "data:image/png;base64," + fs.readFileSync(path.join(outDir, "vaultscope-lockup-light.png")).toString("base64");
  const res = await page.evaluate(draw, logoUrl);
  for (const [k, v] of Object.entries(res)) {
    fs.writeFileSync(path.join(outDir, `${k}.png`), Buffer.from(v.split(",")[1], "base64"));
    console.log("wrote", k);
  }
  await browser.close();
})();
