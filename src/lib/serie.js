// Horários que se repetem ("toda terça às 14h"). Lógica pura, coberta por serie.test.js.
//
// Cada aula ou atendimento continua sendo uma linha comum em `freelances`: dá para
// marcar como dada, receber ou remarcar uma só. O que liga as linhas:
//   serie_id     o horário fixo a que ela pertence (cada dia da semana é um horário)
//   serie_dia    o dia em que cairia pela regra, mesmo que tenha sido remarcada
//   serie_regra  { cada, ate, hora, v, dia }: de quanto em quanto tempo, até quando
//                ("" = sem data para acabar), hora combinada, versão (muda quando o
//                horário muda de dia) e, no mensal, o dia do mês
//
// As linhas nascem no aparelho, porque nome e valor são cifrados aqui. O app deixa
// uns seis meses marcados e vai completando quando a pessoa abre.
import { diasRestantes, ehOrcamento, fmtCurto, hojeISO, isoDe, parseISODate } from "./prazos.js";

export const HORIZONTE = 182; // dias marcados para a frente
const REFAZER = 154; // completa quando sobra menos que isso (em lotes, não todo dia)
export const MAX_AULAS = 60;
const MAX_LINHAS = 400;

export const CADA = [["semana", "Toda semana"], ["quinzena", "A cada 15 dias"], ["mes", "Todo mês"]];
export const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const DIAS_LONGOS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export const diaDaSemana = (iso) => parseISODate(iso).getDay();
export function maisDias(iso, n) {
  const d = parseISODate(iso);
  return isoDe(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}
const segundaDe = (iso) => maisDias(iso, -((diaDaSemana(iso) + 6) % 7));
const diasEntre = (a, b) => Math.round((parseISODate(b) - parseISODate(a)) / 86400000);

// n períodos depois de `iso`. No mensal, dia 31 vira o último dia do mês curto.
export function avancar(iso, regra, n = 1) {
  if (regra.cada !== "mes") return maisDias(iso, n * (regra.cada === "quinzena" ? 14 : 7));
  const d = parseISODate(iso);
  const dia = regra.dia || d.getDate();
  const ultimo = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return isoDe(new Date(d.getFullYear(), d.getMonth() + n, Math.min(dia, ultimo)));
}
function periodosEntre(a, b, regra) {
  if (regra.cada !== "mes") return Math.round(diasEntre(a, b) / (regra.cada === "quinzena" ? 14 : 7));
  const x = parseISODate(a), y = parseISODate(b);
  return (y.getFullYear() - x.getFullYear()) * 12 + y.getMonth() - x.getMonth();
}

// Id sempre igual para o mesmo horário e dia: se dois aparelhos completarem a agenda
// ao mesmo tempo, o banco recebe a mesma linha e fica com uma só.
export async function idDaOcorrencia(serieId, v, dia) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${serieId}|${v}|${dia}`))).slice(0, 16);
  h[6] = (h[6] & 0x0f) | 0x80;
  h[8] = (h[8] & 0x3f) | 0x80;
  const s = [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
  return [s.slice(0, 8), s.slice(8, 12), s.slice(12, 16), s.slice(16, 20), s.slice(20)].join("-");
}

// As parcelas de um pagamento (parcelas.js) usam as mesmas colunas, mas não são horário fixo.
export const ehSerie = (f) => !!(f?.serie_id && f.serie_dia && f.serie_regra && !f.serie_regra.parcela);
export const feita = (f) => f.status === "Finalizado" || !!f.pago || !!f.nota_id;
// Marcada para depois de hoje por repetição: ainda não é trabalho feito nem dinheiro a cobrar.
export const aindaVem = (f, hoje = hojeISO()) => ehSerie(f) && !feita(f) && f.prazo > hoje;
// O que já conta como dinheiro: fora as futuras da repetição e os orçamentos não aprovados.
export const semFuturas = (lista, hoje = hojeISO()) => lista.filter((f) => !aindaVem(f, hoje) && !ehOrcamento(f));

// Nas listas, cada horário fixo mostra só a próxima vez; a agenda mostra todas.
export function soProxima(lista, hoje = hojeISO()) {
  const primeira = {};
  for (const f of lista) if (aindaVem(f, hoje) && (!primeira[f.serie_id] || f.prazo < primeira[f.serie_id].prazo)) primeira[f.serie_id] = f;
  return lista.filter((f) => !aindaVem(f, hoje) || primeira[f.serie_id] === f);
}

// O que a pessoa escolheu no formulário → uma regra por dia da semana, com as datas.
// r: { cada, dias: { 2: "14:00", 4: "" }, fim: "sem" | "data" | "vezes", ate, vezes }
// (hora vazia = a mesma do primeiro dia). O dia da semana de `inicio` sempre entra.
export function montarRepeticao(inicio, hora, r, hoje = hojeISO()) {
  const base = diaDaSemana(inicio);
  const dias = r.cada === "mes" ? [base] : [...new Set([base, ...Object.keys(r.dias || {}).map(Number)])];
  const passo = { cada: r.cada };
  if (r.cada === "mes") passo.dia = parseISODate(inicio).getDate();
  const horarios = dias.map((d) => {
    let primeira = r.cada === "mes" ? inicio : maisDias(segundaDe(inicio), (d + 6) % 7);
    if (primeira < inicio) primeira = avancar(primeira, passo);
    return { primeira, hora: d === base ? hora : (r.dias[d] || hora) };
  }).sort((a, b) => a.primeira.localeCompare(b.primeira));

  let ate = r.fim === "data" ? r.ate : "";
  if (r.fim === "vezes") {
    const vezes = Math.min(MAX_AULAS, Math.max(1, r.vezes));
    const todas = horarios.flatMap((h) => Array.from({ length: vezes }, (_, i) => avancar(h.primeira, passo, i))).sort();
    ate = todas[vezes - 1];
  }
  const limite = maisDias(hoje > inicio ? hoje : inicio, HORIZONTE);
  return horarios.map((h) => {
    const regra = { ...passo, ate, hora: h.hora || "", v: 1 };
    const datas = [];
    for (let i = 0; i < MAX_LINHAS; i++) {
      const d = avancar(h.primeira, passo, i);
      if (d > limite || (ate && d > ate)) break;
      datas.push(d);
    }
    return { regra, datas };
  }).filter((h) => h.datas.length);
}

// Linhas novas a partir de um modelo, uma série por horário.
export async function linhasDaRepeticao(modelo, horarios, novoId = () => crypto.randomUUID(), nasce = NASCE) {
  const linhas = [];
  for (const { regra, datas } of horarios) {
    const serie_id = novoId();
    for (const dia of datas) {
      linhas.push({ ...copiaLimpa(modelo, nasce), id: await idDaOcorrencia(serie_id, regra.v, dia), prazo: dia, hora: regra.hora, serie_id, serie_dia: dia, serie_regra: regra });
    }
  }
  return linhas.sort((a, b) => a.prazo.localeCompare(b.prazo));
}

// Nome, cliente, valor e observações vão junto; pagamento, nota e etapa começam do zero.
// nasce: a etapa em que começa ("Marcado" para quem presta serviços). O pacote mensal
// (pacote.js) continua na etapa dele.
const NASCE = "Em processo";
function copiaLimpa(f, nasce) {
  return {
    client_id: f.client_id, projeto: f.projeto, valor: f.valor, obs: f.obs,
    nf: f.nf === "Não se aplica" ? f.nf : "", status: f.serie_regra?.pacote ? f.status : nasce,
    inicio: hojeISO(), status_desde: hojeISO(), prazo_ajuste: "", pago: false, pago_em: "",
  };
}

const porSerie = (freelas) => {
  const s = {};
  for (const f of freelas) if (ehSerie(f)) (s[f.serie_id] ||= []).push(f);
  for (const l of Object.values(s)) l.sort((a, b) => a.serie_dia.localeCompare(b.serie_dia));
  return s;
};
export const daSerie = (freelas, f) => (ehSerie(f) ? porSerie(freelas)[f.serie_id] || [] : []);

// O que falta marcar para a agenda continuar cheia. Parte sempre da última marcada,
// então uma aula desmarcada no meio não volta.
export async function completar(freelas, hoje = hojeISO(), nasce = NASCE) {
  const novas = [];
  for (const linhas of Object.values(porSerie(freelas))) {
    const ultima = linhas.at(-1);
    if (ultima.serie_dia >= maisDias(hoje, REFAZER)) continue;
    novas.push(...(await seguintes(ultima, maisDias(hoje, HORIZONTE), MAX_LINHAS, nasce)));
  }
  return novas.slice(0, MAX_LINHAS);
}
async function seguintes(ultima, limite, max = MAX_LINHAS, nasce = NASCE) {
  const regra = ultima.serie_regra;
  const saida = [];
  for (let i = 1; saida.length < max; i++) {
    const dia = avancar(ultima.serie_dia, regra, i);
    if (dia > limite || (regra.ate && dia > regra.ate)) break;
    saida.push({ ...copiaLimpa(ultima, nasce), id: await idDaOcorrencia(ultima.serie_id, regra.v, dia), prazo: dia, hora: regra.hora, serie_id: ultima.serie_id, serie_dia: dia, serie_regra: regra });
  }
  return saida;
}
// Antes de tirar só a última da fila, marca a seguinte; senão ela seria remarcada depois.
export async function reporUltima(freelas, f, nasce = NASCE) {
  const linhas = daSerie(freelas, f);
  return linhas.at(-1)?.id === f.id ? seguintes(f, "9999-12-31", 1, nasce) : [];
}

// Outros horários fixos do mesmo aluno com o mesmo nome (ex.: terça e quinta).
export function horariosIrmaos(freelas, f, hoje = hojeISO()) {
  if (!ehSerie(f) || !f.client_id) return [];
  const nome = f.projeto.trim().toLowerCase();
  const ids = new Set(freelas.filter((x) => ehSerie(x) && x.serie_id !== f.serie_id && x.client_id === f.client_id
    && x.projeto.trim().toLowerCase() === nome && !feita(x) && x.prazo >= hoje).map((x) => x.serie_id));
  return [...ids];
}

// As próximas que ainda podem mudar: nunca as dadas, pagas ou com nota, nem as passadas.
export function proximas(freelas, f, { irmaos = false, hoje = hojeISO() } = {}) {
  if (!ehSerie(f)) return [];
  const outros = irmaos ? horariosIrmaos(freelas, f, hoje) : [];
  return freelas.filter((x) => x.id !== f.id && ehSerie(x) && !feita(x) && x.prazo >= hoje
    && (x.serie_id === f.serie_id ? x.serie_dia > f.serie_dia : outros.includes(x.serie_id) && x.serie_dia >= f.serie_dia))
    .sort((a, b) => a.prazo.localeCompare(b.prazo));
}

// Ao apagar as próximas, quem fica guarda até quando a repetição valeu.
// Devolve [{ serie_id, serie_regra }].
export function encerrar(freelas, apagar, series = new Set(apagar.map((f) => f.serie_id))) {
  const saem = new Set(apagar.map((f) => f.id));
  return Object.entries(porSerie(freelas)).filter(([id]) => series.has(id)).map(([serie_id, linhas]) => {
    const ficam = linhas.filter((x) => !saem.has(x.id));
    return ficam.length ? { serie_id, serie_regra: { ...ficam.at(-1).serie_regra, ate: ficam.at(-1).serie_dia } } : null;
  }).filter(Boolean);
}

// ── Mudar esta e as próximas ─────────────────────────────────────────────────
const CAMPOS = ["projeto", "client_id", "valor", "obs"];
export function oQueMudou(antes, depois) {
  const campos = CAMPOS.filter((k) => (antes[k] || "") !== (depois[k] || ""));
  const dia = antes.prazo !== depois.prazo && !!depois.prazo;
  const hora = (antes.hora || "") !== (depois.hora || "");
  return { campos, dia, hora, algo: campos.length > 0 || dia || hora };
}

// Devolve { esta, outras }: a linha editada e as próximas já com a mudança.
// Só vai o que mudou nesta edição. Quem tinha sido remarcada sozinha mantém dia e hora.
export function mudarProximas(freelas, antes, depois, { irmaos = false, hoje = hojeISO() } = {}) {
  const m = oQueMudou(antes, depois);
  const comuns = Object.fromEntries(m.campos.map((k) => [k, depois[k]]));
  const velha = antes.serie_regra;
  const nova = { ...velha };
  if (m.hora) nova.hora = depois.hora || "";
  if (m.dia) {
    nova.v = (velha.v || 1) + 1;
    if (velha.cada === "mes") nova.dia = parseISODate(depois.prazo).getDate();
    if (velha.ate) nova.ate = maisDias(velha.ate, diasEntre(antes.prazo, depois.prazo)); // a data final anda junto
  }
  const esta = { ...depois, serie_regra: nova, serie_dia: m.dia ? depois.prazo : antes.serie_dia };
  const outras = proximas(freelas, antes, { irmaos, hoje }).map((x) => {
    const y = { ...x, ...comuns };
    if (x.serie_id !== antes.serie_id) return y; // outro dia da semana: não muda de dia nem de hora
    y.serie_regra = nova;
    const sozinhaNoDia = x.prazo !== x.serie_dia;
    if (m.hora && x.hora === (velha.hora || "")) y.hora = nova.hora;
    if (m.dia) {
      y.serie_dia = avancar(depois.prazo, nova, periodosEntre(antes.serie_dia, x.serie_dia, velha));
      if (!sozinhaNoDia) y.prazo = y.serie_dia;
    }
    return y;
  });
  return { esta, outras };
}


// ── Textos ──────────────────────────────────────────────────────────────────
// "toda terça", "terça, a cada 15 dias", "todo dia 5"
export function textoRepete(f) {
  if (!ehSerie(f)) return "";
  const r = f.serie_regra;
  if (r.cada === "mes") return `todo dia ${r.dia || parseISODate(f.serie_dia).getDate()}`;
  const d = diaDaSemana(f.serie_dia);
  const nome = DIAS_LONGOS[d];
  if (r.cada === "quinzena") return `${nome}, a cada 15 dias`;
  return `${d === 0 || d === 6 ? "todo" : "toda"} ${nome}`;
}
// Etiqueta nos cartões: some quando a repetição já acabou ou esta é a última.
export function etiquetaRepete(f, hoje = hojeISO()) {
  const ate = f?.serie_regra?.ate;
  return ate && (ate <= hoje || f.serie_dia >= ate) ? "" : textoRepete(f);
}
export function textoFim(regra) {
  return regra?.ate ? `até ${fmtCurto(regra.ate)}${regra.ate.slice(0, 4) !== hojeISO().slice(0, 4) ? ` de ${regra.ate.slice(0, 4)}` : ""}` : "sem data para acabar";
}
// Ainda vai aparecer mais alguma? (senão a repetição já acabou)
export const repeteAinda = (freelas, f, hoje = hojeISO()) => ehSerie(f)
  && (daSerie(freelas, f).some((x) => !feita(x) && x.prazo >= hoje && x.serie_dia > f.serie_dia) || !f.serie_regra.ate);

// "toda terça às 14:00", um por horário fixo que continua (ficha do aluno ou paciente).
export function horariosFixos(freelas, hoje = hojeISO()) {
  const horario = {};
  for (const f of freelas) if (aindaVem(f, hoje) && (!horario[f.serie_id] || f.serie_dia < horario[f.serie_id].serie_dia)) horario[f.serie_id] = f;
  return Object.values(horario).sort((a, b) => ((diaDaSemana(a.serie_dia) + 6) % 7) - ((diaDaSemana(b.serie_dia) + 6) % 7))
    .map((f) => `${textoRepete(f)}${f.serie_regra.hora ? ` às ${f.serie_regra.hora}` : ""}`);
}

// Para quem marca horário: já passou e ninguém marcou como dada.
export const paraConfirmar = (freelas, agora = new Date()) => freelas
  .filter((f) => (diasRestantes(f, agora) ?? 0) < 0)
  .sort((a, b) => (a.prazo + (a.hora || "")).localeCompare(b.prazo + (b.hora || "")));
