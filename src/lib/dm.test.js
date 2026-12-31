// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ErroDaMeta, codigoDaPessoa, criarInstagram, pedidosDoPost, rodada, temPalavra, tokenEmDia } from "../../supabase/functions/_shared/dm.js";

const AGORA = Date.parse("2027-01-13T22:10:00Z");
const conta = { user_id: "100", username: "amigofreela" };
const com = (id, text, username, quando = "2027-01-13T22:05:00+0000") => ({ id, text, username, from: { id: `u-${username}`, username }, timestamp: quando });

// Banco de mentira com a mesma regra do de verdade: uma DM por pessoa e por post.
function bancoFalso(cfg = {}) {
  const b = { envios: [], vistos: {}, devolvidos: [] };
  const acha = (c) => b.envios.find((e) => e.comentario === c);
  return Object.assign(b, {
    config: async () => ({ ligado: true, desde: "2027-01-13T20:00:00Z", palavra: "BETA", ...cfg }),
    postsVistos: async () => b.vistos,
    registrar: async (post, pedidos) => {
      b.vistos[post.id] = post.comentarios;
      const ultimos = [...new Map(pedidos.map((p) => [p.pessoa, p])).values()];
      const novos = ultimos.filter((p) => !b.envios.some((e) => e.post === post.id && e.pessoa === p.pessoa));
      b.envios.push(...novos.map((p) => ({ ...p, post: post.id, situacao: "fila" })));
      return novos.length;
    },
    reservar: async (n) => b.envios.filter((e) => e.situacao === "fila").slice(0, n).map((e) => { e.situacao = "enviando"; return { comentario: e.comentario, dm: "Oi", resposta: "Na DM" }; }),
    resultado: async (c, situacao, erro) => Object.assign(acha(c), { situacao: situacao === "esperar" ? "fila" : situacao, erro }),
    respondido: async (c) => { acha(c).respondido = true; },
    devolver: async (l) => l.forEach((c) => { acha(c).situacao = "fila"; }),
  });
}
function igFalso(comentarios, mandar = async () => ({})) {
  const ig = { dms: [], respostas: [], lidos: 0 };
  return Object.assign(ig, {
    conta: async () => conta,
    posts: async () => [{ id: "p1", permalink: "https://www.instagram.com/p/x/", caption: "Título\nresto", comments_count: comentarios.length }],
    comentarios: async () => { ig.lidos++; return comentarios; },
    mandarDM: async (c, id, t) => { ig.dms.push(id); return mandar(id, t); },
    responder: async (id) => { ig.respostas.push(id); },
  });
}
const rodar = (banco, ig) => rodada({ banco, ig, chave: "k", agora: AGORA, pausa: 0 });
const meta = (status, code) => new ErroDaMeta(status, { error: { code, message: "não" } });

describe("DM do beta: quem pede", () => {
  it("reconhece a palavra inteira, sem ligar para maiúscula, acento ou emoji", () => {
    for (const t of ["BETA", "beta!", "Quero o Beta 🙏", "béta", "BETA.", "beta, por favor"]) expect(temPalavra(t, "BETA")).toBe(true);
    for (const t of ["alfabeta", "betaa", "", null, "quero"]) expect(temPalavra(t, "BETA")).toBe(false);
    expect(temPalavra("qualquer coisa", "")).toBe(false);
  });
  it("ignora a própria conta, quem comentou antes de ligar e o que passou de 7 dias", () => {
    const lista = [com("1", "beta", "ana"), com("2", "beta", "amigofreela"), com("3", "beta", "bia", "2027-01-13T19:00:00+0000"), com("4", "beta", "caio", "2027-01-01T00:00:00+0000")];
    const p = (desde) => pedidosDoPost({ post: { id: "p" }, comentarios: lista, palavra: "BETA", desde, conta, agora: AGORA }).map((x) => x.comentario);
    expect(p("2027-01-13T20:00:00Z")).toEqual(["1"]);
    expect(p("2026-12-01T00:00:00Z")).toEqual(["3", "1"]);
  });
  it("o código da pessoa não mostra o @ e muda com a chave", async () => {
    const a = await codigoDaPessoa("ana", "k1");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).toBe(await codigoDaPessoa("ana", "k1"));
    expect(a).not.toBe(await codigoDaPessoa("ana", "k2"));
  });
});

describe("DM do beta: envio", () => {
  it("manda uma DM por pessoa, responde em público e não repete na rodada seguinte", async () => {
    const banco = bancoFalso();
    const ig = igFalso([com("1", "beta", "ana"), com("2", "BETA", "ana"), com("3", "que legal", "bia")]);
    expect(await rodar(banco, ig)).toMatchObject({ novos: 1, enviadas: 1, falhas: 0 });
    await rodar(banco, ig);
    expect(ig.dms).toEqual(["2"]); // o comentário mais novo da pessoa
    expect(ig.respostas).toEqual(["2"]);
    expect(ig.lidos).toBe(1); // nada mudou: nem relê os comentários
    expect(JSON.stringify(banco.envios)).not.toContain("ana");
  });
  it("desligada, não lê comentário nem manda nada", async () => {
    const ig = igFalso([com("1", "beta", "ana")]);
    expect(await rodar(bancoFalso({ ligado: false }), ig)).toMatchObject({ enviadas: 0, conta: "amigofreela" });
    expect(ig.lidos + ig.dms.length).toBe(0);
  });
  it("recusa da Meta vira falha, sem resposta pública dizendo que a DM chegou", async () => {
    const banco = bancoFalso();
    const ig = igFalso([com("1", "beta", "ana")], async () => { throw meta(400, 100); });
    await rodar(banco, ig);
    await rodar(banco, ig);
    expect(banco.envios[0]).toMatchObject({ situacao: "falhou", erro: "100: não" });
    expect(ig.dms).toHaveLength(1);
    expect(ig.respostas).toHaveLength(0);
  });
  it("sem resposta clara (queda de rede ou erro 5xx), fica incerto e nunca repete", async () => {
    for (const erro of [new TypeError("rede"), meta(500, 2)]) {
      const banco = bancoFalso();
      const ig = igFalso([com("1", "beta", "ana")], async () => { throw erro; });
      await rodar(banco, ig);
      await rodar(banco, ig);
      expect(banco.envios[0].situacao).toBe("incerto");
      expect(ig.dms).toHaveLength(1);
    }
  });
  it("no limite da Meta para na hora e devolve o resto para a fila", async () => {
    const banco = bancoFalso();
    const ig = igFalso([com("1", "beta", "ana"), com("2", "beta", "bia"), com("3", "beta", "caio")], async (id) => { if (id === "2") throw meta(400, 613); });
    await expect(rodar(banco, ig)).rejects.toThrow("não");
    expect(ig.dms).toEqual(["1", "2"]);
    expect(banco.envios.map((e) => e.situacao)).toEqual(["enviada", "fila", "fila"]);
  });
  it("falha na resposta pública não estraga a DM que já saiu", async () => {
    const banco = bancoFalso();
    const ig = igFalso([com("1", "beta", "ana")]);
    ig.responder = async () => { throw meta(400, 10); };
    expect(await rodar(banco, ig)).toMatchObject({ enviadas: 1, aviso: "não" });
    expect(banco.envios[0].situacao).toBe("enviada");
  });
});

describe("DM do beta: conversa com a Meta", () => {
  const resposta = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo });
  it("manda no formato da Meta, com o token só no cabeçalho", async () => {
    const vistos = [];
    const ig = criarInstagram({ token: "EAASEGREDO", buscar: async (u, o) => { vistos.push([u, o]); return resposta({}); } });
    await ig.mandarDM("100", "c1", "Oi");
    await ig.responder("c1", "Na DM");
    expect(vistos[0][0]).toMatch(/\/100\/messages$/);
    expect(JSON.parse(vistos[0][1].body)).toEqual({ recipient: { comment_id: "c1" }, message: { text: "Oi" } });
    expect(vistos[1][0]).toMatch(/\/c1\/replies$/);
    expect(vistos.every(([u, o]) => u.startsWith("https://graph.facebook.com/") && !u.includes("SEGREDO") && o.headers.Authorization === "Bearer EAASEGREDO")).toBe(true);
  });
  it("acha só a conta do AmigoFreela, no acesso novo e no antigo", async () => {
    const vistos = [];
    const com = (token, corpo) => criarInstagram({ token, buscar: async (u) => { vistos.push(u); return resposta(corpo); } });
    const lista = { data: [{ id: "7", username: "olucasjoao" }, { id: "100", username: "amigofreela" }] };
    expect(await com("EAAx", lista).conta()).toEqual({ user_id: "100", username: "amigofreela" });
    expect(vistos[0]).toContain("graph.facebook.com/v26.0/me/assigned_instagram_accounts");
    expect(await com("IGx", { user_id: "100", id: "9", username: "amigofreela" }).conta()).toEqual({ user_id: "100", username: "amigofreela" });
    expect(vistos[1]).toContain("graph.instagram.com/");
    await com("EAAx", { data: [] }).posts("100");
    expect(vistos[2]).toContain("/100/media?");
    await expect(com("EAAx", { data: [lista.data[0]] }).conta()).rejects.toThrow("outra conta (@olucasjoao)");
    await expect(com("EAAx", { data: [] }).conta()).rejects.toThrow("não alcança");
  });
  it("o acesso novo é usado como veio, sem tentar renovar", async () => {
    const r = await tokenEmDia({ semente: "EAAx", guardado: null, guardar: async () => { throw new Error("não guarda"); }, buscar: async () => { throw new Error("não busca"); }, agora: 99 * 86400e3 });
    expect(r).toEqual({ token: "EAAx", vence: null });
  });
  it("lê todas as páginas de comentários", async () => {
    const ig = criarInstagram({ token: "t", buscar: async (u) => resposta(u.includes("after=") ? { data: [{ id: "2" }] } : { data: [{ id: "1" }], paging: { next: "x", cursors: { after: "a" } } }) });
    expect((await ig.comentarios("p")).map((c) => c.id)).toEqual(["1", "2"]);
  });
  it("token: guarda o colado, renova depois e troca se colarem outro", async () => {
    let guardado = null;
    const pedidos = [];
    const buscar = async (u) => { pedidos.push(u); return resposta({ access_token: `novo${pedidos.length}`, expires_in: 5184000 }); };
    const t = (semente, agora, extra = {}) => tokenEmDia({ semente, guardado, guardar: async (n) => { guardado = n; }, buscar, agora, ...extra });
    expect((await t("IGa", 0)).token).toBe("IGa");
    expect((await t("IGa", 3600e3)).token).toBe("IGa");
    expect(pedidos).toHaveLength(0);
    expect((await t("IGa", 26 * 3600e3)).token).toBe("novo1");
    expect((await t("IGa", 27 * 3600e3)).token).toBe("novo1");
    expect((await t("IGb", 28 * 3600e3)).token).toBe("IGb");
    expect((await t("IGc", 29 * 3600e3, { segredoDoApp: "s" })).token).toBe("novo2");
    expect(JSON.stringify(guardado)).not.toContain('"IGc"');
    await expect(t("", 0)).rejects.toThrow("INSTAGRAM_TOKEN");
  });
  it("se a renovação falhar, segue com o token atual e avisa", async () => {
    const marca = await codigoDaPessoa("semente", "IGa");
    const r = await tokenEmDia({ semente: "IGa", guardado: { marca, token: "velho", em: 0, vence: 1 }, guardar: async () => {}, agora: 8 * 86400e3, buscar: async () => resposta({ error: { code: 190, message: "vencido" } }, 400) });
    expect(r).toMatchObject({ token: "velho", aviso: expect.stringContaining("vencido") });
  });
});
