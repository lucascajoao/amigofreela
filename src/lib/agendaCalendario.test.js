import { describe, expect, it } from "vitest";
import { dobrar, montarCalendario, responderAgenda, somarMinutos, tokenDoPedido } from "../../supabase/functions/_shared/agenda.js";

const M = "20261220T120000Z";
const i = (o) => ({ id: "11111111-1111-4111-8111-111111111111", dia: "20261230", inicio: null, status: "Em processo", mudou: M, ...o });
const agenda = (o) => ({ profissao: "aulas", discreta: false, duracao: 60, nomes: {}, itens: [], ...o });
const T = "ab12".repeat(16);
const pedir = (c, buscar = async () => null, method = "GET") => responderAgenda(new Request(`https://x.co/functions/v1/agenda?c=${encodeURIComponent(c)}`, { method }), buscar);

describe("calendário assinado", () => {
  it("aula com hora vira evento com a duração escolhida, em UTC", () => {
    const t = montarCalendario(agenda({ duracao: 50, itens: [i({ inicio: "20261230T170000Z" })] }));
    expect(t).toContain("SUMMARY:Aula\r\nDESCRIPTION:");
    expect(t).toContain("DTSTART:20261230T170000Z\r\nDTEND:20261230T175000Z");
    expect(t).toContain("TRANSP:OPAQUE");
  });
  it("sem hora vira dia inteiro, um por dia com a contagem", () => {
    const t = montarCalendario(agenda({ profissao: "freela", itens: [i({ dia: "20261231" }), i({ dia: "20261231", mudou: "20261221T000000Z" }), i({ dia: "20270102" })] }));
    expect(t.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(t).toContain("DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101\r\nSUMMARY:2 entregas");
    expect(t).toContain("LAST-MODIFIED:20261221T000000Z");
    expect(t).toContain("SUMMARY:Entrega\r\n");
  });
  it("em Ocupado, nada diz o que é nem de onde veio", () => {
    const t = montarCalendario(agenda({ profissao: "saude", discreta: true, nomes: { item: "sessão" }, itens: [i({ inicio: "20261230T120000Z" }), i({}), i({})] }));
    expect(t.match(/SUMMARY:.*/g)).toEqual(["SUMMARY:Ocupado", "SUMMARY:Ocupado"]);
    expect(t).not.toMatch(/sess|atend|DESCRIPTION/i);
  });
  it("usa o nome que a pessoa deu ao item, sem deixar quebrar o arquivo", () => {
    const t = montarCalendario(agenda({ nomes: { item: "treino, a\r\nEND:VCALENDAR; b" }, itens: [i({ inicio: "20261230T120000Z" })] }));
    expect(t).toContain("SUMMARY:Treino\\, a END:VCALENDAR\\; b");
    expect(t.match(/^END:VCALENDAR/gm)).toHaveLength(1);
  });
  it("orçamento com visita aparece como Visita", () => {
    expect(montarCalendario(agenda({ profissao: "servicos", itens: [i({ status: "Orçamento" }), i({ status: "Marcado" })] })).match(/SUMMARY:.*/g)).toEqual(["SUMMARY:Visita", "SUMMARY:Serviço"]);
  });
  it("linhas com até 75 bytes, sem partir letra acentuada", () => {
    const l = `SUMMARY:${"ção".repeat(60)}`;
    const partes = dobrar(l).split("\r\n");
    expect(partes.every((p) => new TextEncoder().encode(p).length <= 75)).toBe(true);
    expect(partes.map((p, n) => (n ? p.slice(1) : p)).join("")).toBe(l);
  });
  it("vira o dia e o ano", () => expect(somarMinutos("20261231T233000Z", 60)).toBe("20270101T003000Z"));
});

describe("endereço", () => {
  it("só aceita o segredo inteiro", () => {
    expect(tokenDoPedido(`${T}.ics`)).toBe(T);
    expect(tokenDoPedido(`${T}.ics `)).toBe(T);
    for (const x of ["", "a.ics", `${T}0.ics`, T.toUpperCase(), `${T}.ics/../x`, null]) expect(tokenDoPedido(x)).toBe("");
  });
  it("desligado ou trocado recebe calendário vazio, e os horários somem", async () => {
    const r = await pedir(`${T}.ics`);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    const t = await r.text();
    expect(t).toContain("BEGIN:VTIMEZONE");
    expect(t).not.toContain("VEVENT");
  });
  it("falha do servidor não vira agenda vazia", async () => {
    expect((await pedir(T, async () => { throw new Error("fora"); })).status).toBe(503);
  });
  it("endereço torto nem chega ao banco; só leitura", async () => {
    let foi = 0;
    expect((await pedir("oi.ics", async () => { foi++; })).status).toBe(404);
    expect((await pedir(T, async () => { foi++; }, "POST")).status).toBe(405);
    expect(foi).toBe(0);
  });
});
