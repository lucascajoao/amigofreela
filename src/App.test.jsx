import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import App from "./App.jsx";
import { criarFakeSupabase } from "./test/fakeSupabase.js";

beforeEach(() => { window.history.replaceState(null, "", "/"); window.scrollTo = () => {}; });
afterEach(cleanup);

async function entrarComDados(extra = []) {
  const sb = criarFakeSupabase();
  await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
  const u = sb.auth.session.user.id;
  sb.db.tables.profiles[0].nome = "Lucas João";
  sb.db.tables.clients.push({ id: "c1", user_id: u, nome: "Opet", cor: "#F5A03A" });
  extra.forEach((f) => sb.db.tables.freelances.push({ user_id: u, client_id: "c1", prazo_ajuste: "", nf: "", obs: "", pago: false, ...f }));
  render(<App sb={sb} />);
  return sb;
}

describe("fluxo completo", () => {
  it("cadastro → primeiros passos → primeiro projeto", async () => {
    const sb = criarFakeSupabase();
    render(<App sb={sb} />);

    fireEvent.click(await screen.findByRole("button", { name: "Criar conta" }));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "lucas@exemplo.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "segredo1" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar conta grátis" }));

    // Primeiros passos: nome → WhatsApp → clientes
    await screen.findByText("Como podemos te chamar?");
    fireEvent.change(screen.getByPlaceholderText("Como quer ser chamado"), { target: { value: "Lucas João" } });
    fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
    await screen.findByText("Qual é o seu WhatsApp?");
    fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
    await screen.findByText("Para quem você trabalha?");
    fireEvent.change(screen.getByPlaceholderText("Nome do cliente"), { target: { value: "Editora Opet" } });
    fireEvent.click(screen.getByLabelText("Adicionar cliente"));
    fireEvent.click(screen.getByRole("button", { name: /Começar/ }));

    // Hoje, vazio, com saudação pelo primeiro nome
    await screen.findByText("Lucas");
    expect(screen.getByText("Vamos começar?")).toBeTruthy();
    expect(sb.db.tables.clients.map((c) => c.nome)).toEqual(["Editora Opet"]);

    // Novo projeto, com valor no formato brasileiro
    fireEvent.click(screen.getByRole("button", { name: /Cadastrar o primeiro freela/ }));
    fireEvent.change(await screen.findByPlaceholderText("Ex.: Revisão do capítulo 4"), { target: { value: "Autoria cap. 5" } });
    fireEvent.click(screen.getByRole("button", { name: "Editora Opet" }));
    fireEvent.change(screen.getByLabelText("Valor em reais"), { target: { value: "1.200,50" } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar projeto" }));

    await screen.findByText("Projeto adicionado");
    expect(sb.db.tables.freelances).toHaveLength(1);
    expect(sb.db.tables.freelances[0]).toMatchObject({ projeto: "Autoria cap. 5", valor: 1200.5, client_id: sb.db.tables.clients[0].id });
    // Abre direto a tela do projeto criado
    expect(await screen.findByRole("heading", { name: "Autoria cap. 5" })).toBeTruthy();
  });

  it("login com senha errada mostra o erro em vez de travar", async () => {
    const sb = criarFakeSupabase();
    render(<App sb={sb} />);
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "x@y.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "segredo1" } });
    fireEvent.click(document.querySelector("button[type=submit]"));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Email ou senha incorretos.");
  });

  it("“Voltou com ajustes” pede o novo prazo e grava", async () => {
    window.history.replaceState(null, "", "#/projeto/f1");
    const sb = await entrarComDados([{ id: "f1", projeto: "Cap. 3", valor: 1200, status: "Validação", prazo: "2026-04-15" }]);
    fireEvent.click(await screen.findByRole("button", { name: /Voltou com ajustes/ }));
    const janela = await screen.findByRole("dialog", { name: "Novo prazo para os ajustes" });
    fireEvent.change(janela.querySelector("input[type=date]"), { target: { value: "2099-01-10" } });
    fireEvent.click(within(janela).getByRole("button", { name: "Confirmar" }));
    await screen.findByText("Agora: Ajustes");
    expect(sb.db.tables.freelances[0]).toMatchObject({ status: "Ajustes", prazo_ajuste: "2099-01-10" });
  });

  it("“Recebi” marca o pagamento com a data do dia", async () => {
    window.history.replaceState(null, "", "#/hoje");
    const sb = await entrarComDados([{ id: "f2", projeto: "Cap. 7", valor: 800, status: "Finalizado", prazo: "2026-01-10" }]);
    fireEvent.click(await screen.findByRole("button", { name: "Marcar Cap. 7 como pago" }));
    await screen.findByText("Pagamento registrado");
    expect(sb.db.tables.freelances[0].pago).toBe(true);
    expect(sb.db.tables.freelances[0].pago_em).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("excluir pede confirmação na própria tela", async () => {
    window.history.replaceState(null, "", "#/projeto/f3");
    const sb = await entrarComDados([{ id: "f3", projeto: "Cap. 9", valor: 100, status: "Em processo", prazo: "2099-01-01" }]);
    fireEvent.click(await screen.findByRole("button", { name: /Excluir/ }));
    const janela = await screen.findByRole("dialog", { name: "Excluir projeto?" });
    fireEvent.click(within(janela).getByRole("button", { name: "Excluir" }));
    await screen.findByText("Projeto excluído");
    expect(sb.db.tables.freelances).toHaveLength(0);
  });
});

describe("segurança e Google", () => {
  it("botão do Google chama o Supabase pelo objeto (sem o erro da v4)", async () => {
    const sb = criarFakeSupabase();
    render(<App sb={sb} />);
    fireEvent.click(await screen.findByRole("button", { name: /Entrar com Google/ }));
    await new Promise((r) => setTimeout(r, 0));
    expect(sb.auth.calls).toContainEqual(["oauth", "google", true]);
  });

  it("cadastro recusa senha fraca", async () => {
    render(<App sb={criarFakeSupabase()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Criar conta" }));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@b.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "abcdefgh" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar conta grátis" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/letras e números/);
  });

  it("WhatsApp é guardado só com números; número inválido é barrado", async () => {
    window.history.replaceState(null, "", "#/perfil");
    const sb = await entrarComDados();
    const campo = await screen.findByPlaceholderText("(13) 99999-9999");
    fireEvent.change(campo, { target: { value: "123" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar perfil" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/não parece um WhatsApp/);
    fireEvent.change(campo, { target: { value: "(13) 99999-8888" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar perfil" }));
    await screen.findByText("Perfil salvo");
    expect(sb.db.tables.profiles[0].whatsapp).toBe("13999998888");
  });

  it("excluir a conta apaga tudo e volta para a tela de entrada", async () => {
    window.history.replaceState(null, "", "#/perfil");
    const sb = await entrarComDados([{ id: "f9", projeto: "X", valor: 1, status: "Em processo" }]);
    fireEvent.click(await screen.findByRole("button", { name: /Excluir minha conta/ }));
    const janela = await screen.findByRole("dialog", { name: "Excluir sua conta?" });
    fireEvent.click(within(janela).getByRole("button", { name: "Excluir minha conta" }));
    await screen.findByRole("button", { name: /Entrar com Google/ });
    expect(sb.db.tables.freelances).toHaveLength(0);
    expect(sb.db.tables.profiles).toHaveLength(0);
  });
});
