// Troca os ícones e a tela de abertura padrão do Capacitor pelos do AmigoFreela.
// Uso: node scripts/icones-android.mjs  (lê assets/icon-only.png, 1024×1024)
import sharp from "sharp";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const raiz = resolve(import.meta.dirname, "..");
const res = resolve(raiz, "android/app/src/main/res");
const icone = readFileSync(resolve(raiz, "assets/icon-only.png"));
const FUNDO = "#f4ecdf";
const dens = { ldpi: 0.75, mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const quadrado = (px) => sharp(icone).resize(px, px).png().toBuffer();
const redondo = async (px) => sharp(await quadrado(px))
  .composite([{ input: Buffer.from(`<svg width="${px}" height="${px}"><circle cx="${px / 2}" cy="${px / 2}" r="${px / 2}"/></svg>`), blend: "dest-in" }]).png().toBuffer();
// Ícone adaptável: 108dp, com o desenho dentro da área segura (72dp).
const frente = async (px) => sharp({ create: { width: px, height: px, channels: 4, background: FUNDO } })
  .composite([{ input: await quadrado(Math.round(px * 72 / 108)), gravity: "center" }]).png().toBuffer();
const abertura = async (w, h) => sharp({ create: { width: w, height: h, channels: 4, background: FUNDO } })
  .composite([{ input: await quadrado(Math.round(Math.min(w, h) * 0.35)), gravity: "center" }]).png().toBuffer();

for (const pasta of readdirSync(res)) {
  const d = Object.keys(dens).find((k) => pasta.endsWith("-" + k));
  const arq = readdirSync(resolve(res, pasta));
  if (pasta.startsWith("mipmap-") && d) {
    const px = Math.round(48 * dens[d]);
    if (arq.includes("ic_launcher.png")) writeFileSync(resolve(res, pasta, "ic_launcher.png"), await quadrado(px));
    if (arq.includes("ic_launcher_round.png")) writeFileSync(resolve(res, pasta, "ic_launcher_round.png"), await redondo(px));
    if (arq.includes("ic_launcher_foreground.png")) writeFileSync(resolve(res, pasta, "ic_launcher_foreground.png"), await frente(Math.round(108 * dens[d])));
  }
  if (pasta.startsWith("drawable") && arq.includes("splash.png")) {
    const atual = await sharp(resolve(res, pasta, "splash.png")).metadata();
    writeFileSync(resolve(res, pasta, "splash.png"), await abertura(atual.width, atual.height));
  }
}
writeFileSync(resolve(res, "values/ic_launcher_background.xml"),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${FUNDO}</color>\n</resources>\n`);
console.log("ícones prontos");
