import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App.jsx";
import { criarFakeSupabase } from "./test/fakeSupabase.js";
import * as cofre from "./lib/cofre.js";

beforeEach(() => { window.history.replaceState(null, "", "/"); window.scrollTo = () => {}; });
afterEach(async () => { cleanup(); await cofre.esquecerDoAparelho(); });

describe("criptografia", () => {
  it("cifra, cada vez de um jeito, e só abre com a chave certa", async () => {
    const k = await cofre.chaveDeB64(await cofre.novaChaveB64());
    const outra = await cofre.chaveDeB64(await cofre.novaChaveB64());
    const texto = await cofre.cifrar("Paciente M. S., prefere manhã", k);
    expect(texto.startsWith("c1:")).toBe(true);
    expect(texto).not.toContain("Paciente");
    expect(await cofre.cifrar("Paciente M. S., prefere manhã", k)).not.toBe(texto);
    expect(await cofre.decifrar(texto, k)).toBe("Paciente M. S., prefere manhã");
    expect(await cofre.decifrar(texto, outra)).toBe("(não foi possível abrir)");
    expect((await cofre.novaChaveB64())).toMatch(/^[A-Za-z0-9+/]{43}=$/);
  });

  it("texto antigo, não cifrado, passa direto", async () => {
    expect(await cofre.decifrar("Opet", null)).toBe("Opet");
    expect(await cofre.cifrar("", null)).toBe("");
  });
});

describe("dados protegidos no app", () => {
  it("conta nova: chave criada sozinha, pede só o aceite, sem senha extra", async () => {
    const sb = criarFakeSupabase({ cofreAutomatico: false });
    await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
    render(<App sb={sb} />);

    await screen.findByRole("heading", { name: "Seus dados protegidos" });
    expect(screen.queryByLabelText(/senha/i)).toBeNull();
    expect(screen.getAllByRole("link", { name: /Saiba mais|política/ })[0].getAttribute("href")).toBe("/seguranca/");
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/política de privacidade/);
    fireEvent.click(screen.getByLabelText(/Li e aceito/));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    await screen.findByText("Como podemos te chamar?");
    const uid = sb.auth.session.user.id;
    expect(sb.db.chaves[uid]).toMatch(/^[A-Za-z0-9+/]{43}=$/);
    expect(sb.db.tables.profiles[0].aceite_privacidade_em).toBeTruthy();
  });

  it("dados antigos são cifrados ao abrir e aparecem normais na tela", async () => {
    window.history.replaceState(null, "", "#/clientes");
    const sb = criarFakeSupabase();
    await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
    const u = sb.auth.session.user.id;
    Object.assign(sb.db.tables.profiles[0], { nome: "Ana" });
    sb.db.tables.clients.push({ id: "c1", user_id: u, nome: "Editora Opet", cor: "#F5A03A", obs: "paga por Pix" });
    sb.db.tables.freelances.push({ id: "f1", user_id: u, client_id: "c1", projeto: "Capítulo 3", valor: 1200, status: "Em processo", prazo: "2099-01-01", obs: "", nf: "", pago: false });
    render(<App sb={sb} />);

    await screen.findByRole("heading", { name: "Editora Opet" });
    await waitFor(() => expect(sb.db.tables.freelances[0].valor).toBe(0));
    const cl = sb.db.tables.clients[0], fr = sb.db.tables.freelances[0];
    expect(cl.nome.startsWith("c1:") && cl.obs.startsWith("c1:")).toBe(true);
    expect(fr.projeto.startsWith("c1:") && fr.valor_c.startsWith("c1:")).toBe(true);
    expect(JSON.stringify(sb.db.tables)).not.toMatch(/Opet|Capítulo|Pix|1200/);
    expect(document.body.textContent).toMatch(/1\.200/);
  });

  it("aparelho novo abre os dados só com o login (a chave vem do servidor)", async () => {
    window.history.replaceState(null, "", "#/clientes");
    const sb = criarFakeSupabase();
    await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
    const u = sb.auth.session.user.id;
    Object.assign(sb.db.tables.profiles[0], { nome: "Ana" });
    sb.db.tables.clients.push({ id: "c1", user_id: u, nome: await cofre.cifrar("M. S.", await cofre.lembrarDoAparelho(u)), cor: "#F5A03A", obs: "" });
    await cofre.esquecerDoAparelho(); // outro aparelho: nada guardado

    render(<App sb={sb} />);
    await screen.findByRole("heading", { name: "M. S." });
  });

  it("outra conta não recebe a chave de ninguém", async () => {
    const sb = criarFakeSupabase();
    await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
    const chaveA = sb.db.chaves[sb.auth.session.user.id];
    await sb.auth.signUp({ email: "b@b.com", password: "segredo1" });
    const r = await sb.rpc("minha_chave");
    expect(r.data).not.toBe(chaveA);
  });
});
