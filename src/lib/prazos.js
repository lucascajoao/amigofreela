// Lógica pura de prazos, valores e datas — sem React, sem Supabase.
// Coberta por testes em prazos.test.js.

export const STATUSES = ["Em processo", "Validação", "Ajustes", "Finalizado"];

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
// em Validação (está com o cliente) e em Finalizado.
export function diasRestantes(f, agora = new Date()) {
  if (f.status === "Validação" || f.status === "Finalizado") return null;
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
  if (f.status === "Validação") return "suspenso";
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
