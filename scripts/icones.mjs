// Troca os ícones e a tela de abertura padrão do Capacitor pelos do AmigoFreela
// (Android e iPhone), e cria o ícone pequeno das notificações no Android.
// Uso: node scripts/icones.mjs  (lê assets/icon-only.png, 1024×1024)
import sharp from "sharp";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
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
// Ícone pequeno da notificação (Android): o símbolo em branco, fundo transparente.
const simbolo = readFileSync(resolve(raiz, "assets/simbolo.png"));
for (const [d, f] of Object.entries(dens)) {
  if (d === "ldpi") continue;
  const px = Math.round(24 * f);
  const pasta = resolve(res, `drawable-${d}`);
  mkdirSync(pasta, { recursive: true });
  const branco = await sharp(simbolo).resize(px, px, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha().extractChannel("alpha").toBuffer();
  const img = await sharp({ create: { width: px, height: px, channels: 3, background: "#ffffff" } }).joinChannel(branco).png().toBuffer();
  writeFileSync(resolve(pasta, "ic_stat_amigofreela.png"), img);
}

// iPhone: ícone 1024 sem transparência e tela de abertura.
const ios = resolve(raiz, "ios/App/App/Assets.xcassets");
if (existsSync(ios)) {
  writeFileSync(resolve(ios, "AppIcon.appiconset/AppIcon-512@2x.png"), await sharp(icone).resize(1024, 1024).flatten({ background: FUNDO }).png().toBuffer());
  const splash = await abertura(2732, 2732);
  for (const n of ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]) writeFileSync(resolve(ios, "Splash.imageset", n), splash);
}
console.log("ícones prontos");
