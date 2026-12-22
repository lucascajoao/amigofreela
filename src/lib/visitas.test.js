import { describe, expect, it } from "vitest";
import { enderecoSemDetalhes } from "./visitas.js";

describe("enderecoSemDetalhes", () => {
  it("tira IDs das telas do app", () => {
    expect(enderecoSemDetalhes("https://www.amigofreela.com.br/app/#/projeto/123e4567")).toBe("https://www.amigofreela.com.br/app/#/projeto");
    expect(enderecoSemDetalhes("https://www.amigofreela.com.br/app/#/novo?primeiro=1")).toBe("https://www.amigofreela.com.br/app/#/novo");
  });
  it("mantém só os parâmetros de origem", () => {
    expect(enderecoSemDetalhes("https://www.amigofreela.com.br/?ref=linkedin&email=a@b.c")).toBe("https://www.amigofreela.com.br/?ref=linkedin");
    expect(enderecoSemDetalhes("https://www.amigofreela.com.br/?utm_source=ig&token=x")).toBe("https://www.amigofreela.com.br/?utm_source=ig");
  });
  it("deixa a página inicial como está e descarta endereço inválido", () => {
    expect(enderecoSemDetalhes("https://www.amigofreela.com.br/")).toBe("https://www.amigofreela.com.br/");
    expect(enderecoSemDetalhes("não é url")).toBeNull();
  });
});
