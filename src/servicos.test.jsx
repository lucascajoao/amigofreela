import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "./App.jsx";
import { criarFakeSupabase } from "./test/fakeSupabase.js";
import { hojeISO } from "./lib/prazos.js";
import { maisDias } from "./lib/serie.js";

const HOJE = hojeISO();
beforeEach(() => { localStorage.clear(); localStorage.setItem("amigofreela-novidades-2026-12", "1"); });
afterEach(() => { cleanup(); window.location.hash = ""; });

async function abrir(hash, { profissao = "servicos", linhas = [], termos = {} } = {}) {
  const sb = criarFakeSupabase({ cofreAutomatico: true });
  await sb.auth.signUp({ email: "a@b.com", password: "segredo123" });
  const u = sb.auth.session.user.id;
  Object.assign(sb.db.tables.profiles[0], { nome: "Dani", profissao, termos, hora_c: JSON.stringify({ ativo: false }), created_at: "2026-12-20T00:00:00Z" });
  sb.db.tables.clients.push({ id: "c1", user_id: u, nome: "Teresa", cor: "#F5A03A" });
  sb.db.tables.freelances.push(...linhas.map((f) => ({ user_id: u, client_id: "c1", projeto: "Pia", valor: 120, hora: "", obs: "", nf: "", pago: false, prazo_ajuste: "", status_desde: HOJE, ...f })));
  window.location.hash = hash;
  render(<App sb={sb} />);
  return { sb, linha: () => sb.db.tables.freelances[0] };
}
const botao = (nome) => screen.findByRole("button", { name: nome });

describe("um serviço do começo ao fim", () => {
  it("orçamento → marcado → concluído → retorno → concluído", async () => {
    const { linha } = await abrir("#/projeto/f1", { linhas: [{ id: "f1", status: "Orçamento", prazo: "" }] });
    expect(screen.queryByText("Recebi o pagamento")).toBeNull();
    fireEvent.click(await botao(/Cliente aprovou/));
    fireEvent.change(await screen.findByLabelText("Data do serviço"), { target: { value: maisDias(HOJE, 2) } });
    fireEvent.change(screen.getByLabelText("Horário"), { target: { value: "14:00" } });
    fireEvent.click(await botao("Marcar serviço"));
    await waitFor(() => expect(linha()).toMatchObject({ status: "Marcado", prazo: maisDias(HOJE, 2), hora: "14:00" }));
    fireEvent.click(await botao(/Concluí o serviço/));
    await waitFor(() => expect(linha().status).toBe("Finalizado"));
    fireEvent.click(await botao(/Cliente chamou de volta/));
    fireEvent.change(await screen.findByLabelText("Data do retorno"), { target: { value: maisDias(HOJE, 5) } });
    fireEvent.click(await botao("Marcar retorno"));
    await waitFor(() => expect(linha()).toMatchObject({ status: "Ajustes", prazo: maisDias(HOJE, 2), prazo_ajuste: maisDias(HOJE, 5) }));
    fireEvent.click(await botao(/Retorno feito/));
    await waitFor(() => expect(linha().status).toBe("Finalizado"));
  });
  it("serviço de mais de um dia guarda o término previsto", async () => {
    const { linha } = await abrir("#/projeto/f1", { linhas: [{ id: "f1", status: "Marcado", prazo: HOJE, hora: "08:00" }] });
    fireEvent.click(await botao(/Comecei, termino outro dia/));
    fireEvent.change(await screen.findByLabelText("Previsão de término"), { target: { value: maisDias(HOJE, 3) } });
    fireEvent.click(await botao("Começar"));
    await waitFor(() => expect(linha()).toMatchObject({ status: "Em processo", prazo: maisDias(HOJE, 3), hora: null, inicio: HOJE }));
  });
  it("cliente aprovou sem data combinada", async () => {
    const { linha } = await abrir("#/projeto/f1", { linhas: [{ id: "f1", status: "Orçamento", prazo: "" }] });
    fireEvent.click(await botao(/Cliente aprovou/));
    fireEvent.click(await botao("Ainda não tem data"));
    await waitFor(() => expect(linha()).toMatchObject({ status: "Marcado", prazo: null }));
  });
  it("serviço novo começa marcado, e dá para lançar como orçamento", async () => {
    const { linha } = await abrir("#/novo");
    fireEvent.change(await screen.findByPlaceholderText("Ex.: Instalação elétrica da sala"), { target: { value: "Chuveiro" } });
    expect((await botao("Marcado")).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("group", { name: "Repetir" })).toBeTruthy();
    fireEvent.click(await botao("Orçamento"));
    expect(screen.queryByRole("group", { name: "Repetir" })).toBeNull();
    fireEvent.click(await botao("Adicionar serviço"));
    await waitFor(() => expect(linha()).toMatchObject({ status: "Orçamento" }));
  });
  it("orçamento fica fora do a receber e aparece em Hoje; o antigo “Com o cliente” também", async () => {
    await abrir("#/hoje", { linhas: [{ id: "a", status: "Orçamento", valor: 500, projeto: "Telhado" }, { id: "b", status: "Marcado", prazo: HOJE, valor: 120 }, { id: "c", status: "Validação", projeto: "Antigo", valor: 80 }] });
    await screen.findByText("Orçamentos");
    expect(screen.getAllByText("Telhado").length).toBeGreaterThan(0);
    await screen.findByRole("heading", { name: "Com o cliente" });
    await waitFor(() => expect(screen.getByText("A receber").previousSibling.textContent).toMatch(/200/));
  });
});

describe("saúde: perguntas e retorno", () => {
  it("pergunta uma vez a quem já usa, e muda as palavras", async () => {
    const { sb } = await abrir("#/hoje", { profissao: "saude" });
    const janela = await screen.findByRole("dialog", { name: "O app do seu jeito" });
    fireEvent.click(within(janela).getByRole("button", { name: "Psicologia" }));
    fireEvent.click(within(janela).getByRole("button", { name: "Cliente" }));
    fireEvent.click(within(janela).getByRole("button", { name: "Usar assim" }));
    await waitFor(() => expect(sb.db.tables.profiles[0].termos).toEqual({ saude: { perguntou: true, espec: "psicologia", quem: "cliente", retorno: false } }));
    expect((await screen.findAllByText("Sessões")).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "O app do seu jeito" })).toBeNull());
  });
  it("dá para pular, e não pergunta de novo", async () => {
    const { sb } = await abrir("#/hoje", { profissao: "saude" });
    const janela = await screen.findByRole("dialog", { name: "O app do seu jeito" });
    fireEvent.click(within(janela).getByRole("button", { name: "Agora não" }));
    await waitFor(() => expect(sb.db.tables.profiles[0].termos).toEqual({ saude: { perguntou: true } }));
    expect((await screen.findAllByText("Atendimentos")).length).toBeGreaterThan(0);
  });
  it("retorno sem valor não vai para cobrança", async () => {
    const termos = { saude: { espec: "medicina", quem: "paciente", retorno: true, perguntou: true } };
    const { linha } = await abrir("#/projeto/f1", { profissao: "saude", termos, linhas: [{ id: "f1", projeto: "Retorno", valor: 0, status: "Em processo", prazo: HOJE }] });
    fireEvent.click(await botao(/Consulta realizada/));
    await waitFor(() => expect(linha()).toMatchObject({ status: "Finalizado", pago: true }));
    await screen.findByText("Sem cobrança");
    fireEvent.click(await botao(/Voltar para agendada/));
    await waitFor(() => expect(linha()).toMatchObject({ status: "Em processo", pago: false }));
  });
  it("consulta realizada oferece marcar o retorno, só para quem disse que tem", async () => {
    const linhas = [{ id: "f1", projeto: "Consulta", status: "Finalizado", prazo: HOJE }];
    await abrir("#/projeto/f1", { profissao: "saude", termos: { saude: { espec: "medicina", retorno: true, perguntou: true } }, linhas });
    fireEvent.click(await botao(/Marcar retorno/));
    expect((await screen.findByDisplayValue("Retorno")).value).toBe("Retorno");
    cleanup();
    await abrir("#/projeto/f1", { profissao: "saude", termos: { saude: { espec: "psicologia", retorno: false, perguntou: true } }, linhas });
    await screen.findByRole("heading", { name: "Pagamento" });
    expect(screen.queryByRole("button", { name: /Marcar retorno/ })).toBeNull();
  });
});
