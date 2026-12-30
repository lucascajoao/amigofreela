import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "./App.jsx";
import { criarFakeSupabase } from "./test/fakeSupabase.js";
import { decifrar } from "./lib/cofre.js";
import * as offline from "./lib/offline.js";
import { hojeISO } from "./lib/prazos.js";
import { maisDias } from "./lib/serie.js";
import { linhasDoPacote } from "./lib/pacote.js";

beforeEach(() => { localStorage.clear(); window.scrollTo = () => {}; });
afterEach(async () => { cleanup(); await offline.apagarTudoLocal(); });

const HOJE = hojeISO();
const ONTEM = maisDias(HOJE, -1);
const AMANHA = maisDias(HOJE, 1);

async function abrir(rota, linhas = [], profissao = "aulas", termos = {}) {
  window.history.replaceState(null, "", rota);
  const sb = criarFakeSupabase();
  await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
  const u = sb.auth.session.user.id;
  Object.assign(sb.db.tables.profiles[0], { nome: "Bia", profissao, termos });
  sb.db.tables.clients.push({ id: "c1", user_id: u, nome: "Ana", cor: "#F5A03A" });
  sb.db.tables.freelances.push(...linhas.map((f) => ({ user_id: u, client_id: "c1", projeto: "Inglês", valor: 0, hora: "14:00", obs: "", nf: "", pago: false, status: "Em processo", prazo_ajuste: "", created_at: "2026-01-01", ...f })));
  render(<App sb={sb} />);
  return { linhas: () => sb.db.tables.freelances };
}
const pacote = (primeiro) => linhasDoPacote({ client_id: "c1", valor: 400, primeiro });
const texto = () => document.querySelector("main").textContent;

describe("pacote mensal no app", () => {
  it("cria pela ficha do aluno: as aulas sem valor entram e as com valor deixam de ser cobradas", async () => {
    const { linhas } = await abrir("#/cliente/c1", [
      { id: "dada", prazo: ONTEM, status: "Finalizado" }, { id: "vem", prazo: AMANHA }, { id: "comvalor", prazo: AMANHA, valor: 90 },
    ]);
    fireEvent.click(await screen.findByRole("button", { name: "Criar pacote mensal" }));
    const j = within(screen.getByRole("dialog"));
    fireEvent.click(j.getByRole("button", { name: "Criar pacote" }));
    expect(j.getByText("Escreva quanto você cobra por mês.")).toBeTruthy();
    fireEvent.change(j.getByLabelText(/Valor por mês/), { target: { value: "400" } });
    fireEvent.change(j.getByLabelText(/Primeiro pagamento/), { target: { value: HOJE } });
    expect(j.getByText(/1 aula marcada tem valor próprio/)).toBeTruthy();
    fireEvent.click(j.getByRole("button", { name: "Criar pacote" }));
    await screen.findByText("Pacote de Ana criado");
    const l = linhas();
    const meses = l.filter((f) => f.serie_regra?.pacote);
    expect(meses.length).toBeGreaterThanOrEqual(6);
    expect(meses[0].projeto.startsWith("c1:") && meses[0].valor === 0).toBe(true);
    expect(await decifrar(meses[0].valor_c)).toBe("400");
    expect(l.find((f) => f.id === "dada").pago).toBe(true);
    expect(l.find((f) => f.id === "comvalor").valor_c).toBe("");
    // O primeiro vence hoje; o seguinte aparece embaixo, para quem paga adiantado.
    await waitFor(() => expect(texto()).toMatch(/vence hoje/));
    fireEvent.click(screen.getAllByRole("button", { name: /Marcar Pacote de .* como pago/ })[0]);
    await screen.findByText("Pagamento registrado");
    await waitFor(() => expect(linhas().filter((f) => f.serie_regra?.pacote && f.pago)).toHaveLength(1));
  });

  it("em Hoje: a aula dada não vira dívida e o mês vencido aparece uma vez, fora da agenda", async () => {
    const { linhas } = await abrir("#/hoje", [...(await pacote(ONTEM)), { id: "hoje", prazo: HOJE }]);
    const agenda = await screen.findByRole("region", { name: "Agenda" });
    expect(within(agenda).queryByText(/Pacote/)).toBeNull();
    const cobrar = () => screen.getByRole("heading", { name: "Para cobrar" }).closest("section");
    expect(cobrar().textContent).toMatch(/Pacote de .*venceu há 1 dia/);
    fireEvent.click(within(agenda).getByRole("button", { name: "Dada: Ana" }));
    await waitFor(() => expect(linhas().find((f) => f.id === "hoje")).toMatchObject({ status: "Finalizado", pago: true }));
    expect(cobrar().querySelectorAll(".cartao")).toHaveLength(1);
  });

  it("no formulário: cria sem sair da aula, limpa o valor e avisa que faz parte", async () => {
    const { linhas } = await abrir("#/novo", []);
    fireEvent.change(await screen.findByPlaceholderText("Ex.: Aula de inglês"), { target: { value: "Inglês" } });
    fireEvent.change(screen.getByLabelText("Valor em reais"), { target: { value: "90" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar pacote mensal" }));
    const j = within(screen.getByRole("dialog"));
    fireEvent.change(j.getByLabelText(/Valor por mês/), { target: { value: "400" } });
    fireEvent.change(j.getByLabelText(/Primeiro pagamento/), { target: { value: AMANHA } });
    fireEvent.click(j.getByRole("button", { name: "Criar pacote" }));
    await screen.findByText("No pacote de Ana");
    expect(screen.getByLabelText("Valor em reais").value).toBe("");
    expect(screen.getByPlaceholderText("Ex.: Aula de inglês").value).toBe("Inglês");
    fireEvent.change(screen.getByLabelText("Data da aula"), { target: { value: AMANHA } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar aula" }));
    await screen.findByText("No pacote mensal");
    expect(linhas().filter((f) => !f.serie_regra)).toHaveLength(1);
  });

  it("mudar daqui em diante e encerrar depois do próximo mês", async () => {
    const { linhas } = await abrir("#/cliente/c1", await pacote(AMANHA));
    fireEvent.click(await screen.findByRole("button", { name: "Mudar" }));
    const j = within(screen.getByRole("dialog"));
    fireEvent.change(j.getByLabelText(/Valor por mês/), { target: { value: "450" } });
    fireEvent.click(j.getByRole("button", { name: "Salvar" }));
    await screen.findByText("Pacote mudado");
    const total = linhas().length;
    expect(await Promise.all(linhas().map((f) => decifrar(f.valor_c)))).toEqual(Array(total).fill("450"));
    fireEvent.click(screen.getByRole("button", { name: "Encerrar pacote" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Depois de/ }));
    await screen.findByText("Pacote de Ana encerrado");
    window.dispatchEvent(new Event("pagehide")); // sem esperar o tempo do Desfazer
    await waitFor(() => expect(linhas()).toHaveLength(1));
    expect(linhas()[0].serie_regra).toMatchObject({ pacote: true, ate: AMANHA });
  });

  it("não cobrar um mês: só ele sai", async () => {
    const meses = await pacote(AMANHA);
    const { linhas } = await abrir(`#/projeto/${meses[0].id}`, meses);
    fireEvent.click(await screen.findByRole("button", { name: "Não cobrar este mês" }));
    await screen.findByText(/saiu do pacote/);
    window.dispatchEvent(new Event("pagehide"));
    await waitFor(() => expect(linhas()).toHaveLength(meses.length - 1));
  });

  it("na saúde: as palavras são as da área, e o retorno sem valor continua sem cobrança", async () => {
    for (const [espec, item, frase] of [["psicologia", "sessão", "não importa quantas sessões"], ["odontologia", "consulta", "não importa quantas consultas"], ["outra", "atendimento", "não importa quantos atendimentos"]]) {
      const { linhas } = await abrir("#/cliente/c1", [
        { id: "dada", projeto: "Encontro", prazo: ONTEM, status: "Finalizado" }, { id: "volta", projeto: "Retorno", prazo: HOJE }, { id: "comvalor", projeto: "Encontro", prazo: AMANHA, valor: 90 },
      ], "saude", { saude: { espec, perguntou: true } });
      expect((await screen.findByText(/Cobra um valor fechado por mês/)).closest("section").textContent).toContain(frase);
      fireEvent.click(screen.getByRole("button", { name: "Criar pacote mensal" }));
      const j = within(screen.getByRole("dialog"));
      fireEvent.change(j.getByLabelText(/Valor por mês/), { target: { value: "800" } });
      fireEvent.change(j.getByLabelText(/Primeiro pagamento/), { target: { value: HOJE } });
      expect(j.getByText(new RegExp(`1 ${item} marcad[oa] tem valor próprio`))).toBeTruthy();
      expect(screen.getByRole("dialog").textContent).not.toMatch(item === "atendimento" ? /as atendimentos|uma atendimento/ : /os (sessões|consultas)|um (sessão|consulta)/);
      fireEvent.click(j.getByRole("button", { name: "Criar pacote" }));
      await screen.findByText("Pacote de Ana criado");
      expect(linhas().filter((f) => f.serie_regra?.pacote).length).toBeGreaterThanOrEqual(6);
      expect(linhas().find((f) => f.id === "dada").pago).toBe(true);
      expect(linhas().find((f) => f.id === "volta")).toMatchObject({ status: "Em processo", pago: false });
      cleanup(); await offline.apagarTudoLocal();
    }
  });

  it("só nas aulas e na saúde", async () => {
    await abrir("#/cliente/c1", [], "freela");
    await screen.findByRole("heading", { name: "Ana" });
    expect(screen.queryByRole("button", { name: "Criar pacote mensal" })).toBeNull();
  });
});
