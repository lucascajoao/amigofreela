import { describe, expect, it } from "vitest";
import { diasRestantes, isAtrasado, isConcluido, parseISODate, prazoEfetivo, urgencia } from "./prazos.js";

const hoje = new Date(2026, 10, 16, 22, 30); // 16/11/2026, 22h30 (horário local)
const f = (extra) => ({ status: "Em processo", prazo: "", prazo_ajuste: "", pago: false, ...extra });

describe("datas", () => {
  it("lê AAAA-MM-DD como data local, sem voltar um dia", () => {
    const d = parseISODate("2026-11-16");
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 10, 16]);
  });
});

describe("prazos", () => {
  it("conta os dias até o prazo, inclusive tarde da noite", () => {
    expect(diasRestantes(f({ prazo: "2026-11-16" }), hoje)).toBe(0);
    expect(diasRestantes(f({ prazo: "2026-11-19" }), hoje)).toBe(3);
    expect(diasRestantes(f({ prazo: "2026-11-14" }), hoje)).toBe(-2);
  });

  it("em Validação o prazo fica suspenso e nunca atrasa", () => {
    const p = f({ status: "Validação", prazo: "2026-10-01" });
    expect(diasRestantes(p, hoje)).toBeNull();
    expect(isAtrasado(p, hoje)).toBe(false);
    expect(urgencia(p, hoje)).toBe("suspenso");
  });

  it("em Ajustes vale o novo prazo, e ele também pode atrasar", () => {
    const noPrazo = f({ status: "Ajustes", prazo: "2026-10-01", prazo_ajuste: "2026-11-20" });
    expect(prazoEfetivo(noPrazo)).toBe("2026-11-20");
    expect(isAtrasado(noPrazo, hoje)).toBe(false);
    const atrasado = f({ status: "Ajustes", prazo: "2026-10-01", prazo_ajuste: "2026-11-10" });
    expect(isAtrasado(atrasado, hoje)).toBe(true);
  });

  it("finalizado não atrasa; concluído = finalizado e pago", () => {
    const p = f({ status: "Finalizado", prazo: "2026-01-01" });
    expect(isAtrasado(p, hoje)).toBe(false);
    expect(isConcluido(p)).toBe(false);
    expect(isConcluido({ ...p, pago: true })).toBe(true);
  });

  it("classifica a urgência", () => {
    expect(urgencia(f({ prazo: "2026-11-17" }), hoje)).toBe("critico");
    expect(urgencia(f({ prazo: "2026-11-21" }), hoje)).toBe("urgente");
    expect(urgencia(f({ prazo: "2026-12-30" }), hoje)).toBe("ok");
    expect(urgencia(f({ prazo: "2026-11-01" }), hoje)).toBe("atrasado");
  });
});

import { compararPorPrazo, lerValor, porMes, situacao } from "./prazos.js";

describe("v6: textos e valores", () => {
  it("lê valores no formato brasileiro", () => {
    expect(lerValor("1.200,50")).toBe(1200.5);
    expect(lerValor("990")).toBe(990);
    expect(lerValor("2.000")).toBe(2000);
    expect(lerValor("1.500.000")).toBe(1500000);
    expect(lerValor("128.5")).toBe(128.5);
    expect(lerValor("R$ 128,5")).toBe(128.5);
    expect(lerValor("")).toBe(0);
  });

  it("descreve a situação de cada projeto", () => {
    expect(situacao(f({ prazo: "2026-11-14" }), hoje)).toEqual({ texto: "2 dias de atraso", tom: "atraso" });
    expect(situacao(f({ prazo: "2026-11-17" }), hoje).texto).toBe("entrega amanhã");
    expect(situacao(f({ status: "Validação", status_desde: "2026-11-11" }), hoje)).toEqual({ texto: "Com o cliente há 5 dias", tom: "suspenso" });
    expect(situacao(f({ status: "Finalizado" }), hoje).tom).toBe("cobrar");
    expect(situacao(f({ status: "Finalizado", pago: true }), hoje).tom).toBe("feito");
  });

  it("ordena: correndo, com o cliente, sem prazo, finalizados", () => {
    const lista = [
      f({ projeto: "fin", status: "Finalizado", prazo: "2026-01-01" }),
      f({ projeto: "val", status: "Validação", prazo: "2026-01-01" }),
      f({ projeto: "longe", prazo: "2026-12-30" }),
      f({ projeto: "sem" }),
      f({ projeto: "perto", prazo: "2026-11-17" }),
    ].sort((a, b) => compararPorPrazo(a, b, hoje));
    expect(lista.map((x) => x.projeto)).toEqual(["perto", "longe", "val", "sem", "fin"]);
  });

  it("agrupa por mês do prazo, com recebido e a receber", () => {
    const meses = porMes([f({ prazo: "2026-11-03", valor: 100, pago: true }), f({ prazo: "2026-11-20", valor: 50 })], 2, hoje);
    expect(meses.map((m) => m.mes)).toEqual(["2026-10", "2026-11"]);
    expect(meses[1]).toMatchObject({ total: 150, recebido: 100, aReceber: 50 });
  });
});
