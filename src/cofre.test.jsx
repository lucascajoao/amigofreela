import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App.jsx";
import { SENHA_COFRE_TESTE, criarFakeSupabase } from "./test/fakeSupabase.js";
import * as cofre from "./lib/cofre.js";

beforeEach(() => { window.history.replaceState(null, "", "/"); window.scrollTo = () => {}; });
afterEach(async () => { cleanup(); await cofre.esquecerDoAparelho(); });

describe("cofre: criptografia", () => {
  it("cifra no aparelho e só abre com a senha ou o código", async () => {
    const c = await cofre.criarCofre("minhasenha1");
    expect(JSON.stringify(c.registro)).not.toContain("minhasenha1");
    const texto = await cofre.cifrar("Paciente M. S., prefere manhã", c.chave);
    expect(texto.startsWith("c1:")).toBe(true);
    expect(texto).not.toContain("Paciente");
    expect(await cofre.cifrar("Paciente M. S., prefere manhã", c.chave)).not.toBe(texto); // cada vez sai diferente

    const k1 = await cofre.abrirComSenha(c.registro, "minhasenha1");
    expect(await cofre.decifrar(texto, k1)).toBe("Paciente M. S., prefere manhã");
    await expect(cofre.abrirComSenha(c.registro, "outrasenha1")).rejects.toThrow("COFRE_SENHA_ERRADA");

    const k2 = await cofre.abrirComCodigo(c.registro, c.codigo.toLowerCase().replace(/-/g, " "));
    expect(await cofre.decifrar(texto, k2)).toBe("Paciente M. S., prefere manhã");

    const nova = await cofre.trancarComNovaSenha(k2, "novasenha2");
    const r2 = { ...c.registro, ...nova };
    await expect(cofre.abrirComSenha(r2, "minhasenha1")).rejects.toThrow();
    expect(await cofre.decifrar(texto, await cofre.abrirComSenha(r2, "novasenha2"))).toBe("Paciente M. S., prefere manhã");
  });

  it("texto antigo, não cifrado, passa direto", async () => {
    expect(await cofre.decifrar("Opet", null)).toBe("Opet");
    expect(await cofre.cifrar("", null)).toBe("");
  });
});

describe("cofre no app", () => {
  it("conta nova cria o cofre, aceita a política e só grava dados cifrados", async () => {
    const sb = criarFakeSupabase({ cofreAutomatico: false });
    await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
    render(<App sb={sb} />);

    await screen.findByRole("heading", { name: "Seu cofre" });
    fireEvent.change(screen.getByLabelText("Senha do cofre"), { target: { value: "cofre1234" } });
    fireEvent.change(screen.getByLabelText("Repita a senha"), { target: { value: "cofre1234" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar meu cofre" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/política de privacidade/);

    fireEvent.click(screen.getByLabelText(/Li e aceito/));
    fireEvent.click(screen.getByRole("button", { name: "Criar meu cofre" }));
    await screen.findByRole("heading", { name: "Guarde seu código" });
    expect(screen.getByLabelText("Código de recuperação").textContent).toMatch(/^[A-Z0-9]{4}(-[A-Z0-9]{4}){4}$/);
    expect(screen.getByRole("button", { name: "Continuar" }).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/Guardei meu código/));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    await screen.findByText("Como podemos te chamar?");
    expect(sb.db.tables.cofres).toHaveLength(1);
    expect(sb.db.tables.profiles[0].aceite_privacidade_em).toBeTruthy();
    expect(JSON.stringify(sb.db.tables.cofres)).not.toContain("cofre1234");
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

  it("aparelho novo pede a senha do cofre; com o código dá para criar uma senha nova", async () => {
    window.history.replaceState(null, "", "#/clientes");
    const sb = criarFakeSupabase();
    await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
    Object.assign(sb.db.tables.profiles[0], { nome: "Ana" });
    sb.db.tables.clients.push({ id: "c1", user_id: sb.auth.session.user.id, nome: await cofre.cifrar("M. S.", await cofre.lembrarDoAparelho(sb.auth.session.user.id)), cor: "#F5A03A", obs: "" });
    const codigo = sb.db.codigoTeste;
    await cofre.esquecerDoAparelho(); // como se fosse outro aparelho

    render(<App sb={sb} />);
    await screen.findByRole("heading", { name: "Abrir seu cofre" });
    fireEvent.change(screen.getByLabelText("Senha do cofre"), { target: { value: "errada123" } });
    fireEvent.click(screen.getByRole("button", { name: "Abrir" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Senha do cofre incorreta\./);

    fireEvent.click(screen.getByRole("button", { name: "Esqueci a senha do cofre" }));
    fireEvent.change(screen.getByLabelText("Código de recuperação"), { target: { value: codigo } });
    fireEvent.change(screen.getByLabelText("Nova senha do cofre"), { target: { value: "nova12345" } });
    fireEvent.change(screen.getByLabelText("Repita a senha"), { target: { value: "nova12345" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar nova senha e abrir" }));
    await screen.findByRole("heading", { name: "M. S." });

    await expect(cofre.abrirComSenha(sb.db.tables.cofres[0], SENHA_COFRE_TESTE)).rejects.toThrow();
    await expect(cofre.abrirComSenha(sb.db.tables.cofres[0], "nova12345")).resolves.toBeTruthy();
  });
});
