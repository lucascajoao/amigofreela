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
