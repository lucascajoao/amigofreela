// "Instale o AmigoFreela no celular": guarda o convite do navegador (Android/Chrome)
// e diz se vale mostrar o aviso. No iPhone não existe convite: mostramos o passo a passo.
import { noCelular } from "./plataforma.js";
const CHAVE = "amigofreela-instalar-adiado";
const DIAS_ADIADO = 14;
let convite = null;
const ouvintes = new Set();

export function prepararInstalacao() {
  if (typeof window === "undefined") return;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); convite = e; ouvintes.forEach((f) => f()); });
  window.addEventListener("appinstalled", () => { convite = null; ouvintes.forEach((f) => f()); });
  if (noCelular()) return;
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("/app/sw.js", { scope: "/app/" }).catch(() => {});
  }
}

export const aoMudarConvite = (f) => { ouvintes.add(f); return () => ouvintes.delete(f); };

export function jaInstalado() {
  if (noCelular()) return true;
  return window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

export function ehIphone(ua = navigator.userAgent) {
  return /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
}

const ehCelular = (ua = navigator.userAgent) => /android|iphone|ipad|ipod|mobile/i.test(ua) || ehIphone(ua);

export function adiado(agora = Date.now()) {
  try { const t = Number(localStorage.getItem(CHAVE)); return t > 0 && agora - t < DIAS_ADIADO * 86400000; } catch { return false; }
}
export function adiar() { try { localStorage.setItem(CHAVE, String(Date.now())); } catch { /* ok */ } }

// Navegador de dentro de outro app (WhatsApp, Instagram, Facebook…): não instala;
// é preciso abrir o link no Chrome ou no Safari primeiro.
export const dentroDeApp = (ua = navigator.userAgent) => /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|Twitter|TikTok|Snapchat|; wv\)/i.test(ua);

// "android" (tem convite do Chrome), "iphone" e "android-manual" (passo a passo),
// "outro-app" (aberto dentro do WhatsApp etc.) ou null (não mostrar: computador ou já instalado).
export function modoInstalar(ua = navigator.userAgent) {
  if (jaInstalado() || adiado()) return null;
  if (convite) return "android";
  if (!ehCelular(ua)) return null;
  if (dentroDeApp(ua)) return "outro-app";
  if (ehIphone(ua)) return "iphone";
  return "android-manual";
}

// A janela "Instale o app" aparece sozinha uma vez por aparelho; depois fica só o cartão em Hoje.
const CHAVE_JANELA = "amigofreela-instalar-janela";
export function janelaJaMostrada() { try { return !!localStorage.getItem(CHAVE_JANELA); } catch { return true; } }
export function marcarJanela() { try { localStorage.setItem(CHAVE_JANELA, String(Date.now())); } catch { /* ok */ } }

export async function instalar() {
  if (!convite) return false;
  const c = convite; convite = null;
  await c.prompt();
  const r = await c.userChoice.catch(() => ({ outcome: "dismissed" }));
  ouvintes.forEach((f) => f());
  return r.outcome === "accepted";
}
