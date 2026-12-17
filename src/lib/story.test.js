import { describe, expect, it } from "vitest";
import { textosStory } from "./story.js";
import { PROFISSOES } from "./profissoes.js";
const PADRAO = PROFISSOES.freela;

const r = { ano: "2026", total: 49405, entregues: 104, clientes: 8, melhorMes: { nome: "agosto", valor: 9000 }, topCliente: { nome: "Opet", valor: 12000 }, meses: Array(12).fill(100) };

describe("imagem de story da retrospectiva", () => {
  it("diz o ano, as entregas, os clientes e o melhor mês", () => {
    const x = textosStory(r, PADRAO);
    expect(x.titulo).toBe("Meu 2026");
    expect(x.numero).toBe("104");
    expect(x.rotulo).toBe("projetos entregues");
    expect(x.clientes).toBe("para 8 clientes");
    expect(x.melhorMes).toBe("agosto");
    expect(x.fechamento).toBe("Bora pra 2027!");
  });

  it("não mostra valores em reais nem o nome de cliente", () => {
    const texto = JSON.stringify({ ...textosStory(r, PADRAO), meses: undefined });
    expect(texto).not.toMatch(/R\$|49|9\.000|Opet/);
  });
});

it("aulas: concluídas, no feminino", () => {
  expect(textosStory(r, PROFISSOES.aulas).rotulo).toBe("aulas concluídas");
  expect(textosStory({ ...r, entregues: 1 }, PROFISSOES.saude).rotulo).toBe("atendimento concluído");
});
