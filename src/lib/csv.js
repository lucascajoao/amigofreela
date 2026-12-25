// Exportação e importação em CSV, no mesmo formato nos dois sentidos.
import { STATUSES, STATUSES_SERVICO } from "./prazos.js";
import { lerHoras } from "./hora.js";

export const CABECALHO = ["Cliente", "Projeto", "Início", "Prazo", "Prazo ajuste", "Valor", "Status", "Pago", "Pago em", "NF", "Obs", "Horas"];

function esc(v) {
  const s = String(v ?? "");
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function gerarCSV(freelas, clientesPorId) {
  const linhas = freelas.map((f) =>
    [
      clientesPorId[f.client_id]?.nome || "",
      f.projeto,
      f.inicio,
      f.prazo,
      f.prazo_ajuste,
      String(f.valor).replace(".", ","),
      f.status,
      f.pago ? "Sim" : "Não",
      f.pago_em || "",
      f.nf,
      f.obs,
      f.horas ? String(f.horas).replace(".", ",") : "",
    ].map(esc).join(";")
  );
  return [CABECALHO.join(";"), ...linhas].join("\n");
}

// Lê CSV separado por ; ou , (detecta pelo cabeçalho), com aspas.
export function lerCSV(texto) {
  const limpo = texto.replace(/^﻿/, "").replace(/\r\n?/g, "\n").trim();
  if (!limpo) return [];
  const cab = limpo.split("\n")[0];
  const sep = (cab.match(/;/g) || []).length >= (cab.match(/,/g) || []).length ? ";" : ",";
  const linhas = [];
  let campo = "", linha = [], aspas = false;
  for (let i = 0; i < limpo.length; i++) {
    const ch = limpo[i];
    if (aspas) {
      if (ch === '"' && limpo[i + 1] === '"') { campo += '"'; i++; }
      else if (ch === '"') aspas = false;
      else campo += ch;
    } else if (ch === '"') aspas = true;
    else if (ch === sep) { linha.push(campo); campo = ""; }
    else if (ch === "\n") { linha.push(campo); linhas.push(linha); linha = []; campo = ""; }
    else campo += ch;
  }
  linha.push(campo);
  linhas.push(linha);
  return linhas;
}

function dataISO(v) {
  const s = String(v || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
}

function numero(v) {
  const s = String(v || "").replace(/[R$\s]/g, "");
  if (!s) return 0;
  // "1.320,50" → 1320.50 ; "1320.5" → 1320.5
  const n = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  return Number(n) || 0;
}

// A coluna NF da planilha pode vir de vários jeitos; o banco só aceita estes.
export function normalizarNF(v) {
  const t = String(v || "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (!t) return "";
  if (/^(a emitir|emitir|pendente|falta|nao emitida)$/.test(t)) return "A emitir";
  if (/^(emitida|emitido|sim|s|ok|feita|enviada)$/.test(t)) return "Emitida";
  if (/^(nao se aplica|n\/a|na|nao|n|sem nf|-)$/.test(t)) return "Não se aplica";
  return "";
}

// Converte as linhas em projetos { cliente, projeto, ... } prontos para salvar.
// inicial: etapa de quem não diz a sua. As etapas de serviço só valem para quem presta serviços.
export function linhasParaFreelas(linhas, inicial = "Em processo") {
  const aceitas = STATUSES_SERVICO.includes(inicial) ? [...STATUSES, ...STATUSES_SERVICO] : STATUSES;
  const [cab, ...resto] = linhas;
  const idx = (nome) => cab.findIndex((c) => c.trim().toLowerCase() === nome.toLowerCase());
  const col = Object.fromEntries(CABECALHO.map((c) => [c, idx(c)]));
  if (col.Projeto < 0) throw new Error("A planilha precisa de uma coluna \"Projeto\".");
  const get = (l, c) => (col[c] >= 0 ? (l[col[c]] || "").trim() : "");
  return resto
    .filter((l) => get(l, "Projeto"))
    .map((l) => {
      const st = get(l, "Status");
      return {
        cliente: get(l, "Cliente"),
        projeto: get(l, "Projeto"),
        inicio: dataISO(get(l, "Início")),
        prazo: dataISO(get(l, "Prazo")),
        prazo_ajuste: dataISO(get(l, "Prazo ajuste")),
        valor: numero(get(l, "Valor")),
        status: aceitas.includes(st) ? st : inicial,
        pago: /^(sim|s|true|1|pago)$/i.test(get(l, "Pago")),
        pago_em: dataISO(get(l, "Pago em")),
        nf: normalizarNF(get(l, "NF")),
        obs: get(l, "Obs"),
        horas: lerHoras(get(l, "Horas")),
      };
    });
}
