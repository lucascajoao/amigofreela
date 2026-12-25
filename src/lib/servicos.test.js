import { describe, expect, it } from "vitest";
import { diasRestantes, isAtrasado, proximosPassos, semOrcamentos, situacao } from "./prazos.js";
import { etapasEmUso, faltaPerguntarSaude, personalizar, retornoGratis, termos } from "./profissoes.js";
import { completar, linhasDaRepeticao, montarRepeticao, semFuturas } from "./serie.js";
import { previsaoEntrada } from "./insights.js";
import { gerarCSV, lerCSV, linhasParaFreelas } from "./csv.js";
import { planejarLembretes, PREFS_PADRAO } from "./lembretes.js";
import { mudancaDe } from "../components/Quando.jsx";
import { proximaEtapa } from "../components/ui.jsx";
import { juntarSaude, respostasSaude } from "../components/PerguntasSaude.jsx";

const T = termos("servicos");
const hoje = new Date(2026, 11, 25, 9);
const f = (extra) => ({ id: "x", projeto: "Pia", client_id: "", valor: 120, status: "Marcado", prazo: "", prazo_ajuste: "", hora: "", pago: false, pago_em: "", nf: "", obs: "", inicio: "", status_desde: "2026-12-21", ...extra });

describe("etapas de quem presta serviços", () => {
  it("vai do orçamento ao concluído, e cada etapa tem para onde ir", () => {
    expect(T.etapas.map((s) => T.status[s])).toEqual(["Orçamento", "Marcado", "Fazendo", "Concluído"]);
    for (const s of [...T.etapasNomes, "Validação"]) {
      expect(T.explica[s]).toBeTruthy();
      expect(proximosPassos(f({ status: s }), T).length).toBeGreaterThan(0);
      for (const [para, , pergunta] of T.passos[s]) { expect(T.status[para]).toBeTruthy(); if (pergunta) expect(T.perguntas[pergunta]).toBeTruthy(); }
    }
    expect(JSON.stringify([T.passos, T.explica.Marcado])).not.toMatch(/validar|versão final|aprovou com/);
  });
  it("arrastar conclui o que está marcado, mas não pula a pergunta da data", () => {
    expect(proximaEtapa(f(), T)).toBe("Finalizado");
    expect(proximaEtapa(f({ status: "Orçamento" }), T)).toBeNull();
    expect(proximaEtapa(f({ status: "Ajustes" }), T)).toBe("Finalizado");
  });
  it("orçamento não atrasa nem conta como dinheiro", () => {
    const o = f({ status: "Orçamento", prazo: "2026-12-20" });
    expect(diasRestantes(o, hoje)).toBeNull();
    expect(isAtrasado(o, hoje)).toBe(false);
    expect(situacao(o, hoje, T).texto).toBe("esperando resposta há 4 dias");
    expect(situacao({ ...o, prazo: "2026-12-26", hora: "17:00" }, hoje, T).texto).toBe("visita amanhã · 17:00");
    expect(semOrcamentos([o, f()])).toHaveLength(1);
    expect(semFuturas([o, f()])).toHaveLength(1);
    expect(previsaoEntrada([o, f({ prazo: "2026-12-28" })], hoje).total).toBe(120);
  });
  it("frases de cada etapa", () => {
    expect(situacao(f({ prazo: "2026-12-26" }), hoje, T).texto).toBe("serviço amanhã");
    expect(situacao(f({ status: "Em processo", prazo: "2026-12-25" }), hoje, T).texto).toBe("termina hoje");
    expect(situacao(f({ status: "Ajustes", prazo: "2026-12-01", prazo_ajuste: "2026-12-26" }), hoje, T).texto).toBe("Retorno: amanhã");
    expect(situacao(f({ prazo: "2026-12-24" }), hoje, T).texto).toBe("1 dia sem marcar como concluído");
    expect(situacao(f({ status: "Finalizado" }), hoje, T).texto).toBe("Concluído · falta receber");
  });
  it("serviço antigo em “Com o cliente” continua com o mesmo nome e aparece nos filtros", () => {
    expect(T.status["Validação"]).toBe("Com o cliente");
    expect(etapasEmUso(T, [f({ status: "Validação" })])).toEqual(["Orçamento", "Marcado", "Em processo", "Validação", "Finalizado"]);
    expect(etapasEmUso(T, [f()])).toEqual(T.etapas);
    expect(etapasEmUso(termos("freela"), [])).toBe(termos("freela").etapas);
  });
  it("o que cada resposta de data muda", () => {
    expect(mudancaDe("marcar", "2026-12-28", "14:00")).toEqual({ prazo: "2026-12-28", hora: "14:00" });
    expect(mudancaDe("retorno", "2026-12-28", "")).toEqual({ prazo_ajuste: "2026-12-28", hora: "" });
    expect(mudancaDe("comecar", "2026-12-30")).toMatchObject({ prazo: "2026-12-30", hora: "" });
  });
  it("horário fixo nasce marcado; nas outras profissões, como antes", async () => {
    const r = montarRepeticao("2026-12-28", "08:00", { cada: "semana", dias: {}, fim: "sem" }, "2026-12-25");
    const l = await linhasDaRepeticao(f(), r, () => "s", "Marcado");
    expect(new Set(l.map((x) => x.status))).toEqual(new Set(["Marcado"]));
    expect((await completar(l, "2027-03-20", "Marcado"))[0].status).toBe("Marcado");
    expect((await linhasDaRepeticao(f(), r, () => "s"))[0].status).toBe("Em processo");
  });
  it("planilha: a etapa vai e volta, e só vale para serviços", () => {
    const csv = lerCSV(gerarCSV([f({ status: "Orçamento" })], {}));
    expect(linhasParaFreelas(csv, "Marcado")[0].status).toBe("Orçamento");
    expect(linhasParaFreelas(csv)[0].status).toBe("Em processo");
  });
  it("lembretes: retorno avisa no dia dele, orçamento não avisa", () => {
    const l = planejarLembretes({ freelas: [f({ id: "o", status: "Orçamento", prazo: "2026-12-27", hora: "10:00" }), f({ id: "r", status: "Ajustes", prazo: "2026-12-01", prazo_ajuste: "2026-12-28", hora: "15:00" })], clientes: [] }, T, { ...PREFS_PADRAO, resumo: false }, hoje);
    expect(l.map((x) => x.chave)).toEqual(["vespera:2026-12-28", "antes:r:2026-12-28:15:00"]);
  });
});

describe("perguntas da saúde", () => {
  const base = termos("saude");
  it("psicólogo que diz cliente", () => {
    const S = personalizar(base, { espec: "psicologia", quem: "cliente", retorno: false, perguntou: true });
    expect([S.item, S.itens, S.g, S.cliente, S.clientes, S.temRetorno]).toEqual(["sessão", "sessões", "a", "cliente", "clientes", false]);
    expect(S.status.Finalizado).toBe("Realizada");
    expect(S.passos["Em processo"][0][1]).toBe("Sessão realizada");
    expect(S.id).toBe("saude"); // continua sem nome de paciente nos lembretes
  });
  it("médico com retorno, e quem não respondeu fica como estava", () => {
    const S = personalizar(base, { espec: "medicina" });
    expect([S.item, S.cliente, S.temRetorno]).toEqual(["consulta", "paciente", true]);
    expect(personalizar(base, { perguntou: true }).item).toBe("atendimento");
    expect(personalizar(base, { perguntou: true }).personalizado).toBe(false);
    expect(personalizar(termos("freela"), { espec: "medicina" }).item).toBe("projeto");
  });
  it("pergunta só uma vez, e só para a saúde", () => {
    expect(faltaPerguntarSaude({ profissao: "saude", termos: {} })).toBe(true);
    expect(faltaPerguntarSaude({ profissao: "psicologia" })).toBe(true);
    expect(faltaPerguntarSaude({ profissao: "saude", termos: { saude: { perguntou: true } } })).toBe(false);
    expect(faltaPerguntarSaude({ profissao: "aulas" })).toBe(false);
  });
  it("guarda só o respondido e a resposta nova vale mais que o nome antigo", () => {
    expect(respostasSaude({})).toEqual({ perguntou: true });
    expect(respostasSaude({ espec: "nutricao" })).toEqual({ perguntou: true, espec: "nutricao", retorno: true });
    expect(juntarSaude({ nomes: { cliente: "pessoa", "status.Finalizado": "Feita" }, dispensou: true }, { quem: "cliente" }))
      .toEqual({ dispensou: true, nomes: { "status.Finalizado": "Feita" }, perguntou: true, quem: "cliente" });
  });
  it("retorno sem valor não é cobrança", () => {
    const S = personalizar(base, { espec: "medicina" });
    expect(retornoGratis(S, { projeto: "Retorno", valor: 0 })).toBe(true);
    expect(retornoGratis(S, { projeto: "Retorno", valor: 90 })).toBe(false);
    expect(retornoGratis(S, { projeto: "Consulta", valor: 0 })).toBe(false);
    expect(retornoGratis(base, { projeto: "Retorno", valor: 0 })).toBe(false);
  });
});
