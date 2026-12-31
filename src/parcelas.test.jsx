import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "./App.jsx";
import { criarFakeSupabase } from "./test/fakeSupabase.js";
import { decifrar } from "./lib/cofre.js";
import * as offline from "./lib/offline.js";
import { hojeISO } from "./lib/prazos.js";
import { maisDias } from "./lib/serie.js";
import { linhasDasParcelas } from "./lib/parcelas.js";

beforeEach(() => { localStorage.clear(); window.scrollTo = () => {}; });
afterEach(async () => { cleanup(); await offline.apagarTudoLocal(); });

const HOJE = hojeISO();
const dia = (n) => maisDias(HOJE, n);

async function abrir(rota, linhas = [], profissao = "freela") {
  window.history.replaceState(null, "", rota);
  const sb = criarFakeSupabase();
  await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
  const u = sb.auth.session.user.id;
  Object.assign(sb.db.tables.profiles[0], { nome: "Bia", profissao, termos: profissao === "saude" ? { saude: { espec: "odontologia", perguntou: true } } : {} });
  sb.db.tables.clients.push({ id: "c1", user_id: u, nome: "Ana", cor: "#F5A03A" }, { id: "c2", user_id: u, nome: "Leo", cor: "#F5A03A" });
  sb.db.tables.freelances.push(...linhas.map((f) => ({ user_id: u, client_id: "c1", projeto: "Site", valor: 0, hora: "", obs: "", nf: "", pago: false, status: "Em processo", prazo_ajuste: "", prazo: dia(5), created_at: "2026-01-01", ...f })));
  render(<App sb={sb} />);
  return { sb, trabalho: (id = "t1") => sb.db.tables.freelances.find((f) => f.id === id), linhas: () => sb.db.tables.freelances, parcelas: () => sb.db.tables.freelances.filter((f) => f.serie_regra?.parcela).sort((a, b) => a.serie_regra.parcela - b.serie_regra.parcela) };
}
const valores = (ps) => Promise.all(ps.map(async (p) => Number(await decifrar(p.valor_c || "")) || p.valor));
const base = { id: "t1", client_id: "c1", projeto: "Site" };
const prontas = (datas, pagas = 0) => [{ ...base }, ...linhasDasParcelas(base, datas.map((n, i) => ({ prazo: dia(n), valor: 100, ...(i < pagas ? { pago: true, pago_em: dia(n) } : {}) })))];
const janela = () => within(screen.getByRole("dialog"));

describe("pagamento parcelado no app", () => {
  it("na tela do trabalho: divide com entrada, recebe uma e o dinheiro conta certo", async () => {
    const { trabalho, parcelas } = await abrir("#/projeto/t1", [{ id: "t1", valor: 1000, nf: "A emitir" }]);
    fireEvent.click(await screen.findByRole("button", { name: "Parcelar o pagamento" }));
    fireEvent.click(janela().getByRole("button", { name: "Parcelar em 3x" }));
    expect(janela().getByText("Escolha a data da primeira parcela.")).toBeTruthy();
    fireEvent.change(janela().getByLabelText("Primeira parcela"), { target: { value: HOJE } });
    fireEvent.change(janela().getByLabelText("Valor da parcela 1"), { target: { value: "500" } });
    expect(janela().getByLabelText("Valor da parcela 3").value).toBe("250");
    fireEvent.click(janela().getByRole("button", { name: "Parcelar em 3x" }));
    await screen.findByRole("heading", { name: "Pagamento em 3x" });
    expect(await valores(parcelas())).toEqual([500, 250, 250]);
    expect(parcelas().every((p) => p.valor === 0 && p.projeto.startsWith("c1:") && p.nf === "A emitir")).toBe(true); // cifradas
    expect(trabalho()).toMatchObject({ valor: 0, valor_c: "", pago: false, nf: "" });
    fireEvent.click(screen.getByRole("button", { name: "Marcar a parcela 1 de 3 como paga" }));
    await waitFor(() => expect(parcelas()[0]).toMatchObject({ pago: true, pago_em: HOJE }));
    expect(document.querySelector("main").textContent).toMatch(/R\$\s500 de R\$\s1\.000 já entraram/);
    window.location.hash = "#/dinheiro"; window.dispatchEvent(new Event("hashchange"));
    await screen.findByText("quanto ainda vai entrar");
    const main = document.querySelector("main").textContent;
    expect(main).toMatch(/você já recebeu R\$\s500/);
    expect(main).toMatch(/2 parcelas/);
  });

  it.each([["freela", "Ex.: Identidade visual de uma padaria", "Adicionar projeto"], ["servicos", "Ex.: Instalação elétrica da sala", "Adicionar serviço"], ["saude", "Ex.: Limpeza", "Adicionar consulta"], ["aulas", "Ex.: Aula de inglês", "Adicionar aula"]])("no formulário, em %s: já nasce parcelado", async (prof, campo, adicionar) => {
    const { linhas, parcelas } = await abrir("#/novo", [], prof);
    fireEvent.change(await screen.findByPlaceholderText(campo), { target: { value: "Trabalho" } });
    fireEvent.click(screen.getByRole("button", { name: "Ana" }));
    fireEvent.change(screen.getByLabelText("Valor em reais"), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "Parcelar o pagamento" }));
    fireEvent.change(janela().getByLabelText("Primeira parcela"), { target: { value: dia(3) } });
    fireEvent.click(janela().getByRole("button", { name: "Parcelar em 3x" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(linhas()).toHaveLength(0); // só salva junto com o trabalho
    fireEvent.click(screen.getByRole("button", { name: adicionar }));
    await screen.findByRole("heading", { name: "Pagamento em 3x" });
    expect(await valores(parcelas())).toEqual([33.34, 33.33, 33.33]);
    expect(linhas()).toHaveLength(4);
    expect(linhas().find((f) => !f.serie_id)).toMatchObject({ valor: 0, valor_c: "" });
  });

  it("as que já venceram podem entrar como pagas, no dia de cada uma", async () => {
    const { parcelas } = await abrir("#/projeto/t1", [{ id: "t1", valor: 300 }]);
    fireEvent.click(await screen.findByRole("button", { name: "Parcelar o pagamento" }));
    fireEvent.change(janela().getByLabelText("Primeira parcela"), { target: { value: dia(-10) } });
    fireEvent.click(janela().getByRole("button", { name: "Toda semana" }));
    fireEvent.click(janela().getByRole("checkbox"));
    fireEvent.click(janela().getByRole("button", { name: "Parcelar em 3x" }));
    await screen.findByRole("heading", { name: "Pagamento em 3x" });
    expect(parcelas().map((p) => p.pago_em || "")).toEqual([dia(-10), dia(-3), ""]);
  });

  it("mudar: a paga não muda, entra mais uma e o resto se refaz; terminar o trabalho não cobra o total", async () => {
    const { trabalho, parcelas } = await abrir("#/projeto/t1", prontas([-40, -5, 20], 1));
    fireEvent.click(await screen.findByRole("button", { name: "Mudar as parcelas" }));
    expect(janela().queryByRole("button", { name: "Voltar a um pagamento só" })).toBeNull();
    fireEvent.click(janela().getByRole("button", { name: "Mais" }));
    fireEvent.change(janela().getByLabelText("Valor total"), { target: { value: "400" } });
    fireEvent.click(janela().getByRole("button", { name: "Salvar" }));
    await screen.findByText("Parcelas mudadas");
    expect(await valores(parcelas())).toEqual([100, 100, 100, 100]);
    expect(parcelas().map((p) => p.pago)).toEqual([true, false, false, false]);
    expect(parcelas().every((p) => p.serie_regra.de === 4)).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Entreguei a versão final/ }));
    await waitFor(() => expect(trabalho()).toMatchObject({ status: "Finalizado", pago: true }));
    window.location.hash = "#/hoje"; window.dispatchEvent(new Event("hashchange"));
    const cobrar = (await screen.findByRole("heading", { name: "Para cobrar" })).closest("section");
    expect(cobrar.querySelectorAll(".cartao")).toHaveLength(1);
    expect(cobrar.textContent).toMatch(/Site · parcela 2 de 4.*venceu há 5 dias/);
  });

  it("voltar a um pagamento só devolve o total ao trabalho", async () => {
    const { trabalho, linhas } = await abrir("#/projeto/t1", prontas([1, 31]));
    fireEvent.click(await screen.findByRole("button", { name: "Mudar as parcelas" }));
    fireEvent.click(janela().getByRole("button", { name: "Voltar a um pagamento só" }));
    await screen.findByRole("button", { name: "Recebi o pagamento" });
    expect(linhas()).toHaveLength(1);
    expect(await decifrar(trabalho().valor_c)).toBe("200");
  });

  it("editar nome e cliente leva as parcelas junto; excluir leva todas", async () => {
    const { linhas, parcelas, trabalho } = await abrir("#/projeto/t1/editar", prontas([1, 31]));
    fireEvent.change(await screen.findByDisplayValue("Site"), { target: { value: "Loja" } });
    fireEvent.click(screen.getByRole("button", { name: "Leo" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await screen.findByText("Alterações salvas");
    expect(await decifrar(parcelas()[1].projeto)).toBe("Loja · parcela 2 de 2");
    expect([trabalho().client_id, parcelas()[0].client_id]).toEqual(["c2", "c2"]);
    expect(await valores(parcelas())).toEqual([100, 100]);
    window.location.hash = "#/projeto/t1"; window.dispatchEvent(new Event("hashchange"));
    fireEvent.click(await screen.findByRole("button", { name: "Excluir" }));
    await screen.findByText("Projeto e parcelas saíram");
    window.dispatchEvent(new Event("pagehide"));
    await waitFor(() => expect(linhas()).toHaveLength(0));
  });

  it("dentista: a consulta sem valor durante o tratamento não vira cobrança", async () => {
    const { trabalho } = await abrir("#/projeto/s", [...prontas([-5, 25]).map((f) => (f.id === "t1" ? { ...f, projeto: "Implante", prazo: dia(-5) } : f)), { id: "s", projeto: "Moldagem", prazo: HOJE }], "saude");
    await screen.findByRole("heading", { name: "Nas parcelas" });
    fireEvent.click(screen.getByRole("button", { name: /Consulta realizada/ }));
    await waitFor(() => expect(trabalho("s")).toMatchObject({ status: "Finalizado", pago: true }));
    fireEvent.click(screen.getByRole("button", { name: /Ver as parcelas/ }));
    await screen.findByRole("heading", { name: "Pagamento em 2x" });
  });

  it("a tela de uma parcela: cobra e volta ao trabalho", async () => {
    const l = prontas([-5, 25]);
    await abrir(`#/projeto/${l[1].id}`, l);
    fireEvent.click(await screen.findByRole("button", { name: "Cobrar Ana" }));
    expect(screen.getByRole("dialog").querySelector("textarea").value).toMatch(/parcela 1 de 2 do projeto "Site"/);
    fireEvent.click(janela().getByRole("button", { name: /Fechar/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Ver o projeto/ }));
    await screen.findByRole("heading", { name: "Pagamento em 2x" });
  });

  it("sem internet: fica na fila, aparece na tela e vai depois", async () => {
    const { sb, parcelas } = await abrir("#/projeto/t1", [{ id: "t1", valor: 300 }]);
    await screen.findByRole("button", { name: "Parcelar o pagamento" });
    sb.db.semRede = true;
    fireEvent.click(screen.getByRole("button", { name: "Parcelar o pagamento" }));
    fireEvent.change(janela().getByLabelText("Primeira parcela"), { target: { value: dia(2) } });
    fireEvent.click(janela().getByRole("button", { name: "Parcelar em 3x" }));
    await screen.findByRole("heading", { name: "Pagamento em 3x" });
    expect(parcelas()).toHaveLength(0);
    sb.db.semRede = false;
    window.dispatchEvent(new Event("online"));
    await waitFor(() => expect(parcelas()).toHaveLength(3));
  });
});
