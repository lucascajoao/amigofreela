import { describe, expect, it } from "vitest";
import { cadastrar, entrar, importarFreelas, traduzErro } from "./api.js";
import { criarFakeSupabase } from "../test/fakeSupabase.js";
import { decifrar, definirChave, lembrarDoAparelho } from "./cofre.js";

describe("autenticação", () => {
  it("o erro da v4 acontece quando o método é chamado solto", async () => {
    const sb = criarFakeSupabase();
    const solto = sb.auth.signUp; // exatamente o que a v4 fazia
    await expect(solto({ email: "a@b.com", password: "123456" })).rejects.toThrow(/reading 'storage'/);
  });

  it("cadastrar e entrar chamam os métodos pelo objeto e funcionam", async () => {
    const sb = criarFakeSupabase();
    const cad = await cadastrar(sb, "lucas@exemplo.com", "segredo1");
    expect(cad.session.user.email).toBe("lucas@exemplo.com");
    await sb.auth.signOut();
    const ent = await entrar(sb, "lucas@exemplo.com", "segredo1");
    expect(ent.session).toBeTruthy();
  });

  it("senha errada vira mensagem em português", async () => {
    const sb = criarFakeSupabase();
    await cadastrar(sb, "x@y.com", "segredo1");
    await expect(entrar(sb, "x@y.com", "errada")).rejects.toMatchObject({ message: "Invalid login credentials" });
    expect(traduzErro({ message: "Invalid login credentials" })).toBe("Email ou senha incorretos.");
  });
});

describe("importação", () => {
  it("cria só os clientes que faltam e vincula os projetos", async () => {
    const sb = criarFakeSupabase();
    await cadastrar(sb, "l@x.com", "segredo1");
    definirChave(await lembrarDoAparelho(sb.auth.session.user.id));
    sb.db.tables.clients.push({ id: "c1", user_id: sb.auth.session.user.id, nome: "OPET", cor: "#000" });
    const r = await importarFreelas(sb, [
      { cliente: "opet", projeto: "Cap. 1", valor: 1200, status: "Finalizado", pago: true },
      { cliente: "Poliedro", projeto: "3º ano", valor: 820, status: "Em processo", pago: false },
    ], [{ id: "c1", nome: "OPET" }], ["#111"]);
    expect(r).toEqual({ projetos: 2, clientesNovos: 1 });
    const [a, b] = sb.db.tables.freelances;
    expect(a.client_id).toBe("c1");
    expect(await decifrar(sb.db.tables.clients.find((c) => c.id === b.client_id).nome)).toBe("Poliedro");
    expect(await decifrar(a.valor_c)).toBe("1200");
    expect(a.valor).toBe(0);
  });
});
