// Lembretes do app de celular: decide O QUE avisar e QUANDO, a partir dos dados.
// Lógica pura (sem Capacitor): quem agenda no aparelho é lembretesCelular.js.
// Os lembretes são agendados no próprio celular: o conteúdo não passa por servidor.
import { brl, diasRestantes, ehOrcamento, hojeLocal, parseISODate, prazoEfetivo } from "./prazos.js";
import { ehPacote, ehPagamento, mesDoPacote } from "./pacote.js";
import { nomeDoTrabalho, qualParcela } from "./parcelas.js";
import { limiteMei, fechamentoDoAno } from "../telas/Dinheiro.jsx";

export const PREFS_PADRAO = {
  ativo: true,
  hora: 8, // hora dos avisos do dia
  prazos: true, // entregas, atendimentos, aulas
  cobrancas: true,
  notas: true,
  resumo: true, // resumo da semana, na segunda
  mei: true,
};

const CHAVE = "amigofreela-lembretes";
export function lerPrefs() {
  try { return { ...PREFS_PADRAO, ...JSON.parse(localStorage.getItem(CHAVE) || "{}") }; }
  catch { return { ...PREFS_PADRAO }; }
}
export function salvarPrefs(p) {
  try { localStorage.setItem(CHAVE, JSON.stringify(p)); } catch { /* sem espaço: segue */ }
}

const DIAS_A_FRENTE = 30;
const NF_PENDENTE = (f) => f.nf === "A emitir";
const MAXIMO = 60; // o Android aceita mais, mas 60 sobra para um mês
const DIAS_COBRANCA = [7, 15, 30];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

const em = (dia, hora, minuto = 0) => new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), hora, minuto);
const maisDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
// "08:30" → "8h30"; "14:00" → "14h"
const horaDe = (f) => {
  if (!f.hora) return "";
  const [h, m] = f.hora.split(":").map(Number);
  return `${h}h${m ? String(m).padStart(2, "0") : ""}`;
};

// Id numérico estável (o celular identifica cada lembrete por número).
function idDe(texto) {
  let h = 0;
  for (const c of texto) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
  return Math.abs(h) % 2147483647 || 1;
}

// Profissional da saúde: nada de nome de paciente na tela bloqueada.
const comQuem = (T, f, clientesPorId) => {
  if (T.id === "saude") return "";
  const c = clientesPorId[f.client_id];
  return c ? c.nome : "";
};

export function planejarLembretes(dados, T, prefs = PREFS_PADRAO, agora = new Date()) {
  if (!prefs.ativo) return [];
  const { freelas = [], clientes = [] } = dados || {};
  const hoje = hojeLocal(agora);
  const limite = maisDias(hoje, DIAS_A_FRENTE);
  const clientesPorId = Object.fromEntries(clientes.map((c) => [c.id, c]));
  const lista = [];
  const add = (chave, quando, titulo, texto, rota, extra = {}) => {
    if (quando <= agora || quando > limite) return;
    lista.push({ id: idDe(chave), chave, quando, titulo, texto, rota, ...extra });
  };
  const abertos = freelas.filter((f) => f.status !== "Finalizado" && !ehOrcamento(f) && !ehPagamento(f));

  // ── Prazos / agenda ────────────────────────────────────────────────────────
  if (prefs.prazos) {
    if (T.agenda) {
      // Na véspera, às 20h: quantos atendimentos/aulas e o primeiro horário.
      const porDia = {};
      for (const f of abertos) { const p = prazoEfetivo(f); if (p) (porDia[p.slice(0, 10)] ||= []).push(f); }
      for (const [dia, itens] of Object.entries(porDia)) {
        const d = parseISODate(dia);
        const horas = itens.map((f) => f.hora).filter(Boolean).sort();
        const primeiro = horas[0] ? `, ${itens.length === 1 ? "às" : T.g === "a" ? "a primeira às" : "o primeiro às"} ${horaDe({ hora: horas[0] })}` : "";
        add(`vespera:${dia}`, em(maisDias(d, -1), 20), `Amanhã: ${plural(itens.length, T.item, T.itens)}`,
          `${itens.length === 1 ? "Você tem" : "Você tem"} ${plural(itens.length, T.item, T.itens)}${primeiro}.`, "/hoje");
        // Uma hora antes de cada um que tem horário.
        for (const f of itens) {
          if (!f.hora) continue;
          const [h, m] = f.hora.split(":").map(Number);
          const quem = comQuem(T, f, clientesPorId);
          add(`antes:${f.id}:${dia}:${f.hora}`, new Date(em(d, h, m).getTime() - 3600000),
            `${T.item[0].toUpperCase() + T.item.slice(1)} às ${horaDe(f)}`,
            quem ? `${f.projeto ? f.projeto + " · " : ""}${quem}` : "Daqui a uma hora.", `/projeto/${f.id}`);
        }
      }
    } else {
      for (const f of abertos) {
        if (f.status === "Validação") continue; // está com o cliente: o prazo não corre
        const p = parseISODate(prazoEfetivo(f));
        if (!p) continue;
        const quem = comQuem(T, f, clientesPorId);
        const texto = [f.projeto, quem].filter(Boolean).join(" · ");
        const ajuste = f.status === "Ajustes" ? " (ajustes)" : "";
        add(`vespera:${f.id}:${prazoEfetivo(f)}`, em(maisDias(p, -1), prefs.hora), `Entrega amanhã${ajuste}`, texto, `/projeto/${f.id}`);
        add(`dia:${f.id}:${prazoEfetivo(f)}`, em(p, prefs.hora), `Entrega hoje${ajuste}`, texto, `/projeto/${f.id}`);
      }
    }
  }

  // ── Cobranças ──────────────────────────────────────────────────────────────
  if (prefs.cobrancas) {
    // Pacote mensal e parcela: no dia do vencimento e, se não cair, nos mesmos intervalos.
    for (const f of freelas) {
      const vence = ehPagamento(f) && !f.pago && parseISODate(f.prazo);
      if (!vence) continue;
      const quem = comQuem(T, f, clientesPorId);
      const pacote = ehPacote(f);
      const oQue = pacote ? "o pacote" : `a ${qualParcela(f)}`;
      // Na saúde, o nome do atendimento também não aparece.
      const detalhe = pacote ? ` · pacote de ${mesDoPacote(f)}` : T.id === "saude" ? "" : ` · ${nomeDoTrabalho(f)}`;
      for (const dias of [0, ...DIAS_COBRANCA]) {
        add(`cobranca:${f.id}:${dias}`, em(maisDias(vence, dias), prefs.hora),
          dias ? `${quem || (pacote ? "Pacote mensal" : `Parcela ${f.serie_regra.parcela} de ${f.serie_regra.de}`)}: ${dias} dias sem pagar` : `${quem ? `${quem}: ${oQue}` : oQue[0].toUpperCase() + oQue.slice(1)} vence hoje`,
          `${brl(f.valor)}${detalhe}. Já recebeu? Marque como pago.`, `/projeto/${f.id}`, { acao: "cobranca", freelaId: f.id });
      }
    }
    for (const f of freelas) {
      if (f.status !== "Finalizado" || f.pago || !(Number(f.valor) > 0)) continue;
      const base = parseISODate(f.status_desde || f.prazo);
      if (!base) continue;
      const quem = comQuem(T, f, clientesPorId);
      for (const dias of DIAS_COBRANCA) {
        const titulo = T.id === "saude"
          ? `${T.item[0].toUpperCase() + T.item.slice(1)} de ${ddmm(f.status_desde || f.prazo)} sem pagamento`
          : `${quem || "Cliente"}: ${dias} dias sem pagar`;
        add(`cobranca:${f.id}:${dias}`, em(maisDias(base, dias), prefs.hora), titulo,
          `${brl(f.valor)}${f.projeto && T.id !== "saude" ? " · " + f.projeto : ""}. Já recebeu? Marque como pago.`,
          `/projeto/${f.id}`, { acao: "cobranca", freelaId: f.id });
      }
    }
  }

  // ── Notas fiscais / recibos: dia 1º de cada mês ────────────────────────────
  if (prefs.notas) {
    for (let i = 0; i <= 1; i++) {
      const dia1 = new Date(hoje.getFullYear(), hoje.getMonth() + i, 1);
      const mesAnterior = new Date(dia1.getFullYear(), dia1.getMonth() - 1, 1);
      const ym = `${mesAnterior.getFullYear()}-${String(mesAnterior.getMonth() + 1).padStart(2, "0")}`;
      const semNota = freelas.filter((f) => f.pago && (f.pago_em || f.prazo || "").startsWith(ym) && NF_PENDENTE(f));
      if (!semNota.length) continue;
      add(`notas:${ym}`, em(dia1, prefs.hora), `Dia de emitir ${T.nota === "Recibo" ? "recibos" : "notas"}`,
        `${plural(semNota.length, T.item, T.itens)} de ${MESES[mesAnterior.getMonth()]} ainda sem ${T.nota.toLowerCase()}.`, "/notas");
    }
  }

  // ── Resumo da semana: segunda-feira ────────────────────────────────────────
  if (prefs.resumo) {
    const primeiraSeg = maisDias(hoje, (8 - hoje.getDay()) % 7);
    for (let s = 0; s < 5; s++) {
      const seg = maisDias(primeiraSeg, s * 7);
      const fim = maisDias(seg, 6);
      const naSemana = abertos.filter((f) => { const p = parseISODate(prazoEfetivo(f)); return p && p >= seg && p <= fim; });
      const aReceber = freelas.filter((f) => !f.pago && (ehPagamento(f) ? parseISODate(f.prazo) <= seg : f.status === "Finalizado")).reduce((t, f) => t + (Number(f.valor) || 0), 0);
      if (!naSemana.length && !aReceber) continue;
      const partes = [];
      if (naSemana.length) partes.push(T.agenda ? plural(naSemana.length, T.item, T.itens) : plural(naSemana.length, "entrega", "entregas"));
      if (aReceber) partes.push(`${brl(aReceber)} a receber`);
      add(`resumo:${seg.toISOString().slice(0, 10)}`, em(seg, prefs.hora), "Sua semana", partes.join(" · ") + ".", "/hoje");
    }
  }

  // ── MEI: 80% e 100% do limite do ano ──────────────────────────────────────
  // Só para quem é MEI (ou ainda não respondeu); conta o que entrou em todas as profissões.
  const regime = dados?.perfil?.regime;
  if (prefs.mei && (!regime || regime === "mei")) {
    const ano = String(hoje.getFullYear());
    const { total } = fechamentoDoAno(dados?.todosFreelas || freelas, ano);
    const LIMITE = limiteMei(ano);
    const faixa = total >= LIMITE ? 100 : total >= LIMITE * 0.8 ? 80 : 0;
    if (faixa) {
      add(`mei:${ano}:${faixa}`, em(maisDias(hoje, 1), prefs.hora),
        faixa === 100 ? "Você passou do limite do MEI" : "Perto do limite do MEI",
        `Em ${ano} já entraram ${brl(total)}, ${Math.round((total / LIMITE) * 100)}% do limite de ${brl(LIMITE)}. Vale falar com a contabilidade.`,
        "/dinheiro", { umaVez: true });
    }
  }

  // Atrasados: um aviso só, no próximo horário dos avisos.
  if (prefs.prazos) {
    const atrasados = abertos.filter((f) => (diasRestantes(f, agora) ?? 0) < 0);
    if (atrasados.length) {
      const prox = em(hoje, prefs.hora) > agora ? em(hoje, prefs.hora) : em(maisDias(hoje, 1), prefs.hora);
      add(`atrasados:${prox.toISOString().slice(0, 10)}`, prox,
        T.agenda ? `${plural(atrasados.length, T.item, T.itens)} ${T.atraso}` : `${plural(atrasados.length, T.item, T.itens)} com atraso`,
        T.agenda ? `Marque como ${T.status.Finalizado.toLowerCase()} o que já aconteceu.` : "Ajuste o prazo ou marque o que já foi entregue.",
        "/projetos");
    }
  }

  return protegerCanal(lista).sort((a, b) => a.quando - b.quando).slice(0, MAXIMO);
}

// Poucos avisos por dia: se um dia junta mais de MAX_DIA, ficam os mais
// importantes e o resto vira um aviso só ("e mais N coisas para ver hoje").
// Assim o celular não vira barulho e a pessoa não desliga tudo.
const MAX_DIA = 3;
const PRIORIDADE = ["antes", "dia", "vespera", "atrasados", "cobranca", "notas", "mei", "resumo"];
const peso = (l) => { const i = PRIORIDADE.indexOf(l.chave.split(":")[0]); return i < 0 ? PRIORIDADE.length : i; };

export function protegerCanal(lista) {
  const porDia = {};
  for (const l of lista) {
    const d = l.quando;
    (porDia[`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`] ||= []).push(l);
  }
  const saida = [];
  for (const [dia, itens] of Object.entries(porDia)) {
    if (itens.length <= MAX_DIA) { saida.push(...itens); continue; }
    const ordem = [...itens].sort((a, b) => peso(a) - peso(b) || a.quando - b.quando);
    const ficam = ordem.slice(0, MAX_DIA - 1);
    const juntos = ordem.slice(MAX_DIA - 1);
    const quando = new Date(Math.min(...juntos.map((l) => l.quando.getTime())));
    saida.push(...ficam, {
      id: idDe(`juntos:${dia}`), chave: `juntos:${dia}`, quando,
      titulo: `E mais ${juntos.length} ${juntos.length === 1 ? "coisa" : "coisas"} para ver hoje`,
      texto: juntos.map((l) => l.titulo).join(" · ").slice(0, 180),
      rota: "/hoje",
    });
  }
  return saida;
}
