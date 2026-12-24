import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "./App.jsx";
import { criarFakeSupabase } from "./test/fakeSupabase.js";
import { decifrar } from "./lib/cofre.js";
import { marcarNovidades } from "./lib/novidades.js";

beforeEach(() => { window.history.replaceState(null, "", "/"); window.scrollTo = () => {}; localStorage.clear(); });
// O "voltar" do navegador é assíncrono: espera terminar para não mudar a rota do próximo teste.
afterEach(async () => { cleanup(); await new Promise((r) => setTimeout(r, 60)); });
const HORA = JSON.stringify({ ativo: true, ganho: 3200, custos: 400, horasSemana: 18 }); // mínimo R$ 50
const ESPERA = { timeout: 4500 };

async function entrar({ perfil = {}, freelas = [], novidades = false } = {}) {
  const sb = criarFakeSupabase();
  await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
  const u = sb.auth.session.user.id;
  Object.assign(sb.db.tables.profiles[0], { nome: "Rafa Souza", plano: "beta", created_at: new Date(Date.now() - 3 * 86400000).toISOString() }, perfil);
  sb.db.tables.clients.push({ id: "c1", user_id: u, nome: "Agência Norte", cor: "#F5A03A" });
  freelas.forEach((f) => sb.db.tables.freelances.push({ user_id: u, client_id: "c1", prazo: "2026-12-10", prazo_ajuste: "", nf: "", obs: "", pago: false, status: "Em processo", ...f }));
  if (!novidades) marcarNovidades();
  render(<App sb={sb} />);
  await screen.findByText(/Bom dia|Boa tarde|Boa noite/);
  return sb;
}
const guardado = async (sb) => JSON.parse(await decifrar(sb.db.tables.profiles[0].hora_c));

describe("convite", () => {
  it("chama pela escolha do cadastro; recusar guarda e ele não volta", async () => {
    const sb = await entrar({ perfil: { tratamento: "amiga" } });
    const janela = await screen.findByRole("dialog", { name: "Amiga, quer saber quanto vale a sua hora?" }, ESPERA);
    fireEvent.click(within(janela).getByRole("button", { name: "Agora não" }));
    await waitFor(() => expect(sb.db.tables.profiles[0].hora_c).toBeTruthy());
    expect((await guardado(sb)).ativo).toBe(false);
    cleanup();
    render(<App sb={sb} />);
    await screen.findByText(/Bom dia|Boa tarde|Boa noite/);
    await new Promise((r) => setTimeout(r, 3000));
    expect(screen.queryByRole("dialog")).toBeNull();
  }, 15000);

  it("não aparece na visita da janela de novidades", async () => {
    await entrar({ novidades: true, perfil: { created_at: "2026-12-01T12:00:00Z" } });
    const janela = await screen.findByRole("dialog", { name: "Novidades no AmigoFreela" });
    fireEvent.click(within(janela).getByRole("button", { name: "Agora não" }));
    await new Promise((r) => setTimeout(r, 3000));
    expect(screen.queryByRole("dialog")).toBeNull();
  }, 10000);

  it("espera outra janela fechar antes de abrir", async () => {
    await entrar();
    fireEvent.click(screen.getByRole("button", { name: /Você está no beta/ }));
    await new Promise((r) => setTimeout(r, 3000));
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Fechar janela" }));
    await screen.findByRole("dialog", { name: "Quer saber quanto vale a sua hora?" }, ESPERA);
  }, 15000);
});

describe("questionário e análise", () => {
  it("aceitar → três respostas → mínimo, tudo cifrado", async () => {
    const sb = await entrar();
    fireEvent.click(await screen.findByRole("button", { name: "Quero saber" }, ESPERA));
    fireEvent.change(await screen.findByLabelText(/Quanto você quer ganhar/), { target: { value: "3.200" } });
    fireEvent.click(screen.getByRole("button", { name: "Ver minha análise" }));
    expect(screen.getByText("Falta dizer quanto você gasta. Pode ser 0.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Quanto você gasta/), { target: { value: "400" } });
    fireEvent.change(screen.getByLabelText(/Quantas horas por semana/), { target: { value: "18" } });
    fireEvent.click(screen.getByRole("button", { name: "Ver minha análise" }));
    await screen.findByText("sua hora precisa valer pelo menos");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/R\$\s50/);
    expect(screen.getByText(/Esta é uma estimativa/)).toBeTruthy();
    expect(sb.db.tables.profiles[0].hora_c.startsWith("c1:")).toBe(true);
    expect(await guardado(sb)).toEqual({ ativo: true, ganho: 3200, custos: 400, horasSemana: 18 });
  }, 15000);

  it("finalizar pergunta as horas e mostra quanto rendeu; editar não perde as horas", async () => {
    const sb = await entrar({ perfil: { hora_c: HORA }, freelas: [{ id: "p1", projeto: "Roteiro", valor: 320 }] });
    window.location.hash = "#/projeto/p1"; window.dispatchEvent(new Event("af-rota"));
    fireEvent.click(await screen.findByRole("button", { name: /Entreguei a versão final/ }));
    const janela = await screen.findByRole("dialog", { name: "Quantas horas levou?" });
    fireEvent.change(within(janela).getByLabelText(/Tempo total/), { target: { value: "10" } });
    expect(within(janela).getByText(/por hora\. Seu mínimo/).textContent).toMatch(/R\$\s32 por hora\. Seu mínimo é R\$\s50/);
    fireEvent.click(within(janela).getByRole("button", { name: "Salvar horas" }));
    await screen.findByText(/R\$\s32 por hora/, { selector: "h2" });
    expect(screen.getByText(/o valor seria a partir de/).textContent).toMatch(/R\$\s500/);
    await waitFor(async () => expect(await decifrar(sb.db.tables.freelances[0].horas_c)).toBe("10"));
    expect(sb.db.tables.freelances[0].horas_c.startsWith("c1:")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Editar/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Salvar alterações" }));
    await screen.findByText("Alterações salvas");
    expect(await decifrar(sb.db.tables.freelances[0].horas_c)).toBe("10");
  }, 15000);

  it("pular não grava zero; com o modo desligado nada é perguntado e as horas ficam", async () => {
    const sb = await entrar({ perfil: { hora_c: HORA }, freelas: [{ id: "p1", projeto: "Roteiro", valor: 320 }, { id: "p2", projeto: "Vídeo", valor: 500 }, { id: "p3", projeto: "Site", valor: 600, status: "Finalizado", horas_c: "12" }] });
    window.location.hash = "#/projeto/p1"; window.dispatchEvent(new Event("af-rota"));
    fireEvent.click(await screen.findByRole("button", { name: /Entreguei a versão final/ }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "Quantas horas levou?" })).getByRole("button", { name: "Pular" }));
    await screen.findByText(/não entra na conta/);
    expect(sb.db.tables.freelances[0].horas_c ?? "").toBe("");

    window.location.hash = "#/perfil"; window.dispatchEvent(new Event("af-rota"));
    fireEvent.click(await screen.findByRole("switch", { name: /Calcular o valor da minha hora/ }));
    await screen.findByText("Modo desligado");
    expect(await guardado(sb)).toMatchObject({ ativo: false, ganho: 3200 });
    window.location.hash = "#/projeto/p2"; window.dispatchEvent(new Event("af-rota"));
    fireEvent.click(await screen.findByRole("button", { name: /Entreguei a versão final/ }));
    await screen.findByText(/Agora: Finalizado/);
    expect(screen.queryByRole("dialog", { name: "Quantas horas levou?" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Editar/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Salvar alterações" }));
    await screen.findByText("Alterações salvas");
    expect(await decifrar(sb.db.tables.freelances[2].horas_c)).toBe("12");
  }, 15000);

  it("apagar respostas não traz o convite de volta", async () => {
    const sb = await entrar({ perfil: { hora_c: HORA } });
    window.location.hash = "#/perfil"; window.dispatchEvent(new Event("af-rota"));
    fireEvent.click(await screen.findByRole("button", { name: "Apagar minhas respostas" }));
    await screen.findByText("Respostas apagadas");
    expect(await guardado(sb)).toEqual({ ativo: false, ganho: 0, custos: 0, horasSemana: 0 });
  });
});
