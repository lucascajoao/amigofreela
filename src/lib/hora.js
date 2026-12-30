// "Quanto vale a sua hora?": modo opcional. O questionário dá o valor mínimo da hora
// da pessoa; as horas de cada trabalho finalizado mostram quanto ele pagou por hora.
// Lógica pura, coberta por hora.test.js. É sempre uma estimativa com os números dela.
import { hojeISO, isoDe, prazoEfetivo, soma, somaCheia, valorCheio } from "./prazos.js";

// 4 semanas por mês (48 no ano): já deixa espaço para férias, feriados e semanas fracas.
export const SEMANAS_NO_MES = 4;
export const MAX_HORAS_TRABALHO = 5000;
export const MAX_HORAS_SEMANA = 100;

const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);

// Lê o que está guardado no perfil (já decifrado). null = nunca respondeu ao convite.
// Texto ilegível conta como "já respondeu": na dúvida, o app não insiste.
export function lerConfigHora(texto) {
  if (!texto) return null;
  try {
    const c = JSON.parse(texto);
    if (!c || typeof c !== "object" || Array.isArray(c)) return { ativo: false };
    return { ativo: !!c.ativo, ganho: num(c.ganho), custos: num(c.custos), horasSemana: num(c.horasSemana) };
  } catch { return { ativo: false }; }
}
export function textoConfigHora(c) {
  const r2 = (v) => Math.round(num(v) * 100) / 100;
  return JSON.stringify({ ativo: !!c.ativo, ganho: r2(c.ganho), custos: r2(c.custos), horasSemana: r2(c.horasSemana) });
}

// Valor mínimo da hora: o que precisa entrar no mês dividido pelas horas pagas do mês.
// Arredonda para cima, em reais inteiros. null se faltar resposta.
export function contaDaHora(c) {
  const ganho = num(c?.ganho), custos = num(c?.custos), horasSemana = num(c?.horasSemana);
  if (!ganho || !horasSemana) return null;
  const precisa = ganho + custos;
  const horasMes = horasSemana * SEMANAS_NO_MES;
  return { ganho, custos, horasSemana, precisa, horasMes, minimo: Math.ceil(precisa / horasMes - 1e-9) };
}

// Modo valendo de verdade: ligado e com as respostas dadas.
export const horaAtiva = (perfil) => !!(perfil?.hora?.ativo && contaDaHora(perfil.hora));

// "10" → 10 ; "1,5" → 1.5 ; "1h30" ou "1:30" → 1.5 ; "45min" → 0.75. 0 = não deu para ler.
export function lerHoras(v) {
  const s = String(v ?? "").toLowerCase().replace(/\s+/g, "").replace(/horas?|hs/g, "h").replace(/minutos?|mins?/g, "m");
  let n = 0;
  let m;
  if ((m = s.match(/^(\d+)(?:h|:)(\d{1,2})m?$/))) n = Number(m[2]) < 60 ? Number(m[1]) + Number(m[2]) / 60 : 0;
  else if ((m = s.match(/^(\d+)m$/))) n = Number(m[1]) / 60;
  else if ((m = s.match(/^(\d+(?:[.,]\d+)?)h?$/))) n = Number(m[1].replace(",", "."));
  return n > 0 && n <= MAX_HORAS_TRABALHO ? Math.round(n * 1000) / 1000 : 0;
}

// 10 → "10 h" ; 1.5 → "1h30" ; 0.75 → "45 min"
export function fmtHoras(v) {
  const total = Math.round(num(v) * 60);
  const h = Math.floor(total / 60), m = total % 60;
  if (!h) return `${m} min`;
  return m ? `${h.toLocaleString("pt-BR")}h${String(m).padStart(2, "0")}` : `${h.toLocaleString("pt-BR")} h`;
}
// Para o campo: sem ponto de milhar, que seria lido como decimal.
export const horasParaTexto = (v) => (num(v) ? fmtHoras(v).replace(" h", "").replace(".", "") : "");

// R$ por hora, sem centavos a partir de R$ 10 (abaixo disso, os centavos importam).
export const fmtPorHora = (v) => {
  const casas = v < 10 && v % 1 ? 2 : 0;
  return Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: casas, maximumFractionDigits: casas });
};

// Só entra na conta trabalho finalizado, com valor e com horas informadas.
export const entraNaConta = (f) => f.status === "Finalizado" && valorCheio(f) > 0 && num(f.horas) > 0;
export const faltaHoras = (f) => f.status === "Finalizado" && valorCheio(f) > 0 && !num(f.horas);
export const porHora = (f) => (entraNaConta(f) ? valorCheio(f) / num(f.horas) : null);
// Compara o valor como ele aparece na tela, para "R$ 50" nunca ficar abaixo de "R$ 50".
export const abaixoDoMinimo = (v, minimo) => Math.round(v) < minimo;

const recente = (a, b) => (prazoEfetivo(b) || b.pago_em || "").localeCompare(prazoEfetivo(a) || a.pago_em || "");

// Quanto os trabalhos pagaram por hora: geral, por cliente e um a um.
// As médias são ponderadas: soma dos valores dividida pela soma das horas.
export function analiseDasHoras(freelas, minimo) {
  const contam = freelas.filter(entraNaConta).sort(recente);
  const grupo = (lista) => {
    const horas = lista.reduce((a, f) => a + num(f.horas), 0);
    return { quantos: lista.length, horas, valor: somaCheia(lista), porHora: horas ? somaCheia(lista) / horas : null };
  };
  const ids = [...new Set(contam.map((f) => f.client_id || ""))];
  return {
    ...grupo(contam),
    abaixo: contam.filter((f) => abaixoDoMinimo(porHora(f), minimo)).length,
    clientes: ids.map((id) => ({ id, ...grupo(contam.filter((f) => (f.client_id || "") === id)) })).sort((a, b) => b.porHora - a.porHora),
    trabalhos: contam,
    semHoras: freelas.filter(faltaHoras).sort(recente),
  };
}

// Quanto entrou por mês, em média, nos 3 últimos meses completos. null se nada entrou.
export function mediaRecebida(freelas, agora = new Date()) {
  const de = isoDe(new Date(agora.getFullYear(), agora.getMonth() - 3, 1));
  const ate = `${hojeISO(agora).slice(0, 7)}-01`;
  const total = soma(freelas.filter((f) => { const d = f.pago ? f.pago_em || f.prazo || "" : ""; return d >= de && d < ate; }));
  return total > 0 ? total / 3 : null;
}

// Última duração do mesmo cliente, para não digitar de novo a cada sessão ou aula.
export function horasDaUltimaVez(freelas, f) {
  const r = freelas.filter((x) => x.id !== f.id && num(x.horas) && x.client_id && x.client_id === f.client_id && x.projeto.trim().toLowerCase() === f.projeto.trim().toLowerCase()).sort(recente)[0];
  return r ? r.horas : null;
}

// ── Convite ─────────────────────────────────────────────────────────────────
const MEIO_DIA = 12 * 3600 * 1000;
// Só para quem ainda não respondeu e não acabou de criar a conta.
export function mostrarConviteHora(perfil, agora = Date.now()) {
  if (!perfil?.nome || !perfil.created_at || perfil.hora) return false;
  return agora - new Date(perfil.created_at).getTime() > MEIO_DIA;
}

// Como o app chama a pessoa. Vem da escolha dela; nunca do nome.
export const TRATAMENTOS = [["amigo", "Amigo"], ["amiga", "Amiga"], ["neutro", "Neutro"]];
export function perguntaDaHora(tratamento) {
  const quem = { amigo: "Amigo, q", amiga: "Amiga, q" }[tratamento] || "Q";
  return `${quem}uer saber quanto vale a sua hora?`;
}
