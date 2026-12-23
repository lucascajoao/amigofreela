import { limiteMei } from "../telas/Dinheiro.jsx";
import { describe, expect, it } from "vitest";
import { planejarLembretes, PREFS_PADRAO } from "./lembretes.js";
import { termos } from "./profissoes.js";

// Quarta-feira, 10/12/2025, 10h (horário local).
const AGORA = new Date(2025, 11, 10, 10, 0);
const clientes = [{ id: "c1", nome: "Editora Opet" }, { id: "c2", nome: "M. S." }];
const achar = (lista, inicio) => lista.filter((l) => l.chave.startsWith(inicio));
const dia = (d) => `${d.getDate()}/${d.getMonth() + 1} ${d.getHours()}h${d.getMinutes() || ""}`;

describe("lembretes: freelancer e serviços", () => {
  const T = termos("freela");
  it("avisa na véspera e no dia da entrega, no horário escolhido", () => {
    const freelas = [{ id: "f1", client_id: "c1", projeto: "Capítulo 3", status: "Em processo", prazo: "2025-12-12" }];
    const l = planejarLembretes({ freelas, clientes }, T, PREFS_PADRAO, AGORA);
    expect(achar(l, "vespera").map((x) => [x.titulo, x.texto, dia(x.quando)])).toEqual([["Entrega amanhã", "Capítulo 3 · Editora Opet", "11/12 8h"]]);
    expect(dia(achar(l, "dia")[0].quando)).toBe("12/12 8h");
    expect(achar(l, "dia")[0].rota).toBe("/projeto/f1");
  });
  it("com o cliente (validação) não avisa prazo; em ajustes vale o novo prazo", () => {
    const freelas = [
      { id: "f1", status: "Validação", prazo: "2025-12-12" },
      { id: "f2", status: "Ajustes", prazo: "2025-12-01", prazo_ajuste: "2025-12-15", projeto: "Logo" },
    ];
    const l = planejarLembretes({ freelas, clientes }, T, PREFS_PADRAO, AGORA);
    expect(l.filter((x) => x.chave.includes("f1"))).toEqual([]);
    expect(achar(l, "dia:f2")[0].titulo).toBe("Entrega hoje (ajustes)");
    expect(dia(achar(l, "dia:f2")[0].quando)).toBe("15/12 8h");
  });
  it("cobrança: 7, 15 e 30 dias depois de entregue, com botão de marcar pago", () => {
    const freelas = [{ id: "f1", client_id: "c1", projeto: "Capa", status: "Finalizado", status_desde: "2025-12-05", pago: false, valor: 1200 }];
    const l = achar(planejarLembretes({ freelas, clientes }, T, PREFS_PADRAO, AGORA), "cobranca");
    expect(l.map((x) => dia(x.quando))).toEqual(["12/12 8h", "20/12 8h", "4/1 8h"]);
    expect(l[0].titulo).toBe("Editora Opet: 7 dias sem pagar");
    expect(l[0].texto).toMatch(/R\$\s?1\.200,00 · Capa/);
    expect(l[0]).toMatchObject({ acao: "cobranca", freelaId: "f1" });
  });
  it("resumo na segunda e notas no dia 1º", () => {
    const freelas = [
      { id: "f1", status: "Em processo", prazo: "2025-12-16" },
      { id: "f2", status: "Finalizado", pago: true, pago_em: "2025-12-03", nf: "A emitir", valor: 500 },
    ];
    const l = planejarLembretes({ freelas, clientes }, T, PREFS_PADRAO, AGORA);
    const resumo = achar(l, "resumo")[0];
    expect(dia(resumo.quando)).toBe("15/12 8h");
    expect(resumo.texto).toBe("1 entrega.");
    const notas = achar(l, "notas")[0];
    expect(dia(notas.quando)).toBe("1/1 8h");
    expect(notas.texto).toBe("1 projeto de dezembro ainda sem nota fiscal.");
  });
  it("MEI: avisa ao passar de 80% do limite", () => {
    const freelas = [{ id: "f1", status: "Finalizado", pago: true, pago_em: "2025-06-01", valor: 70000 }];
    const l = achar(planejarLembretes({ freelas, clientes }, T, PREFS_PADRAO, AGORA), "mei");
    expect(l[0].titulo).toBe("Perto do limite do MEI");
    expect(l[0].texto).toMatch(/86%/);
  });
  it("MEI: o limite muda com o ano (R$ 81 mil até 2026, R$ 110 mil em 2027, R$ 140 mil depois)", () => {
    expect([2025, 2026, 2027, 2028, 2030].map(limiteMei)).toEqual([81000, 81000, 110000, 140000, 140000]);
    const freelas = [{ id: "f1", status: "Finalizado", pago: true, pago_em: "2027-06-01", valor: 70000 }];
    const agora2027 = new Date(2027, 6, 10, 10, 0);
    expect(achar(planejarLembretes({ freelas, clientes }, T, PREFS_PADRAO, agora2027), "mei")).toEqual([]);
    const mais = [{ ...freelas[0], valor: 90000 }];
    const l = achar(planejarLembretes({ freelas: mais, clientes }, T, PREFS_PADRAO, agora2027), "mei");
    expect(l[0].titulo).toBe("Perto do limite do MEI");
    expect(l[0].texto).toMatch(/82% do limite de R\$\s?110\.000/);
  });
  it("desligado não agenda nada; cada tipo pode ser desligado", () => {
    const freelas = [{ id: "f1", status: "Em processo", prazo: "2025-12-12" }];
    expect(planejarLembretes({ freelas, clientes }, T, { ...PREFS_PADRAO, ativo: false }, AGORA)).toEqual([]);
    expect(achar(planejarLembretes({ freelas, clientes }, T, { ...PREFS_PADRAO, prazos: false }, AGORA), "dia")).toEqual([]);
  });
});

describe("lembretes: saúde e aulas", () => {
  it("saúde: véspera às 20h e 1h antes, sem nome de paciente", () => {
    const T = termos("saude");
    const freelas = [
      { id: "a1", client_id: "c2", projeto: "Sessão", status: "Em processo", prazo: "2025-12-11", hora: "14:00" },
      { id: "a2", client_id: "c2", projeto: "Sessão", status: "Em processo", prazo: "2025-12-11", hora: "08:30" },
      { id: "a3", client_id: "c2", status: "Finalizado", status_desde: "2025-12-02", pago: false, valor: 200 },
    ];
    const l = planejarLembretes({ freelas, clientes }, T, PREFS_PADRAO, AGORA);
    const vespera = achar(l, "vespera")[0];
    expect([vespera.titulo, vespera.texto, dia(vespera.quando)]).toEqual(["Amanhã: 2 atendimentos", "Você tem 2 atendimentos, o primeiro às 8h30.", "10/12 20h"]);
    const antes = achar(l, "antes").map((x) => [x.titulo, x.texto, dia(x.quando)]);
    expect(antes).toEqual([["Atendimento às 8h30", "Daqui a uma hora.", "11/12 7h30"], ["Atendimento às 14h", "Daqui a uma hora.", "11/12 13h"]]);
    const cobranca = achar(l, "cobranca")[0];
    expect(cobranca.titulo).toBe("Atendimento de 02/12 sem pagamento");
    expect(JSON.stringify(l)).not.toMatch(/M\. S\./);
  });
  it("aulas: mostra o aluno 1h antes", () => {
    const T = termos("aulas");
    const freelas = [{ id: "a1", client_id: "c1", projeto: "Inglês", status: "Em processo", prazo: "2025-12-10", hora: "16:00" }];
    const l = achar(planejarLembretes({ freelas, clientes }, T, PREFS_PADRAO, AGORA), "antes");
    expect([l[0].titulo, l[0].texto, dia(l[0].quando)]).toEqual(["Aula às 16h", "Inglês · Editora Opet", "10/12 15h"]);
  });
});

describe("lembretes: no máximo 3 avisos por dia", async () => {
  const { protegerCanal } = await import("./lembretes.js");
  const aviso = (chave, h) => ({ id: 1, chave, quando: new Date(2025, 11, 12, h), titulo: chave.split(":")[0], texto: "", rota: "/" });
  it("com 5 avisos no mesmo dia, ficam os 2 mais importantes e um resumo", () => {
    const l = protegerCanal([aviso("resumo:a", 9), aviso("dia:f1", 8), aviso("cobranca:f2", 10), aviso("notas:x", 11), aviso("vespera:f3", 8)]);
    expect(l).toHaveLength(3);
    expect(l.map((x) => x.chave.split(":")[0])).toEqual(expect.arrayContaining(["dia", "vespera", "juntos"]));
    expect(l.find((x) => x.chave.startsWith("juntos")).titulo).toBe("E mais 3 coisas para ver hoje");
  });
  it("até 3 no dia passam como estão", () => {
    const lista = [aviso("dia:f1", 8), aviso("cobranca:f2", 10), aviso("notas:x", 11)];
    expect(protegerCanal(lista)).toHaveLength(3);
  });
});
