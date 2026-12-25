import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "./App.jsx";
import { criarFakeSupabase } from "./test/fakeSupabase.js";
import { decifrar } from "./lib/cofre.js";
import * as offline from "./lib/offline.js";
import { hojeISO } from "./lib/prazos.js";
import { diaDaSemana, idDaOcorrencia, maisDias } from "./lib/serie.js";
import { diasVisiveis, tituloDaAgenda } from "./components/Agenda.jsx";

const conexao = (on, sb) => {
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => on });
  if (sb) sb.db.semRede = !on;
};
beforeEach(() => { localStorage.clear(); window.scrollTo = () => {}; });
afterEach(async () => { cleanup(); conexao(true); await offline.apagarTudoLocal(); });

const HOJE = hojeISO();
const AMANHA = maisDias(HOJE, 1);
const S1 = "11111111-1111-4111-8111-111111111111";

async function abrir(rota, { profissao = "aulas", linhas = () => [] } = {}) {
  window.history.replaceState(null, "", rota);
  const sb = criarFakeSupabase();
  await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
  const u = sb.auth.session.user.id;
  Object.assign(sb.db.tables.profiles[0], { nome: "Bia", profissao });
  sb.db.tables.clients.push({ id: "c1", user_id: u, nome: "Ana", cor: "#F5A03A" });
  sb.db.tables.freelances.push(...(await linhas()).map((f) => ({ user_id: u, client_id: "c1", projeto: "Inglês", valor: 100, hora: "14:00", obs: "", nf: "", pago: false, status: "Em processo", prazo_ajuste: "", created_at: "2026-01-01", ...f })));
  render(<App sb={sb} />);
  return { sb, linhas: () => sb.db.tables.freelances };
}
// Horário fixo já marcado: `n` semanas a partir de `de`, com data final (não completa sozinho).
const serie = (de, n, extra = {}) => Promise.all(Array.from({ length: n }, async (_, i) => {
  const dia = maisDias(de, 7 * i);
  return { id: `f${i}`, prazo: dia, serie_id: S1, serie_dia: dia, serie_regra: { cada: "semana", ate: maisDias(de, 7 * (n - 1)), hora: "14:00", v: 1 }, ...extra };
}));

async function preencher() {
  fireEvent.change(await screen.findByPlaceholderText("Ex.: Aula de inglês"), { target: { value: "Inglês" } });
  fireEvent.change(screen.getByLabelText("Valor em reais"), { target: { value: "120" } });
  fireEvent.change(screen.getByLabelText("Data da aula"), { target: { value: AMANHA } });
  fireEvent.change(screen.getByLabelText("Horário"), { target: { value: "14:00" } });
}

describe("marcar com repetição", () => {
  it("marca uma vez e as outras entram, cifradas, e a agenda abre no dia", async () => {
    const { linhas } = await abrir("#/novo");
    await preencher();
    fireEvent.click(screen.getByRole("button", { name: "Toda semana" }));
    expect(screen.getByText(/^(Toda|Todo) .* às 14:00, sem data para acabar\.$/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar aulas" }));
    await screen.findByText("Pronto: marcada e se repetindo");
    const l = linhas();
    expect(l.length).toBeGreaterThanOrEqual(26);
    expect(l.every((f) => f.projeto.startsWith("c1:") && f.valor === 0 && f.serie_id === l[0].serie_id)).toBe(true);
    expect(await decifrar(l[9].valor_c)).toBe("120");
    const agenda = await screen.findByRole("region", { name: "Agenda" });
    expect(within(agenda).getByText("Amanhã")).toBeTruthy();
    expect(within(agenda).getByText("Ana")).toBeTruthy();
  });

  it("número de aulas em dois dias, com horário próprio", async () => {
    const { linhas } = await abrir("#/novo");
    await preencher();
    fireEvent.click(screen.getByRole("button", { name: "Toda semana" }));
    const outro = (diaDaSemana(AMANHA) + 2) % 7;
    const nome = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"][outro];
    fireEvent.click(screen.getByRole("button", { name: nome }));
    fireEvent.change(screen.getByLabelText(`Horário de ${nome}`), { target: { value: "16:30" } });
    fireEvent.click(screen.getByRole("button", { name: "Número de aulas" }));
    fireEvent.click(screen.getByRole("button", { name: "Menos" }));
    fireEvent.click(screen.getByRole("button", { name: "Adicionar aulas" }));
    await screen.findByText("9 aulas na agenda");
    expect(linhas()).toHaveLength(9);
    expect(linhas().filter((f) => f.hora === "16:30").length).toBeGreaterThanOrEqual(4);
  });

  it("sem data, explica o que falta e não salva; freelancer não vê a repetição", async () => {
    const { linhas } = await abrir("#/novo");
    fireEvent.change(await screen.findByPlaceholderText("Ex.: Aula de inglês"), { target: { value: "Inglês" } });
    fireEvent.click(screen.getByRole("button", { name: "Todo mês" }));
    fireEvent.click(screen.getByRole("button", { name: "Adicionar aulas" }));
    expect(screen.getAllByText("Escolha a data da primeira aula.").length).toBeGreaterThan(1);
    expect(linhas()).toHaveLength(0);
    cleanup();
    await abrir("#/novo", { profissao: "freela" });
    await screen.findByPlaceholderText("Ex.: Identidade visual de uma padaria");
    expect(screen.queryByRole("button", { name: "Toda semana" })).toBeNull();
  });

  it("aula que já existe vira a primeira do horário fixo", async () => {
    const { linhas } = await abrir("#/projeto/x/editar", { linhas: () => [{ id: "x", prazo: AMANHA }] });
    fireEvent.click(await screen.findByRole("button", { name: "Toda semana" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await screen.findByText("Pronto: marcada e se repetindo");
    expect(linhas().find((f) => f.id === "x").serie_id).toBeTruthy();
    expect(linhas().filter((f) => f.prazo === AMANHA)).toHaveLength(1);
    expect(linhas().length).toBeGreaterThanOrEqual(26);
  });

  it("sem internet: fica na fila, aparece na agenda e vai depois", async () => {
    const { sb, linhas } = await abrir("#/novo");
    await preencher();
    conexao(false, sb);
    fireEvent.click(screen.getByRole("button", { name: "Toda semana" }));
    fireEvent.click(screen.getByRole("button", { name: "Adicionar aulas" }));
    expect(within(await screen.findByRole("region", { name: "Agenda" })).getByText("Ana")).toBeTruthy();
    expect(linhas()).toHaveLength(0);
    conexao(true, sb);
    window.dispatchEvent(new Event("online"));
    await waitFor(() => expect(linhas().length).toBeGreaterThanOrEqual(26));
  });
});

describe("mudar, desmarcar e encerrar", () => {
  it("valor novo só daqui para a frente: dada e paga ficam como estavam", async () => {
    const { linhas } = await abrir("#/projeto/f2/editar", { linhas: async () => {
      const l = await serie(maisDias(AMANHA, -14), 6);
      l[0].status = "Finalizado"; l[4].pago = true; l[4].pago_em = HOJE;
      return l;
    } });
    fireEvent.change(await screen.findByLabelText("Valor em reais"), { target: { value: "150" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Esta e as próximas/ }));
    await screen.findByText("3 aulas mudadas");
    const valores = await Promise.all(["f0", "f1", "f2", "f3", "f4", "f5"].map(async (id) => decifrar(linhas().find((f) => f.id === id).valor_c)));
    expect(valores).toEqual(["100", "100", "150", "150", "100", "150"]);
    expect(linhas().find((f) => f.id === "f4")).toMatchObject({ pago: true, pago_em: HOJE });
  });

  it("remarcar só esta não mexe nas outras; cancelar a pergunta não salva", async () => {
    const { linhas } = await abrir("#/projeto/f1/editar", { linhas: () => serie(AMANHA, 3) });
    const novo = maisDias(AMANHA, 9);
    fireEvent.change(await screen.findByLabelText("Data da aula"), { target: { value: novo } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "Mudar o quê?" })).getByRole("button", { name: "Cancelar" }));
    expect(linhas().find((f) => f.id === "f1").prazo).toBe(maisDias(AMANHA, 7));
    await waitFor(() => expect(screen.getByRole("button", { name: "Salvar alterações" }).disabled).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Só esta/ }));
    await screen.findByText("Alterações salvas");
    expect(linhas().map((f) => f.prazo)).toEqual([AMANHA, novo, maisDias(AMANHA, 14)]);
    expect(linhas()[1].serie_dia).toBe(maisDias(AMANHA, 7));
  });

  it("excluir só esta; excluir esta e as próximas, com Desfazer", async () => {
    const { linhas } = await abrir("#/projeto/f1", { linhas: () => serie(AMANHA, 4) });
    fireEvent.click(await screen.findByRole("button", { name: /Excluir/ }));
    fireEvent.click(await screen.findByRole("button", { name: /^Só esta/ }));
    await screen.findByText("Aula excluída");
    window.dispatchEvent(new Event("pagehide"));
    await waitFor(() => expect(linhas().map((f) => f.id)).toEqual(["f0", "f2", "f3"]));

    window.history.replaceState(null, "", "#/projeto/f2");
    window.dispatchEvent(new Event("af-rota"));
    fireEvent.click(await screen.findByRole("button", { name: /Excluir/ }));
    fireEvent.click(await screen.findByRole("button", { name: /^Esta e as próximas/ }));
    await screen.findByText("2 aulas saíram da agenda");
    fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    await screen.findByText("Pronto, voltou");
    expect(linhas()).toHaveLength(3);
  });

  it("parar de repetir: esta fica e a agenda não completa mais", async () => {
    const { linhas } = await abrir("#/projeto/f0", { linhas: () => serie(AMANHA, 4) });
    fireEvent.click(await screen.findByRole("button", { name: "Parar de repetir" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "Parar de repetir?" })).getByRole("button", { name: "Parar de repetir" }));
    await screen.findByRole("heading", { name: "Não repete mais" });
    window.dispatchEvent(new Event("pagehide"));
    await waitFor(() => expect(linhas().map((f) => f.id)).toEqual(["f0"]));
    await waitFor(() => expect(linhas()[0].serie_regra.ate).toBe(AMANHA));
  });

  it("excluir o aluno tira as próximas e guarda o que já passou", async () => {
    const { sb, linhas } = await abrir("#/cliente/c1", { linhas: async () => { const l = await serie(maisDias(AMANHA, -7), 4); l[0].status = "Finalizado"; return l; } });
    fireEvent.click(await screen.findByRole("button", { name: /Editar/ }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Excluir" }));
    await screen.findByText(/saiu, com os horários fixos/);
    window.dispatchEvent(new Event("pagehide"));
    await waitFor(() => expect(sb.db.tables.clients).toHaveLength(0));
    expect(linhas().map((f) => f.id)).toEqual(["f0"]);
  });

  it("ao abrir, completa a agenda uma vez, mesmo se outro aparelho já criou uma parte", async () => {
    const regra = { cada: "semana", ate: "", hora: "14:00", v: 1 };
    const repetida = await idDaOcorrencia(S1, 1, maisDias(AMANHA, 7));
    const { linhas } = await abrir("#/hoje", { linhas: () => [{ id: "f0", prazo: AMANHA, serie_id: S1, serie_dia: AMANHA, serie_regra: regra }] });
    await waitFor(() => expect(linhas().length).toBeGreaterThanOrEqual(26));
    const n = linhas().length;
    expect(linhas().some((f) => f.id === repetida)).toBe(true);
    await new Promise((r) => setTimeout(r, 50));
    expect(linhas()).toHaveLength(n);
    expect(new Set(linhas().map((f) => f.prazo)).size).toBe(n);
  });
});

describe("agenda na tela inicial", () => {
  it("o mês sempre tem semanas inteiras, de segunda a domingo", () => {
    const d = diasVisiveis("2027-02-10", "mes"); // fevereiro de 2027 começa numa segunda e tem 28 dias
    expect([d[0], d.at(-1), d.length]).toEqual(["2027-02-01", "2027-02-28", 28]);
    expect(diasVisiveis("2027-05-10", "mes")).toHaveLength(42);
    expect(diasVisiveis("2027-01-03", "semana")[0]).toBe("2026-12-28");
    const t = (d, v) => tituloDaAgenda(diasVisiveis(d, v), v, d.slice(0, 7), "2026-12-25");
    expect([t("2026-12-25", "semana"), t("2027-01-01", "semana"), t("2026-12-25", "mes"), t("2027-01-10", "mes")]).toEqual(["21 a 27 dez", "28 dez a 3 jan", "Dezembro", "Janeiro 2027"]);
  });

  it("mostra o dia, marca como dada e recebe ali mesmo", async () => {
    const { linhas } = await abrir("#/hoje", { linhas: () => [{ id: "h1", prazo: HOJE }] });
    const agenda = await screen.findByRole("region", { name: "Agenda" });
    expect(within(agenda).getByRole("button", { name: /^hoje, .*: 1 aula$/ })).toBeTruthy();
    fireEvent.click(within(agenda).getByRole("button", { name: "Dada: Ana" }));
    fireEvent.click(await within(agenda).findByRole("button", { name: "Recebi: Ana" }));
    await within(agenda).findByText("Pago");
    await waitFor(() => expect(linhas()[0]).toMatchObject({ status: "Finalizado", pago: true }));
  });

  it("dia vazio aponta a próxima; + Marcar já leva a data", async () => {
    const dia = maisDias(HOJE, 3);
    await abrir("#/hoje", { linhas: () => [{ id: "h1", prazo: dia }] });
    fireEvent.click(await screen.findByRole("button", { name: /^A próxima é/ }));
    await screen.findByRole("button", { name: "Mês" });
    const agenda = screen.getByRole("region", { name: "Agenda" });
    expect(within(agenda).getByText("Ana")).toBeTruthy();
    fireEvent.click(document.querySelector(".navegacao .mais")); // o + já leva o dia aberto na agenda
    expect((await screen.findByLabelText("Data da aula")).value).toBe(dia);
  });

  it("saúde usa os termos dela; passadas sem marcar vão todas de uma vez", async () => {
    const { linhas } = await abrir("#/hoje", { profissao: "saude", linhas: () => [{ id: "a", prazo: maisDias(HOJE, -2) }, { id: "b", prazo: maisDias(HOJE, -1) }] });
    fireEvent.click(await screen.findByRole("button", { name: "Marcar 2 como realizados" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Marcar" }));
    await screen.findByText("2 atendimentos: realizados");
    expect(linhas().every((f) => f.status === "Finalizado")).toBe(true);
  });

  it("freelancer vê a faixa da semana, sem repetir a lista de entregas", async () => {
    await abrir("#/hoje", { profissao: "freela", linhas: () => [{ id: "a", projeto: "Logo", prazo: HOJE, hora: "" }] });
    const agenda = await screen.findByRole("region", { name: "Agenda" });
    expect(within(agenda).queryByText("Logo", { selector: "b" })).toBeNull();
    expect(within(agenda).getByRole("button", { name: /^hoje, .*: 1 prazo$/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Para entregar" })).toBeTruthy();
  });

  it("conta com mais de mil trabalhos carrega todos", async () => {
    await abrir("#/projetos?f=todos", { profissao: "freela", linhas: () => Array.from({ length: 1005 }, (_, i) => ({ id: `m${i}`, projeto: `P${i}`, prazo: "", pago: true, status: "Finalizado" })) });
    expect(await screen.findByText("1005 projetos no total", {}, { timeout: 15000 })).toBeTruthy();
  }, 30000);
});

describe("tela inicial leve", () => {
  it.each([["aulas", "1 aula para confirmar"], ["saude", "1 atendimento para confirmar"], ["freela", "1 projeto atrasado"], ["servicos", "1 serviço para confirmar"]])("%s: no topo só o que pede ação, sem repetir contagens", async (profissao, texto) => {
    await abrir("#/hoje", { profissao, linhas: () => [{ id: "v", prazo: maisDias(HOJE, -1) }, { id: "h", prazo: HOJE }] });
    fireEvent.click(await screen.findByRole("button", { name: texto }));
    await waitFor(() => expect(window.location.hash).toBe("#/projetos?f=atrasados"));
    cleanup();
  });

  it("sem nada para fazer some com os quadros vazios", async () => {
    await abrir("#/hoje", { linhas: () => [{ id: "a", prazo: maisDias(HOJE, -1), status: "Finalizado", pago: true }] });
    await screen.findByText("Nada apertando. Bom momento para respirar.");
    for (const t of ["Para confirmar", "Para cobrar", "Marcar aula", "Mês"]) expect(screen.queryByText(t)).toBeNull();
  });

  it("o selo das semanas continua ali e abre a explicação", async () => {
    await abrir("#/hoje", { linhas: () => [{ id: "a", prazo: HOJE }] });
    fireEvent.click(await screen.findByRole("button", { name: /seguidas? usando o app/ }));
    expect(await screen.findByRole("dialog", { name: "Semanas seguidas" })).toBeTruthy();
  });

  it("Ver agenda abre a agenda completa, e um dia da semana abre nele", async () => {
    await abrir("#/hoje", { linhas: () => [{ id: "a", prazo: HOJE }] });
    fireEvent.click(await screen.findByRole("button", { name: "Ver agenda" }));
    expect((await screen.findByRole("button", { name: "Mês" })).getAttribute("aria-pressed")).toBe("true");
    expect(window.location.hash).toBe(`#/agenda?dia=${HOJE}`);
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    await screen.findByRole("button", { name: "Ver agenda" });
    const outro = diasVisiveis(HOJE, "semana").find((d) => d !== HOJE);
    const botoes = within(screen.getByRole("region", { name: "Agenda" })).getAllByRole("button").filter((b) => /: nada marcado$/.test(b.getAttribute("aria-label") || ""));
    fireEvent.click(botoes[0]);
    await waitFor(() => expect(window.location.hash).toBe(`#/agenda?dia=${outro}`));
  });
});
