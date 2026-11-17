import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App.jsx";
import { criarFakeSupabase } from "./test/fakeSupabase.js";

afterEach(cleanup);

describe("fluxo completo", () => {
  it("cadastro → onboarding → primeiro projeto", async () => {
    const sb = criarFakeSupabase();
    render(<App sb={sb} />);

    // Tela de entrada → modo cadastro
    fireEvent.click(await screen.findByText(/criar grátis/i));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "lucas@exemplo.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "segredo1" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar conta grátis" }));

    // Onboarding
    await screen.findByText("Bem-vindo!");
    fireEvent.change(screen.getByPlaceholderText("Como quer ser chamado"), { target: { value: "Lucas João" } });
    fireEvent.change(screen.getByPlaceholderText("Nome do cliente"), { target: { value: "Editora Opet" } });
    fireEvent.click(screen.getByLabelText("Adicionar cliente"));
    fireEvent.click(screen.getByRole("button", { name: /Começar/ }));

    // Início vazio, com saudação pelo primeiro nome
    await screen.findByText(/, Lucas!/);
    expect(screen.getByText("Nenhum projeto ainda.", { exact: false })).toBeTruthy();
    expect(sb.db.tables.clients.map((c) => c.nome)).toEqual(["Editora Opet"]);

    // Novo projeto
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar o primeiro freela" }));
    fireEvent.click(screen.getByRole("button", { name: "Editora Opet" }));
    fireEvent.change(screen.getByPlaceholderText("Ex.: Revisão do capítulo 4"), { target: { value: "Autoria cap. 5" } });
    fireEvent.change(screen.getByPlaceholderText("0,00"), { target: { value: "990" } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar projeto" }));

    await screen.findByText("Projeto adicionado");
    expect(sb.db.tables.freelances).toHaveLength(1);
    expect(sb.db.tables.freelances[0]).toMatchObject({ projeto: "Autoria cap. 5", valor: 990, client_id: sb.db.tables.clients[0].id });
  });

  it("login com senha errada mostra o erro em vez de travar", async () => {
    const sb = criarFakeSupabase();
    render(<App sb={sb} />);
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "x@y.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "segredo1" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Email ou senha incorretos.");
    expect(screen.getByRole("button", { name: "Entrar" }).disabled).toBe(false);
  });

  it("ao mudar para Ajustes, pergunta o novo prazo", async () => {
    const sb = criarFakeSupabase();
    await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
    const uidAtual = sb.auth.session.user.id;
    sb.db.tables.profiles[0].nome = "Lucas";
    sb.db.tables.freelances.push({ id: "f1", user_id: uidAtual, projeto: "Cap. 3", valor: 1200, status: "Validação", prazo: "2026-04-15", pago: false });
    render(<App sb={sb} />);

    fireEvent.click(await screen.findByRole("button", { name: "Prazos" }));
    fireEvent.click(await screen.findByText("Cap. 3"));
    fireEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    expect(await screen.findByText("Novo prazo para os ajustes")).toBeTruthy();
    const dialog = screen.getByRole("dialog");
    fireEvent.change(dialog.querySelector("input[type=date]"), { target: { value: "2099-01-10" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await screen.findByText("Projeto atualizado");
    expect(sb.db.tables.freelances[0]).toMatchObject({ status: "Ajustes", prazo_ajuste: "2099-01-10" });
  });
});
