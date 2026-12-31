// Lógica pura de prazos, valores e datas — sem React, sem Supabase.
// Coberta por testes em prazos.test.js.

export const STATUSES = ["Em processo", "Validação", "Ajustes", "Finalizado"];
// Só para quem presta serviços (v20): antes de o trabalho começar.
export const STATUSES_SERVICO = ["Orçamento", "Marcado"];

// Orçamento que o cliente ainda não aprovou: não é dinheiro a receber nem tem prazo correndo.
export const ehOrcamento = (f) => f.status === "Orçamento" && !f.pago;
export const semOrcamentos = (lista) => lista.filter((f) => !ehOrcamento(f));

// Converte "AAAA-MM-DD" em data LOCAL. `new Date("2026-04-24")` seria meia-noite
// UTC, que no Brasil vira o dia anterior e desloca todos os prazos em 1 dia.
export function parseISODate(iso) {
  if (!iso) return null;
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

export function hojeLocal(agora = new Date()) {
  return new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
}

// Em Ajustes vale o novo prazo; nos demais, o prazo original.
export function prazoEfetivo(f) {
  if (f.status === "Ajustes" && f.prazo_ajuste) return f.prazo_ajuste;
  return f.prazo || "";
}

// Dias até o prazo efetivo. null quando o prazo não corre:
// em Orçamento e Validação (está com o cliente) e em Finalizado.
export function diasRestantes(f, agora = new Date()) {
  if (f.status === "Validação" || f.status === "Orçamento" || f.status === "Finalizado") return null;
  const p = parseISODate(prazoEfetivo(f));
  if (!p) return null;
  return Math.round((p - hojeLocal(agora)) / 86400000);
}

export function isAtrasado(f, agora = new Date()) {
  const d = diasRestantes(f, agora);
  return d !== null && d < 0;
}

export function isConcluido(f) {
  return f.status === "Finalizado" && !!f.pago;
}

export function urgencia(f, agora = new Date()) {
  if (f.status === "Finalizado") return "done";
  if (f.status === "Validação" || f.status === "Orçamento") return "suspenso";
  const d = diasRestantes(f, agora);
  if (d === null) return "ok";
  if (d < 0) return "atrasado";
  if (d <= 2) return "critico";
  if (d <= 5) return "urgente";
  return "ok";
}

export function brl(v) {
  return Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function fmtDate(iso) {
  if (!iso) return "—";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

export function mesKey(iso) {
  return iso ? String(iso).slice(0, 7) : "";
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export function nomeMes(ym) {
  if (!ym) return "";
  const [y, m] = ym.split("-").map(Number);
  const mes = MESES[m - 1];
  return `${mes[0].toUpperCase()}${mes.slice(1)} de ${y}`;
}

export function saudacao(agora = new Date()) {
  const h = agora.getHours();
  if (h >= 5 && h < 12) return { texto: "Bom dia", emoji: "☀️" };
  if (h >= 12 && h < 18) return { texto: "Boa tarde", emoji: "🌤️" };
  return { texto: "Boa noite", emoji: "🌙" };
}

export function primeiroNome(nome) {
  return nome ? nome.trim().split(/\s+/)[0] : "";
}

export function diasDeTeste(trialEndsAt, agora = new Date()) {
  if (!trialEndsAt) return null;
  const fim = new Date(trialEndsAt);
  return Math.max(0, Math.ceil((fim - agora) / 86400000));
}

// ── v6: textos e resumos usados pelas telas ─────────────────────────────────

export function isoDe(d) {
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
}

export function hojeISO(agora = new Date()) {
  return isoDe(agora);
}

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const DIAS_SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

export function fmtCurto(iso) {
  const d = parseISODate(iso);
  return d ? `${d.getDate()} ${MESES_CURTOS[d.getMonth()]}` : "—";
}

export function mesCurto(ym) {
  if (!ym) return "";
  const [, m] = ym.split("-").map(Number);
  return MESES_CURTOS[m - 1];
}

export function dataLonga(agora = new Date()) {
  return `${DIAS_SEMANA[agora.getDay()]}, ${agora.getDate()} de ${MESES[agora.getMonth()]}`;
}

export function diasDesde(iso, agora = new Date()) {
  const d = parseISODate(iso);
  if (!d) return null;
  return Math.round((hojeLocal(agora) - d) / 86400000);
}

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// Uma frase curta sobre onde o projeto está, e o "tom" para colorir.
// T: vocabulário da profissão (profissoes.js); sem ele, usa o de freelancer.
export function situacao(f, agora = new Date(), T = {}) {
  const nome = T.entregaDe?.[f.status] ?? (T.entrega || "entrega"); // "entrega", "serviço", "termina"
  const entrega = nome ? `${nome} ` : "";
  if (f.status === "Finalizado") {
    return f.pago ? { texto: "Concluído e pago", tom: "feito" } : { texto: T.feito || "Entregue · falta receber", tom: "cobrar" };
  }
  if (f.status === "Orçamento") {
    // Com visita marcada, o que importa é o dia dela; depois, há quanto tempo o cliente não responde.
    const visita = parseISODate(f.prazo) ? Math.round((parseISODate(f.prazo) - hojeLocal(agora)) / 86400000) : -1;
    if (visita >= 0) return { texto: `visita ${visita === 0 ? "hoje" : visita === 1 ? "amanhã" : fmtCurto(f.prazo)}${f.hora ? ` · ${f.hora}` : ""}`, tom: "suspenso" };
    const n = diasDesde(f.status_desde, agora);
    return { texto: n > 0 ? `esperando resposta há ${plural(n, "dia", "dias")}` : "esperando resposta", tom: "suspenso" };
  }
  if (f.status === "Validação") {
    const n = diasDesde(f.status_desde, agora);
    const rot = T?.status?.["Validação"] || "Com o cliente";
    return { texto: n > 0 ? `${rot} há ${plural(n, "dia", "dias")}` : rot, tom: "suspenso" };
  }
  const d = diasRestantes(f, agora);
  const pre = f.status === "Ajustes" ? `${T?.status?.Ajustes || "Ajustes"}: ` : "";
  if (d === null) return { texto: `${pre}sem data`, tom: "neutro" };
  if (d < 0) return { texto: `${pre}${plural(-d, "dia", "dias")} ${T.atraso || "de atraso"}`, tom: "atraso" };
  if (d === 0) return { texto: `${pre}${entrega}hoje`, tom: "atraso" };
  if (d === 1) return { texto: `${pre}${entrega}amanhã`, tom: "perto" };
  if (d <= 5) return { texto: `${pre}faltam ${d} dias`, tom: "perto" };
  return { texto: `${pre}${entrega}${fmtCurto(prazoEfetivo(f))}`, tom: "ok" };
}

// Trabalho parcelado (parcelas.js) guarda o total no resumo; os outros, no próprio valor.
export const valorCheio = (f) => (f?.parcelado ? f.parcelado.total : Number(f?.valor) || 0);
export const somaCheia = (lista) => lista.reduce((a, f) => a + valorCheio(f), 0);

export const soma = (lista) => lista.reduce((a, f) => a + (Number(f.valor) || 0), 0);

// O que cada status pede como próximo passo (usado na tela do projeto).
export function proximosPassos(f, T) {
  if (T?.passos) return T.passos[f.status] || [["Em processo", "Reabrir"]];
  switch (f.status) {
    case "Em processo": return [["Validação", "Enviei para o cliente validar"], ["Finalizado", "Entreguei a versão final"]];
    case "Validação": return [["Finalizado", "Cliente aprovou"], ["Ajustes", "Voltou com ajustes"]];
    case "Ajustes": return [["Validação", "Reenviei para validação"], ["Finalizado", "Entreguei a versão final"]];
    default: return [["Em processo", "Reabrir projeto"]];
  }
}

// Filtra por período (AAAA-MM-DD, inclusive) usando uma data do projeto.
export function noPeriodo(iso, de, ate) {
  if (!iso) return false;
  const d = String(iso).slice(0, 10);
  return (!de || d >= de) && (!ate || d <= ate);
}

// Totais por mês (AAAA-MM) do prazo, para o gráfico do financeiro.
export function porMes(freelas, quantos = 6, agora = new Date()) {
  const meses = [];
  for (let i = quantos - 1; i >= 0; i--) {
    const d = new Date(agora.getFullYear(), agora.getMonth() - i, 1);
    meses.push(isoDe(d).slice(0, 7));
  }
  return meses.map((m) => {
    const doMes = freelas.filter((f) => mesKey(f.prazo) === m);
    const recebido = soma(doMes.filter((f) => f.pago));
    return { mes: m, total: soma(doMes), recebido, aReceber: soma(doMes) - recebido, itens: doMes };
  });
}

// "1.200,50" → 1200.5 ; "2.000" → 2000 ; "990" → 990 ; "128.5" → 128.5
export function lerValor(v) {
  const s = String(v ?? "").replace(/[R$\s]/g, "");
  if (!s) return 0;
  const milhar = /^\d{1,3}(\.\d{3})+$/.test(s); // ponto de milhar, sem centavos
  const n = s.includes(",") || milhar ? s.replace(/\./g, "").replace(",", ".") : s;
  return Number(n) || 0;
}

export function valorParaTexto(v) {
  const n = Number(v);
  if (!v && v !== 0) return "";
  if (!n) return "";
  return n.toLocaleString("pt-BR", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
}

// R$ sem centavos quando redondo: bom para números grandes.
export function brlCurto(v) {
  const n = Number(v || 0);
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
}

// Mesmo prazo: pelo nome, com "Material 2" antes de "Material 10".
export const compararPorNome = (a, b) => (a.projeto || "").localeCompare(b.projeto || "", "pt-BR", { numeric: true });

// Ordem "por prazo": primeiro o que está correndo (mais urgente antes),
// depois o que está com o cliente, depois sem prazo, e por fim os finalizados.
export function compararPorPrazo(a, b, agora = new Date()) {
  const grupo = (f) => (f.status === "Finalizado" ? 3 : f.status === "Validação" || f.status === "Orçamento" ? 1 : diasRestantes(f, agora) === null ? 2 : 0);
  const ga = grupo(a), gb = grupo(b);
  if (ga !== gb) return ga - gb;
  if (ga === 3) return (prazoEfetivo(b) || "").localeCompare(prazoEfetivo(a) || "") || compararPorNome(a, b);
  return (prazoEfetivo(a) || "9").localeCompare(prazoEfetivo(b) || "9") || compararPorNome(a, b);
}
