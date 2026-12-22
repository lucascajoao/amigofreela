import { describe, expect, it } from "vitest";
import { comPref, novo, personalizar, termos, termosDoPerfil } from "./profissoes.js";
import { proximaEtapa } from "../components/ui.jsx";

describe("função na produção", () => {
  it("revisor não tem a etapa de validação e o deslize finaliza", () => {
    const T = personalizar(termos("freela"), { funcao: "revisor" });
    expect(T.etapas).toEqual(["Em processo", "Ajustes", "Finalizado"]);
    expect(T.status["Em processo"]).toBe("Revisando");
    expect(proximaEtapa({ status: "Em processo" }, T)).toBe("Finalizado");
    // Projeto antigo parado em Validação continua tendo para onde ir.
    expect(T.passos["Validação"][0][0]).toBe("Finalizado");
  });
  it("autor e editor mantêm o tempo com o cliente", () => {
    expect(personalizar(termos("freela"), { funcao: "autor" }).status["Validação"]).toBe("Com o editor");
    expect(personalizar(termos("freela"), { funcao: "editor" }).etapas).toContain("Validação");
  });
  it("função não vale para outras profissões", () => {
    expect(personalizar(termos("saude"), { funcao: "revisor" }).status["Em processo"]).toBe("Agendado");
  });
});

describe("personalizar tudo", () => {
  it("troca cliente e projeto também nos textos", () => {
    const T = personalizar(termos("freela"), { nomes: { cliente: "abacaxi", clientes: "abacaxis", item: "tarefa", itens: "tarefas" } });
    expect(T.cliente).toBe("abacaxi");
    expect(T.passos["Em processo"][0][1]).toBe("Enviei para o abacaxi validar");
    expect(T.status["Validação"]).toBe("Com o abacaxi");
    expect(novo(T)).toBe("Nova tarefa");
  });
  it("renomeia etapas, ignora vazios e corta textos longos", () => {
    const T = personalizar(termos("freela"), { funcao: "editor", nomes: { "status.Em processo": "  lendo  ", "status.Ajustes": "", cliente: "x".repeat(80) } });
    expect(T.status["Em processo"]).toBe("Lendo");
    expect(T.status.Ajustes).toBe("Ajustes");
    expect(T.cliente.length).toBe(30);
  });
  it("sem preferência fica igual ao padrão", () => {
    expect(termosDoPerfil({ profissao: "freela" })).toBe(termos("freela"));
    expect(termosDoPerfil({ profissao: "freela", termos: {} }).status).toEqual(termos("freela").status);
  });
  it("guarda por profissão e voltar ao padrão não apaga as outras", () => {
    const perfil = { profissao: "freela", termos: { aulas: { nomes: { cliente: "estudante" } }, freela: { funcao: "revisor" } } };
    expect(comPref(perfil, () => ({}))).toEqual({ aulas: { nomes: { cliente: "estudante" } } });
    expect(comPref(perfil, (p) => ({ ...p, funcao: "autor" })).freela.funcao).toBe("autor");
  });
});
