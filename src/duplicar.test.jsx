import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "./App.jsx";
import { criarFakeSupabase } from "./test/fakeSupabase.js";
import { decifrar } from "./lib/cofre.js";
import * as offline from "./lib/offline.js";

const conexao = (on, sb) => {
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => on });
  if (sb) sb.db.semRede = !on;
};
beforeEach(() => { window.history.replaceState(null, "", "#/projeto/f1"); window.scrollTo = () => {}; });
afterEach(async () => { cleanup(); conexao(true); await offline.apagarTudoLocal(); });

async function abrir() {
  const sb = criarFakeSupabase();
  await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
  const u = sb.auth.session.user.id;
  sb.db.tables.profiles[0].nome = "Ana";
  sb.db.tables.clients.push({ id: "c1", user_id: u, nome: "Editora Sol", cor: "#F5A03A" });
  sb.db.tables.freelances.push({ id: "f1", user_id: u, client_id: "c1", projeto: "Material 01", valor: 150, obs: "Capa azul", status: "Finalizado", prazo: "2099-01-10", prazo_ajuste: "", nf: "Emitida", pago: true, pago_em: "2026-01-01" });
  render(<App sb={sb} />);
  fireEvent.click(await screen.findByRole("button", { name: "Duplicar" }));
  return { sb, janela: await screen.findByRole("dialog", { name: "Duplicar projeto" }) };
}

describe("duplicar", () => {
  it("uma cópia: próximo número, mesmos dados, começando do zero", async () => {
    const { sb, janela } = await abrir();
    expect(within(janela).getByLabelText("Nome da cópia 1").value).toBe("Material 02");
    fireEvent.click(within(janela).getByRole("button", { name: "Criar cópia" }));
    expect(await screen.findByRole("heading", { name: "Material 02" })).toBeTruthy();
    const [original, copia] = sb.db.tables.freelances;
    expect(original).toMatchObject({ status: "Finalizado", pago: true, nf: "Emitida" });
    expect(copia).toMatchObject({ client_id: "c1", status: "Em processo", pago: false, pago_em: null, nf: "", prazo: "2099-01-10", valor: 0 });
    expect(copia.projeto.startsWith("c1:")).toBe(true); // vai cifrado, como os outros
    expect([await decifrar(copia.valor_c), await decifrar(copia.obs)]).toEqual(["150", "Capa azul"]);
  });

  it("várias cópias: mudar um número muda os seguintes; nome vazio não salva", async () => {
    const { sb, janela } = await abrir();
    const mais = within(janela).getByLabelText("Uma cópia a mais");
    fireEvent.click(mais); fireEvent.click(mais);
    const campo = (n) => within(janela).getByLabelText(`Nome da cópia ${n}`);
    fireEvent.change(campo(1), { target: { value: "" } });
    fireEvent.click(within(janela).getByRole("button", { name: "Criar 3 cópias" }));
    expect(within(janela).getByText("Falta o nome de uma das cópias.")).toBeTruthy();
    expect(sb.db.tables.freelances).toHaveLength(1);
    fireEvent.change(campo(1), { target: { value: "Material 48" } });
    expect([campo(2).value, campo(3).value]).toEqual(["Material 49", "Material 50"]);
    fireEvent.click(within(janela).getByRole("button", { name: "Criar 3 cópias" }));
    await screen.findByText("3 projetos adicionados");
    const nomes = await Promise.all(sb.db.tables.freelances.map((f) => decifrar(f.projeto)));
    expect(nomes).toEqual(["Material 01", "Material 48", "Material 49", "Material 50"]);
    // Na lista aparecem na ordem do número.
    expect([...document.querySelectorAll(".cartao .nome")].map((n) => n.textContent)).toEqual(["Material 48", "Material 49", "Material 50"]);
  });

  it("sem internet: a cópia aparece na hora e é enviada depois", async () => {
    const { sb, janela } = await abrir();
    conexao(false, sb);
    fireEvent.click(within(janela).getByRole("button", { name: "Criar cópia" }));
    await screen.findByRole("heading", { name: "Material 02" });
    expect(sb.db.tables.freelances).toHaveLength(1);
    conexao(true, sb);
    window.dispatchEvent(new Event("online"));
    await waitFor(() => expect(sb.db.tables.freelances).toHaveLength(2));
  });

  it("pela lista de projetos: abre a janela sem entrar no projeto", async () => {
    window.history.replaceState(null, "", "#/projetos?f=todos");
    const sb = criarFakeSupabase();
    await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
    sb.db.tables.profiles[0].nome = "Ana";
    sb.db.tables.freelances.push({ id: "f1", user_id: sb.auth.session.user.id, projeto: "Leitura crítica - 7º ano - 175369", valor: 180, status: "Em processo", prazo: "2099-01-10", nf: "", obs: "", pago: false });
    render(<App sb={sb} />);
    fireEvent.click(await screen.findByRole("button", { name: "Duplicar Leitura crítica - 7º ano - 175369" }));
    const janela = await screen.findByRole("dialog", { name: "Duplicar projeto" });
    expect(window.location.hash).toBe("#/projetos?f=todos");
    expect(within(janela).getByLabelText("Nome da cópia 1").value).toBe("Leitura crítica - 7º ano - 175370");
    fireEvent.click(within(janela).getByRole("button", { name: "Criar cópia" }));
    await waitFor(() => expect(sb.db.tables.freelances).toHaveLength(2));
  });
});
