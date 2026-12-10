// Cofre: criptografia de ponta a ponta dos dados de cada pessoa.
//
// Como funciona, em resumo:
// - Cada conta tem uma "chave dos dados" (AES-256-GCM) sorteada no próprio aparelho.
// - Essa chave nunca vai para o servidor aberta. Vai trancada duas vezes:
//   uma com a senha do cofre e outra com o código de recuperação (PBKDF2-SHA256).
// - Nomes, observações, descrições e valores são cifrados no aparelho antes de
//   sair; o Supabase só guarda texto embaralhado ("c1:…"). Sem a senha ou o
//   código da pessoa, ninguém abre: nem quem administra o sistema.
// - No aparelho, a chave fica guardada (IndexedDB) para não pedir a senha toda hora,
//   e é apagada ao sair da conta.

const enc = new TextEncoder();
const dec = new TextDecoder();
export const PREFIXO = "c1:";
export const config = { iteracoes: 600000 }; // recomendação OWASP para PBKDF2-SHA256

const subtle = () => globalThis.crypto.subtle;
const aleatorio = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

function paraB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function deB64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function cifrarBytes(chave, bytes) {
  const iv = aleatorio(12);
  const ct = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv }, chave, bytes));
  const tudo = new Uint8Array(12 + ct.length);
  tudo.set(iv); tudo.set(ct, 12);
  return paraB64(tudo);
}
async function decifrarBytes(chave, b64) {
  const tudo = deB64(b64);
  return new Uint8Array(await subtle().decrypt({ name: "AES-GCM", iv: tudo.subarray(0, 12) }, chave, tudo.subarray(12)));
}

async function chaveDaSenha(segredo, salt) {
  const base = await subtle().importKey("raw", enc.encode(segredo), "PBKDF2", false, ["deriveKey"]);
  return subtle().deriveKey({ name: "PBKDF2", salt, iterations: config.iteracoes, hash: "SHA-256" }, base,
    { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

async function trancar(dados, segredo) {
  const salt = aleatorio(16);
  const raw = new Uint8Array(await subtle().exportKey("raw", dados));
  return { salt: paraB64(salt), chave: await cifrarBytes(await chaveDaSenha(segredo, salt), raw) };
}
async function destrancar(salt, chaveTrancada, segredo) {
  try {
    const raw = await decifrarBytes(await chaveDaSenha(segredo, deB64(salt)), chaveTrancada);
    return await subtle().importKey("raw", raw, "AES-GCM", true, ["encrypt", "decrypt"]);
  } catch {
    throw new Error("COFRE_SENHA_ERRADA");
  }
}

// Código de recuperação: 20 letras/números fáceis de copiar (100 bits), em 5 grupos.
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function gerarCodigo() {
  return [...aleatorio(20)].map((b) => ALFABETO[b % 32]).join("").match(/.{4}/g).join("-");
}
export const normalizarCodigo = (c) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");

export function problemaSenhaCofre(s) {
  if (s.length < 8) return "Use 8 ou mais caracteres.";
  if (!/[a-zA-Z]/.test(s) || !/\d/.test(s)) return "Misture letras e números.";
  return "";
}

// Cria o cofre: devolve o que vai para o banco (tudo trancado), o código e a chave aberta.
export async function criarCofre(senha) {
  const dados = await subtle().generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const codigo = gerarCodigo();
  const s = await trancar(dados, senha);
  const c = await trancar(dados, normalizarCodigo(codigo));
  return { registro: { salt_senha: s.salt, chave_senha: s.chave, salt_codigo: c.salt, chave_codigo: c.chave }, codigo, chave: dados };
}

export const abrirComSenha = (r, senha) => destrancar(r.salt_senha, r.chave_senha, senha);
export const abrirComCodigo = (r, codigo) => destrancar(r.salt_codigo, r.chave_codigo, normalizarCodigo(codigo));

export async function trancarComNovaSenha(chave, senha) {
  const s = await trancar(chave, senha);
  return { salt_senha: s.salt, chave_senha: s.chave };
}
export async function trancarComNovoCodigo(chave) {
  const codigo = gerarCodigo();
  const c = await trancar(chave, normalizarCodigo(codigo));
  return { codigo, campos: { salt_codigo: c.salt, chave_codigo: c.chave } };
}

// ── A chave aberta nesta sessão ──────────────────────────────────────────────
let atual = null;
export const definirChave = (k) => { atual = k; };
export const temChave = () => !!atual;

export const cifrado = (v) => typeof v === "string" && v.startsWith(PREFIXO);

// Texto vazio continua vazio (nada a esconder e economiza espaço).
export async function cifrar(texto, chave = atual) {
  const t = texto == null ? "" : String(texto);
  if (!t) return "";
  if (!chave) throw new Error("COFRE_FECHADO");
  return PREFIXO + await cifrarBytes(chave, enc.encode(t));
}

// Dados antigos (de antes do cofre) ainda não cifrados passam direto.
export async function decifrar(valor, chave = atual) {
  if (!cifrado(valor)) return valor ?? "";
  if (!chave) throw new Error("COFRE_FECHADO");
  try { return dec.decode(await decifrarBytes(chave, valor.slice(PREFIXO.length))); }
  catch { return "(não foi possível abrir)"; }
}

// ── Guardar a chave neste aparelho ──────────────────────────────────────────
const memoria = new Map();
const temIDB = () => typeof indexedDB !== "undefined";
function banco() {
  return new Promise((ok, falha) => {
    const req = indexedDB.open("amigofreela-cofre", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("chaves");
    req.onsuccess = () => ok(req.result);
    req.onerror = () => falha(req.error);
  });
}
async function transacao(modo, fn) {
  const db = await banco();
  return new Promise((ok, falha) => {
    const tx = db.transaction("chaves", modo);
    const req = fn(tx.objectStore("chaves"));
    tx.oncomplete = () => { db.close(); ok(req?.result); };
    tx.onerror = () => { db.close(); falha(tx.error); };
  });
}

export async function guardarNoAparelho(userId, chave) {
  memoria.set(userId, chave);
  if (temIDB()) await transacao("readwrite", (s) => s.put(chave, userId)).catch(() => {});
}
export async function lembrarDoAparelho(userId) {
  if (memoria.has(userId)) return memoria.get(userId);
  if (!temIDB()) return null;
  return (await transacao("readonly", (s) => s.get(userId)).catch(() => null)) || null;
}
export async function esquecerDoAparelho() {
  memoria.clear();
  atual = null;
  if (temIDB()) await transacao("readwrite", (s) => s.clear()).catch(() => {});
}
export const chaveAtual = () => atual;

// ── Chave guardada no servidor (Supabase Vault), entregue só à própria conta logada ──
export async function novaChaveB64() {
  return paraB64(aleatorio(32));
}
export async function chaveDeB64(b64) {
  return subtle().importKey("raw", deB64(b64), "AES-GCM", true, ["encrypt", "decrypt"]);
}
export async function chaveParaB64(chave) {
  return paraB64(new Uint8Array(await subtle().exportKey("raw", chave)));
}
