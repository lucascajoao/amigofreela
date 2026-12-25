// Um Supabase de mentira, em memória, para os testes.
// Os métodos de auth usam `this` de propósito, como o SDK real: se alguém
// voltar a chamar um método "solto", os testes quebram como o app quebrou.

import { chaveDeB64, config as configCofre, guardarNoAparelho, novaChaveB64 } from "../lib/cofre.js";

configCofre.iteracoes = 1000; // nos testes, rápido; no app, 600 mil
export const SENHA_COFRE_TESTE = "cofre-teste-1";
let seq = 0;
const ADMIN_VE = ["feedbacks", "pesquisas", "erros", "beta_pedidos", "site_eventos", "emails_auto", "emails_auto_envios", "novidades"];
const uid = () => `id-${++seq}`;

class FakeAuth {
  constructor(db) {
    this.db = db;
    this.session = null;
    this.listeners = [];
    this.storage = { ok: true };
    this.calls = [];
  }
  _emit(evento) { this.listeners.forEach((fn) => fn(evento, this.session)); }
  async getSession() { return { data: { session: this.session }, error: null }; }
  onAuthStateChange(fn) {
    this.listeners.push(fn);
    return { data: { subscription: { unsubscribe: () => { this.listeners = this.listeners.filter((f) => f !== fn); } } } };
  }
  async signUp({ email, password }) {
    const ok = this.storage.ok; // lança TypeError se `this` estiver solto, como o SDK
    this.calls.push(["signUp", email, ok]);
    if (this.db.users[email]) return { data: {}, error: { message: "User already registered" } };
    const user = { id: uid(), email };
    this.db.users[email] = { user, password };
    this.db.tables.profiles.push({ id: user.id, nome: "", whatsapp: "", profissao: "freela", foto: "", termos: {}, plano: "trial", trial_ends_at: new Date(Date.now() + 15 * 86400000).toISOString() });
    // Por padrão a conta de teste já nasce com a chave criada e a política aceita.
    if (this.db.cofreAutomatico) {
      const b64 = await novaChaveB64();
      this.db.chaves[user.id] = b64;
      await guardarNoAparelho(user.id, await chaveDeB64(b64));
      this.db.tables.profiles[this.db.tables.profiles.length - 1].aceite_privacidade_em = new Date().toISOString();
    }
    this.session = { user, access_token: "t" };
    this._emit("SIGNED_IN");
    return { data: { user, session: this.session }, error: null };
  }
  async signInWithPassword({ email, password }) {
    const ok = this.storage.ok;
    this.calls.push(["signIn", email, ok]);
    const u = this.db.users[email];
    if (!u || u.password !== password) return { data: {}, error: { message: "Invalid login credentials" } };
    this.session = { user: u.user, access_token: "t" };
    this._emit("SIGNED_IN");
    return { data: { session: this.session }, error: null };
  }
  async signInWithOAuth({ provider }) {
    const ok = this.storage.ok;
    this.calls.push(["oauth", provider, ok]);
    return { data: { provider, url: "https://accounts.google.com/" }, error: null };
  }
  async signOut() { this.session = null; this._emit("SIGNED_OUT"); return { error: null }; }
  async resetPasswordForEmail() { return { data: {}, error: null }; }
  async updateUser() { return { data: {}, error: null }; }
}

class Query {
  constructor(db, table) {
    this.db = db; this.table = table;
    this.op = "select"; this.filters = []; this.payload = null;
    this.mode = "many"; this.returning = false;
  }
  select() { if (this.op !== "select") this.returning = true; return this; }
  order() { return this; }
  limit() { return this; }
  not() { return this; }
  is(col, val) { this.filters.push((r) => (r[col] ?? null) === val); return this; }
  gte(col, val) { this.filters.push((r) => r[col] >= val); return this; }
  eq(col, val) { this.filters.push((r) => r[col] === val); return this; }
  in(col, vals) { this.filters.push((r) => vals.includes(r[col])); return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  single() { this.mode = "one"; return this; }
  insert(p) { this.op = "insert"; this.payload = p; return this; }
  upsert(p, { ignoreDuplicates = false } = {}) { this.op = "upsert"; this.payload = p; this.ignorar = ignoreDuplicates; return this; }
  range(de, ate) { this.faixa = [de, ate]; return this; }
  update(p) { this.op = "update"; this.payload = p; return this; }
  delete() { this.op = "delete"; return this; }
  then(resolve, reject) { return Promise.resolve().then(() => this._run()).then(resolve, reject); }

  _mine(r) {
    const s = this.db.auth.session;
    // Administrador vê as tabelas do beta inteiras (como as regras do banco).
    if (ADMIN_VE.includes(this.table) && this.db.tables.admins.some((a) => a.user_id === s?.user.id)) return true;
    if (this.table === "beta_pedidos") return false;
    return this.table === "profiles" ? r.id === s?.user.id : r.user_id === s?.user.id;
  }
  _run() {
    if (this.db.semRede) return { data: null, error: { message: "TypeError: Failed to fetch" } };
    const rows = this.db.tables[this.table];
    const match = (r) => this._mine(r) && this.filters.every((f) => f(r));
    if (this.op === "select") {
      let out = rows.filter(match);
      if (this.mode === "many") out = out.slice(this.faixa?.[0] || 0, Math.min(this.faixa ? this.faixa[1] + 1 : Infinity, (this.faixa?.[0] || 0) + 1000)); // teto do servidor
      return { data: this.mode === "many" ? out : out[0] || null, error: null };
    }
    if (this.op === "insert") {
      if (this.table === "beta_pedidos") {
        const p = this.payload;
        if (rows.some((r) => r.email === p.email)) return { data: null, error: { code: "23505", message: "duplicate key value" } };
        rows.push({ id: uid(), status: "pendente", created_at: new Date().toISOString(), ...p });
        return { data: null, error: null };
      }
      if (!this.db.auth.session) return { data: null, error: { code: "42501", message: "permission denied" } };
      const userId = this.db.auth.session.user.id;
      if (this.table === "agenda_assinaturas") { // uma por conta, com o segredo sorteado pelo banco
        if (rows.some((r) => r.user_id === userId)) return { data: null, error: { code: "23505", message: "duplicate key value" } };
        this.payload = { token: `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", ""), ...this.payload };
      }
      const list = (Array.isArray(this.payload) ? this.payload : [this.payload])
        .map((p) => ({ id: uid(), user_id: userId, created_at: new Date().toISOString(), ...p }));
      rows.push(...list);
      if (this.mode === "one") return { data: list[0], error: null };
      return { data: this.returning ? list : null, error: null };
    }
    if (this.op === "upsert") {
      const userId = this.db.auth.session?.user.id;
      if (!userId) return { data: null, error: { code: "42501", message: "permission denied" } };
      for (const p of [].concat(this.payload)) {
        const existe = rows.find((r) => r.id === p.id);
        if (!existe) rows.push({ user_id: userId, created_at: new Date().toISOString(), status: "Em processo", pago: false, ...p });
        else if (!this.ignorar && this._mine(existe)) Object.assign(existe, p);
      }
      return { data: null, error: null };
    }
    if (this.op === "update") {
      rows.filter(match).forEach((r) => Object.assign(r, this.payload));
      return { data: null, error: null };
    }
    this.db.tables[this.table] = rows.filter((r) => !match(r));
    return { data: null, error: null };
  }
}

export function criarFakeSupabase({ cofreAutomatico = true } = {}) {
  const db = { cofreAutomatico, chaves: {}, users: {}, tables: { cofres: [], profiles: [], clients: [], freelances: [], notas: [], feedbacks: [], pesquisas: [], erros: [], admins: [], beta_pedidos: [], levas: [], site_eventos: [], email_avisos: [], agenda_assinaturas: [], uso_dias: [], emails_auto: [], emails_auto_envios: [], novidades: [], novidades_envios: [] } };
  db.auth = new FakeAuth(db);
  const levaAtual = () => {
    const l = db.tables.levas[db.tables.levas.length - 1];
    if (!l) return null;
    const aprovados = db.tables.beta_pedidos.filter((b) => b.status === "aprovado" && b.decidido_em && b.decidido_em >= l.aberta_em).length;
    return { nome: l.nome, vagas: l.vagas, aprovados };
  };
  async function rpc(nome, args = {}) {
    if (db.semRede) return { data: null, error: { message: "TypeError: Failed to fetch" } };
    if (nome === "minha_chave" || nome === "guardar_minha_chave") {
      const uid = db.auth.session?.user.id;
      if (!uid) return { data: null, error: { code: "42501", message: "permission denied" } };
      if (nome === "guardar_minha_chave" && !db.chaves[uid]) db.chaves[uid] = args.p_chave;
      return { data: db.chaves[uid] || null, error: null };
    }
    if (nome === "leva_atual") return { data: levaAtual(), error: null };
    if (nome === "salvar_leva") {
      const uid = db.auth.session?.user.id;
      if (!db.tables.admins.some((a) => a.user_id === uid)) return { data: null, error: { message: "Só para administradores." } };
      if (args.p_nova || !db.tables.levas.length) db.tables.levas.push({ nome: args.p_nome.trim(), vagas: args.p_vagas, aberta_em: new Date(Date.now() + 1).toISOString() });
      else Object.assign(db.tables.levas[db.tables.levas.length - 1], { nome: args.p_nome.trim(), vagas: args.p_vagas });
      return { data: levaAtual(), error: null };
    }
    if (nome === "registrar_uso") {
      const uid = db.auth.session?.user.id;
      if (!uid) return { data: null, error: { message: "Entre na sua conta." } };
      const d = new Date(); const hoje = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
      if (!db.tables.uso_dias.some((u) => u.user_id === uid && u.dia === hoje)) db.tables.uso_dias.push({ user_id: uid, dia: hoje });
      const segunda = (iso) => { const x = new Date(`${iso}T12:00:00`); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
      return { data: [...new Set(db.tables.uso_dias.filter((u) => u.user_id === uid).map((u) => segunda(u.dia)))].sort(), error: null };
    }
    if (nome === "contas_beta") {
      const uid = db.auth.session?.user.id;
      if (!db.tables.admins.some((a) => a.user_id === uid)) return { data: null, error: { message: "Só para administradores." } };
      const emailDe = (id) => Object.entries(db.users).find(([, u]) => u.user.id === id)?.[0] || "";
      return {
        data: db.tables.profiles.filter((p) => p.plano === "beta" || p.beta_desde).map((p) => ({
          id: p.id, nome: p.nome, email: emailDe(p.id), plano: p.plano, profissao: p.profissao, created_at: p.created_at, beta_desde: p.beta_desde || p.created_at,
          feedbacks: db.tables.feedbacks.filter((f) => f.user_id === p.id).length, pesquisas: db.tables.pesquisas.filter((f) => f.user_id === p.id).length,
          dias: db.tables.uso_dias.filter((u) => u.user_id === p.id).map((u) => u.dia).sort(),
          trabalhos: db.tables.freelances.filter((f) => f.user_id === p.id).length, clientes: db.tables.clients.filter((f) => f.user_id === p.id).length,
          notas: db.tables.notas.filter((f) => f.user_id === p.id).length, ultimo_trabalho: null, ultimo_login: null,
        })),
        error: null,
      };
    }
    if (nome === "novidades_painel") {
      const uid = db.auth.session?.user.id;
      if (!db.tables.admins.some((a) => a.user_id === uid)) return { data: null, error: { message: "Só para administradores." } };
      return { data: { edicao: "2026-12", textos: db.tables.novidades, pessoas: db.pessoasNovidades || [] }, error: null };
    }
    if (nome === "enviar_novidades") {
      for (const p of db.pessoasNovidades.filter((x) => args.p_para.includes(x.id))) { p.situacao = "fila"; db.tables.novidades_envios.push({ user_id: p.id, edicao: args.p_edicao }); }
      return { data: args.p_para.length, error: null };
    }
    if (nome === "cancelar_novidades") {
      for (const p of db.pessoasNovidades) if (p.situacao === "fila") p.situacao = "";
      return { data: 0, error: null };
    }
    if (nome === "testar_novidade") { db.tables.novidades_envios.push({ user_id: db.auth.session.user.id, teste: true, id: args.p_id }); return { data: null, error: null }; }
    if (nome === "dm_painel" || nome === "dm_salvar" || nome === "dm_ligar") {
      const uid = db.auth.session?.user.id;
      if (!db.dm || !db.tables.admins.some((a) => a.user_id === uid)) return { data: null, error: { message: "Só para administradores." } };
      if (nome === "dm_salvar") Object.assign(db.dm, { palavra: args.p_palavra, dm: args.p_dm, respostas: args.p_respostas, ate: args.p_ate });
      if (nome === "dm_ligar") Object.assign(db.dm, { ligado: args.p_ligado, valendo: args.p_ligado });
      return { data: nome === "dm_painel" ? { ...db.dm } : null, error: null };
    }
    if (nome === "resumo_beta") {
      return { data: { contas: db.tables.profiles.length, com_projeto: new Set(db.tables.freelances.map((f) => f.user_id)).size, ativos_7d: 0, por_profissao: {}, emails_com_conta: Object.keys(db.users) }, error: null };
    }
    if (nome !== "delete_my_account") return { data: null, error: { message: `função ${nome} não existe` } };
    const id = db.auth.session?.user.id;
    for (const t of ["freelances", "clients", "notas"]) db.tables[t] = db.tables[t].filter((r) => r.user_id !== id);
    db.tables.profiles = db.tables.profiles.filter((r) => r.id !== id);
    for (const [email, u] of Object.entries(db.users)) if (u.user.id === id) delete db.users[email];
    return { data: null, error: null };
  }
  return { db, auth: db.auth, from: (table) => new Query(db, table), rpc };
}
