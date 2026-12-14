import { describe, expect, it } from "vitest";
import { assuntoDoEmail, hojeISO, linhasDoResumo, maisDiasISO, montarEmail, montarResumo } from "../../supabase/functions/_shared/resumoDiario.js";

// Segunda, 14/12/2026, 13h em UTC = 10h em São Paulo.
const AGORA = new Date("2026-12-14T13:00:00Z");
const f = (o) => ({ status: "Em processo", prazo: null, prazo_ajuste: null, hora: null, pago: false, nf: "", ...o });

describe("datas no fuso de São Paulo", () => {
  it("usa o dia de São Paulo, não o de UTC", () => {
    expect(hojeISO(new Date("2026-12-15T01:30:00Z"))).toBe("2026-12-14"); // 22h30 do dia 14 em SP
    expect(maisDiasISO("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("montarResumo", () => {
  const freelas = [
    f({ prazo: "2026-12-14" }),
    f({ prazo: "2026-12-14" }),
    f({ prazo: "2026-12-15" }),
    f({ prazo: "2026-12-10" }), // atrasado
    f({ status: "Validação", prazo: "2026-12-01" }), // com o cliente: não conta
    f({ status: "Ajustes", prazo: "2026-12-01", prazo_ajuste: "2026-12-18" }), // vale o ajuste
    f({ status: "Finalizado", prazo: "2026-12-05" }), // a receber
    f({ status: "Finalizado", prazo: "2026-12-02", pago: true, nf: "A emitir" }), // sem nota
  ];
  it("conta hoje, amanhã, atrasos, semana, cobranças e notas", () => {
    const r = montarResumo(freelas, "freela", AGORA);
    expect(r).toMatchObject({ hojeTotal: 2, amanhaTotal: 1, atrasados: 1, semana: 4, aReceber: 1, semNota: 1, segunda: true });
  });
  it("escreve as frases e o assunto sem nomes nem valores", () => {
    const r = montarResumo(freelas, "freela", AGORA);
    expect(linhasDoResumo(r)).toEqual([
      "1 projeto com atraso.",
      "Hoje: 2 entregas.",
      "Amanhã: 1 entrega.",
      "Nesta semana: 4 entregas.",
      "1 projeto entregue esperando pagamento.",
      "1 projeto pago ainda sem nota fiscal.",
    ]);
    expect(assuntoDoEmail(r)).toBe("Seu dia, 14/12: 1 projeto com atraso");
  });
  it("na agenda (saúde, aulas) mostra o primeiro horário", () => {
    const r = montarResumo([f({ prazo: "2026-12-14", hora: "14:00" }), f({ prazo: "2026-12-14", hora: "09:30" })], "aulas", AGORA);
    expect(linhasDoResumo(r)[0]).toBe("Hoje: 2 aulas, a primeira às 9h30.");
    expect(assuntoDoEmail(r)).toBe("Seu dia, 14/12: 2 aulas hoje");
  });
  it("dia sem nada vira um e-mail curto", () => {
    const r = montarResumo([], "saude", AGORA);
    expect(linhasDoResumo(r)).toEqual([]);
    const e = montarEmail({ nome: "Ana Souza", resumo: r, linkApp: "https://x/app/", linkSair: "https://x/sair" });
    expect(e.assunto).toBe("Seu dia, 14/12: dia tranquilo");
    expect(e.texto).toContain("Oi, Ana!");
    expect(e.texto).toContain("https://x/sair");
  });
  it("escapa o nome no HTML", () => {
    const e = montarEmail({ nome: "<b>Zé</b>", resumo: montarResumo([], "freela", AGORA), linkApp: "a", linkSair: "b" });
    expect(e.html).not.toContain("<b>Zé");
    expect(e.html).toContain("&lt;b&gt;Zé");
  });
});
