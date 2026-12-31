// Pacote mensal: a pessoa cobra um valor fechado por mês, não importa quantas aulas dê.
// Vale para aulas e para a saúde (sessões, consultas); as telas usam as palavras de cada um.
// Lógica pura, coberta por pacote.test.js.
//
// Cada mês é uma linha comum em `freelances`, numa repetição mensal (serie.js) com
// `pacote: true` na regra. Assim o pagamento, a nota, a cobrança e o modo sem internet já
// funcionam, e o banco não precisa mudar. O que é próprio dele:
//   - fica sempre na etapa "Validação" (esperando o cliente): não é uma aula, então não
//     entra na agenda, nas listas de aulas nem nos avisos de prazo;
//   - a aula sem valor de um aluno com pacote faz parte dele e não tem o que cobrar.
//     Aula com valor continua sendo cobrada à parte (uma aula extra, por exemplo).
import { diasRestantes, fmtCurto, hojeISO, nomeMes, parseISODate } from "./prazos.js";
import { aindaVem, ehSerie, feita, linhasDaRepeticao, montarRepeticao, mudarProximas } from "./serie.js";
import { ehParcela, parcelamentoQueCobre } from "./parcelas.js";
import { retornoGratis } from "./profissoes.js";

export const ETAPA_PACOTE = "Validação";
export const NOME_PACOTE = "Pacote mensal";

export const ehPacote = (f) => !!f?.serie_regra?.pacote;
// Linhas que são só um pagamento com vencimento (mês do pacote ou parcela), não um trabalho.
export const ehPagamento = (f) => ehPacote(f) || ehParcela(f);
export const pacotesDe = (freelas, clientId) => freelas.filter((f) => ehPacote(f) && f.client_id === clientId)
  .sort((a, b) => a.prazo.localeCompare(b.prazo));

// "janeiro" (com o ano, se for outro) e "Pacote de janeiro".
export function mesDoPacote(f, hoje = hojeISO()) {
  const [mes, ano] = nomeMes(f.serie_dia.slice(0, 7)).toLowerCase().split(" de ");
  return ano === hoje.slice(0, 4) ? mes : `${mes} de ${ano}`;
}
export const nomeDe = (f) => (ehPacote(f) ? `Pacote de ${mesDoPacote(f)}` : f.projeto);

const diasAteVencer = (f, agora) => diasRestantes({ prazo: f.prazo, status: "" }, agora) ?? 0;
export const venceu = (f, agora = new Date()) => !f.pago && diasAteVencer(f, agora) <= 0;

export function situacaoPacote(f, agora = new Date()) {
  if (f.pago) return { texto: f.pago_em ? `Pago em ${fmtCurto(f.pago_em)}` : "Pago", tom: "feito" };
  const d = diasAteVencer(f, agora);
  if (d < 0) return { texto: `venceu há ${-d} ${d === -1 ? "dia" : "dias"}`, tom: "cobrar" };
  if (d === 0) return { texto: "vence hoje", tom: "cobrar" };
  return { texto: d === 1 ? "vence amanhã" : `vence em ${fmtCurto(f.prazo)}`, tom: "neutro" };
}

// O pacote que está valendo para o aluno, ou null.
//   mes: o próximo mês em aberto (ou o último, se já estiver tudo pago)
//   ate: "" = sem data para acabar
export function pacoteAtual(freelas, clientId, hoje = hojeISO()) {
  if (!clientId) return null;
  const meses = pacotesDe(freelas, clientId);
  const ativos = meses.filter((f) => aindaVem(f, hoje) || !f.serie_regra.ate || f.serie_regra.ate >= hoje);
  if (!ativos.length) return null;
  const mes = ativos.find((f) => !f.pago && f.prazo >= hoje) || ativos.at(-1);
  return { mes, valor: mes.valor, dia: mes.serie_regra.dia || parseISODate(mes.serie_dia).getDate(), ate: mes.serie_regra.ate };
}

// Até que mês os pacotes de cada aluno cobrem as aulas: { [client_id]: "2027-03" | "9999" }.
export function coberturas(freelas) {
  const ate = {};
  for (const f of freelas) {
    if (!ehPacote(f) || !f.client_id) continue;
    const fim = f.serie_regra.ate ? f.serie_regra.ate.slice(0, 7) : "9999";
    if (fim > (ate[f.client_id] || "")) ate[f.client_id] = fim;
  }
  return ate;
}
export const estaNoPacote = (f, cobre) => !ehPacote(f) && !f.parcelado && !!f.client_id && !(Number(f.valor) > 0)
  && !!cobre[f.client_id] && (f.prazo || hojeISO()).slice(0, 7) <= cobre[f.client_id];
// Marca as aulas que fazem parte de um pacote, para as telas não precisarem procurar.
// comParcelas: as sem valor durante um pagamento parcelado também já estão combinadas
// (porParcela guarda de qual trabalho).
export function marcarNoPacote(freelas, comParcelas = false) {
  const cobre = coberturas(freelas);
  const parcelados = comParcelas ? freelas.filter((f) => f.parcelado) : [];
  if (!Object.keys(cobre).length && !parcelados.length) return freelas;
  return freelas.map((f) => {
    if (estaNoPacote(f, cobre)) return { ...f, noPacote: true };
    const p = parcelados.length ? parcelamentoQueCobre(parcelados, f) : null;
    return p ? { ...f, noPacote: true, porParcela: { id: p.id, projeto: p.projeto } } : f;
  });
}
export const ondeEstaPago = (f) => (f.porParcela ? "nas parcelas" : "no pacote");

// Nada a cobrar por este item: aula do pacote, retorno sem valor ou trabalho cujo pagamento
// está nas parcelas. Ao ser feito, já fica resolvido.
export const semCobranca = (T, f) => !!f?.noPacote || !!f?.parcelado || retornoGratis(T, f);

// ── Criar ───────────────────────────────────────────────────────────────────
export function linhasDoPacote({ client_id, valor, primeiro }, hoje = hojeISO(), novoId) {
  const horarios = montarRepeticao(primeiro, "", { cada: "mes", dias: {}, fim: "sem" }, hoje)
    .map((h) => ({ ...h, regra: { ...h.regra, pacote: true } }));
  return linhasDaRepeticao({ client_id, projeto: NOME_PACOTE, valor, obs: "", nf: "" }, horarios, novoId, ETAPA_PACOTE);
}

// O que já existe do aluno e muda quando o pacote começa.
//   comValor    próximas aulas com valor: seriam cobradas duas vezes
//   dadas       aulas já dadas sem valor, que estavam em "falta receber"
//   mensalidade o item mensal que a pessoa usava no lugar do pacote ("Mensalidade", "Pacote de aulas")
const PARECE_MENSALIDADE = /mensal|pacote/i;
export function antesDoPacote(freelas, clientId, primeiro, hoje = hojeISO()) {
  const dele = freelas.filter((f) => f.client_id === clientId && !ehPagamento(f) && !f.parcelado);
  const mensais = dele.filter((f) => ehSerie(f) && f.serie_regra.cada === "mes" && f.valor > 0 && PARECE_MENSALIDADE.test(f.projeto) && !feita(f) && f.prazo >= hoje)
    .sort((a, b) => a.prazo.localeCompare(b.prazo));
  const mensalidade = mensais.length ? { proxima: mensais[0], saem: mensais.filter((f) => !primeiro || f.prazo.slice(0, 7) >= primeiro.slice(0, 7)) } : null;
  const de = primeiro && `${primeiro.slice(0, 7)}-01` > hoje ? `${primeiro.slice(0, 7)}-01` : hoje;
  return {
    mensalidade,
    comValor: dele.filter((f) => f.valor > 0 && !feita(f) && f.prazo >= de && !mensais.includes(f)),
    dadas: dele.filter((f) => !(f.valor > 0) && f.status === "Finalizado" && !f.pago),
  };
}

// ── Mudar e encerrar ────────────────────────────────────────────────────────
// daqui: true muda este mês e os próximos; false, só este. Devolve { esta, outras }.
export function mudarPacote(freelas, mes, { valor, prazo }, daqui, hoje = hojeISO()) {
  const depois = { ...mes, valor, prazo };
  return daqui ? mudarProximas(freelas, mes, depois, { hoje }) : { esta: depois, outras: [] };
}
// Meses que saem ao encerrar: os que ainda não venceram nem foram pagos, menos os até `ultimo`.
export const mesesQueSaem = (freelas, clientId, ultimo = "", hoje = hojeISO()) => pacotesDe(freelas, clientId)
  .filter((f) => aindaVem(f, hoje) && (!ultimo || f.prazo > ultimo));
