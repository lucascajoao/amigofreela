// Todas as chamadas ao Supabase passam por aqui.
import { hojeISO } from "./prazos.js";
import { cifrado, cifrar, decifrar, esquecerDoAparelho } from "./cofre.js";
import * as offline from "./offline.js";
import { SITE, noCelular } from "./plataforma.js";
import { lerConfigHora, textoConfigHora } from "./hora.js";

const novoId = () => globalThis.crypto.randomUUID();
const eq = (col, val) => ({ op: "eq", col, val });
const emLista = (col, val) => ({ op: "in", col, val });
const TODOS = { op: "todos" };
const gravar = (sb, tabela, acao, row, filtro) => offline.escrever(sb, { tabela, acao, row, filtro });
function precisaInternet() {
  if (offline.semInternet()) throw new Error("SEM_INTERNET");
}

// Regra: sempre chamar os métodos a partir do objeto (sb.auth.signUp(...)),
// nunca guardar o método numa variável solta — foi isso que quebrou o login
// na v4 ("Cannot read properties of undefined (reading 'storage')").

// Endereço do app (o site fica na raiz do domínio; o app, em /app/).
export const enderecoApp = () => `${noCelular() ? SITE : window.location.origin}/app/`;

export const MSG_BETA = "Esse email ainda não tem convite para o beta. Peça o seu em amigofreela.com.br. Se já foi aprovado, use o mesmo email que pôs no formulário.";

const ERROS_AUTH = [
  [/SEM_INTERNET|Failed to fetch|NetworkError|Load failed/i, "Sem internet agora. Tente de novo quando a conexão voltar."],
  [/COFRE_FECHADO/, "O cofre está fechado neste aparelho. Recarregue a página e digite a senha do cofre."],
  [/COFRE_SENHA_ERRADA/, "Senha do cofre incorreta."],
  [/AMIGOFREELA_BETA|database error saving new user/i, MSG_BETA],
  [/invalid login credentials/i, "Email ou senha incorretos."],
  [/email not confirmed/i, "Confirme seu email pelo link que enviamos antes de entrar."],
  [/user already registered/i, "Já existe uma conta com esse email. Use \"Entrar\"."],
  [/password should be at least|weak password|password is known/i, "Essa senha é fraca. Use pelo menos 8 caracteres, misturando letras e números."],
  [/provider is not enabled|unsupported provider/i, "O login com Google ainda não foi ativado. Use email e senha por enquanto."],
  [/unable to validate email|invalid email/i, "Esse email não parece válido."],
  [/rate limit|too many/i, "Muitas tentativas seguidas. Espere um minuto e tente de novo."],
  [/failed to fetch|network/i, "Sem conexão com o servidor. Verifique a internet."],
];

export function traduzErro(err) {
  const msg = err?.message || String(err || "");
  const troca = msg.match(/AMIGOFREELA_TROCA_PROFISSAO:?(\d{4})-(\d{2})-(\d{2})?/);
  if (troca) return troca[3] ? `Você já trocou de profissão duas vezes. A próxima troca fica liberada em ${troca[3]}/${troca[2]}.` : "Você já trocou de profissão duas vezes. A próxima troca fica liberada 15 dias depois da última.";
  if (/AMIGOFREELA_NOME_VAZIO/.test(msg)) return "Seu nome não pode ficar em branco.";
  for (const [re, pt] of ERROS_AUTH) if (re.test(msg)) return pt;
  return msg || "Algo deu errado. Tente de novo.";
}

function check({ data, error }) {
  if (error) throw error;
  return data;
}

// ── Autenticação ─────────────────────────────────────────────────────────────
export async function entrar(sb, email, password) {
  return check(await sb.auth.signInWithPassword({ email, password }));
}

export async function cadastrar(sb, email, password) {
  return check(await sb.auth.signUp({ email, password, options: { emailRedirectTo: enderecoApp() } }));
}

// Login com Google: o Supabase leva a pessoa ao Google e a traz de volta logada.
export async function entrarComGoogle(sb) {
  return check(await sb.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: enderecoApp(), queryParams: { prompt: "select_account" } },
  }));
}

export async function sair(sb) {
  await esquecerDoAparelho();
  await offline.apagarTudoLocal();
  return check(await sb.auth.signOut());
}

// ── Cofre no banco (só chaves trancadas; o banco nunca vê a chave aberta) ─────
export async function carregarCofre(sb, userId) {
  return check(await sb.from("cofres").select("*").eq("user_id", userId).maybeSingle());
}
export async function salvarCofre(sb, userId, campos, novo = false) {
  if (novo) return check(await sb.from("cofres").insert({ ...campos }));
  return check(await sb.from("cofres").update({ ...campos, atualizado_em: new Date().toISOString() }).eq("user_id", userId));
}
// A chave dos dados da conta (guardada no Supabase Vault; só a própria conta recebe).
export async function minhaChave(sb) {
  return check(await sb.rpc("minha_chave")) || null;
}
export async function guardarMinhaChave(sb, b64) {
  return check(await sb.rpc("guardar_minha_chave", { p_chave: b64 }));
}
export async function aceitePrivacidade(sb, userId) {
  const r = check(await sb.from("profiles").select("aceite_privacidade_em").eq("id", userId).maybeSingle());
  return r?.aceite_privacidade_em || null;
}
export async function aceitarPrivacidade(sb, userId) {
  return check(await sb.from("profiles").update({ aceite_privacidade_em: new Date().toISOString() }).eq("id", userId));
}

export async function enviarRedefinicao(sb, email) {
  return check(await sb.auth.resetPasswordForEmail(email, { redirectTo: enderecoApp() }));
}

// ── Dados ────────────────────────────────────────────────────────────────────
// Tabelas mais novas podem ainda não existir no banco (migração não rodada):
// nesse caso o app segue funcionando sem elas.
function opcional(res) {
  if (res.error && /42P01|PGRST20|does not exist|schema cache/i.test(`${res.error.code} ${res.error.message}`)) return [];
  return check(res) || [];
}

// ── Cofre: o que é cifrado no aparelho antes de ir para o banco ───────────────
const CAMPOS_CIFRADOS = { clients: ["nome", "obs"], freelances: ["projeto", "obs", "valor_c", "horas_c"], notas: ["numero", "obs"] };

async function abrirLinha(tabela, r) {
  const out = { ...r };
  for (const c of CAMPOS_CIFRADOS[tabela]) out[c] = await decifrar(r[c]);
  if (tabela === "freelances" && out.valor_c) out.valor = Number(out.valor_c) || 0;
  return out;
}

// Dados gravados antes do cofre (ou por uma versão antiga do app) são cifrados agora.
async function trancarAntigos(sb, tabela, linhas) {
  for (const r of linhas) {
    const row = {};
    for (const c of CAMPOS_CIFRADOS[tabela]) if (r[c] && !cifrado(r[c])) row[c] = await cifrar(r[c]);
    if (tabela === "freelances" && Number(r.valor) > 0 && !r.valor_c) { row.valor_c = await cifrar(String(r.valor)); row.valor = 0; }
    if (Object.keys(row).length) { check(await sb.from(tabela).update(row).eq("id", r.id)); Object.assign(r, row); }
  }
}

// Carrega do banco; sem internet (ou com alterações esperando), usa a cópia do aparelho.
export async function carregarTudo(sb, userId, aoDescartar) {
  offline.definirUsuario(userId);
  let tudoEnviado = true;
  if (!offline.semInternet()) tudoEnviado = await offline.enviarPendentes(sb, aoDescartar).catch(() => false);
  const copia = await offline.lerCopia(userId);
  let dados = null, semConexao = false;
  if (!offline.semInternet() && tudoEnviado) {
    try { dados = await buscarNoBanco(sb, userId); await offline.gravarCopia(dados, userId); }
    catch (err) { if (!offline.ehErroDeRede(err) || !copia) throw err; }
  }
  if (!dados) {
    if (!copia) throw new Error("SEM_INTERNET");
    dados = copia; semConexao = true;
  }
  return { ...(await montar(dados)), semConexao, pendentes: await offline.pendentes(userId), copiaDe: semConexao ? copia?.quando : null };
}

// O banco devolve no máximo 1000 linhas por consulta: busca página por página.
const PAGINA = 1000;
async function todas(consulta) {
  const linhas = [];
  for (let i = 0; ; i += PAGINA) {
    const r = await consulta().range(i, i + PAGINA - 1);
    if (r.error) return r;
    linhas.push(...(r.data || []));
    if ((r.data || []).length < PAGINA) return { data: linhas, error: null };
  }
}

async function buscarNoBanco(sb, userId) {
  const [perfil, clientes, freelas, notas, pesquisas, admin] = await Promise.all([
    sb.from("profiles").select("*").eq("id", userId).maybeSingle(),
    sb.from("clients").select("*"),
    todas(() => sb.from("freelances").select("*").order("created_at", { ascending: false }).order("id")),
    todas(() => sb.from("notas").select("*").order("emitida_em", { ascending: false }).order("id")),
    sb.from("pesquisas").select("rodada").eq("user_id", userId),
    sb.from("admins").select("user_id").eq("user_id", userId),
  ]);
  const brutos = { clients: check(clientes) || [], freelances: check(freelas) || [], notas: opcional(notas) };
  try { for (const t of Object.keys(brutos)) await trancarAntigos(sb, t, brutos[t]); }
  catch (err) { console.error("cofre: não deu para cifrar dados antigos agora", err); }
  return { perfil: check(perfil), brutos, pesquisas: opcional(pesquisas).map((p) => p.rodada), admin: opcional(admin).length > 0 };
}

async function montar({ perfil, brutos, pesquisas, admin }) {
  const abrir = (t) => Promise.all((brutos[t] || []).map((r) => abrirLinha(t, r)));
  const [cl, fr, no] = await Promise.all([abrir("clients"), abrir("freelances"), abrir("notas")]);
  return {
    perfil: perfil && { ...perfil, meta: await lerMeta(perfil.meta_c), hora: lerConfigHora(await decifrar(perfil.hora_c)) },
    clientes: cl.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    freelas: fr.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || "")).map(normalizaFreela),
    notas: no.sort((a, b) => (b.emitida_em || "").localeCompare(a.emitida_em || "")).map(normalizaNota),
    pesquisasFeitas: pesquisas || [],
    admin: !!admin,
  };
}

// A meta do mês fica cifrada, como os valores dos projetos.
async function lerMeta(meta_c) {
  if (!meta_c) return null;
  try { return Number(await decifrar(meta_c)) || null; }
  catch { return null; }
}

export const alteracoesPendentes = () => offline.pendentes();
export const enviarAlteracoes = (sb, aoDescartar) => offline.enviarPendentes(sb, aoDescartar);

export function normalizaFreela(f) {
  return {
    id: f.id,
    client_id: f.client_id || "",
    projeto: f.projeto || "",
    inicio: f.inicio || "",
    prazo: f.prazo || "",
    prazo_ajuste: f.prazo_ajuste || "",
    valor: Number(f.valor) || 0,
    status: f.status || "Em processo",
    pago: !!f.pago,
    pago_em: f.pago_em || "",
    status_desde: f.status_desde || "",
    nf: f.nf || "",
    nota_id: f.nota_id || "",
    obs: f.obs || "",
    hora: f.hora ? String(f.hora).slice(0, 5) : "",
    horas: Number(f.horas_c) || 0, // quanto tempo o trabalho levou
    profissao: f.profissao || "",
    ...(f.serie_id ? { serie_id: f.serie_id, serie_dia: f.serie_dia, serie_regra: f.serie_regra } : {}),
  };
}

export function normalizaNota(n) {
  return {
    id: n.id,
    tipo: n.tipo || "NFS-e",
    numero: n.numero || "",
    emitida_em: n.emitida_em || "",
    client_id: n.client_id || "",
    obs: n.obs || "",
    profissao: n.profissao || "",
  };
}

const cifrarHoras = async (h) => (Number(h) > 0 ? cifrar(String(Number(h))) : "");

async function paraBanco(f) {
  const valor = Number(f.valor) || 0;
  return {
    client_id: f.client_id || null,
    projeto: await cifrar(f.projeto.trim().slice(0, 300)),
    inicio: f.inicio || null,
    prazo: f.prazo || null,
    prazo_ajuste: f.prazo_ajuste || null,
    valor: 0, // o valor de verdade vai cifrado em valor_c
    valor_c: valor ? await cifrar(String(valor)) : "",
    status: f.status,
    pago: !!f.pago,
    pago_em: f.pago ? f.pago_em || hojeISO() : null,
    status_desde: f.status_desde || hojeISO(),
    nf: f.nf || "",
    obs: await cifrar((f.obs || "").slice(0, 5000)),
    hora: f.hora || null,
    horas_c: await cifrarHoras(f.horas),
    ...daRepeticao(f),
  };
}
// Só vai para o banco quando o trabalho se repete (serie.js).
const daRepeticao = (f) => (f.serie_id ? { serie_id: f.serie_id, serie_dia: f.serie_dia, serie_regra: f.serie_regra } : {});

// Só manda os campos informados (nome, whatsapp, profissao, regime, foto, meta, tratamento, hora).
export async function salvarPerfil(sb, userId, p) {
  const row = {};
  if (p.nome !== undefined) row.nome = p.nome.trim().slice(0, 120);
  if (p.whatsapp !== undefined) row.whatsapp = p.whatsapp.trim();
  if (p.profissao !== undefined) row.profissao = p.profissao;
  if (p.regime !== undefined) row.regime = p.regime || null;
  if (p.foto !== undefined) row.foto = p.foto;
  if (p.tratamento !== undefined) row.tratamento = p.tratamento || null;
  if (p.hora !== undefined) row.hora_c = await cifrar(textoConfigHora(p.hora));
  if (p.termos !== undefined) row.termos = p.termos && typeof p.termos === "object" ? p.termos : {};
  if (p.meta !== undefined) row.meta_c = p.meta > 0 ? await cifrar(String(Math.round(p.meta * 100) / 100)) : "";
  return gravar(sb, "profiles", "update", row, eq("id", userId));
}

// Troca de profissão depois do cadastro: precisa de internet, porque o banco
// confere o limite (duas trocas livres, depois uma a cada 15 dias).
export async function trocarProfissao(sb, userId, profissao) {
  precisaInternet();
  return check(await sb.from("profiles").update({ profissao }).eq("id", userId));
}

// ── Notas fiscais / recibos ──────────────────────────────────────────────────
// Salva a nota e vincula exatamente os projetos escolhidos: os marcados viram
// "Emitida"; os que saíram da nota voltam para "A emitir".
export async function salvarNota(sb, n, idsProjetos, idsAntes = []) {
  const row = {
    tipo: n.tipo, numero: await cifrar((n.numero || "").trim().slice(0, 60)), emitida_em: n.emitida_em || hojeISO(),
    client_id: n.client_id || null, obs: await cifrar((n.obs || "").slice(0, 2000)),
  };
  let id = n.id;
  if (id) await gravar(sb, "notas", "update", row, eq("id", id));
  else { id = novoId(); await gravar(sb, "notas", "insert", { id, ...row }); }
  const sairam = idsAntes.filter((x) => !idsProjetos.includes(x));
  if (sairam.length) await gravar(sb, "freelances", "update", { nota_id: null, nf: "A emitir" }, emLista("id", sairam));
  if (idsProjetos.length) await gravar(sb, "freelances", "update", { nota_id: id, nf: "Emitida" }, emLista("id", idsProjetos));
  return { id };
}

export async function excluirNota(sb, id) {
  await gravar(sb, "freelances", "update", { nota_id: null, nf: "A emitir" }, eq("nota_id", id));
  return gravar(sb, "notas", "delete", null, eq("id", id));
}

export async function salvarFreela(sb, f) {
  const row = await paraBanco(f);
  if (f.id) return gravar(sb, "freelances", "update", row, eq("id", f.id));
  const id = novoId();
  await gravar(sb, "freelances", "insert", { id, ...row });
  return { id, ...row };
}

// Várias cópias de uma vez: vão juntas, então ou entram todas ou nenhuma.
export async function criarFreelas(sb, itens) {
  const rows = await Promise.all(itens.map(async (f) => ({ id: f.id || novoId(), ...(await paraBanco(f)) })));
  await gravar(sb, "freelances", "insert", rows);
  return rows;
}

// ── Horários que se repetem ──────────────────────────────────────────────────
// Completa a agenda. Se outro aparelho já criou a mesma aula, fica a que existe.
export async function completarSerie(sb, itens) {
  const rows = await Promise.all(itens.map(async (f) => ({ id: f.id, ...(await paraBanco(f)) })));
  return offline.escrever(sb, { tabela: "freelances", acao: "upsert", row: rows, ignorar: true });
}

// Muda esta e as próximas. Das próximas vai só o combinado (nome, valor, dia, hora):
// etapa, pagamento e nota ficam como estão no banco.
export async function mudarSerie(sb, esta, outras) {
  await salvarFreela(sb, esta);
  if (!outras.length) return;
  const rows = await Promise.all(outras.map(async (f) => {
    const { client_id, projeto, valor, valor_c, obs, prazo, hora, serie_id, serie_dia, serie_regra } = await paraBanco(f);
    return { id: f.id, client_id, projeto, valor, valor_c, obs, prazo, hora, serie_id, serie_dia, serie_regra };
  }));
  await offline.escrever(sb, { tabela: "freelances", acao: "upsert", row: rows });
}

// Apaga as próximas e anota, em quem fica, até quando a repetição valeu.
export async function encerrarSerie(sb, ids, ficam) {
  for (let i = 0; i < ids.length; i += 100) await gravar(sb, "freelances", "delete", null, emLista("id", ids.slice(i, i + 100)));
  for (const { serie_id, serie_regra } of ficam) await gravar(sb, "freelances", "update", { serie_regra }, eq("serie_id", serie_id));
}

export async function excluirFreela(sb, id) {
  return gravar(sb, "freelances", "delete", null, eq("id", id));
}

export async function marcarPago(sb, id, pago) {
  return gravar(sb, "freelances", "update", { pago, pago_em: pago ? hojeISO() : null }, eq("id", id));
}

// Muda só o status (botões de "próximo passo"). Em Ajustes, grava o novo prazo.
// junto: o que muda com a etapa (data, horário, início, pagamento).
export async function mudarStatus(sb, id, status, prazo_ajuste, junto = {}) {
  const row = { status, status_desde: hojeISO() };
  for (const k of ["prazo", "hora", "inicio", "pago_em"]) if (junto[k] !== undefined) row[k] = junto[k] || null;
  if (junto.pago !== undefined) row.pago = !!junto.pago;
  if (status === "Ajustes") row.prazo_ajuste = prazo_ajuste || null;
  return gravar(sb, "freelances", "update", row, eq("id", id));
}

export async function mudarStatusDeVarios(sb, ids, status) {
  for (let i = 0; i < ids.length; i += 100) await gravar(sb, "freelances", "update", { status, status_desde: hojeISO() }, emLista("id", ids.slice(i, i + 100)));
}

// Pacote mensal: as aulas que entram nele perdem o valor, e as já dadas ficam resolvidas.
async function emPartes(sb, ids, row) {
  for (let i = 0; i < ids.length; i += 100) await gravar(sb, "freelances", "update", row, emLista("id", ids.slice(i, i + 100)));
}
export const tirarValor = (sb, ids) => emPartes(sb, ids, { valor: 0, valor_c: "" });
export const marcarPagos = (sb, ids) => emPartes(sb, ids, { pago: true, pago_em: hojeISO() });

// ── Pagamento parcelado (parcelas.js) ────────────────────────────────────────
// Primeiro entram as parcelas e só depois o trabalho perde o valor: se algo falhar no meio,
// nada some, e as telas já contam só as parcelas.
export async function parcelar(sb, trabalho, linhas) {
  const rows = await Promise.all(linhas.map(async (f) => ({ id: f.id, ...(await paraBanco(f)), ...(f.nota_id ? { nota_id: f.nota_id } : {}) })));
  await gravar(sb, "freelances", "insert", rows);
  const feito = trabalho.status === "Finalizado"; // o que falta receber fica nas parcelas
  await gravar(sb, "freelances", "update", { valor: 0, valor_c: "", nf: "", nota_id: null, pago: feito, pago_em: feito ? hojeISO() : null }, eq("id", trabalho.id));
}

// Das que já existem vai só o combinado (nome, valor, data): pagamento e nota ficam como estão no banco.
export async function mudarParcelas(sb, linhas, saem = []) {
  const novas = linhas.filter((f) => f.nova), velhas = linhas.filter((f) => !f.nova);
  if (novas.length) await gravar(sb, "freelances", "insert", await Promise.all(novas.map(async (f) => ({ id: f.id, ...(await paraBanco(f)) }))));
  if (velhas.length) {
    const rows = await Promise.all(velhas.map(async (f) => {
      const { client_id, projeto, valor, valor_c, prazo, serie_id, serie_dia, serie_regra } = await paraBanco(f);
      return { id: f.id, client_id, projeto, valor, valor_c, prazo, serie_id, serie_dia, serie_regra };
    }));
    await offline.escrever(sb, { tabela: "freelances", acao: "upsert", row: rows });
  }
  if (saem.length) await excluirVarios(sb, saem);
}

// Volta a ser um pagamento só, com o total.
export async function juntarParcelas(sb, trabalho, total, parcelas) {
  const { nf = "", nota_id } = parcelas[0] || {};
  await gravar(sb, "freelances", "update", { valor: 0, valor_c: await cifrar(String(total)), nf, nota_id: nota_id || null, pago: false, pago_em: null }, eq("id", trabalho.id));
  await excluirVarios(sb, parcelas.map((p) => p.id));
}

export async function excluirVarios(sb, ids) {
  for (let i = 0; i < ids.length; i += 100) await gravar(sb, "freelances", "delete", null, emLista("id", ids.slice(i, i + 100)));
}

export async function marcarNF(sb, id, nf) {
  return gravar(sb, "freelances", "update", { nf }, eq("id", id));
}

// Quantas horas o trabalho levou (0 tira a informação).
export async function salvarHoras(sb, id, horas) {
  return gravar(sb, "freelances", "update", { horas_c: await cifrarHoras(horas) }, eq("id", id));
}

export async function salvarCliente(sb, c) {
  const row = { nome: await cifrar(c.nome.trim().slice(0, 120)), cor: c.cor, obs: await cifrar((c.obs || "").trim().slice(0, 1000)) };
  if (c.id) return gravar(sb, "clients", "update", row, eq("id", c.id));
  const id = novoId();
  await gravar(sb, "clients", "insert", { id, ...row });
  return { id, ...row, nome: c.nome.trim(), obs: c.obs || "" };
}

export async function excluirCliente(sb, id) {
  return gravar(sb, "clients", "delete", null, eq("id", id));
}

export async function definirNovaSenha(sb, password) {
  return check(await sb.auth.updateUser({ password }));
}

// Importa projetos lidos de uma planilha. Cria os clientes que ainda não existem
// (comparando o nome sem diferenciar maiúsculas) e grava tudo em lote.
export async function importarFreelas(sb, itens, clientesExistentes, cores) {
  const porNome = new Map(clientesExistentes.map((c) => [c.nome.trim().toLowerCase(), c]));
  const faltando = [...new Set(itens.map((i) => i.cliente.trim()).filter(Boolean))]
    .filter((n) => !porNome.has(n.toLowerCase()));
  if (faltando.length) {
    const linhas = await Promise.all(faltando.map(async (nome, i) => ({ id: novoId(), nome: await cifrar(nome.slice(0, 120)), cor: cores[(clientesExistentes.length + i) % cores.length] })));
    await gravar(sb, "clients", "insert", linhas);
    linhas.forEach((c, i) => porNome.set(faltando[i].toLowerCase(), c));
  }
  // Projetos já pagos na planilha antiga: sem a data do pagamento, usa o prazo
  // (senão todos apareceriam como "pagos hoje" no financeiro).
  const rows = await Promise.all(itens.map((i) => paraBanco({
    ...i,
    pago_em: i.pago ? i.pago_em || i.prazo || i.inicio || "" : "",
    client_id: porNome.get(i.cliente.trim().toLowerCase())?.id || "",
  })));
  if (rows.length) await gravar(sb, "freelances", "insert", rows.map((r) => ({ id: novoId(), ...r })));
  return { projetos: rows.length, clientesNovos: faltando.length };
}

// Exclui a conta inteira (login + dados). A função roda no banco
// (delete_my_account, em schema.sql) e só apaga quem está logado.
export async function excluirMinhaConta(sb) {
  precisaInternet();
  check(await sb.rpc("delete_my_account"));
  await offline.apagarTudoLocal();
  await esquecerDoAparelho();
  await sb.auth.signOut();
}

// Apaga clientes e projetos do usuário, mantendo a conta.
export async function apagarMeusDados(sb) {
  await gravar(sb, "freelances", "delete", null, TODOS);
  await gravar(sb, "notas", "delete", null, TODOS);
  await gravar(sb, "clients", "delete", null, TODOS);
}

// ── Beta: feedback, pesquisa e erros ─────────────────────────────────────────
// Versão e aparelho vão junto, para entender o contexto sem perguntar.
/* global __VERSAO__ */
export const VERSAO = typeof __VERSAO__ !== "undefined" ? __VERSAO__ : "dev";

export function aparelho() {
  const n = typeof navigator !== "undefined" ? navigator : {};
  const tela = typeof window !== "undefined" ? `${window.innerWidth}x${window.innerHeight}` : "";
  return `${tela} · ${(n.userAgent || "").slice(0, 260)}`.slice(0, 300);
}

export async function enviarFeedback(sb, { tipo, texto, tela }) {
  return check(await sb.from("feedbacks").insert({
    tipo, texto: texto.trim().slice(0, 4000), tela: (tela || "").slice(0, 200), versao: VERSAO, aparelho: aparelho(),
  }));
}

export async function meusFeedbacks(sb, userId) {
  return opcional(await sb.from("feedbacks").select("id, tipo, texto, status, created_at").eq("user_id", userId).order("created_at", { ascending: false }));
}

export async function responderPesquisa(sb, r) {
  return check(await sb.from("pesquisas").insert({
    rodada: r.rodada, desapontado: r.desapontado,
    beneficio: (r.beneficio || "").trim().slice(0, 1500), melhorar: (r.melhorar || "").trim().slice(0, 1500),
    recomenda: r.recomenda === "" || r.recomenda === undefined || r.recomenda === null ? null : Number(r.recomenda),
    pagaria: r.pagaria || "",
  }));
}

export async function relatarErro(sb, { mensagem, detalhe, tela }) {
  return check(await sb.from("erros").insert({
    mensagem: String(mensagem || "Erro").slice(0, 500), detalhe: String(detalhe || "").slice(0, 4000),
    tela: (tela || "").slice(0, 200), versao: VERSAO, aparelho: aparelho(),
  }));
}

// ── Lista de espera (formulário do site, sem login) ──────────────────────────
// Email repetido conta como sucesso: não revela quem já está na lista.
export async function pedirAcessoBeta(sb, p) {
  const { error } = await sb.from("beta_pedidos").insert({
    nome: p.nome.trim().slice(0, 120), email: p.email.trim().toLowerCase().slice(0, 200), whatsapp: p.whatsapp || "",
    profissao: p.profissao, profissao_detalhe: (p.profissao_detalhe || "").trim().slice(0, 120),
    como_organiza: (p.como_organiza || "").slice(0, 300), maior_dor: (p.maior_dor || "").trim().slice(0, 1500),
    origem: (p.origem || "").trim().slice(0, 200), aceite: !!p.aceite,
  });
  if (error && error.code !== "23505") throw error;
  return true;
}

// ── Levas do beta: "restam X de Y vagas" (números reais) ─────────────────────
// Devolve { nome, vagas, aprovados, restantes, cheia } ou null se não houver leva.
export function situacaoLeva(l) {
  if (!l || !l.vagas) return null;
  const restantes = Math.max(0, l.vagas - (l.aprovados || 0));
  return { ...l, restantes, cheia: restantes === 0 };
}

// Para o site: se der qualquer erro, o site só não mostra a leva.
export async function levaAtual(sb) {
  try { const { data, error } = await sb.rpc("leva_atual"); return error ? null : situacaoLeva(data); }
  catch { return null; }
}

export async function salvarLeva(sb, nome, vagas, nova) {
  return situacaoLeva(check(await sb.rpc("salvar_leva", { p_nome: nome, p_vagas: vagas, p_nova: nova })));
}

// Uso do app: o servidor guarda o dia e devolve as semanas usadas. Se a
// migração v15 ainda não rodou ou estiver sem internet, devolve null e o app
// segue com a contagem do aparelho.
export async function registrarUso(sb, anteriores = []) {
  try {
    const { data, error } = await sb.rpc("registrar_uso", { p_anteriores: anteriores });
    if (error) return null;
    return Array.isArray(data) ? data : null;
  } catch { return null; }
}

// ── Painel do beta (só administradores; o banco confere) ─────────────────────
export async function carregarContasBeta(sb) {
  const { data, error } = await sb.rpc("contas_beta");
  if (error) {
    if (/42883|PGRST202|does not exist|schema cache|não existe/i.test(`${error.code} ${error.message}`)) return null;
    throw error;
  }
  return data || [];
}

// E-mails do Painel (quem parou de usar, pedido de feedback). null = migração v15 ainda não rodou.
export async function carregarEmailsAuto(sb) {
  const [emails, envios] = await Promise.all([
    sb.from("emails_auto").select("*").order("criado_em", { ascending: true }),
    sb.from("emails_auto_envios").select("email_id, enviado_em"),
  ]);
  if (emails.error && /42P01|PGRST20|does not exist|schema cache/i.test(`${emails.error.code} ${emails.error.message}`)) return null;
  return { emails: check(emails) || [], envios: opcional(envios) };
}
const CAMPOS_EMAIL_AUTO = ["nome", "gatilho", "dias", "assunto", "corpo", "botao", "ativo"];
export async function salvarEmailAuto(sb, e) {
  const campos = Object.fromEntries(CAMPOS_EMAIL_AUTO.filter((k) => k in e).map((k) => [k, e[k]]));
  if (e.id) return check(await sb.from("emails_auto").update({ ...campos, atualizado_em: new Date().toISOString() }).eq("id", e.id));
  return check(await sb.from("emails_auto").insert(campos));
}
export async function excluirEmailAuto(sb, id) {
  return check(await sb.from("emails_auto").delete().eq("id", id));
}

// Novidades por profissão (v22). null enquanto a migração não rodou.
export async function carregarNovidades(sb) { return check(await sb.rpc("novidades_painel")); }
export async function salvarNovidade(sb, { id, assunto, corpo, botao }) {
  return check(await sb.from("novidades").update({ assunto, corpo, botao, atualizado_em: new Date().toISOString() }).eq("id", id));
}
export async function enviarNovidades(sb, edicao, para) { return check(await sb.rpc("enviar_novidades", { p_edicao: edicao, p_para: para })); }
export async function cancelarNovidades(sb, edicao) { return check(await sb.rpc("cancelar_novidades", { p_edicao: edicao })); }
export async function testarNovidade(sb, id) { return check(await sb.rpc("testar_novidade", { p_id: id })); }

// DM do beta (v24). null enquanto a migração não rodou.
export async function carregarDM(sb) { return check(await sb.rpc("dm_painel")); }
export async function salvarDM(sb, { palavra, dm, respostas, ate }) { return check(await sb.rpc("dm_salvar", { p_palavra: palavra, p_dm: dm, p_respostas: respostas, p_ate: ate || null })); }
export async function ligarDM(sb, ligado) { return check(await sb.rpc("dm_ligar", { p_ligado: ligado })); }

export async function carregarPainel(sb) {
  const desde = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const [pedidos, feedbacks, pesquisas, erros, resumo, leva, site] = await Promise.all([
    sb.from("beta_pedidos").select("*").order("created_at", { ascending: false }),
    sb.from("feedbacks").select("*").order("created_at", { ascending: false }),
    sb.from("pesquisas").select("*").order("created_at", { ascending: false }),
    sb.from("erros").select("*").order("created_at", { ascending: false }).limit(500),
    sb.rpc("resumo_beta"),
    levaAtual(sb),
    sb.from("site_eventos").select("*").gte("dia", desde),
  ]);
  const [contas, emailsAuto, novidades, dm] = await Promise.all([carregarContasBeta(sb).catch(() => null), carregarEmailsAuto(sb).catch(() => null), carregarNovidades(sb).catch(() => null), carregarDM(sb).catch(() => null)]);
  return {
    pedidos: check(pedidos) || [], feedbacks: check(feedbacks) || [], pesquisas: check(pesquisas) || [],
    erros: check(erros) || [], resumo: check(resumo) || {}, leva, site: opcional(site), contas, emailsAuto, novidades, dm,
  };
}

// Soma os números do site: total de cada passo e de onde vieram as visitas.
export const PASSOS_SITE = [["visita", "visitaram o site"], ["clicou_participar", "clicaram em participar"], ["comecou_form", "começaram o formulário"], ["enviou", "enviaram o pedido"]];
export function funilDoSite(eventos = []) {
  const total = Object.fromEntries(PASSOS_SITE.map(([k]) => [k, 0]));
  const origens = {};
  for (const e of eventos) {
    if (e.evento in total) total[e.evento] += e.total;
    if (e.evento === "visita") origens[e.origem || "direto"] = (origens[e.origem || "direto"] || 0) + e.total;
  }
  return { total, origens: Object.entries(origens).sort((a, b) => b[1] - a[1]) };
}

export async function decidirPedido(sb, id, status) {
  return check(await sb.from("beta_pedidos").update({ status, decidido_em: status === "pendente" ? null : new Date().toISOString() }).eq("id", id));
}

export async function mudarStatusFeedback(sb, id, status) {
  return check(await sb.from("feedbacks").update({ status }).eq("id", id));
}

export async function limparErros(sb, ids) {
  return check(await sb.from("erros").delete().in("id", ids));
}

// ── E-mails automáticos (resumo, prazos, lembrete de lançar; quem envia é o servidor) ──
const CAMPOS_EMAILS = "resumo, prazos, lancamentos, novidades, janela_inicio, janela_fim";
export async function carregarEmails(sb) {
  // null: conta antiga sem preferências ainda (o servidor cria ligado ao rodar a migração)
  return check(await sb.from("email_avisos").select(CAMPOS_EMAILS).maybeSingle());
}
export async function salvarEmails(sb, userId, { resumo, prazos, lancamentos, novidades, janela_inicio, janela_fim }, existe) {
  precisaInternet();
  const campos = { resumo, prazos, lancamentos, novidades, janela_inicio, janela_fim };
  return check(existe
    ? await sb.from("email_avisos").update(campos).eq("user_id", userId)
    : await sb.from("email_avisos").insert(campos));
}

// ── Agenda no calendário do celular (quem entrega é a função "agenda"; ver migração v21) ──
const CAMPOS_AGENDA = "token, discreta, duracao, fuso";
export const enderecoAgenda = (token) => `${SITE}/agenda/${token}.ics`;
const fusoDoAparelho = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo"; } catch { return "America/Sao_Paulo"; } };
// null: desligada, que é como todo mundo começa.
export async function carregarAgenda(sb) {
  return check(await sb.from("agenda_assinaturas").select(CAMPOS_AGENDA).maybeSingle());
}
// O segredo do endereço é sorteado pelo banco; o app só o recebe de volta.
export async function ligarAgenda(sb, { discreta = null, duracao = 60 } = {}) {
  precisaInternet();
  const { error } = await sb.from("agenda_assinaturas").insert({ discreta, duracao, fuso: fusoDoAparelho() });
  if (error && error.code !== "23505") throw error; // 23505: já foi ligada em outro aparelho
  const a = await carregarAgenda(sb);
  if (!a) throw new Error("Não deu para ligar a agenda. Tente de novo.");
  return a;
}
export async function ajustarAgenda(sb, userId, { discreta, duracao }) {
  precisaInternet();
  return check(await sb.from("agenda_assinaturas").update({ discreta, duracao }).eq("user_id", userId));
}
export async function desligarAgenda(sb, userId) {
  precisaInternet();
  return check(await sb.from("agenda_assinaturas").delete().eq("user_id", userId));
}
// Apaga antes de criar: se a internet cair no meio, fica desligada, nunca com o endereço antigo valendo.
export async function trocarEnderecoAgenda(sb, userId, atual) {
  await desligarAgenda(sb, userId);
  return ligarAgenda(sb, atual);
}
