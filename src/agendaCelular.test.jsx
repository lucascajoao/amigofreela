import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { marcarNovidades } from "./lib/novidades.js";
import App from "./App.jsx";
import { criarFakeSupabase } from "./test/fakeSupabase.js";

let copiado;
beforeEach(() => {
  window.history.replaceState(null, "", "/#/perfil"); window.scrollTo = () => {}; localStorage.clear();
  copiado = []; Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => { copiado.push(t); } } });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function abrir(profissao) {
  const sb = criarFakeSupabase();
  await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
  Object.assign(sb.db.tables.profiles[0], { nome: "Bia Prado", profissao, plano: "beta", created_at: new Date().toISOString() });
  marcarNovidades();
  render(<App sb={sb} />);
  const cartao = (await screen.findByRole("heading", { name: "Agenda no celular" })).closest("section");
  return { sb, c: within(cartao), linhas: () => sb.db.tables.agenda_assinaturas };
}

describe("Perfil → Agenda no celular", () => {
  it("começa desligada e avisa quem consegue ver; ligar libera o endereço para copiar", async () => {
    const { c, linhas } = await abrir("aulas");
    expect(linhas()).toHaveLength(0);
    c.getByText(/Quem tiver esse endereço vê seus dias e horários/);
    fireEvent.click(c.getByRole("button", { name: "Ligar" }));
    fireEvent.click(await c.findByRole("button", { name: "Copiar endereço" }));
    await waitFor(() => expect(copiado).toEqual([`https://www.amigofreela.com.br/agenda/${linhas()[0].token}.ics`]));
    expect(linhas()[0].token).toMatch(/^[0-9a-f]{64}$/);
  });
  it("muda duração e Ocupado; trocar mantém os ajustes com outro segredo", async () => {
    const { c, linhas } = await abrir("aulas");
    fireEvent.click(c.getByRole("button", { name: "Ligar" }));
    fireEvent.change(await c.findByLabelText("Duração de cada aula"), { target: { value: "50" } });
    await waitFor(() => expect(linhas()[0].duracao).toBe(50));
    fireEvent.click(c.getByRole("switch"));
    await waitFor(() => expect(linhas()[0].discreta).toBe(true));
    const antes = linhas()[0].token;
    await waitFor(() => expect(c.getByRole("button", { name: "Trocar endereço" }).disabled).toBe(false));
    fireEvent.click(c.getByRole("button", { name: "Trocar endereço" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Trocar endereço" }));
    await waitFor(() => expect(linhas()[0]?.token).not.toBe(antes));
    expect(linhas()).toHaveLength(1);
    expect(linhas()[0]).toMatchObject({ duracao: 50, discreta: true });
  });
  it("desligar apaga o endereço", async () => {
    const { c, linhas } = await abrir("freela");
    fireEvent.click(c.getByRole("button", { name: "Ligar" }));
    fireEvent.click(await c.findByRole("button", { name: "Desligar" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Desligar" }));
    await c.findByRole("button", { name: "Ligar" });
    expect(linhas()).toHaveLength(0);
  });
  it("na saúde, começa em Ocupado sem gravar escolha; freelancer não vê duração", async () => {
    const { c, linhas } = await abrir("saude");
    fireEvent.click(c.getByRole("button", { name: "Ligar" }));
    expect((await c.findByRole("switch")).checked).toBe(true);
    c.getByText("Mostrar só “Ocupado” no lugar de “Atendimento”"); // o mesmo que o calendário mostraria, sem dizer a área
    expect(linhas()[0].discreta).toBe(null);
    cleanup();
    window.history.replaceState(null, "", "/#/perfil");
    const f = await abrir("freela");
    fireEvent.click(f.c.getByRole("button", { name: "Ligar" }));
    await f.c.findByRole("switch");
    expect(f.c.queryByLabelText(/Duração/)).toBeNull();
  });
  it("sem conseguir copiar, mostra o endereço para selecionar", async () => {
    const { c } = await abrir("aulas");
    navigator.clipboard.writeText = async () => { throw new Error("negado"); };
    fireEvent.click(c.getByRole("button", { name: "Ligar" }));
    fireEvent.click(await c.findByRole("button", { name: "Copiar endereço" }));
    expect((await c.findByLabelText("Endereço da agenda")).value).toMatch(/\.ics$/);
  });
});
