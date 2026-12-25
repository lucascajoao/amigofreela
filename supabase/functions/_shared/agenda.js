// Monta o arquivo da agenda (iCalendar, RFC 5545) que o calendário do celular assina.
// Lógica pura, testada em src/lib/agendaCalendario.test.js.
//
// Regra de ouro: aqui só chegam dias, horários e a etapa. O título é sempre uma palavra
// genérica, porque a pessoa pode compartilhar o calendário com outras.

const APP = "https://www.amigofreela.com.br/app/";

// [um, vários] no título.
const TITULOS = {
  freela: ["Entrega", "entregas"],
  servicos: ["Serviço", "serviços"],
  saude: ["Atendimento", "atendimentos"],
  aulas: ["Aula", "aulas"],
};
const VISITA = ["Visita", "visitas"]; // serviço ainda em orçamento, com visita marcada
const OCUPADO = ["Ocupado", ""];

const limpar = (s) => String(s ?? "").replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 30);
const maiuscula = (s) => s && s[0].toUpperCase() + s.slice(1);

// Quem trocou "aula" por "treino" no Perfil vê "Treino" no calendário também.
// O app usa a mesma função para mostrar no Perfil o que vai aparecer.
export function nomeDoItem(agenda, status) {
  if (agenda.discreta) return OCUPADO;
  if (status === "Orçamento") return VISITA;
  const [um, varios] = TITULOS[agenda.profissao] || TITULOS.freela;
  if (!TITULOS[agenda.profissao] || agenda.profissao === "freela") return [um, varios];
  return [maiuscula(limpar(agenda.nomes?.item)) || um, limpar(agenda.nomes?.itens).toLowerCase() || varios];
}

export const escapar = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

// Cada linha tem no máximo 75 bytes; o resto continua na de baixo, depois de um espaço.
export function dobrar(linha) {
  const partes = [];
  let atual = "", bytes = 0, max = 75;
  for (const c of linha) {
    const n = new TextEncoder().encode(c).length;
    if (bytes + n > max) { partes.push(atual); atual = ""; bytes = 0; max = 74; }
    atual += c; bytes += n;
  }
  return [...partes, atual].join("\r\n ");
}

const p2 = (n) => String(n).padStart(2, "0");
export function somarMinutos(utc, min) { // "20261230T170000Z"
  const m = utc.match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/);
  const d = new Date(Date.UTC(m[1], m[2] - 1, m[3], m[4], Number(m[5]) + min, m[6]));
  return `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}T${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}${p2(d.getUTCSeconds())}Z`;
}
export function diaSeguinte(dia) { // "20261231" → "20270101"
  const d = new Date(Date.UTC(dia.slice(0, 4), dia.slice(4, 6) - 1, Number(dia.slice(6)) + 1));
  return `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}`;
}

function evento({ uid, mudou, datas, titulo, livre, discreta }) {
  return [
    "BEGIN:VEVENT", `UID:${uid}@amigofreela.com.br`, `DTSTAMP:${mudou}`, `LAST-MODIFIED:${mudou}`, ...datas,
    `SUMMARY:${escapar(titulo)}`,
    // Em "Ocupado", nem o nome do app aparece no evento.
    ...(discreta ? [] : [`DESCRIPTION:${escapar(`Os detalhes estão no AmigoFreela: ${APP}`)}`]),
    `TRANSP:${livre ? "TRANSPARENT" : "OPAQUE"}`, "END:VEVENT",
  ];
}

// agenda: o que o banco devolve (agenda_do_endereco), ou null se o endereço não vale mais.
// Endereço que não vale mais recebe um calendário vazio: assim os horários somem de todo
// aparelho que ainda o assina, em vez de ficarem lá congelados.
export function montarCalendario(agenda) {
  const itens = agenda?.itens || [];
  const linhas = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AmigoFreela//Agenda//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "NAME:AmigoFreela", "X-WR-CALNAME:AmigoFreela",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H", // um pedido: quem decide é o calendário
    // Os horários vão em UTC, que todo calendário converte sozinho. Este bloco existe porque
    // a norma pede pelo menos um componente, mesmo com a agenda vazia.
    "BEGIN:VTIMEZONE", "TZID:America/Sao_Paulo", "BEGIN:STANDARD", "DTSTART:19700101T000000",
    "TZOFFSETFROM:-0300", "TZOFFSETTO:-0300", "TZNAME:-03", "END:STANDARD", "END:VTIMEZONE",
  ];

  // Sem horário: um evento de dia inteiro por dia ("Entrega", "3 entregas").
  const dias = new Map();
  for (const i of itens) {
    const nome = nomeDoItem(agenda, i.status);
    if (i.inicio) {
      linhas.push(...evento({
        uid: i.id, mudou: i.mudou, titulo: nome[0], livre: false, discreta: agenda.discreta,
        datas: [`DTSTART:${i.inicio}`, `DTEND:${somarMinutos(i.inicio, agenda.duracao || 60)}`],
      }));
      continue;
    }
    const chave = `${i.dia}-${nome === VISITA ? "visita" : "dia"}`;
    const d = dias.get(chave) || { dia: i.dia, nome, n: 0, mudou: i.mudou };
    d.n++;
    if (i.mudou > d.mudou) d.mudou = i.mudou;
    dias.set(chave, d);
  }
  for (const [chave, d] of dias) {
    linhas.push(...evento({
      uid: chave, mudou: d.mudou, titulo: d.n > 1 && d.nome[1] ? `${d.n} ${d.nome[1]}` : d.nome[0], livre: true, discreta: agenda.discreta,
      datas: [`DTSTART;VALUE=DATE:${d.dia}`, `DTEND;VALUE=DATE:${diaSeguinte(d.dia)}`],
    }));
  }
  linhas.push("END:VCALENDAR");
  return linhas.map(dobrar).join("\r\n") + "\r\n";
}

// O endereço é /agenda/<64 caracteres>.ics; espaço colado junto não atrapalha.
export const tokenDoPedido = (texto) => String(texto || "").match(/^\s*([0-9a-f]{64})(?:\.ics)?\s*$/)?.[1] || "";

// Resposta inteira, com `buscar(token)` vindo de fora para dar para testar sem servidor.
export async function responderAgenda(req, buscar) {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("método não aceito", { status: 405, headers: { Allow: "GET, HEAD" } });
  const token = tokenDoPedido(new URL(req.url).searchParams.get("c"));
  if (!token) return new Response("endereço inválido", { status: 404 });
  let agenda;
  try { agenda = await buscar(token); }
  // Falha nossa nunca vira agenda vazia: com erro, o calendário guarda o que já tinha.
  catch { return new Response("tente mais tarde", { status: 503, headers: { "Retry-After": "600" } }); }
  return new Response(req.method === "HEAD" ? null : montarCalendario(agenda), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="amigofreela.ics"',
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
