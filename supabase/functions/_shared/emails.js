// E-mails do AmigoFreela: decide O QUE cada e-mail diz.
// Lógica pura, sem Supabase e sem Deno: roda na função emails e nos testes
// (src/lib/emails.test.js).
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
  freela: { agenda: false, um: "um", novo: "novo", item: "projeto", itens: "projetos", entrega: "entrega", entregas: "entregas", feito: "entregue", feitos: "entregues", atraso: "com atraso", pago: "pago", pagos: "pagos", nota: "nota fiscal", notas: "notas fiscais" },
  servicos: { agenda: true, um: "um", novo: "novo", item: "serviço", itens: "serviços", entrega: "serviço", entregas: "serviços", feito: "concluído", feitos: "concluídos", atraso: "sem marcar como concluído", pago: "pago", pagos: "pagos", nota: "nota fiscal", notas: "notas fiscais" },
  saude: { agenda: true, um: "um", novo: "novo", item: "atendimento", itens: "atendimentos", entrega: "atendimento", entregas: "atendimentos", feito: "realizado", feitos: "realizados", atraso: "sem marcar como realizado", pago: "pago", pagos: "pagos", nota: "recibo", notas: "recibos" },
  aulas: { agenda: true, g: "a", um: "uma", novo: "nova", item: "aula", itens: "aulas", entrega: "aula", entregas: "aulas", feito: "dada", feitos: "dadas", atraso: "sem marcar como dada", pago: "paga", pagos: "pagas", nota: "nota ou recibo", notas: "notas ou recibos" },
};
export const termosEmail = (id) => TERMOS[id === "psicologia" ? "saude" : id] || TERMOS.freela;

// Conta o que importa no dia. `freelas` são linhas da tabela freelances
// (só status, prazo, prazo_ajuste, hora, pago, nf).
export function montarResumo(freelas = [], profissao = "freela", agora = new Date()) {
  const T = termosEmail(profissao);
  const hoje = hojeISO(agora);
  const amanha = maisDiasISO(hoje, 1);
  const fimSemana = maisDiasISO(hoje, 6);
  // Em Validação o projeto está com o cliente, e em Orçamento ele ainda não aprovou: o prazo não corre (igual ao app).
  const correndo = freelas.filter((f) => f.status !== "Finalizado" && f.status !== "Validação" && f.status !== "Orçamento" && prazoEfetivo(f));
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
    // Pacote mensal (src/lib/pacote.js): um pagamento por mês, que vence no dia combinado.
    pacotes: freelas.filter((f) => f.serie_regra?.pacote && !f.pago && f.prazo && f.prazo.slice(0, 10) <= hoje).length,
    // Pagamento parcelado (src/lib/parcelas.js): cada parcela vence no seu dia.
    parcelas: freelas.filter((f) => f.serie_regra?.parcela && !f.pago && f.prazo && f.prazo.slice(0, 10) <= hoje).length,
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
  if (r.pacotes) linhas.push(`${plural(r.pacotes, "pacote mensal", "pacotes mensais")} esperando pagamento.`);
  if (r.parcelas) linhas.push(`${plural(r.parcelas, "parcela", "parcelas")} esperando pagamento.`);
  if (r.semNota) linhas.push(`${plural(r.semNota, `${T.item} ${T.pago}`, `${T.itens} ${T.pagos}`)} ainda sem ${T.nota}.`);
  return linhas;
}


// ── Moldura comum: texto simples (para quem lê sem formatação) e HTML ─────────
const escapar = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const primeiroNome = (nome) => String(nome || "").trim().split(/\s+/)[0] || "";
const saudacao = (nome) => (primeiroNome(nome) ? `Oi, ${primeiroNome(nome)}!` : "Oi!");

// Logo publicado com o site (public/logo.png).
const LOGO = "https://amigofreela.com.br/logo.png";

function moldura({ oi, antes = [], lista = [], depois = [], botao, link, rodape, linkSair }) {
  const texto = [
    oi, "",
    ...antes.flatMap((p) => [p, ""]),
    ...(lista.length ? [...lista.map((l) => `• ${l}`), ""] : []),
    ...depois.flatMap((p) => [p, ""]),
    `${botao}: ${link}`, "",
    "—",
    rodape,
    `Parar de receber: ${linkSair}`,
  ].join("\n");
  const p = (t) => `<p style="margin:0 0 12px">${escapar(t).replace(/\n/g, "<br>")}</p>`;
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f4ecdf;font-family:Arial,Helvetica,sans-serif;color:#2b2118">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px">
<tr><td style="padding:20px 24px 4px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:10px"><img src="${LOGO}" width="40" height="40" alt="" style="display:block;border:0;border-radius:9px"></td><td style="font-size:17px;font-weight:bold;color:#2b2118">AmigoFreela</td></tr></table></td></tr>
<tr><td style="padding:16px 24px 4px;font-size:18px;font-weight:bold">${escapar(oi)}</td></tr>
<tr><td style="padding:8px 24px 0;font-size:16px;line-height:1.5">${antes.map(p).join("")}${lista.length ? `<ul style="margin:0 0 12px;padding-left:20px">${lista.map((l) => `<li style="margin:4px 0">${escapar(l)}</li>`).join("")}</ul>` : ""}${depois.map(p).join("")}</td></tr>
<tr><td style="padding:8px 24px 24px"><a href="${escapar(link)}" style="display:inline-block;background:#D2601A;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:bold">${escapar(botao)}</a></td></tr>
</table>
<p style="max-width:520px;font-size:12px;line-height:1.5;color:#6b5d50;margin:16px auto 0">${escapar(rodape)}<br><a href="${escapar(linkSair)}" style="color:#6b5d50">Parar de receber</a></p>
</td></tr></table></body></html>`;
  return { texto, html };
}

const RODAPE_APP = "Nomes e valores não aparecem nos e-mails: ficam protegidos no app. Dá para escolher o que receber em Perfil → E-mails.";
const RODAPE_BETA = "Você recebe este e-mail porque pediu acesso ao beta do AmigoFreela.";

// ── Resumo (a cada 2 ou 3 dias) ─────────────────────────────────────────────
export function assuntoDoResumo(r) {
  const { T } = r;
  let resumo = "tudo tranquilo";
  if (r.atrasados) resumo = `${plural(r.atrasados, T.item, T.itens)} ${T.atraso}`;
  else if (r.hojeTotal) resumo = `${plural(r.hojeTotal, T.entrega, T.entregas)} hoje`;
  else if (r.amanhaTotal) resumo = `${plural(r.amanhaTotal, T.entrega, T.entregas)} amanhã`;
  else if (r.aReceber) resumo = `${plural(r.aReceber, T.item, T.itens)} para cobrar`;
  else if (r.pacotes) resumo = `${plural(r.pacotes, "pacote mensal", "pacotes mensais")} para cobrar`;
  else if (r.parcelas) resumo = `${plural(r.parcelas, "parcela", "parcelas")} para cobrar`;
  return `Seu resumo, ${ddmm(r.hoje)}: ${resumo}`;
}

export function emailResumo({ nome, resumo, linkApp, linkSair }) {
  const linhas = linhasDoResumo(resumo);
  const corpo = moldura({
    oi: saudacao(nome),
    antes: linhas.length ? ["Como estão as coisas no AmigoFreela:"] : [`${resumo.T.agenda ? "Nada marcado" : "Nada com prazo"} para hoje nem para amanhã, e nada esperando pagamento. Bom momento para respirar.`],
    lista: linhas,
    botao: "Abrir o AmigoFreela", link: linkApp,
    rodape: `Este resumo chega a cada 2 ou 3 dias, cada vez num horário diferente. ${RODAPE_APP}`,
    linkSair,
  });
  return { assunto: assuntoDoResumo(resumo), ...corpo };
}

// ── Aviso de prazo (hoje ou amanhã) ─────────────────────────────────────────
export function assuntoDoPrazo(r) {
  const { T } = r;
  const h = r.hojeTotal ? plural(r.hojeTotal, T.entrega, T.entregas) : "";
  const a = r.amanhaTotal ? plural(r.amanhaTotal, T.entrega, T.entregas) : "";
  if (T.agenda) {
    if (h && a) return `Hoje: ${h}. Amanhã: ${a}`;
    return h ? `Hoje: ${h}` : `Amanhã: ${a}`;
  }
  if (h && a) return `Prazos: ${h} hoje e ${a} amanhã`;
  return h ? `Prazo hoje: ${h}` : `Prazo amanhã: ${a}`;
}

export function emailPrazo({ nome, resumo, linkApp, linkSair }) {
  const { T } = resumo;
  const lista = [];
  if (resumo.hojeTotal) {
    const primeiro = resumo.primeiroHorario ? `, ${resumo.hojeTotal === 1 ? "às" : T.g === "a" ? "a primeira às" : "o primeiro às"} ${resumo.primeiroHorario}` : "";
    lista.push(`Hoje: ${plural(resumo.hojeTotal, T.entrega, T.entregas)}${primeiro}.`);
  }
  if (resumo.amanhaTotal) lista.push(`Amanhã: ${plural(resumo.amanhaTotal, T.entrega, T.entregas)}.`);
  if (resumo.atrasados) lista.push(`E ${plural(resumo.atrasados, T.item, T.itens)} ${T.atraso}.`);
  const corpo = moldura({
    oi: saudacao(nome),
    antes: [T.agenda ? "Um lembrete da sua agenda:" : "Um prazo está chegando:"],
    lista,
    botao: "Ver no AmigoFreela", link: linkApp,
    rodape: T.agenda
      ? `Você recebe este lembrete quando tem ${T.itens} hoje ou amanhã, uma vez para cada ${T.item}. ${RODAPE_APP}`
      : `Você recebe este aviso quando um prazo cai hoje ou amanhã, uma vez para cada prazo. ${RODAPE_APP}`,
    linkSair,
  });
  return { assunto: assuntoDoPrazo(resumo), ...corpo };
}

// ── Lembrete simpático de lançar ────────────────────────────────────────────
export function emailLancamento({ nome, profissao, contaNova, linkApp, linkSair }) {
  const T = termosEmail(profissao);
  const seu = T.g === "a" ? "sua primeira" : "seu primeiro";
  const corpo = contaNova
    ? moldura({
      oi: saudacao(nome),
      antes: [
        `Que bom ter você no AmigoFreela! Que tal lançar ${seu} ${T.item}? Leva um minuto.`,
        `Com ${T.itens} no app, eu passo a ${T.agenda ? "lembrar da sua agenda" : "avisar dos prazos"} e do que falta receber, sem você precisar lembrar de tudo.`,
      ],
      botao: `Lançar ${seu} ${T.item}`, link: linkApp,
      rodape: `Este lembrete chega no máximo uma vez por semana. ${RODAPE_APP}`,
      linkSair,
    })
    : moldura({
      oi: saudacao(nome),
      antes: [
        `Faz uns dias que nada novo entra no AmigoFreela. Apareceu ${T.um} ${T.item} ${T.novo}? Algum já foi ${T.feito} ou ${T.pago}?`,
        `Vale um minutinho para atualizar: assim ${T.agenda ? "os lembretes da agenda" : "os avisos de prazo"} e o que falta receber ficam certinhos.`,
      ],
      botao: "Atualizar agora", link: linkApp,
      rodape: `Este lembrete só chega quando passa uma semana sem nada novo, e no máximo uma vez por semana. ${RODAPE_APP}`,
      linkSair,
    });
  const assunto = contaNova ? `Vamos lançar ${seu} ${T.item}?` : `Tem ${T.item} ${T.novo} por aí?`;
  return { assunto, ...corpo };
}

// ── Beta: aprovado ──────────────────────────────────────────────────────────
export function emailAprovado({ nome, email, assinatura = "Lucas", linkApp, linkSair }) {
  const corpo = moldura({
    oi: saudacao(nome),
    antes: [
      "Boa notícia: seu acesso ao beta do AmigoFreela foi liberado.",
      `Para entrar, abra o app e crie sua conta com o e-mail ${email}. Se for Gmail, dá para entrar direto com o Google.`,
      "No celular, abra o link no Safari (iPhone) ou no Chrome (Android), entre na sua conta e siga o aviso para pôr o AmigoFreela na tela de início.",
      'Qualquer dúvida ou ideia, use o botão "Dar feedback" dentro do app. Obrigado por testar!',
      `${assinatura} do AmigoFreela`,
    ],
    botao: "Entrar no AmigoFreela", link: linkApp,
    rodape: RODAPE_BETA,
    linkSair,
  });
  return { assunto: "Seu acesso ao beta do AmigoFreela foi liberado", ...corpo };
}

// ── Beta: aprovado que ainda não criou a conta (1º e 2º lembrete) ──────────
export function emailEntrar({ nome, email, vez = 1, assinatura = "Lucas", linkApp, linkSair }) {
  const ultimo = vez >= 2;
  const corpo = moldura({
    oi: saudacao(nome),
    antes: ultimo
      ? [
        "Passando só mais uma vez: seu acesso ao beta do AmigoFreela continua liberado.",
        `É só criar a conta com o e-mail ${email}. Este é o último lembrete, e se agora não for a hora, tudo bem.`,
        `${assinatura} do AmigoFreela`,
      ]
      : [
        "Seu acesso ao beta do AmigoFreela foi liberado há alguns dias, mas a conta ainda não foi criada.",
        `Leva um minuto: é só entrar com o e-mail ${email}. Se for Gmail, dá para entrar direto com o Google.`,
        `${assinatura} do AmigoFreela`,
      ],
    botao: "Criar minha conta", link: linkApp,
    rodape: RODAPE_BETA,
    linkSair,
  });
  return { assunto: ultimo ? "Ainda dá tempo de entrar no beta do AmigoFreela" : "Seu acesso ao AmigoFreela está esperando por você", ...corpo };
}

// ── E-mails editáveis no Painel (quem parou de usar, pedido de feedback) ────
const RODAPE_AUTO = "Você recebe este e-mail porque está no beta do AmigoFreela. Dá para escolher o que receber em Perfil → E-mails.";
export const trocarNome = (t, nome) => String(t || "").replace(/\{nome\}/g, primeiroNome(nome)).replace(/\s+([,.!?])/g, "$1").trim();
export function emailAuto({ nome, assunto, corpo, botao = "Abrir o AmigoFreela", linkApp, linkSair }) {
  const antes = trocarNome(corpo, nome).split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);
  const e = moldura({ oi: saudacao(nome), antes, botao: botao || "Abrir o AmigoFreela", link: linkApp, rodape: RODAPE_AUTO, linkSair });
  return { assunto: trocarNome(assunto, nome), ...e };
}

// ── Exemplos de todos os e-mails, para revisar (rota de exemplos da função) ──
export function todosOsExemplos({ nome, email, linkApp, linkSair, agora = new Date() }) {
  const hoje = hojeISO(agora);
  const amanha = maisDiasISO(hoje, 1);
  const f = (o) => ({ status: "Em processo", prazo: null, prazo_ajuste: null, hora: null, pago: false, nf: "", ...o });
  const movimentado = [
    f({ prazo: hoje }), f({ prazo: amanha }), f({ prazo: amanha }),
    f({ prazo: maisDiasISO(hoje, -3) }),
    f({ status: "Finalizado", prazo: maisDiasISO(hoje, -5) }),
    f({ status: "Finalizado", prazo: maisDiasISO(hoje, -9), pago: true, nf: "A emitir" }),
  ];
  const aulas = [f({ prazo: hoje, hora: "14:00" }), f({ prazo: hoje, hora: "09:30" }), f({ prazo: amanha, hora: "10:00" })];
  const base = { nome, linkApp, linkSair };
  return [
    ["Beta: acesso liberado", emailAprovado({ ...base, email })],
    ["Beta: 1º lembrete para criar a conta (3 dias depois)", emailEntrar({ ...base, email, vez: 1 })],
    ["Beta: 2º e último lembrete (mais 4 dias depois)", emailEntrar({ ...base, email, vez: 2 })],
    ["Resumo de quem tem bastante coisa (freela)", emailResumo({ ...base, resumo: montarResumo(movimentado, "freela", agora) })],
    ["Resumo de dia tranquilo", emailResumo({ ...base, resumo: montarResumo([], "freela", agora) })],
    ["Aviso de prazo (freela)", emailPrazo({ ...base, resumo: montarResumo([f({ prazo: amanha })], "freela", agora) })],
    ["Aviso de agenda (aulas)", emailPrazo({ ...base, resumo: montarResumo(aulas, "aulas", agora) })],
    ["Lembrete de lançar: conta nova sem nada lançado", emailLancamento({ ...base, profissao: "freela", contaNova: true })],
    ["Lembrete de lançar: uma semana sem nada novo", emailLancamento({ ...base, profissao: "freela", contaNova: false })],
  ].map(([sobre, e], i, todos) => ({ ...e, assunto: `[Exemplo ${i + 1}/${todos.length}] ${e.assunto}`, sobre }));
}
