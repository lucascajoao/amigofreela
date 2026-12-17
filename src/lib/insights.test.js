import { describe, expect, it } from "vitest";
import { comoPaga, epocaDeRetrospectiva, mensagemCobranca, previsaoEntrada, retrospectiva } from "./insights.js";
import { termos } from "./profissoes.js";

const AGORA = new Date(2025, 11, 10, 10);

describe("insights", () => {
  it("mensagem de cobrança educada, com nome, data e valor", () => {
    const f = { projeto: "Capítulo 3", valor: 1200, prazo: "2025-11-20", status: "Finalizado" };
    const m = mensagemCobranca(f, { cliente: { nome: "Ana Souza" }, perfil: { nome: "Lucas Silva" }, T: termos("freela"), agora: AGORA });
    expect(m).toMatch(/^Oi, Ana/);
    expect(m).toMatch(/Capítulo 3/);
    expect(m).toMatch(/20\/11\/2025/);
    expect(m).toMatch(/1\.200/);
    expect(m.trim().endsWith("Lucas")).toBe(true);
  });
  it("previsão soma entregues não pagos e o que vence nos próximos 30 dias", () => {
    const fs = [
      { valor: 100, status: "Finalizado", pago: false, prazo: "2025-11-01" },
      { valor: 200, status: "Em processo", pago: false, prazo: "2025-12-20" },
      { valor: 400, status: "Em processo", pago: false, prazo: "2026-03-01" },
      { valor: 800, status: "Finalizado", pago: true, prazo: "2025-11-01" },
    ];
    const p = previsaoEntrada(fs, AGORA);
    expect(p.total).toBe(300);
    expect(p.entregues).toBe(100);
    expect(p.emAndamento).toBe(200);
  });
  it("como o cliente costuma pagar: mediana de dias depois da entrega", () => {
    const fs = [
      { client_id: "c1", pago: true, prazo: "2025-10-01", pago_em: "2025-10-11", status: "Finalizado" },
      { client_id: "c1", pago: true, prazo: "2025-11-01", pago_em: "2025-11-21", status: "Finalizado" },
      { client_id: "c1", pago: true, prazo: "2025-09-01", pago_em: "2025-09-16", status: "Finalizado" },
      { client_id: "c1", pago: false, prazo: "2025-11-30", status: "Finalizado" },
    ];
    const r = comoPaga(fs, "c1", AGORA);
    expect(r.diasTipicos).toBe(15);
    expect(r.devendoHa).toBe(10);
  });
  it("retrospectiva acha o melhor mês e o cliente que mais pagou", () => {
    const fs = [
      { client_id: "c1", valor: 500, pago: true, pago_em: "2025-03-10" },
      { client_id: "c2", valor: 900, pago: true, pago_em: "2025-07-10" },
      { client_id: "c1", valor: 600, pago: true, pago_em: "2025-07-20" },
      { client_id: "c1", valor: 999, pago: true, pago_em: "2024-07-20" },
    ];
    const r = retrospectiva(fs, { c1: { nome: "Opet" }, c2: { nome: "Moderna" } }, "2025");
    expect(r.total).toBe(2000);
    expect(r.melhorMes.nome).toMatch(/julho/i);
    expect(r.topCliente.nome).toBe("Opet");
  });
  it("época da retrospectiva: de 10/12 a 20/01", () => {
    expect(epocaDeRetrospectiva(new Date(2025, 11, 9))).toBeNull();
    expect(epocaDeRetrospectiva(new Date(2025, 11, 10))).toBe("2025");
    expect(epocaDeRetrospectiva(new Date(2026, 0, 20))).toBe("2025");
    expect(epocaDeRetrospectiva(new Date(2026, 0, 21))).toBeNull();
  });
});
