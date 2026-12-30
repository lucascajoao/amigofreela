import { describe, expect, it } from "vitest";
import { antesDoPacote, coberturas, ehPacote, estaNoPacote, linhasDoPacote, marcarNoPacote, mesesQueSaem, mudarPacote, nomeDe, pacoteAtual, semCobranca, situacaoPacote, venceu } from "./pacote.js";
import { completar, encerrar, semFuturas } from "./serie.js";
import { comoPaga, mensagemCobranca, previsaoEntrada, retrospectiva } from "./insights.js";
import { planejarLembretes, PREFS_PADRAO } from "./lembretes.js";
import { projetosDoPeriodo, resumoContador } from "./relatorios.js";
import { diasRestantes, soma } from "./prazos.js";
import { termos } from "./profissoes.js";
import { montarResumo, linhasDoResumo, emailResumo } from "../../supabase/functions/_shared/emails.js";

const HOJE = "2027-01-02";
const AGORA = new Date(2027, 0, 2, 7);
const T = termos("aulas");
let n = 0;
const pacote = (primeiro = "2027-01-05", valor = 400, client_id = "c1") => linhasDoPacote({ client_id, valor, primeiro }, HOJE, () => `s${++n}`);
const aula = (x) => ({ id: `a${++n}`, client_id: "c1", projeto: "Inglês", valor: 0, status: "Em processo", pago: false, prazo: "2027-01-04", hora: "14:00", ...x });

describe("pacote mensal", () => {
  it("cria um pagamento por mês, uns seis meses à frente, e continua sozinho na mesma etapa", async () => {
    const l = await pacote();
    expect(l.slice(0, 3).map((f) => f.prazo)).toEqual(["2027-01-05", "2027-02-05", "2027-03-05"]);
    expect(l.every((f) => ehPacote(f) && f.valor === 400 && f.status === "Validação" && !f.pago)).toBe(true);
    const mais = await completar(l, "2027-04-10");
    expect(mais.length).toBeGreaterThan(0);
    expect(mais.every((f) => ehPacote(f) && f.status === "Validação" && f.valor === 400)).toBe(true);
    expect(JSON.stringify(l[0].serie_regra).length).toBeLessThan(300); // limite do banco (v19)
    expect(l[0].serie_regra.cada).toBe("mes");
  });
  it("dia 31 vira o último dia dos meses curtos", async () => {
    expect((await pacote("2027-01-31")).slice(0, 3).map((f) => f.prazo)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
  });
  it("não é aula: não tem prazo correndo; só vira dívida no dia do vencimento", async () => {
    const l = await pacote();
    expect(diasRestantes(l[0], AGORA)).toBeNull();
    expect(soma(semFuturas(l, HOJE))).toBe(0);
    expect(soma(semFuturas(l, "2027-01-05"))).toBe(400);
    expect(venceu(l[0], AGORA)).toBe(false);
    expect(situacaoPacote(l[0], AGORA).texto).toBe("vence em 5 jan");
    expect(situacaoPacote(l[0], new Date(2027, 0, 8)).texto).toBe("venceu há 3 dias");
    expect(nomeDe(l[0])).toMatch(/^Pacote de janeiro/);
  });
  it("aula sem valor do aluno entra no pacote, mesmo a que já existia; com valor é extra", async () => {
    const fs = [...(await pacote()), aula({ id: "antiga", prazo: "2026-12-10", status: "Finalizado" }), aula({ id: "x" }), aula({ id: "extra", valor: 90 }), aula({ id: "outro", client_id: "c2" }), aula({ id: "sem", client_id: "" })];
    const m = Object.fromEntries(marcarNoPacote(fs).map((f) => [f.id, !!f.noPacote]));
    expect([m.antiga, m.x, m.extra, m.outro, m.sem]).toEqual([true, true, false, false, false]);
    expect(marcarNoPacote(fs).filter(ehPacote).some((f) => f.noPacote)).toBe(false);
    expect(semCobranca(T, { ...aula(), noPacote: true })).toBe(true);
    expect(semCobranca(T, aula())).toBe(false);
  });
  it("encerrar depois do próximo mês: ele fica e as aulas dali em diante saem do pacote", async () => {
    const l = await pacote();
    const saem = mesesQueSaem(l, "c1", "2027-01-05", HOJE);
    expect(saem).toHaveLength(l.length - 1);
    const [{ serie_regra }] = encerrar(l, saem);
    expect(serie_regra).toMatchObject({ pacote: true, ate: "2027-01-05" });
    const fica = [{ ...l[0], serie_regra }];
    expect(estaNoPacote(aula({ prazo: "2027-01-28" }), coberturas(fica))).toBe(true);
    expect(estaNoPacote(aula({ prazo: "2027-02-01" }), coberturas(fica))).toBe(false);
    expect(pacoteAtual(fica, "c1", HOJE).ate).toBe("2027-01-05");
    expect(pacoteAtual(fica, "c1", "2027-02-01")).toBeNull();
    expect(await completar(fica, "2027-06-01")).toEqual([]);
  });
  it("mudar valor e dia: daqui em diante ou só um mês; o pago não muda", async () => {
    const l = await pacote();
    l[0].pago = true;
    const { esta, outras } = mudarPacote(l, l[1], { valor: 450, prazo: "2027-02-10" }, true, HOJE);
    expect([esta, ...outras].slice(0, 2).map((f) => [f.prazo, f.valor])).toEqual([["2027-02-10", 450], ["2027-03-10", 450]]);
    expect(outras.some((f) => f.id === l[0].id)).toBe(false);
    expect(ehPacote(esta) && ehPacote(outras[0])).toBe(true);
    const so = mudarPacote(l, l[1], { valor: 200, prazo: "2027-02-05" }, false, HOJE);
    expect([so.esta.valor, so.outras.length]).toEqual([200, 0]);
  });
  it("ao criar, acha as próximas com valor, as dadas sem valor e a “Mensalidade” de antes", async () => {
    const mens = (prazo, x) => aula({ projeto: "Mensalidade", valor: 400, prazo, serie_id: "m", serie_dia: prazo, serie_regra: { cada: "mes", dia: 5, ate: "", v: 1, hora: "" }, ...x });
    const fs = [aula({ id: "dez", valor: 90, prazo: "2027-01-20" }), aula({ id: "fev", valor: 90, prazo: "2027-02-03" }), aula({ id: "paga", valor: 90, prazo: "2027-02-04", pago: true }),
      aula({ id: "dada", prazo: "2026-12-20", status: "Finalizado" }), mens("2026-12-05", { pago: true }), mens("2027-01-05"), mens("2027-02-05")];
    const r = antesDoPacote(fs, "c1", "2027-02-05", HOJE);
    expect(r.comValor.map((f) => f.id)).toEqual(["fev"]);
    expect(r.dadas.map((f) => f.id)).toEqual(["dada"]);
    expect(r.mensalidade.proxima.prazo).toBe("2027-01-05");
    expect(r.mensalidade.saem.map((f) => f.prazo)).toEqual(["2027-02-05"]);
    expect(antesDoPacote([aula({ valor: 90, prazo: "2027-01-20" })], "c1", "", HOJE).mensalidade).toBeNull();
  });
});

describe("pacote no resto do app", () => {
  it("previsão, cobrança, como paga e retrospectiva", async () => {
    const l = await pacote("2026-11-05");
    l[0].pago = true; l[0].pago_em = "2026-11-08";
    l[1].pago = true; l[1].pago_em = "2026-12-08";
    const dada = aula({ status: "Finalizado", pago: true, pago_em: "2027-01-01", prazo: "2027-01-01" });
    expect(previsaoEntrada(l, AGORA).total).toBe(400);
    expect(comoPaga([...l, dada], "c1", AGORA)).toMatchObject({ porPacote: true, diasTipicos: 3, devendoHa: null });
    expect(comoPaga(l, "c1", new Date(2027, 0, 9)).devendoHa).toBe(4);
    const msg = mensagemCobranca(l[2], { cliente: { nome: "Ana" }, T, agora: AGORA });
    expect(msg).toContain("pagamento do pacote de janeiro");
    expect(msg).toContain("com vencimento em 05/01/2027");
    const r = retrospectiva([...l, dada], { c1: { nome: "Ana" } }, "2026");
    expect([r.total, r.entregues]).toEqual([800, 0]);
  });
  it("lembretes: avisa o vencimento, sem contar como aula", async () => {
    const l = planejarLembretes({ freelas: await pacote(), clientes: [{ id: "c1", nome: "Ana" }] }, T, PREFS_PADRAO, AGORA);
    expect(l.some((x) => /^(vespera|antes|atrasados)/.test(x.chave))).toBe(false);
    const c = l.filter((x) => x.chave.startsWith("cobranca"));
    expect(c.map((x) => x.titulo)).toEqual(["Ana: o pacote vence hoje", "Ana: 7 dias sem pagar", "Ana: 15 dias sem pagar"]);
  });
  it("relatórios: o pacote é recebimento; a aula dentro dele, não", async () => {
    const l = await pacote("2026-12-05");
    l[0].pago = true; l[0].pago_em = "2026-12-06";
    const fs = [...l, aula({ status: "Finalizado", pago: true, pago_em: "2026-12-10", prazo: "2026-12-10" })];
    expect(projetosDoPeriodo(fs, { de: "2026-12-01", ate: "2026-12-31" })).toHaveLength(1);
    const r = resumoContador({ T, de: "2026-12-01", ate: "2026-12-31", freelas: fs, notas: [], clientesPorId: { c1: { nome: "Ana" } } });
    expect(r).toMatch(/\(1 item\)/);
    expect(r).toMatch(/Ana · Pacote de dezembro/);
  });
  it("e-mail: pacote vencido aparece como pagamento, não como aula", async () => {
    const l = await pacote("2027-01-05");
    const dia = new Date("2027-01-05T15:00:00Z");
    const r = montarResumo(l, "aulas", dia);
    expect([r.hojeTotal, r.atrasados, r.aReceber, r.pacotes]).toEqual([0, 0, 0, 1]);
    expect(linhasDoResumo(r)).toEqual(["1 pacote mensal esperando pagamento."]);
    expect(emailResumo({ nome: "Bia", resumo: r, linkApp: "x", linkSair: "y" }).assunto).toContain("1 pacote mensal para cobrar");
    expect(montarResumo(l, "aulas", new Date("2027-01-04T15:00:00Z")).pacotes).toBe(0);
  });
});
