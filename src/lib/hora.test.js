import { describe, expect, it } from "vitest";
import { analiseDasHoras, contaDaHora, fmtHoras, fmtPorHora, horaAtiva, horasDaUltimaVez, horasParaTexto, lerConfigHora, lerHoras, mediaRecebida, mostrarConviteHora, perguntaDaHora, porHora, textoConfigHora } from "./hora.js";
import { gerarCSV, lerCSV, linhasParaFreelas } from "./csv.js";

const nb = (s) => s.replace(/\u00a0/g, " ");
const f = (id, valor, horas, extra = {}) => ({ id, client_id: "a", projeto: "P", valor, horas, status: "Finalizado", pago: false, pago_em: "", prazo: "2026-10-10", ...extra });

describe("valor mínimo da hora", () => {
  it("(ganho + custos) ÷ (horas por semana × 4), para cima", () => {
    expect(contaDaHora({ ganho: 3200, custos: 400, horasSemana: 18 })).toMatchObject({ precisa: 3600, horasMes: 72, minimo: 50 });
    expect(contaDaHora({ ganho: 3000, custos: 0, horasSemana: 19 }).minimo).toBe(40); // 39,47
  });
  it("sem ganho ou sem horas não há conta", () => {
    expect(contaDaHora({ ganho: 0, custos: 100, horasSemana: 10 })).toBeNull();
    expect(contaDaHora({ ganho: 100, custos: 0, horasSemana: 0 })).toBeNull();
    expect(contaDaHora(null)).toBeNull();
    expect(horaAtiva({ hora: { ativo: true } })).toBe(false);
    expect(horaAtiva({ hora: { ativo: false, ganho: 1, custos: 0, horasSemana: 1 } })).toBe(false);
  });
  it("guarda e lê as respostas; texto ilegível conta como já respondido", () => {
    const c = { ativo: true, ganho: 3200.5, custos: 0, horasSemana: 18 };
    expect(lerConfigHora(textoConfigHora(c))).toEqual(c);
    expect(lerConfigHora("")).toBeNull();
    expect(lerConfigHora("(não foi possível abrir)")).toEqual({ ativo: false });
  });
});

describe("ler e mostrar horas", () => {
  it("aceita os jeitos comuns de escrever", () => {
    for (const [t, v] of [["10", 10], ["1,5", 1.5], ["1.5", 1.5], ["1h30", 1.5], ["1:30", 1.5], ["1 h 30 min", 1.5], ["45 min", 0.75], ["2h", 2], ["2 horas", 2]]) expect([t, lerHoras(t)]).toEqual([t, v]);
    for (const t of ["", "abc", "0", "-3", "1h75", "99999"]) expect([t, lerHoras(t)]).toEqual([t, 0]);
  });
  it("o que mostra no campo é lido de volta igual", () => {
    for (const v of [10, 1.5, 0.75, 14, lerHoras("28 min")]) expect(fmtHoras(lerHoras(horasParaTexto(v)))).toBe(fmtHoras(v));
    for (const v of [1200, 1200.5]) expect(lerHoras(horasParaTexto(v))).toBe(v);
    expect([fmtHoras(10), fmtHoras(1.5), fmtHoras(0.75), fmtHoras(1.05)]).toEqual(["10 h", "1h30", "45 min", "1h03"]);
    expect([nb(fmtPorHora(32.4)), nb(fmtPorHora(7.5))]).toEqual(["R$ 32", "R$ 7,50"]);
  });
});

describe("análise pelo uso", () => {
  const lista = [
    f("1", 1000, 10), f("2", 100, 10), // cliente a: 1100 em 20 h
    f("3", 640, 20, { client_id: "b" }),
    f("4", 500, 0), // sem horas
    f("5", 0, 5), // sem valor
    f("6", 900, 3, { status: "Em processo" }),
  ];
  const a = analiseDasHoras(lista, 50);
  it("médias ponderadas; sem horas, sem valor ou não finalizado ficam fora", () => {
    expect(a).toMatchObject({ quantos: 3, horas: 40, valor: 1740, porHora: 43.5, abaixo: 2 });
    expect(a.clientes.map((c) => [c.id, c.porHora])).toEqual([["a", 55], ["b", 32]]);
    expect(a.semHoras.map((x) => x.id)).toEqual(["4"]);
    expect(porHora(lista[3])).toBeNull();
  });
  it("sem nenhum trabalho com horas, não vira zero", () => {
    expect(analiseDasHoras([f("4", 500, 0)], 50)).toMatchObject({ quantos: 0, porHora: null, clientes: [] });
  });
  it("média recebida nos 3 últimos meses completos", () => {
    const agora = new Date(2026, 11, 24);
    const p = (pago_em, valor) => f("x", valor, 0, { pago: true, pago_em });
    expect(mediaRecebida([p("2026-09-01", 300), p("2026-11-30", 600), p("2026-12-01", 9999), p("2026-08-31", 9999)], agora)).toBe(300);
    expect(mediaRecebida([], agora)).toBeNull();
  });
  it("sugere a duração da última vez só para o mesmo cliente e o mesmo nome", () => {
    const s = f("9", 200, 0, { projeto: "sessão semanal" });
    expect(horasDaUltimaVez([f("1", 200, 1.5, { projeto: "Sessão semanal" }), s], s)).toBe(1.5);
    expect(horasDaUltimaVez([f("1", 200, 1.5, { client_id: "b", projeto: "Sessão semanal" }), s], s)).toBeNull();
  });
});

describe("convite", () => {
  it("fala conforme a escolha da pessoa, nunca pelo nome", () => {
    expect(perguntaDaHora("amigo")).toBe("Amigo, quer saber quanto vale a sua hora?");
    expect(perguntaDaHora("amiga")).toBe("Amiga, quer saber quanto vale a sua hora?");
    for (const t of ["neutro", null, undefined]) expect(perguntaDaHora(t)).toBe("Quer saber quanto vale a sua hora?");
  });
  it("não aparece para quem acabou de entrar nem para quem já respondeu", () => {
    const agora = Date.now();
    const p = (h, hora = null) => ({ nome: "Ana", created_at: new Date(agora - h * 3600000).toISOString(), hora });
    expect(mostrarConviteHora(p(1), agora)).toBe(false);
    expect(mostrarConviteHora(p(48), agora)).toBe(true);
    expect(mostrarConviteHora(p(48, { ativo: false }), agora)).toBe(false);
  });
});

it("a planilha leva e traz as horas, e a antiga (sem a coluna) continua valendo", () => {
  expect(linhasParaFreelas(lerCSV(gerarCSV([f("1", 100, 1.5)], {})))[0].horas).toBe(1.5);
  expect(linhasParaFreelas(lerCSV("Projeto;Valor\nX;10"))[0].horas).toBe(0);
});
