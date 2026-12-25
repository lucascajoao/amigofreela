import { describe, expect, it } from "vitest";
import {
  aindaVem, avancar, completar, daSerie, encerrar, horariosFixos, horariosIrmaos, idDaOcorrencia, linhasDaRepeticao, montarRepeticao,
  mudarProximas, paraConfirmar, proximas, repeteAinda, reporUltima, semFuturas, soProxima, textoRepete,
} from "./serie.js";
import { previsaoEntrada } from "./insights.js";
import { planejarLembretes, PREFS_PADRAO } from "./lembretes.js";
import { termos } from "./profissoes.js";
import { soma } from "./prazos.js";

const HOJE = "2027-01-04"; // segunda
const aula = { client_id: "ana", projeto: "Inglês", valor: 100, obs: "nível B1", nf: "", hora: "14:00", status: "Em processo" };
const rep = (x) => ({ cada: "semana", dias: {}, fim: "sem", ate: "", vezes: 10, ...x });
let n = 0;
const criar = (prazo, r, modelo = aula) => linhasDaRepeticao(modelo, montarRepeticao(prazo, modelo.hora, rep(r), HOJE), () => `s${++n}`);

describe("datas da repetição", () => {
  it("toda semana, sem data para acabar: uns seis meses marcados", async () => {
    const l = await criar("2027-01-05", {});
    expect(l.slice(0, 3).map((f) => f.prazo)).toEqual(["2027-01-05", "2027-01-12", "2027-01-19"]);
    expect(l).toHaveLength(27);
    expect(new Set(l.map((f) => f.id)).size).toBe(27);
    expect(l[5]).toMatchObject({ client_id: "ana", projeto: "Inglês", valor: 100, obs: "nível B1", hora: "14:00", pago: false, status: "Em processo" });
  });
  it("dois dias por semana, cada um com seu horário; dia que já passou começa na semana seguinte", async () => {
    const l = await criar("2027-01-07", { dias: { 2: "16:30" }, fim: "data", ate: "2027-01-22" }); // quinta + terça
    expect(l.map((f) => [f.prazo, f.hora])).toEqual([["2027-01-07", "14:00"], ["2027-01-12", "16:30"], ["2027-01-14", "14:00"], ["2027-01-19", "16:30"], ["2027-01-21", "14:00"]]);
    expect(new Set(l.map((f) => f.serie_id)).size).toBe(2);
  });
  it("a cada 15 dias, os dias ficam na mesma semana", async () => {
    const l = await criar("2027-01-05", { cada: "quinzena", dias: { 4: "" }, fim: "data", ate: "2027-02-05" });
    expect(l.map((f) => f.prazo)).toEqual(["2027-01-05", "2027-01-07", "2027-01-19", "2027-01-21", "2027-02-02", "2027-02-04"]);
    const tercaComeca = await criar("2027-01-07", { cada: "quinzena", dias: { 2: "" }, fim: "data", ate: "2027-02-05" });
    expect(tercaComeca.map((f) => f.prazo)).toEqual(["2027-01-07", "2027-01-19", "2027-01-21", "2027-02-02", "2027-02-04"]);
  });
  it("todo mês no dia 31 cai no último dia dos meses curtos e volta ao 31", async () => {
    const l = await criar("2027-01-31", { cada: "mes", fim: "data", ate: "2027-05-31" });
    expect(l.map((f) => f.prazo)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31"]);
    expect(avancar("2027-02-28", { cada: "mes", dia: 31 })).toBe("2027-03-31");
  });
  it("número de aulas conta todos os dias juntos", async () => {
    const l = await criar("2027-01-05", { dias: { 4: "" }, fim: "vezes", vezes: 5 });
    expect(l.map((f) => f.prazo)).toEqual(["2027-01-05", "2027-01-07", "2027-01-12", "2027-01-14", "2027-01-19"]);
    expect(await completar(l, "2027-06-01")).toEqual([]);
  });
});

describe("completar a agenda", () => {
  it("só completa quando a frente encurta, sem repetir nem trazer de volta a desmarcada", async () => {
    let l = await criar("2027-01-05", {});
    expect(await completar(l, "2027-01-20")).toEqual([]);
    l = l.filter((f) => f.prazo !== "2027-02-09"); // desmarcada
    const novas = await completar(l, "2027-02-10");
    expect(novas[0].prazo).toBe("2027-07-13"); // segue da última (06/07)
    expect(novas.some((f) => f.prazo === "2027-02-09")).toBe(false);
    expect(novas.at(-1).prazo <= "2027-08-11").toBe(true);
    expect(await completar([...l, ...novas], "2027-02-10")).toEqual([]);
  });
  it("dois aparelhos geram o mesmo id; outra versão do horário, não", async () => {
    const l = await criar("2027-01-05", {});
    const [a, b] = [await completar(l, "2027-02-10"), await completar(l, "2027-02-10")];
    expect(a.map((f) => f.id)).toEqual(b.map((f) => f.id));
    expect(a[0].id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(await idDaOcorrencia("s", 1, "2027-01-05")).not.toBe(await idDaOcorrencia("s", 2, "2027-01-05"));
  });
  it("respeita a data final e a pausa longa sem abrir o app", async () => {
    const l = await criar("2027-01-05", { fim: "data", ate: "2027-12-20" });
    const novas = await completar(l, "2027-10-01");
    expect(novas.at(-1).prazo).toBe("2027-12-14");
  });
  it("tirar só a última marca a seguinte antes, para ela não voltar", async () => {
    const l = await criar("2027-01-05", {});
    const r = await reporUltima(l, l.at(-1));
    expect(r.map((f) => f.prazo)).toEqual(["2027-07-13"]);
    expect(await reporUltima(l, l[3])).toEqual([]);
    const resto = [...l.slice(0, -1), ...r];
    expect((await completar(resto, "2027-03-10")).some((f) => f.prazo === "2027-07-06")).toBe(false);
  });
});

describe("mudar e encerrar as próximas", () => {
  it("valor novo: dadas, pagas e com nota não mudam", async () => {
    const l = await criar("2027-01-05", { fim: "vezes", vezes: 6 });
    l[0].status = "Finalizado"; l[3].pago = true; l[4].nota_id = "n1";
    const { esta, outras } = mudarProximas(l, l[1], { ...l[1], valor: 120 }, { hoje: "2027-01-06" });
    expect(esta.valor).toBe(120);
    expect(outras.map((f) => [f.prazo, f.valor])).toEqual([["2027-01-19", 120], ["2027-02-09", 120]]);
  });
  it("terça vira quarta às 15h; a que tinha sido remarcada fica onde está", async () => {
    const l = await criar("2027-01-05", { fim: "vezes", vezes: 4 });
    l[2].prazo = "2027-01-22"; l[2].hora = "09:00";
    const { esta, outras } = mudarProximas(l, l[0], { ...l[0], prazo: "2027-01-06", hora: "15:00" }, { hoje: HOJE });
    expect(esta).toMatchObject({ prazo: "2027-01-06", serie_dia: "2027-01-06" });
    expect(outras.map((f) => [f.prazo, f.hora])).toEqual([["2027-01-13", "15:00"], ["2027-01-22", "09:00"], ["2027-01-27", "15:00"]]);
    expect(outras[0].serie_regra).toMatchObject({ v: 2, hora: "15:00", ate: "2027-01-27" });
  });
  it("depois de mudar o dia, completar segue no dia novo", async () => {
    const l = await criar("2027-01-05", {});
    const { esta, outras } = mudarProximas(l, l[0], { ...l[0], prazo: "2027-01-06" }, { hoje: HOJE });
    const novas = await completar([esta, ...outras], "2027-02-20");
    expect(novas[0].prazo).toBe("2027-07-14");
  });
  it("nos outros dias muda o valor, mas não o dia nem a hora", async () => {
    const l = await criar("2027-01-05", { dias: { 4: "16:00" }, fim: "vezes", vezes: 4 });
    expect(horariosIrmaos(l, l[0], HOJE)).toHaveLength(1);
    const { outras } = mudarProximas(l, l[0], { ...l[0], valor: 130, hora: "13:00" }, { irmaos: true, hoje: HOJE });
    expect(outras.map((f) => [f.prazo, f.hora, f.valor])).toEqual([["2027-01-07", "16:00", 130], ["2027-01-12", "13:00", 130], ["2027-01-14", "16:00", 130]]);
  });
  it("encerrar guarda até quando valeu e a agenda não completa mais", async () => {
    const l = await criar("2027-01-05", {});
    const saem = [l[3], ...proximas(l, l[3], { hoje: HOJE })];
    const [fim] = encerrar(l, saem);
    expect(fim).toMatchObject({ serie_id: l[0].serie_id, serie_regra: { ate: "2027-01-19" } });
    const ficam = l.slice(0, 3).map((f) => ({ ...f, serie_regra: fim.serie_regra }));
    expect(await completar(ficam, "2027-05-01")).toEqual([]);
    expect(repeteAinda(ficam, ficam[2], "2027-01-19")).toBe(false);
    expect(repeteAinda(l, l[0], HOJE)).toBe(true);
    expect(daSerie(l, l[0])).toHaveLength(27);
  });
});

describe("muitas aulas futuras não inflam o app", () => {
  it("a receber, lista e previsão", async () => {
    const l = await criar("2027-01-05", {});
    l[0].status = "Finalizado";
    const hoje = "2027-01-06";
    expect(aindaVem(l[1], hoje)).toBe(true);
    expect(soma(semFuturas(l, hoje).filter((f) => !f.pago))).toBe(100); // só a dada
    expect(soProxima(l, hoje).map((f) => f.prazo)).toEqual(["2027-01-05", "2027-01-12"]);
    expect(previsaoEntrada(l, new Date(2027, 0, 6)).total).toBe(500); // a dada + 4 em 30 dias
  });
  it("trabalho comum com data futura continua contando como antes", () => {
    expect(semFuturas([{ id: "x", status: "Em processo", prazo: "2099-01-01", valor: 10 }])).toHaveLength(1);
  });
  it("lembretes: até 60, no máximo três por dia, só dos próximos 30 dias", async () => {
    const l = (await Promise.all(["ana", "bia", "caio", "duda", "edu"].map((c, i) => criar("2027-01-05", { dias: { 3: "", 4: "", 5: "" } }, { ...aula, client_id: c, hora: `${10 + i}:00` })))).flat();
    const avisos = planejarLembretes({ freelas: l, clientes: [] }, termos("aulas"), PREFS_PADRAO, new Date(2027, 0, 4, 9));
    expect(avisos.length).toBeLessThanOrEqual(60);
    const porDia = {};
    for (const a of avisos) porDia[a.quando.toDateString()] = (porDia[a.quando.toDateString()] || 0) + 1;
    expect(Math.max(...Object.values(porDia))).toBeLessThanOrEqual(3);
  });
  it("para confirmar: as passadas sem marcar, da mais antiga para a mais nova", async () => {
    const l = await criar("2027-01-05", {});
    expect(paraConfirmar(l, new Date(2027, 0, 13)).map((f) => f.prazo)).toEqual(["2027-01-05", "2027-01-12"]);
  });
  it("textos", async () => {
    const l = await criar("2027-01-05", { dias: { 6: "09:00" } });
    expect(horariosFixos(l, HOJE)).toEqual(["toda terça às 14:00", "todo sábado às 09:00"]);
    expect(textoRepete((await criar("2027-01-05", { cada: "mes" }))[0])).toBe("todo dia 5");
    expect(textoRepete((await criar("2027-01-05", { cada: "quinzena" }))[0])).toBe("terça, a cada 15 dias");
  });
});

describe("etiquetaRepete", () => {
  const f = (serie_dia, ate) => ({ serie_id: "x", serie_dia, serie_regra: { cada: "semana", ate, hora: "", v: 1 } });
  it("mostra o dia enquanto repete e some quando acabou ou é a última", async () => {
    const { etiquetaRepete } = await import("./serie.js");
    expect(etiquetaRepete(f("2026-12-25", ""), "2026-12-25")).toBe("toda sexta");
    expect(etiquetaRepete(f("2026-12-25", "2027-01-08"), "2026-12-25")).toBe("toda sexta");
    expect(etiquetaRepete(f("2027-01-08", "2027-01-08"), "2026-12-25")).toBe("");
    expect(etiquetaRepete(f("2026-12-18", "2026-12-25"), "2026-12-25")).toBe("");
    expect(etiquetaRepete({}, "2026-12-25")).toBe("");
  });
});
