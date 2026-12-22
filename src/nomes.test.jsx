// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import CartaoNomes from "./components/Nomes.jsx";
import { TermosProvider, termosDoPerfil } from "./lib/profissoes.js";

afterEach(cleanup);
const montar = (perfil, onSalvar = vi.fn()) => {
  render(<TermosProvider value={termosDoPerfil(perfil)}><CartaoNomes perfil={perfil} onSalvar={onSalvar} /></TermosProvider>);
  return onSalvar;
};

describe("Nomes no app", () => {
  it("balão pergunta a função e salva na hora", () => {
    const onSalvar = montar({ profissao: "freela", termos: {} });
    fireEvent.click(screen.getByRole("button", { name: "Revisor" }));
    expect(onSalvar).toHaveBeenCalledWith({ freela: { funcao: "revisor", dispensou: true } }, "Etapas de revisor");
  });
  it("depois de escolher, mostra as etapas novas e o voltar ao padrão", () => {
    const onSalvar = montar({ profissao: "freela", termos: { freela: { funcao: "revisor", dispensou: true } } });
    expect(screen.getByText(/Revisando → Nova rodada → Entregue/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Voltar ao padrão" }));
    expect(onSalvar).toHaveBeenCalledWith({ freela: { dispensou: true } }, "Tudo no padrão");
  });
  it("personalizar tudo salva só os campos preenchidos", async () => {
    const onSalvar = montar({ profissao: "freela", termos: {} }, vi.fn().mockResolvedValue(true));
    fireEvent.click(screen.getByRole("button", { name: "Personalizar tudo" }));
    fireEvent.change(screen.getByPlaceholderText("cliente"), { target: { value: "abacaxi" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar nomes" }));
    expect(onSalvar).toHaveBeenCalledWith({ freela: { nomes: { cliente: "abacaxi" }, dispensou: true } }, "Nomes salvos");
  });
  it("sem balão de função para profissionais da saúde", () => {
    montar({ profissao: "saude", termos: {} });
    expect(screen.queryByText(/função na produção/)).toBeNull();
  });
});
