import { describe, expect, it } from "vitest";
import { ajustar, dividir, ehParcela, faltaNoPlano, linhasDasParcelas, marcarParcelados, mudarVezes, nomeDoTrabalho, planejar, somar } from "./parcelas.js";
import { antesDoPacote, linhasDoPacote, marcarNoPacote, semCobranca } from "./pacote.js";
import { completar, ehSerie, semFuturas } from "./serie.js";
import { comoPaga, mensagemCobranca, previsaoEntrada, retrospectiva } from "./insights.js";
import { fechamentoDoAno, recebidoNoMes } from "../telas/Dinheiro.jsx";
import { analiseDasHoras } from "./hora.js";
import { planejarLembretes } from "./lembretes.js";
import { resumoContador } from "./relatorios.js";
import { copiaDe } from "./duplicar.js";
import { PROFISSOES } from "./profissoes.js";
import { soma } from "./prazos.js";
import { linhasDoResumo, montarResumo } from "../../supabase/functions/_shared/emails.js";

const AGORA = new Date(2026, 1, 20, 7); // 20/02/2026
const HOJE = "2026-02-20";
const trabalho = (o = {}) => ({ id: "t1", client_id: "c1", projeto: "Site", valor: 0, status: "Em processo", prazo: "2026-02-25", pago: false, pago_em: "", nf: "", hora: "", ...o });
let n = 0;
const criar = (t, plano, cada) => linhasDasParcelas(t, plano, cada, HOJE, () => `p${++n}`);
// 900 em 3x: janeiro paga (em fevereiro), fevereiro vencida, março por vir.
const caso = (o) => {
  const ps = criar(trabalho(o), planejar({ total: 900, vezes: 3, primeira: "2026-01-15" }));
  Object.assign(ps[0], { pago: true, pago_em: "2026-02-03" });
  return marcarParcelados([trabalho(o), ...ps]);
};

describe("dividir o valor", () => {
  it("os centavos sempre fecham com o total", () => {
    expect(dividir(1000, 3)).toEqual([333.34, 333.33, 333.33]);
    for (const [t, k] of [[0.05, 4], [99.99, 7], [12345.67, 12], [100, 60]]) expect(somar(dividir(t, k).map((valor) => ({ valor })))).toBe(t);
  });
  it("datas: dia 31 vira o último dia do mês curto e volta; também por semana e quinzena", () => {
    const datas = (cada, primeira) => planejar({ total: 300, vezes: 3, primeira, cada }).map((p) => p.prazo);
    expect(datas("mes", "2026-01-31")).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
    expect(datas("quinzena", "2026-01-31")).toEqual(["2026-01-31", "2026-02-14", "2026-02-28"]);
    expect(datas("semana", "2026-12-28")).toEqual(["2026-12-28", "2027-01-04", "2027-01-11"]);
  });
  it("entrada: as outras dividem o resto; as pagas não mudam", () => {
    let l = planejar({ total: 1000, vezes: 3, primeira: "2026-01-10" });
    l = ajustar(l.map((p, i) => (i ? p : { ...p, valor: 500, fixa: true })), 1000);
    expect(l.map((p) => p.valor)).toEqual([500, 250, 250]);
    l[0].pago = true;
    l = mudarVezes(l, 5, 1000);
    expect(l.map((p) => p.valor)).toEqual([500, 125, 125, 125, 125]);
    expect(l.at(-1).prazo).toBe("2026-05-10");
    expect(mudarVezes(l, 2, 1000).map((p) => p.valor)).toEqual([500, 500]);
  });
  it("tira as que não foram pagas mesmo se a última já foi", () => {
    const l = planejar({ total: 300, vezes: 3, primeira: "2026-01-10" });
    l[2].pago = true;
    expect(mudarVezes(l, 2, 300).map((p) => p.prazo)).toEqual(["2026-01-10", "2026-03-10"]);
  });
  it("não deixa salvar o que não fecha", () => {
    const l = planejar({ total: 100, vezes: 2, primeira: "2026-01-10" });
    expect(faltaNoPlano(l, 100)).toBe("");
    expect(faltaNoPlano(l, 90)).toMatch(/não fecha/);
    expect(faltaNoPlano(ajustar([{ ...l[0], valor: 120, fixa: true }, l[1]], 100), 100)).toMatch(/ter valor/);
    expect(faltaNoPlano([], 100)).toMatch(/primeira/);
    expect(faltaNoPlano([{ ...l[0], prazo: "" }, l[1]], 100)).toMatch(/data/);
  });
});

describe("as linhas", () => {
  it("cabem no que o banco aceita, numeradas por data, e nada cria parcelas a mais", async () => {
    const ps = criar(trabalho({ projeto: "Nome comprido ".repeat(40), nota_id: "n1", nf: "Emitida" }), planejar({ total: 6000, vezes: 60, primeira: "2026-01-31" }).reverse());
    expect(ps.map((p) => p.serie_regra.parcela)).toEqual(Array.from({ length: 60 }, (_, i) => i + 1));
    for (const p of ps) {
      expect(p.projeto.length).toBeLessThanOrEqual(300);
      expect(JSON.stringify(p.serie_regra).length).toBeLessThan(300);
      expect(p).toMatchObject({ status: "Validação", nota_id: "n1", nf: "Emitida", serie_id: "t1", serie_dia: p.prazo });
      expect(ehParcela(p) && !ehSerie(p)).toBe(true);
    }
    expect(await completar(ps, "2031-06-01")).toEqual([]);
    // Uma versão antiga do app, que não conhece parcelas, para na data final da regra.
    const vistaAntiga = ps.map((p) => ({ ...p, serie_regra: { cada: "mes", dia: 31, ate: p.serie_regra.ate } }));
    expect(await completar(vistaAntiga, "2031-06-01")).toEqual([]);
  });
});

describe("o dinheiro conta uma vez só", () => {
  it("cada parcela no mês em que foi paga; o total nunca duas vezes, mesmo se o trabalho guardar valor", () => {
    for (const valor of [0, 900]) {
      const l = caso({ valor, status: "Finalizado", pago: true, pago_em: HOJE });
      expect(l[0].parcelado).toMatchObject({ total: 900, recebido: 300, quantas: 3, pagas: 1 });
      expect(l[0].pago).toBe(false);
      expect(fechamentoDoAno(l, "2026").meses.slice(0, 3)).toEqual([0, 300, 0]);
      expect(recebidoNoMes(l, AGORA)).toBe(300);
      expect(retrospectiva(l, { c1: { nome: "Ana" } }, "2026")).toMatchObject({ total: 300, entregues: 1 });
      expect(soma(semFuturas(l, HOJE).filter((f) => !f.pago))).toBe(600);
      expect(previsaoEntrada(l, AGORA).total).toBe(600);
      expect(semCobranca(PROFISSOES.freela, l[0])).toBe(true);
    }
  });
  it("tudo pago: o trabalho aparece pago, na data da última", () => {
    const ps = criar(trabalho(), planejar({ total: 200, vezes: 2, primeira: "2026-01-15" })).map((p) => ({ ...p, pago: true, pago_em: p.prazo }));
    expect(marcarParcelados([trabalho(), ...ps])[0]).toMatchObject({ pago: true, pago_em: "2026-02-15" });
  });
  it("valor da hora e cópia usam o total", () => {
    const l = caso({ status: "Finalizado", horas: 10 });
    expect(analiseDasHoras(l, 50).porHora).toBe(90);
    expect(copiaDe(l[0], { projeto: "Site 2", prazo: "", hoje: HOJE }).valor).toBe(900);
  });
  it("cobrança, atraso e contador", () => {
    const l = caso({ status: "Finalizado" });
    expect(mensagemCobranca(l[2], { T: PROFISSOES.freela, agora: AGORA })).toMatch(/da parcela 2 de 3 do projeto "Site", com vencimento em 15\/02\/2026 no valor de/);
    expect(comoPaga(l, "c1", AGORA)).toMatchObject({ devendoHa: 5, devendoTipo: "parcela" });
    expect(resumoContador({ T: PROFISSOES.freela, freelas: l, notas: [], clientesPorId: {} })).toMatch(/Recebido no período: R\$\s300,00 \(1 item\)/);
    expect(nomeDoTrabalho(l[2])).toBe("Site");
  });
});

describe("avisos", () => {
  it("celular: vencimento da parcela, sem prazo de entrega para ela; na saúde, sem nome nem tratamento", () => {
    const l = caso();
    const dados = { freelas: l, clientes: [{ id: "c1", nome: "Ana" }], perfil: { regime: "outro" } };
    const comum = planejarLembretes(dados, PROFISSOES.freela, undefined, AGORA);
    expect(comum.find((x) => x.titulo === "Ana: a parcela 3 de 3 vence hoje").texto).toMatch(/· Site\./);
    expect(comum.filter((x) => /^Entrega/.test(x.titulo))).toHaveLength(2); // só as do trabalho
    const saude = planejarLembretes(dados, PROFISSOES.saude, undefined, AGORA).filter((x) => x.chave.startsWith("cobranca"));
    expect(saude.map((x) => x.titulo)).toContain("A parcela 3 de 3 vence hoje");
    expect(saude.map((x) => x.titulo + x.texto).join()).not.toMatch(/Ana|Site/);
  });
  it("e-mail: conta a parcela vencida e não o trabalho", () => {
    const l = caso({ status: "Finalizado" }).map((f, i) => (i ? f : { ...f, pago: true })); // no banco, o trabalho terminado fica resolvido
    expect(linhasDoResumo(montarResumo(l, "freela", new Date("2026-02-20T12:00:00Z")))).toEqual(["1 parcela esperando pagamento."]);
  });
});

describe("sessões do tratamento parcelado", () => {
  const sessao = (o) => ({ id: "s", client_id: "c1", projeto: "Consulta", valor: 0, status: "Em processo", prazo: "2026-03-01", pago: false, ...o });
  const marcada = (o) => marcarNoPacote([...caso(), sessao(o)], true).at(-1);
  it("sem valor e até a última parcela, já estão combinadas", () => {
    expect(marcada({})).toMatchObject({ noPacote: true, porParcela: { id: "t1", projeto: "Site" } });
    expect(marcada({ valor: 80 }).noPacote).toBeUndefined();
    expect(marcada({ prazo: "2026-03-16" }).noPacote).toBeUndefined(); // depois da última
    expect(marcada({ prazo: "2026-02-24" }).noPacote).toBeUndefined(); // antes do trabalho
    expect(marcada({ client_id: "c2" }).noPacote).toBeUndefined();
    expect(marcarNoPacote([...caso(), sessao()], false).at(-1).noPacote).toBeUndefined(); // freela e serviços
  });
  it("com pacote e parcelado juntos, um não mexe no outro", async () => {
    const l = marcarNoPacote([...caso(), ...(await linhasDoPacote({ client_id: "c1", valor: 400, primeiro: "2026-02-10" }, HOJE))], true);
    expect(l[0].noPacote).toBeUndefined();
    const antes = antesDoPacote(l, "c1", "2026-02-10", HOJE);
    expect([antes.comValor, antes.dadas, antes.mensalidade]).toEqual([[], [], null]);
  });
});
