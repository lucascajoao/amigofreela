import { describe, expect, it } from "vitest";
import { csvNotas, projetosDoPeriodo, resumoContador } from "./relatorios.js";
import { termos } from "./profissoes.js";

const clientesPorId = { c1: { id: "c1", nome: "Padaria" } };
const freelas = [
  { id: "a", client_id: "c1", projeto: "Logo", valor: 300, status: "Finalizado", pago: true, pago_em: "2026-11-05", prazo: "2026-10-30", nota_id: "n1" },
  { id: "b", client_id: "", projeto: "Site", valor: 700.5, status: "Finalizado", pago: true, pago_em: "2026-11-20", prazo: "2026-11-01", nota_id: "" },
  { id: "c", client_id: "c1", projeto: "Cartaz", valor: 90, status: "Finalizado", pago: false, prazo: "2026-11-15", nota_id: "" },
  { id: "d", client_id: "c1", projeto: "Antigo", valor: 50, status: "Finalizado", pago: true, pago_em: "2026-09-01", prazo: "2026-09-01", nota_id: "" },
];
const notas = [{ id: "n1", tipo: "NFS-e", numero: "7", emitida_em: "2026-11-06", client_id: "c1", obs: "" }];

describe("relatórios", () => {
  it("filtra por dia do pagamento ou pela data", () => {
    expect(projetosDoPeriodo(freelas, { de: "2026-11-01", ate: "2026-11-30" }).map((f) => f.id)).toEqual(["a", "b"]);
    expect(projetosDoPeriodo(freelas, { de: "2026-11-01", ate: "2026-11-30", base: "prazo" }).map((f) => f.id)).toEqual(["b", "c"]);
  });

  it("planilha de notas tem uma linha por projeto", () => {
    const linhas = csvNotas(notas, freelas, clientesPorId).split("\n");
    expect(linhas).toHaveLength(2);
    expect(linhas[1]).toBe("NFS-e;7;06/11/2026;Padaria;Logo;Padaria;300;05/11/2026;");
  });

  it("resumo traz recebido, notas, o que ficou sem nota e o que falta receber", () => {
    const r = resumoContador({ nome: "Ana", T: termos("freela"), de: "2026-11-01", ate: "2026-11-30", freelas, notas, clientesPorId });
    expect(r).toContain("Período: 01/11/2026 a 30/11/2026");
    expect(r).toMatch(/Recebido no período: R\$\s1\.000,50 \(2 itens\)/);
    expect(r).toMatch(/NFS-e nº 7, 06\/11\/2026, Padaria: R\$\s300,00/);
    expect(r).toMatch(/Recebido sem nota vinculada: R\$\s700,50/);
    expect(r).toMatch(/a receber \(hoje\): R\$\s90,00/);
    expect(r).not.toContain("Antigo");
  });
});
