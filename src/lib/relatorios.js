// Planilhas e resumo para a contabilidade. Lógica pura (testada em relatorios.test.js).
import { brl, fmtDate, hojeISO, noPeriodo, soma } from "./prazos.js";
import { ehPagamento, nomeDe } from "./pacote.js";
import { gerarCSV } from "./csv.js";

function esc(v) {
  const s = String(v ?? "");
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const linha = (cols) => cols.map(esc).join(";");
const valor = (v) => String(Number(v) || 0).replace(".", ",");

// Quais projetos entram num período: pelo dia em que o dinheiro caiu
// ("recebidos") ou pelo prazo/data ("prazo").
export function projetosDoPeriodo(freelas, { de, ate, base = "recebidos" }) {
  // Aula do pacote mensal e retorno sem cobrança ficam resolvidos com valor zero: não são recebimento.
  if (base === "recebidos") return freelas.filter((f) => f.pago && Number(f.valor) > 0 && noPeriodo(f.pago_em || f.prazo, de, ate));
  return freelas.filter((f) => noPeriodo(f.prazo || f.inicio, de, ate));
}

export function notasDoPeriodo(notas, { de, ate }) {
  return notas.filter((n) => noPeriodo(n.emitida_em, de, ate));
}

// Planilha geral de projetos (mesmo formato da importação).
export function csvProjetos(freelas, clientesPorId) {
  return gerarCSV(freelas, clientesPorId);
}

// Uma linha por projeto de cada nota; nota sem projeto vira uma linha só.
export function csvNotas(notas, freelas, clientesPorId) {
  const cab = ["Tipo", "Número", "Emitida em", "Tomador", "Projeto", "Cliente do projeto", "Valor", "Pago em", "Obs da nota"];
  const linhas = [];
  for (const n of notas) {
    const itens = freelas.filter((f) => f.nota_id === n.id);
    const tomador = clientesPorId[n.client_id]?.nome || "";
    const base = [n.tipo, n.numero, fmtDate(n.emitida_em), tomador];
    if (!itens.length) linhas.push(linha([...base, "", "", "", "", n.obs]));
    for (const f of itens) {
      linhas.push(linha([...base, nomeDe(f), clientesPorId[f.client_id]?.nome || "", valor(f.valor), f.pago_em ? fmtDate(f.pago_em) : "", n.obs]));
    }
  }
  return [cab.join(";"), ...linhas].join("\n");
}

// Texto curto para mandar por email à contabilidade.
export function resumoContador({ nome, T, de, ate, freelas, notas, clientesPorId }) {
  const recebidos = projetosDoPeriodo(freelas, { de, ate, base: "recebidos" });
  const notasP = notasDoPeriodo(notas, { de, ate });
  const semNota = recebidos.filter((f) => !f.nota_id);
  const hoje = hojeISO();
  const aReceber = freelas.filter((f) => !f.pago && (ehPagamento(f) ? f.prazo <= hoje : f.status === "Finalizado"));
  const nomeC = (id) => clientesPorId[id]?.nome || `sem ${T?.cliente || "cliente"}`;
  const periodo = de || ate ? `${de ? fmtDate(de) : "início"} a ${ate ? fmtDate(ate) : "hoje"}` : "todo o histórico";

  const out = [
    `Resumo financeiro${nome ? ` de ${nome}` : ""}`,
    `Período: ${periodo}`,
    "",
    `Recebido no período: ${brl(soma(recebidos))} (${recebidos.length} ${recebidos.length === 1 ? "item" : "itens"})`,
    "",
    `${T?.notas || "Notas fiscais"} emitidas no período: ${notasP.length}`,
  ];
  for (const n of notasP) {
    const itens = freelas.filter((f) => f.nota_id === n.id);
    out.push(`  • ${n.tipo}${n.numero ? ` nº ${n.numero}` : ""}, ${fmtDate(n.emitida_em)}${n.client_id ? `, ${nomeC(n.client_id)}` : ""}: ${brl(soma(itens))}`);
  }
  if (semNota.length) {
    out.push("", `Recebido sem nota vinculada: ${brl(soma(semNota))}`);
    for (const f of semNota) out.push(`  • ${fmtDate(f.pago_em)} · ${nomeC(f.client_id)} · ${nomeDe(f)}: ${brl(f.valor)}`);
  }
  if (aReceber.length) out.push("", `Já entregue e ainda a receber (hoje): ${brl(soma(aReceber))}`);
  out.push("", "A planilha com os detalhes vai em anexo.", "", "Gerado pelo AmigoFreela.");
  return out.join("\n");
}

export function baixarCSV(nomeArquivo, csv) {
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nomeArquivo; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
