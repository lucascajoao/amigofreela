import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App.jsx";
import { criarFakeSupabase } from "./test/fakeSupabase.js";
import * as cofre from "./lib/cofre.js";
import * as offline from "./lib/offline.js";

function conexao(on, sb) {
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => on });
  if (sb) sb.db.semRede = !on;
}

async function contaComDados() {
  const sb = criarFakeSupabase();
  await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
  const u = sb.auth.session.user.id;
  Object.assign(sb.db.tables.profiles[0], { nome: "Ana" });
  sb.db.tables.clients.push({ id: "c1", user_id: u, nome: "Editora Opet", cor: "#F5A03A", obs: "" });
  return sb;
}

beforeEach(() => { window.history.replaceState(null, "", "/"); window.scrollTo = () => {}; conexao(true); });
afterEach(async () => { cleanup(); conexao(true); await offline.apagarTudoLocal(); await cofre.esquecerDoAparelho(); });

describe("sem internet", () => {
  it("abre com a última cópia, cadastra, e envia tudo quando a conexão volta", async () => {
    window.history.replaceState(null, "", "#/clientes");
    const sb = await contaComDados();
    const primeira = render(<App sb={sb} />);
    await screen.findByRole("heading", { name: "Editora Opet" });
    primeira.unmount();

    conexao(false, sb);
    render(<App sb={sb} />);
    await screen.findByRole("heading", { name: "Editora Opet" });
    expect(document.querySelector(".faixa-offline").textContent).toMatch(/Sem internet/);

    // Cadastra um cliente sem internet.
    fireEvent.click(screen.getAllByRole("button", { name: /Novo cliente|Adicionar/i })[0]);
    fireEvent.change(await screen.findByLabelText(/Nome/), { target: { value: "Studio Lume" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar|Adicionar/ }));
    await screen.findByRole("heading", { name: "Studio Lume" });
    expect(sb.db.tables.clients).toHaveLength(1);
    await waitFor(() => expect(document.querySelector(".faixa-offline").textContent).toMatch(/1 alteração guardada/));

    // A internet volta: vai para o banco, cifrado.
    conexao(true, sb);
    await act(async () => { window.dispatchEvent(new Event("online")); });
    await waitFor(() => expect(sb.db.tables.clients).toHaveLength(2));
    expect(sb.db.tables.clients[1].nome.startsWith("c1:")).toBe(true);
    await waitFor(() => expect(document.querySelector(".faixa-offline")).toBeNull());
    expect(await offline.pendentes()).toBe(0);
  });

  it("a cópia guardada no aparelho também fica cifrada", async () => {
    const sb = await contaComDados();
    render(<App sb={sb} />);
    await waitFor(async () => expect(await offline.lerCopia(sb.auth.session.user.id)).toBeTruthy());
    const copia = await offline.lerCopia(sb.auth.session.user.id);
    expect(copia.brutos.clients[0].nome.startsWith("c1:")).toBe(true);
    expect(JSON.stringify(copia)).not.toMatch(/Opet/);
  });

  it("sem internet e sem cópia: avisa em vez de quebrar", async () => {
    const sb = await contaComDados();
    conexao(false, sb);
    render(<App sb={sb} />);
    expect((await screen.findAllByText(/Sem internet agora/)).length).toBeGreaterThan(0);
  });
});
