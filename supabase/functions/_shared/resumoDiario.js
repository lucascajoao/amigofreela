// Resumo do e-mail diário: decide O QUE o e-mail diz, a partir dos projetos.
// Lógica pura, sem Supabase e sem Deno: roda na função email-diario e nos testes
// (src/lib/emailDiario.test.js).
//
// Os nomes, observações e valores chegam cifrados ("c1:…") e o servidor não
// consegue abrir. Por isso o e-mail fala só de quantidades e datas: nada de
// nome de projeto, cliente, paciente ou valor.
//
// As regras seguem as dos lembretes do celular (src/lib/lembretes.js).
// Os três ajudantes de datas abaixo repetem os de src/lib/prazos.js de
// propósito: a função do Supabase é publicada sozinha, sem a pasta src.

export const FUSO = "America/Sao_Paulo";

// "AAAA-MM-DD" de hoje no fuso de São Paulo (o servidor roda em UTC).
export function hojeISO(agora = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
}
export function maisDiasISO(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}
// 0 = domingo … 1 = segunda
export function diaDaSemana(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const prazoEfetivo = (f) => (f.status === "Ajustes" && f.prazo_ajuste ? f.prazo_ajuste : f.prazo || "").slice(0, 10);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const horaDe = (h) => {
  const [hh, mm] = String(h).split(":").map(Number);
  return `${hh}h${mm ? String(mm).padStart(2, "0") : ""}`;
};

// Vocabulário por profissão (o mesmo de src/lib/profissoes.js, só o que o e-mail usa).
const TERMOS = {
  freela: { agenda: false, item: "projeto", itens: "projetos", entrega: "entrega", entregas: "entregas", feito: "entregue", feitos: "entregues", atraso: "com atraso", pago: "pago", pagos: "pagos", nota: "nota fiscal", notas: "notas fiscais" },
  servicos: { agenda: false, item: "serviço", itens: "serviços", entrega: "entrega", entregas: "entregas", feito: "entregue", feitos: "entregues", atraso: "com atraso", pago: "pago", pagos: "pagos", nota: "nota fiscal", notas: "notas fiscais" },
  saude: { agenda: true, item: "atendimento", itens: "atendimentos", entrega: "atendimento", entregas: "atendimentos", feito: "realizado", feitos: "realizados", atraso: "sem marcar como realizado", pago: "pago", pagos: "pagos", nota: "recibo", notas: "recibos" },
  aulas: { agenda: true, g: "a", item: "aula", itens: "aulas", entrega: "aula", entregas: "aulas", feito: "dada", feitos: "dadas", atraso: "sem marcar como dada", pago: "paga", pagos: "pagas", nota: "nota ou recibo", notas: "notas ou recibos" },
};
export const termosEmail = (id) => TERMOS[id === "psicologia" ? "saude" : id] || TERMOS.freela;

// Conta o que importa no dia. `freelas` são linhas da tabela freelances
// (só status, prazo, prazo_ajuste, hora, pago, nf).
export function montarResumo(freelas = [], profissao = "freela", agora = new Date()) {
  const T = termosEmail(profissao);
  const hoje = hojeISO(agora);
  const amanha = maisDiasISO(hoje, 1);
  const fimSemana = maisDiasISO(hoje, 6);
  // Em Validação o projeto está com o cliente: o prazo não corre (igual ao app).
  const correndo = freelas.filter((f) => f.status !== "Finalizado" && f.status !== "Validação" && prazoEfetivo(f));
  const doDia = (dia) => correndo.filter((f) => prazoEfetivo(f) === dia);

  const deHoje = doDia(hoje);
  const horas = deHoje.map((f) => f.hora).filter(Boolean).sort();
  return {
    T,
    hoje,
    segunda: diaDaSemana(hoje) === 1,
    hojeTotal: deHoje.length,
    primeiroHorario: T.agenda && horas[0] ? horaDe(horas[0]) : "",
    amanhaTotal: doDia(amanha).length,
    atrasados: correndo.filter((f) => prazoEfetivo(f) < hoje).length,
    semana: correndo.filter((f) => prazoEfetivo(f) >= hoje && prazoEfetivo(f) <= fimSemana).length,
    aReceber: freelas.filter((f) => f.status === "Finalizado" && !f.pago).length,
    semNota: freelas.filter((f) => f.pago && f.nf === "A emitir").length,
  };
}

// Frases do e-mail, da mais urgente para a menos urgente.
export function linhasDoResumo(r) {
  const { T } = r;
  const linhas = [];
  if (r.atrasados) linhas.push(`${plural(r.atrasados, T.item, T.itens)} ${T.atraso}.`);
  if (r.hojeTotal) {
    const primeiro = r.primeiroHorario ? `, ${r.hojeTotal === 1 ? "às" : T.g === "a" ? "a primeira às" : "o primeiro às"} ${r.primeiroHorario}` : "";
    linhas.push(`Hoje: ${plural(r.hojeTotal, T.entrega, T.entregas)}${primeiro}.`);
  }
  if (r.amanhaTotal) linhas.push(`Amanhã: ${plural(r.amanhaTotal, T.entrega, T.entregas)}.`);
  if (r.segunda && r.semana) linhas.push(`Nesta semana: ${plural(r.semana, T.entrega, T.entregas)}.`);
  if (r.aReceber) linhas.push(`${plural(r.aReceber, T.item, T.itens)} ${r.aReceber === 1 ? T.feito : T.feitos} esperando pagamento.`);
  if (r.semNota) linhas.push(`${plural(r.semNota, `${T.item} ${T.pago}`, `${T.itens} ${T.pagos}`)} ainda sem ${T.nota}.`);
  return linhas;
}

export function assuntoDoEmail(r) {
  const { T } = r;
  let resumo = "dia tranquilo";
  if (r.atrasados) resumo = `${plural(r.atrasados, T.item, T.itens)} ${T.atraso}`;
  else if (r.hojeTotal) resumo = `${plural(r.hojeTotal, T.entrega, T.entregas)} hoje`;
  else if (r.amanhaTotal) resumo = `${plural(r.amanhaTotal, T.entrega, T.entregas)} amanhã`;
  else if (r.aReceber) resumo = `${plural(r.aReceber, T.item, T.itens)} para cobrar`;
  return `Seu dia, ${ddmm(r.hoje)}: ${resumo}`;
}

const escapar = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const primeiroNome = (nome) => String(nome || "").trim().split(/\s+/)[0] || "";

// Texto simples (para quem lê e-mail sem formatação) e HTML.
export function montarEmail({ nome, resumo, linkApp, linkSair }) {
  const linhas = linhasDoResumo(resumo);
  const oi = primeiroNome(nome) ? `Oi, ${primeiroNome(nome)}!` : "Oi!";
  const corpo = linhas.length ? linhas : ["Nada para hoje nem para amanhã, e nada para cobrar."];
  const texto = [
    oi, "",
    ...corpo.map((l) => `• ${l}`), "",
    `Abrir o AmigoFreela: ${linkApp}`, "",
    "Você recebe este resumo uma vez por dia, cada dia num horário diferente.",
    `Para parar de receber: ${linkSair}`,
  ].join("\n");
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4ecdf;font-family:Arial,Helvetica,sans-serif;color:#2b2118">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px">
<tr><td style="padding:24px 24px 8px;font-size:18px;font-weight:bold">${escapar(oi)}</td></tr>
<tr><td style="padding:0 24px 8px;font-size:16px;line-height:1.5">${corpo.map((l) => `<p style="margin:8px 0">${escapar(l)}</p>`).join("")}</td></tr>
<tr><td style="padding:12px 24px 24px"><a href="${escapar(linkApp)}" style="display:inline-block;background:#D2601A;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:bold">Abrir o AmigoFreela</a></td></tr>
</table>
<p style="max-width:520px;font-size:12px;line-height:1.5;color:#6b5d50;margin:16px auto 0">Você recebe este resumo uma vez por dia, cada dia num horário diferente. O e-mail não mostra nomes nem valores: eles ficam protegidos no app.<br><a href="${escapar(linkSair)}" style="color:#6b5d50">Parar de receber</a></p>
</td></tr></table></body></html>`;
  return { assunto: assuntoDoEmail(resumo), texto, html };
}
