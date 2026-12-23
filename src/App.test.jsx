import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "./App.jsx";
import { criarFakeSupabase } from "./test/fakeSupabase.js";
import { decifrar } from "./lib/cofre.js";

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

    // Primeiros passos: nome → profissão → como declara → clientes
    await screen.findByText("Como podemos te chamar?");
    fireEvent.change(screen.getByPlaceholderText("Como quer ser chamado"), { target: { value: "Lucas João" } });
    fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
    await screen.findByText("O que você faz?");
    expect(screen.getByRole("radio", { name: /Freelancer/ }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
    await screen.findByText("Como você declara o que recebe?");
    fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
    expect(screen.getByRole("alert").textContent).toMatch(/Escolha uma opção/);
    fireEvent.click(screen.getByRole("radio", { name: /^MEI/ }));
    fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
    await screen.findByText("Para quem você trabalha?");
    expect(screen.queryByText("Qual é o seu WhatsApp?")).toBeNull();
    fireEvent.change(screen.getByPlaceholderText("Ex.: Padaria Pão Quente"), { target: { value: "Editora Opet" } });
    fireEvent.click(screen.getByLabelText("Adicionar cliente"));
    fireEvent.click(screen.getByRole("button", { name: /Começar/ }));

    // O cadastro termina já no primeiro projeto
    await screen.findByText("Seu primeiro projeto");
    expect(sb.db.tables.profiles[0].whatsapp ?? "").toBe("");
    expect(await Promise.all(sb.db.tables.clients.map((c) => decifrar(c.nome)))).toEqual(["Editora Opet"]);
    expect(sb.db.tables.clients[0].nome.startsWith("c1:")).toBe(true);

    // Primeiro projeto, com valor no formato brasileiro
    fireEvent.change(await screen.findByPlaceholderText("Ex.: Identidade visual de uma padaria"), { target: { value: "Autoria cap. 5" } });
    fireEvent.click(screen.getByRole("button", { name: "Editora Opet" }));
    fireEvent.change(screen.getByLabelText("Valor em reais"), { target: { value: "1.200,50" } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar projeto" }));

    await screen.findByText("Projeto adicionado");
    expect(sb.db.tables.freelances).toHaveLength(1);
    const salvo = sb.db.tables.freelances[0];
    expect(salvo).toMatchObject({ valor: 0, client_id: sb.db.tables.clients[0].id });
    expect([await decifrar(salvo.projeto), await decifrar(salvo.valor_c)]).toEqual(["Autoria cap. 5", "1200.5"]);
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

  it("excluir some na hora, oferece Desfazer e apaga ao sair do app", async () => {
    window.history.replaceState(null, "", "#/projeto/f3");
    const sb = await entrarComDados([{ id: "f3", projeto: "Cap. 9", valor: 100, status: "Em processo", prazo: "2099-01-01" }]);
    fireEvent.click(await screen.findByRole("button", { name: /Excluir/ }));
    await screen.findByText("Projeto excluído");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText("Cap. 9")).toBeNull();
    expect(sb.db.tables.freelances).toHaveLength(1); // ainda dá para desfazer
    window.dispatchEvent(new Event("pagehide"));
    await waitFor(() => expect(sb.db.tables.freelances).toHaveLength(0));
  });

  it("Desfazer traz o projeto de volta sem apagar nada", async () => {
    window.history.replaceState(null, "", "#/projeto/f4");
    const sb = await entrarComDados([{ id: "f4", projeto: "Cap. 10", valor: 100, status: "Em processo", prazo: "2099-01-01" }]);
    fireEvent.click(await screen.findByRole("button", { name: /Excluir/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Desfazer" }));
    await screen.findByText("Pronto, voltou");
    expect(await screen.findByText("Cap. 10")).toBeTruthy();
    window.dispatchEvent(new Event("pagehide"));
    await new Promise((r) => setTimeout(r, 20));
    expect(sb.db.tables.freelances).toHaveLength(1);
  });

  it("marcar como pago muda na hora e comemora", async () => {
    window.history.replaceState(null, "", "#/hoje");
    const vibrar = vi.fn();
    navigator.vibrate = vibrar;
    const sb = await entrarComDados([{ id: "f5", projeto: "Cap. 11", valor: 800, status: "Finalizado", prazo: "2026-01-10" }]);
    fireEvent.click(await screen.findByRole("button", { name: "Marcar Cap. 11 como pago" }));
    expect(screen.queryByRole("button", { name: "Marcar Cap. 11 como pago" })).toBeNull(); // mudou sem esperar o servidor
    const toast = await screen.findByText("Pagamento registrado");
    expect(toast.closest(".toast").className).toContain("festa");
    expect(vibrar).toHaveBeenCalled();
    expect(sb.db.tables.freelances[0].pago).toBe(true);
    delete navigator.vibrate;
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

  it("o primeiro projeto pode ficar para depois", async () => {
    const sb = criarFakeSupabase();
    render(<App sb={sb} />);
    fireEvent.click(await screen.findByRole("button", { name: "Criar conta" }));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "aline@exemplo.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "segredo1" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar conta grátis" }));
    fireEvent.change(await screen.findByPlaceholderText("Como quer ser chamado"), { target: { value: "Aline" } });
    fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
    fireEvent.click(await screen.findByRole("radio", { name: /Aulas particulares/ }));
    fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
    fireEvent.click(await screen.findByRole("radio", { name: /^Autônomo/ }));
    fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Começar/ }));
    await screen.findByText("Sua primeira aula");
    fireEvent.click(screen.getByRole("button", { name: "Fazer isso depois" }));
    expect(await screen.findByText("Vamos começar?")).toBeTruthy();
    expect(sb.db.tables.freelances).toHaveLength(0);
    // Conta nova não recebe a janela de novidades
    expect(screen.queryByRole("dialog", { name: "Novidades no AmigoFreela" })).toBeNull();
  });

  it("quem já usava o app vê as novidades uma vez", async () => {
    localStorage.clear();
    const sb = criarFakeSupabase();
    await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
    Object.assign(sb.db.tables.profiles[0], { nome: "Lucas João", created_at: "2026-12-10T12:00:00Z" });
    const { unmount } = render(<App sb={sb} />);
    const janela = await screen.findByRole("dialog", { name: "Novidades no AmigoFreela" });
    expect(within(janela).getByText(/conte se você é MEI/)).toBeTruthy();
    fireEvent.click(within(janela).getByRole("button", { name: "Escolher meus e-mails" }));
    expect(await screen.findByRole("button", { name: "Salvar perfil" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Novidades no AmigoFreela" })).toBeNull();
    unmount();
    render(<App sb={sb} />);
    await screen.findByRole("button", { name: "Salvar perfil" });
    expect(screen.queryByRole("dialog", { name: "Novidades no AmigoFreela" })).toBeNull();
  });

  it("cadastro recusa senha fraca", async () => {
    render(<App sb={criarFakeSupabase()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Criar conta" }));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@b.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "abcdefgh" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar conta grátis" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/letras e números/);
  });

  it("cobrar abre uma mensagem pronta e não envia nada sozinho", async () => {
    window.history.replaceState(null, "", "#/projeto/f7");
    await entrarComDados([{ id: "f7", projeto: "Revisão do livro", valor: 900, status: "Finalizado", prazo: "2025-11-20" }]);
    fireEvent.click(await screen.findByRole("button", { name: /^Cobrar/ }));
    const janela = await screen.findByRole("dialog");
    expect(within(janela).getByRole("textbox").value).toMatch(/Revisão do livro/);
    const link = within(janela).getByRole("link", { name: /WhatsApp/ });
    expect(link.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/\?text=/);
    link.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(link);
    await screen.findByText(/Mensagem pronta no WhatsApp/);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("toda janela tem um botão de fechar", async () => {
    window.history.replaceState(null, "", "#/projeto/f7");
    await entrarComDados([{ id: "f7", projeto: "Revisão do livro", valor: 900, status: "Finalizado", prazo: "2025-11-20" }]);
    fireEvent.click(await screen.findByRole("button", { name: /^Cobrar/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Fechar janela" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("perfil salva só o nome, sem pedir WhatsApp", async () => {
    window.history.replaceState(null, "", "#/perfil");
    const sb = await entrarComDados();
    const campo = await screen.findByLabelText("Seu nome");
    expect(screen.queryByPlaceholderText("(11) 91234-5678")).toBeNull();
    fireEvent.change(campo, { target: { value: "Lucas Teste" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar perfil" }));
    await screen.findByText("Perfil salvo");
    expect(sb.db.tables.profiles[0].nome).toBe("Lucas Teste");
  });

  it("excluir a conta apaga tudo e volta para a tela de entrada", async () => {
    window.history.replaceState(null, "", "#/perfil");
    const sb = await entrarComDados([{ id: "f9", projeto: "X", valor: 1, status: "Em processo" }]);
    fireEvent.click(await screen.findByRole("button", { name: /Excluir minha conta/ }));
    const janela = await screen.findByRole("dialog", { name: "Excluir sua conta?" });
    // Não tem volta: um toque só não basta, é preciso segurar o botão até encher.
    const segurar = within(janela).getByRole("button", { name: /Excluir minha conta: segure/ });
    fireEvent.pointerDown(segurar);
    fireEvent.pointerUp(segurar);
    expect(await within(janela).findByText("Segure o botão até encher para confirmar.")).toBeTruthy();
    expect(sb.db.tables.profiles).toHaveLength(1);
    fireEvent.pointerDown(segurar);
    await screen.findByRole("button", { name: /Entrar com Google/ }, { timeout: 3000 });
    expect(sb.db.tables.freelances).toHaveLength(0);
    expect(sb.db.tables.profiles).toHaveLength(0);
  });
});

describe("v7: profissões e notas", () => {
  it("trocar de profissão guarda os clientes da anterior e eles voltam depois", async () => {
    window.history.replaceState(null, "", "#/perfil");
    const sb = await entrarComDados();
    sb.db.tables.clients[0].profissao = "freela";
    await screen.findByText("Como você declara");
    fireEvent.click(screen.getByRole("radio", { name: /Profissional da saúde/ }));
    expect(await screen.findByText(/ficam guardados/)).toBeTruthy();
    expect(screen.getByText(/mais uma troca livre/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Trocar" }));
    await screen.findByText("Agora: Profissional da saúde");
    expect(sb.db.tables.profiles[0].profissao).toBe("saude");
    window.history.replaceState(null, "", "#/clientes");
    window.dispatchEvent(new Event("af-rota"));
    await screen.findByRole("heading", { name: "Pacientes" });
    expect(screen.queryByText("Opet")).toBeNull();
  });

  it("como você declara: só quem é MEI vê o limite do MEI", async () => {
    window.history.replaceState(null, "", "#/dinheiro");
    const sb = await entrarComDados([{ id: "f1", projeto: "Revisão", valor: 500, status: "Finalizado", prazo: "2026-12-01", pago: true, pago_em: "2026-12-02" }]);
    fireEvent.click(await screen.findByRole("button", { name: "Sou MEI" }));
    await screen.findByText(/do limite anual de/);
    expect(sb.db.tables.profiles[0].regime).toBe("mei");
  });

  it("meta do mês fica guardada cifrada e mostra quanto falta", async () => {
    window.history.replaceState(null, "", "#/dinheiro");
    const hoje = new Date();
    const dia = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-01`;
    const sb = await entrarComDados([{ id: "f1", projeto: "Revisão", valor: 500, status: "Finalizado", prazo: dia, pago: true, pago_em: dia }]);
    fireEvent.change(await screen.findByLabelText("Meta do mês (R$)"), { target: { value: "2.000" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar meta" }));
    await waitFor(() => expect(document.querySelector(".meta-mes .meta-mei-texto")?.textContent.replace(/\s/g, " ")).toBe("R$ 500 de R$ 2.000 · faltam R$ 1.500"));
    const guardado = sb.db.tables.profiles[0].meta_c;
    expect(guardado).not.toContain("2000");
    expect(await decifrar(guardado)).toBe("2000");
  });

  it("psicologia: troca o vocabulário e as etapas", async () => {
    window.history.replaceState(null, "", "#/projeto/f1");
    const sb = criarFakeSupabase();
    await sb.auth.signUp({ email: "p@b.com", password: "segredo1" });
    const u = sb.auth.session.user.id;
    Object.assign(sb.db.tables.profiles[0], { nome: "Ana", profissao: "psicologia" });
    sb.db.tables.freelances.push({ id: "f1", user_id: u, client_id: "", projeto: "Sessão", valor: 200, status: "Em processo", prazo: "2099-01-01", prazo_ajuste: "", nf: "", obs: "", pago: false });
    render(<App sb={sb} />);
    fireEvent.click(await screen.findByRole("button", { name: /Atendimento realizado/ }));
    await screen.findByText("Agora: Realizado");
    expect(sb.db.tables.freelances[0].status).toBe("Finalizado");
    expect(screen.queryByText("Com o cliente")).toBeNull();
    expect(screen.getAllByText("Sem paciente").length).toBeGreaterThan(0);
  });

  it("cadastrar nota vincula os projetos pagos e excluir devolve para “a emitir”", async () => {
    window.history.replaceState(null, "", "#/nota/nova");
    const sb = await entrarComDados([
      { id: "f1", projeto: "Logo", valor: 300, status: "Finalizado", pago: true, pago_em: "2026-11-05", prazo: "2026-11-01", nf: "A emitir" },
      { id: "f2", projeto: "Site", valor: 700, status: "Finalizado", pago: true, pago_em: "2026-11-10", prazo: "2026-11-01" },
      { id: "f3", projeto: "Cartaz", valor: 90, status: "Em processo", prazo: "2099-01-01" },
    ]);
    fireEvent.change(await screen.findByPlaceholderText("Ex.: 123"), { target: { value: "42" } });
    expect(screen.queryByText("Cartaz")).toBeNull(); // não pago fica de fora
    fireEvent.click(screen.getByRole("checkbox", { name: /Logo/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Site/ }));
    expect(screen.getByText("R$ 1.000,00")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar nota fiscal" }));
    await screen.findByText("Nota fiscal cadastrada");
    const nota = sb.db.tables.notas[0];
    expect(nota).toMatchObject({ tipo: "NFS-e" });
    expect(await decifrar(nota.numero)).toBe("42");
    expect(sb.db.tables.freelances.filter((f) => f.nota_id === nota.id).map((f) => f.nf)).toEqual(["Emitida", "Emitida"]);

    fireEvent.click(await screen.findByRole("button", { name: /NFS-e nº 42/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Excluir/ }));
    await screen.findByText(/Os projetos voltam para “a emitir”/);
    window.dispatchEvent(new Event("pagehide"));
    await waitFor(() => expect(sb.db.tables.notas).toHaveLength(0));
    expect(sb.db.tables.freelances.slice(0, 2).map((f) => [f.nota_id, f.nf])).toEqual([[null, "A emitir"], [null, "A emitir"]]);
  });
});
