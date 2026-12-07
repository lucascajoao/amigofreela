import { describe, expect, it } from "vitest";
import { gerarCSV, lerCSV, linhasParaFreelas } from "./csv.js";

describe("CSV", () => {
  it("exporta e importa de volta sem perder dados", () => {
    const freelas = [{ client_id: "c1", projeto: 'Revisão "EF6"; cap. 1', inicio: "2026-04-06", prazo: "2026-04-09", prazo_ajuste: "", valor: 128.5, status: "Finalizado", pago: true, nf: "A emitir", obs: "" }];
    const csv = gerarCSV(freelas, { c1: { nome: "MLETRAS" } });
    const [item] = linhasParaFreelas(lerCSV(csv));
    expect(item).toMatchObject({ cliente: "MLETRAS", projeto: 'Revisão "EF6"; cap. 1', prazo: "2026-04-09", valor: 128.5, status: "Finalizado", pago: true });
  });

  it("aceita planilha com vírgula, datas brasileiras e valor com R$", () => {
    const texto = "Cliente,Projeto,Prazo,Valor,Status,Pago\nOPET,Cap. 4,26/04/2026,\"R$ 1.200,00\",Validação,não\n";
    const [item] = linhasParaFreelas(lerCSV(texto));
    expect(item).toMatchObject({ cliente: "OPET", prazo: "2026-04-26", valor: 1200, status: "Validação", pago: false });
  });

  it("status desconhecido (ex.: Atrasado) vira Em processo", () => {
    const [item] = linhasParaFreelas(lerCSV("Projeto;Status\nX;Atrasado"));
    expect(item.status).toBe("Em processo");
  });
});

describe("CSV v6", () => {
  it("leva e traz a data do pagamento", () => {
    const csv = gerarCSV([{ client_id: "", projeto: "X", valor: 10, status: "Finalizado", pago: true, pago_em: "2026-03-02" }], {});
    expect(linhasParaFreelas(lerCSV(csv))[0].pago_em).toBe("2026-03-02");
  });
});

import { normalizarNF } from "./csv.js";
describe("NF da planilha", () => {
  it("traduz os jeitos comuns para o que o banco aceita", () => {
    expect(normalizarNF("Sim")).toBe("Emitida");
    expect(normalizarNF("pendente")).toBe("A emitir");
    expect(normalizarNF("A emitir")).toBe("A emitir");
    expect(normalizarNF("Não")).toBe("Não se aplica");
    expect(normalizarNF("xyz")).toBe("");
  });
});
