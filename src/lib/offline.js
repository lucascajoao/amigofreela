// Funcionar sem internet.
// - Guarda no aparelho a última cópia dos dados (do jeito que vêm do banco: cifrados).
// - Alterações feitas sem conexão entram numa fila, aparecem na hora na tela
//   e são enviadas na ordem quando a internet volta.

// ── Armazenamento (IndexedDB, com reserva em memória) ────────────────────────
const memoria = new Map();
const temIDB = () => typeof indexedDB !== "undefined";
function banco() {
  return new Promise((ok, falha) => {
    const req = indexedDB.open("amigofreela-local", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("itens");
    req.onsuccess = () => ok(req.result);
    req.onerror = () => falha(req.error);
  });
}
async function idb(modo, fn) {
  const db = await banco();
  return new Promise((ok, falha) => {
    const tx = db.transaction("itens", modo);
    const req = fn(tx.objectStore("itens"));
    tx.oncomplete = () => { db.close(); ok(req?.result); };
    tx.onerror = () => { db.close(); falha(tx.error); };
  });
}
async function ler(chave) {
  if (memoria.has(chave)) return memoria.get(chave);
  if (!temIDB()) return undefined;
  const v = await idb("readonly", (s) => s.get(chave)).catch(() => undefined);
  if (v !== undefined) memoria.set(chave, v);
  return v;
}
async function gravar(chave, valor) {
  memoria.set(chave, valor);
  if (temIDB()) await idb("readwrite", (s) => s.put(valor, chave)).catch(() => {});
}
export async function apagarTudoLocal() {
  memoria.clear();
  if (temIDB()) await idb("readwrite", (s) => s.clear()).catch(() => {});
}

// ── Conexão ──────────────────────────────────────────────────────────────────
export const semInternet = () => typeof navigator !== "undefined" && navigator.onLine === false;
export function ehErroDeRede(err) {
  const msg = `${err?.name || ""} ${err?.message || err || ""}`;
  return /Failed to fetch|NetworkError|Load failed|fetch failed|Network request failed|ERR_INTERNET|ERR_NETWORK|AuthRetryableFetchError|SEM_INTERNET/i.test(msg);
}

// ── Quem está usando ─────────────────────────────────────────────────────────
let usuario = null;
export const definirUsuario = (id) => { usuario = id; };
export const usuarioAtual = () => usuario;

// ── Cópia local dos dados ────────────────────────────────────────────────────
export const lerCopia = (uid = usuario) => ler(`dados:${uid}`);
export const gravarCopia = (dados, uid = usuario) => gravar(`dados:${uid}`, { ...dados, quando: new Date().toISOString() });

// ── Fila de alterações ───────────────────────────────────────────────────────
export async function fila(uid = usuario) { return (await ler(`fila:${uid}`)) || []; }
async function gravarFila(ops, uid = usuario) { await gravar(`fila:${uid}`, ops); }
export const pendentes = async (uid = usuario) => (await fila(uid)).length;

const casa = (f, r) => (f.op === "todos" ? true : f.op === "in" ? f.val.includes(r[f.col]) : (r[f.col] ?? null) === f.val);

// Aplica uma alteração na cópia local, para a tela já mostrar o resultado.
export function aplicarNaCopia(copia, op) {
  if (!copia) return copia;
  const c = structuredClone(copia);
  if (op.tabela === "profiles") {
    if (op.acao === "update" && c.perfil && casa(op.filtro, c.perfil)) Object.assign(c.perfil, op.row);
    return c;
  }
  const lista = c.brutos[op.tabela];
  if (!lista) return c;
  if (op.acao === "insert") {
    const agora = new Date().toISOString();
    for (const r of [].concat(op.row)) lista.unshift({ user_id: usuario, created_at: agora, ...r });
  } else if (op.acao === "upsert") {
    // Cria ou muda pelo id; com `ignorar`, quem já existe fica como está.
    const agora = new Date().toISOString();
    for (const r of op.row) {
      const existe = lista.find((x) => x.id === r.id);
      if (!existe) lista.unshift({ user_id: usuario, created_at: agora, status: "Em processo", pago: false, ...r });
      else if (!op.ignorar) Object.assign(existe, r);
    }
  } else if (op.acao === "update") {
    lista.filter((r) => casa(op.filtro, r)).forEach((r) => Object.assign(r, op.row));
  } else {
    const saem = lista.filter((r) => casa(op.filtro, r)).map((r) => r.id);
    c.brutos[op.tabela] = lista.filter((r) => !saem.includes(r.id));
    // Mesmo efeito das chaves estrangeiras do banco ("on delete set null").
    const solta = (tabela, col) => (c.brutos[tabela] || []).forEach((r) => { if (saem.includes(r[col])) r[col] = null; });
    if (op.tabela === "clients") { solta("freelances", "client_id"); solta("notas", "client_id"); }
    if (op.tabela === "notas") solta("freelances", "nota_id");
  }
  return c;
}

async function executarNoBanco(sb, op) {
  let q = sb.from(op.tabela);
  if (op.acao === "insert") q = q.insert(op.row);
  else if (op.acao === "upsert") q = q.upsert(op.row, { onConflict: "id", ignoreDuplicates: !!op.ignorar });
  else {
    q = op.acao === "update" ? q.update(op.row) : q.delete();
    const f = op.filtro;
    q = f.op === "todos" ? q.not("id", "is", null) : f.op === "in" ? q.in(f.col, f.val) : f.val === null ? q.is(f.col, null) : q.eq(f.col, f.val);
  }
  const { error } = await q;
  if (error) throw error;
}

// Grava no banco; sem conexão (ou com fila esperando), guarda para depois.
// Devolve true se foi direto, false se ficou na fila.
export async function escrever(sb, op) {
  const espera = await fila();
  if (!espera.length && !semInternet()) {
    try { await executarNoBanco(sb, op); return true; }
    catch (err) { if (!ehErroDeRede(err)) throw err; }
  }
  await gravarFila([...espera, op]);
  const copia = await lerCopia();
  if (copia) await gravarCopia(aplicarNaCopia(copia, op));
  return false;
}

// Envia a fila, na ordem. Para no primeiro erro de rede (tenta de novo depois).
// Uma alteração que o banco recusa de vez é descartada, para não travar as outras.
let enviando = null;
export function enviarPendentes(sb, aoDescartar = () => {}) {
  if (enviando) return enviando;
  enviando = (async () => {
    let ops = await fila();
    while (ops.length) {
      if (semInternet()) return false;
      try { await executarNoBanco(sb, ops[0]); }
      catch (err) {
        if (ehErroDeRede(err)) return false;
        aoDescartar(err, ops[0]);
      }
      ops = ops.slice(1);
      await gravarFila(ops);
    }
    return true;
  })().finally(() => { enviando = null; });
  return enviando;
}
