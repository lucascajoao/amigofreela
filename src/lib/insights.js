// Contas que ajudam a pessoa a receber e a ver o resultado do próprio trabalho:
// mensagem de cobrança, previsão de entrada, como cada cliente paga e a
// retrospectiva do ano. Lógica pura, coberta por insights.test.js.
import { ehPacote, ehPagamento, mesDoPacote } from "./pacote.js";
import { ehParcela, nomeDoTrabalho, qualParcela } from "./parcelas.js";
import { brl, diasDesde, ehOrcamento, fmtDate, hojeLocal, isoDe, parseISODate, prazoEfetivo, primeiroNome, soma } from "./prazos.js";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

// Mensagem educada para lembrar o cliente de um pagamento. A pessoa revisa antes de mandar.
export function mensagemCobranca(f, { cliente, perfil, T = {}, agora = new Date() } = {}) {
  const item = T.item || "projeto";
  const g = T.g || "o";
  const quem = cliente?.nome ? `Oi, ${primeiroNome(cliente.nome)}, tudo bem?` : "Oi, tudo bem?";
  const entrega = prazoEfetivo(f);
  const dias = entrega ? diasDesde(entrega, agora) : null;
  const quando = entrega && dias !== null && dias >= 0 ? `, ${T.entregue || "entregue"} em ${fmtDate(entrega)}` : "";
  const valor = Number(f.valor) > 0 ? ` no valor de ${brl(f.valor)}` : "";
  const assinatura = perfil?.nome ? `\n\n${primeiroNome(perfil.nome)}` : "";
  const doQue = ehPacote(f) ? `do pacote de ${mesDoPacote(f)}, com vencimento em ${fmtDate(f.prazo)}`
    : ehParcela(f) ? `da ${qualParcela(f)} d${g} ${item} "${nomeDoTrabalho(f)}", com vencimento em ${fmtDate(f.prazo)}` : `d${g} ${item} "${f.projeto}"${quando}`;
  return `${quem}\n\nPassando para lembrar do pagamento ${doQue}${valor}. `
    + `Se já foi feito, me avisa que eu atualizo aqui. Se precisar de algum dado para o pagamento, é só me falar.\n\nUm abraço!${assinatura}`;
}

// Quanto pode entrar nos próximos 30 dias: o que já foi entregue e falta pagar,
// mais o que ainda está em andamento com prazo até daqui a 30 dias.
export function previsaoEntrada(freelas, agora = new Date(), dias = 30) {
  const hoje = hojeLocal(agora);
  const limite = isoDe(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + dias));
  const aReceber = freelas.filter((f) => !f.pago && !ehOrcamento(f) && Number(f.valor) > 0);
  const entregues = aReceber.filter((f) => f.status === "Finalizado");
  const emAndamento = aReceber.filter((f) => f.status !== "Finalizado" && prazoEfetivo(f) && prazoEfetivo(f) <= limite);
  return {
    total: soma(entregues) + soma(emAndamento),
    entregues: soma(entregues),
    emAndamento: soma(emAndamento),
    ate: limite,
    quantos: entregues.length + emAndamento.length,
  };
}

// Como um cliente costuma pagar: dias entre a entrega (prazo) e o pagamento,
// e há quanto tempo está devendo o que já foi entregue. Quem tem pacote mensal paga pelo
// vencimento dele (porPacote), não por aula. As parcelas contam cada uma pelo seu vencimento.
export function comoPaga(freelas, clientId, agora = new Date()) {
  const todos = freelas.filter((f) => f.client_id === clientId);
  const parcelados = new Set(todos.filter(ehParcela).map((f) => f.serie_id)); // o pagamento está nas parcelas
  const dele = todos.some(ehPacote) ? todos.filter(ehPagamento) : todos.filter((f) => !parcelados.has(f.id));
  const porPacote = dele.length > 0 && dele.every(ehPagamento);
  const intervalos = dele
    .filter((f) => f.pago && f.pago_em && prazoEfetivo(f))
    .map((f) => Math.round((parseISODate(f.pago_em) - parseISODate(prazoEfetivo(f))) / 86400000))
    .filter((d) => Number.isFinite(d) && d >= 0 && d <= 365)
    .sort((a, b) => a - b);
  const mediana = intervalos.length ? intervalos[Math.floor((intervalos.length - 1) / 2)] : null;
  const devendo = dele
    .filter((f) => (f.status === "Finalizado" || ehPagamento(f)) && !f.pago && prazoEfetivo(f))
    .map((f) => ({ d: diasDesde(prazoEfetivo(f), agora), tipo: ehPacote(f) ? "pacote" : ehParcela(f) ? "parcela" : "trabalho" }))
    .filter(({ d }) => d !== null && d > 0)
    .sort((a, b) => b.d - a.d);
  return {
    diasTipicos: intervalos.length >= 2 ? mediana : null,
    pagamentos: intervalos.length,
    porPacote,
    devendoHa: devendo[0]?.d ?? null,
    devendoTipo: devendo[0]?.tipo || "",
  };
}

// Retrospectiva do ano, pelos pagamentos que caíram no ano.
export function retrospectiva(freelas, clientesPorId, ano = String(new Date().getFullYear())) {
  const pagos = freelas.filter((f) => f.pago && (f.pago_em || f.prazo || "").startsWith(ano));
  const meses = Array(12).fill(0);
  for (const f of pagos) meses[Number((f.pago_em || f.prazo).slice(5, 7)) - 1] += Number(f.valor) || 0;
  const total = meses.reduce((a, b) => a + b, 0);
  const iMelhor = total ? meses.indexOf(Math.max(...meses)) : -1;
  const porCliente = {};
  for (const f of pagos) if (f.client_id) porCliente[f.client_id] = (porCliente[f.client_id] || 0) + (Number(f.valor) || 0);
  const [topId, topValor] = Object.entries(porCliente).sort((a, b) => b[1] - a[1])[0] || [];
  const entregues = freelas.filter((f) => f.status === "Finalizado" && (prazoEfetivo(f) || f.pago_em || "").startsWith(ano)).length;
  const clientesNoAno = new Set(freelas.filter((f) => f.client_id && (prazoEfetivo(f) || "").startsWith(ano)).map((f) => f.client_id)).size;
  return {
    ano,
    total,
    melhorMes: iMelhor >= 0 ? { nome: MESES[iMelhor], valor: meses[iMelhor] } : null,
    topCliente: topId && clientesPorId[topId] ? { nome: clientesPorId[topId].nome, valor: topValor } : null,
    entregues,
    clientes: clientesNoAno,
    meses,
  };
}

// A retrospectiva aparece em Hoje no fim do ano e no começo do seguinte.
export function epocaDeRetrospectiva(agora = new Date()) {
  const m = agora.getMonth();
  if (m === 11 && agora.getDate() >= 10) return String(agora.getFullYear());
  if (m === 0 && agora.getDate() <= 20) return String(agora.getFullYear() - 1);
  return null;
}

