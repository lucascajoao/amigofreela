import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { marcarNovidades } from "./lib/novidades.js";
import App from "./App.jsx";
import { criarFakeSupabase } from "./test/fakeSupabase.js";
import * as api from "./lib/api.js";
import { _zerarRelatoErros, configurarRelatoErros, relatar } from "./lib/erros.js";
import { rodadaPendente } from "./telas/Feedback.jsx";
import { agruparErros, mensagemConvite, resumoPesquisas } from "./telas/Painel.jsx";

const DIA = 86400000;
beforeEach(() => { window.history.replaceState(null, "", "/"); window.scrollTo = () => {}; localStorage.clear(); _zerarRelatoErros(); });
afterEach(cleanup);

async function entrar({ diasDeUso = 1, admin = false, plano = "beta" } = {}) {
  const sb = criarFakeSupabase();
  await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
  const u = sb.auth.session.user.id;
  Object.assign(sb.db.tables.profiles[0], { nome: "Lucas João", plano, created_at: new Date(Date.now() - diasDeUso * DIA).toISOString() });
  if (admin) sb.db.tables.admins.push({ user_id: u });
  marcarNovidades(); // a janela de novidades tem o próprio teste
  render(<App sb={sb} />);
  await screen.findByText(/Bom dia|Boa tarde|Boa noite/);
  return sb;
}

describe("v8: feedback", () => {
  it("envia feedback com o tipo e a tela, e a faixa do beta abre a folha", async () => {
    const sb = await entrar();
    fireEvent.click(screen.getByRole("button", { name: /Você está no beta/ }));
    await screen.findByRole("dialog", { name: "Dar feedback" });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Escolha um dos tipos acima.");
    fireEvent.click(screen.getByRole("button", { name: "Tenho uma ideia" }));
    fireEvent.change(screen.getByLabelText("Sua mensagem"), { target: { value: "Filtro por ano, por favor" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await screen.findByText(/Obrigado por ajudar/);
    const [f] = sb.db.tables.feedbacks;
    expect(f).toMatchObject({ tipo: "ideia", texto: "Filtro por ano, por favor", tela: "/" });
    expect(f.aparelho).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("v8: pesquisa", () => {
  it("quem usa há pouco tempo não vê pesquisa", async () => {
    await entrar({ diasDeUso: 2 });
    expect(screen.queryByText(/Pesquisa rápida/)).toBeNull();
  });

  it("no 8º dia aparece, responde e some", async () => {
    const sb = await entrar({ diasDeUso: 8 });
    fireEvent.click(await screen.findByRole("button", { name: "Responder" }));
    await screen.findByRole("dialog", { name: "Pesquisa rápida" });
    expect(screen.queryByText(/se custasse/)).toBeNull(); // pergunta de preço só no 21º dia
    fireEvent.click(screen.getByRole("button", { name: "Muito desapontado" }));
    fireEvent.click(screen.getByRole("button", { name: "9" }));
    fireEvent.click(screen.getByRole("button", { name: "Enviar respostas" }));
    await screen.findByText(/Suas respostas ajudam/);
    expect(sb.db.tables.pesquisas[0]).toMatchObject({ rodada: "d7", desapontado: "muito", recomenda: 9 });
    await waitFor(() => expect(screen.queryByText(/Pesquisa rápida/)).toBeNull());
  });

  it("'Agora não' esconde por uns dias", async () => {
    await entrar({ diasDeUso: 8 });
    fireEvent.click(await screen.findByRole("button", { name: "Agora não" }));
    await waitFor(() => expect(screen.queryByText(/Pesquisa rápida/)).toBeNull());
  });

  it("rodada certa por dias de uso", () => {
    const agora = Date.now();
    const p = (d) => ({ created_at: new Date(agora - d * DIA).toISOString() });
    expect(rodadaPendente(p(3), [], agora)).toBe(null);
    expect(rodadaPendente(p(7.5), [], agora)).toBe("d7");
    expect(rodadaPendente(p(10), ["d7"], agora)).toBe(null);
    expect(rodadaPendente(p(22), ["d7"], agora)).toBe("d21");
    expect(rodadaPendente(p(40), [], agora)).toBe("d21");
    expect(rodadaPendente(p(40), ["d21"], agora)).toBe(null);
  });
});

describe("v8: painel do beta", () => {
  it("quem não é admin não vê o painel", async () => {
    await entrar();
    expect(screen.queryByRole("link", { name: /Painel beta/ })).toBeNull();
  });

  it("admin aprova da lista de espera e ganha o link do WhatsApp", async () => {
    const sb = criarFakeSupabase();
    await api.pedirAcessoBeta(sb, { nome: "Maria Souza", email: "Maria@Ex.com", whatsapp: "11912345678", profissao: "saude", como_organiza: "Planilha", maior_dor: "Esqueço de cobrar", aceite: true });
    await api.pedirAcessoBeta(sb, { nome: "Maria Souza", email: "maria@ex.com", profissao: "saude", aceite: true }); // repetido: sem erro
    expect(sb.db.tables.beta_pedidos).toHaveLength(1);
    await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
    Object.assign(sb.db.tables.profiles[0], { nome: "Lucas João", plano: "beta", created_at: new Date().toISOString() });
    sb.db.tables.admins.push({ user_id: sb.auth.session.user.id });
    render(<App sb={sb} />);
    fireEvent.click(await screen.findByRole("link", { name: /Painel beta/ }));
    await screen.findByText("Maria Souza");
    expect(screen.getByText(/Esqueço de cobrar/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Aprovar" }));
    await screen.findByText(/aprovado\(a\)/);
    expect(sb.db.tables.beta_pedidos[0].status).toBe("aprovado");
    fireEvent.click(screen.getByRole("button", { name: /Aprovados/ }));
    const wpp = await screen.findByRole("link", { name: "Avisar no WhatsApp" });
    expect(wpp.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/5511912345678\?text=Oi%2C%20Maria/);
  });

  it("resumo das pesquisas: % de muito desapontados, NPS e preço", () => {
    const r = resumoPesquisas([
      { desapontado: "muito", recomenda: 10, pagaria: "sim" },
      { desapontado: "muito", recomenda: 9, pagaria: "talvez" },
      { desapontado: "pouco", recomenda: 5, pagaria: "" },
      { desapontado: "nada", recomenda: null, pagaria: "nao" },
    ]);
    expect(r).toMatchObject({ n: 4, muito: 2, pctMuito: 50, nps: 33, pagaria: { total: 3, sim: 1, talvez: 1, nao: 1 } });
  });

  it("erros repetidos ficam agrupados", () => {
    const g = agruparErros([
      { id: 1, mensagem: "x", user_id: "a", versao: "8.0.0", created_at: "2026-01-01" },
      { id: 2, mensagem: "x", user_id: "b", versao: "8.0.0", created_at: "2026-01-03" },
      { id: 3, mensagem: "y", user_id: "a", versao: "8.0.0", created_at: "2026-01-02" },
    ]);
    expect(g[0]).toMatchObject({ mensagem: "x", total: 2, ids: [1, 2] });
    expect(g[0].pessoas.size).toBe(2);
    expect(g[0].ultimo.id).toBe(2);
  });

  it("mensagem de convite usa o primeiro nome e o email", () => {
    const m = mensagemConvite({ nome: "Maria Souza", email: "maria@ex.com" }, "Lucas", "https://amigofreela.com.br/app");
    expect(m).toMatch(/^Oi, Maria! Aqui é Lucas/);
    expect(m).toContain("maria@ex.com");
    expect(m).toContain("https://amigofreela.com.br/app");
  });
});

describe("v9: leva no painel", () => {
  it("admin vê as vagas da leva e abre uma leva nova", async () => {
    const sb = criarFakeSupabase();
    await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
    Object.assign(sb.db.tables.profiles[0], { nome: "Lucas João", plano: "beta", created_at: new Date().toISOString() });
    sb.db.tables.admins.push({ user_id: sb.auth.session.user.id });
    sb.db.tables.levas.push({ nome: "dezembro", vagas: 30, aberta_em: "2026-01-01T00:00:00Z" });
    sb.db.tables.beta_pedidos.push({ id: "p1", nome: "Ana", email: "ana@x.com", profissao: "freela", status: "aprovado", decidido_em: "2026-01-02T00:00:00Z", created_at: "2026-01-02T00:00:00Z" });
    render(<App sb={sb} />);
    fireEvent.click(await screen.findByRole("link", { name: /Painel beta/ }));
    expect(await screen.findByText(/1 de 30 vagas preenchidas/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Mudar vagas ou abrir nova leva" }));
    fireEvent.change(screen.getByLabelText("Nome da leva"), { target: { value: "janeiro" } });
    fireEvent.change(screen.getByLabelText("Vagas"), { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: "Abrir nova leva" }));
    expect(await screen.findByText(/0 de 20 vagas preenchidas/)).toBeTruthy();
    expect(sb.db.tables.levas).toHaveLength(2);
  });

  it("quem não é admin não muda a leva", async () => {
    const sb = criarFakeSupabase();
    await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
    await expect(api.salvarLeva(sb, "x", 5, true)).rejects.toBeTruthy();
  });
});

describe("v8: beta fechado e erros", () => {
  it("cadastro sem convite mostra a explicação, não o erro técnico", () => {
    expect(api.traduzErro({ message: "Database error saving new user" })).toBe(api.MSG_BETA);
    expect(api.traduzErro({ message: "AMIGOFREELA_BETA: email sem convite" })).toBe(api.MSG_BETA);
  });

  it("aviso automático de erros: manda uma vez e ignora internet caindo", async () => {
    const sb = criarFakeSupabase();
    await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
    configurarRelatoErros(sb);
    relatar(new TypeError("x is undefined"));
    relatar(new TypeError("x is undefined"));
    relatar(new Error("Failed to fetch"));
    await waitFor(() => expect(sb.db.tables.erros).toHaveLength(1));
    expect(sb.db.tables.erros[0]).toMatchObject({ mensagem: "x is undefined" });
  });

  it("erro numa ação do app é avisado sozinho", async () => {
    const sb = criarFakeSupabase();
    await sb.auth.signUp({ email: "a@b.com", password: "segredo1" });
    const u = sb.auth.session.user.id;
    Object.assign(sb.db.tables.profiles[0], { nome: "Lucas João", plano: "beta", created_at: new Date().toISOString() });
    sb.db.tables.freelances.push({ id: "f1", user_id: u, client_id: "", projeto: "Logo", valor: 100, status: "Finalizado", pago: false, nf: "", obs: "", prazo_ajuste: "" });
    const original = sb.from;
    sb.from = (t) => {
      const q = original(t);
      if (t === "freelances") {
        const upd = q.update.bind(q);
        q.update = (p) => { upd(p); q._run = () => ({ data: null, error: { message: "new row violates row-level security policy", code: "42501" } }); return q; };
      }
      return q;
    };
    render(<App sb={sb} />);
    fireEvent.click(await screen.findByRole("button", { name: /Marcar Logo como pago/ }));
    await waitFor(() => expect(sb.db.tables.erros.some((e) => /row-level security/.test(e.mensagem))).toBe(true));
  });
});

describe("v10: números do site", () => {
  it("soma os passos e as origens", () => {
    const f = api.funilDoSite([
      { dia: "2026-12-09", evento: "visita", origem: "linkedin", total: 30 },
      { dia: "2026-12-10", evento: "visita", origem: "", total: 10 },
      { dia: "2026-12-10", evento: "clicou_participar", origem: "linkedin", total: 8 },
      { dia: "2026-12-10", evento: "enviou", origem: "", total: 2 },
    ]);
    expect(f.total).toEqual({ visita: 40, clicou_participar: 8, comecou_form: 0, enviou: 2 });
    expect(f.origens).toEqual([["linkedin", 30], ["direto", 10]]);
  });
});

describe("v10: saúde, semana e fechamento do ano", () => {
  it("quem era de psicologia continua com o vocabulário de saúde", async () => {
    const { termos } = await import("./lib/profissoes.js");
    expect(termos("psicologia").id).toBe("saude");
    expect(termos("saude").cliente).toBe("paciente");
    expect(termos("saude").agenda).toBe(true);
    expect(termos("freela").agenda).toBe(false);
  });

  it("semana começa na segunda e ordena por horário", async () => {
    const { diasDaSemana, doDia } = await import("./telas/Semana.jsx");
    const dias = diasDaSemana(new Date(2026, 11, 10)); // quinta, 10/12/2026
    expect(dias[0]).toBe("2026-12-07");
    expect(dias[6]).toBe("2026-12-13");
    expect(diasDaSemana(new Date(2026, 11, 13))[0]).toBe("2026-12-07"); // domingo
    const itens = doDia([
      { id: "a", projeto: "Retorno", prazo: "2026-12-10", hora: "16:00" },
      { id: "b", projeto: "Consulta", prazo: "2026-12-10", hora: "09:30" },
      { id: "c", projeto: "Sem hora", prazo: "2026-12-10", hora: "" },
      { id: "d", projeto: "Outro dia", prazo: "2026-12-11", hora: "08:00" },
    ], "2026-12-10");
    expect(itens.map((f) => f.id)).toEqual(["b", "a", "c"]);
  });

  it("fechamento do ano soma o recebido por mês", async () => {
    const { fechamentoDoAno } = await import("./telas/Dinheiro.jsx");
    const r = fechamentoDoAno([
      { pago: true, pago_em: "2025-03-10", valor: 1000 },
      { pago: true, pago_em: "2025-03-20", valor: 500 },
      { pago: true, pago_em: "2024-12-01", valor: 900 },
      { pago: false, prazo: "2025-04-01", valor: 700 },
    ], "2025");
    expect(r.meses[2]).toBe(1500);
    expect(r.total).toBe(1500);
    expect(r.anos).toContain("2024");
  });
});

describe("preços", () => {
  it("o Perfil mostra os três planos e a devolução em 7 dias a quem está no teste", async () => {
    const { default: Perfil } = await import("./telas/Perfil.jsx");
    render(<Perfil perfil={{ nome: "Ana", plano: "trial", termos: {}, trial_ends_at: new Date(Date.now() + 5 * DIA).toISOString() }} email="a@b.com" ir={() => {}} />);
    const texto = screen.getByText(/Depois do teste/).textContent;
    for (const p of ["R$ 22,90 por mês", "R$ 59,90 por trimestre (ou 3x de R$ 20,86, total de R$ 62,58)", "R$ 199,90 por ano (ou 12x de R$ 17,40, total de R$ 208,80)", "7 dias depois de pagar"]) expect(texto).toContain(p);
  });

  it("a pesquisa do 21º dia pergunta pelo preço novo", async () => {
    await entrar({ diasDeUso: 22 });
    fireEvent.click(await screen.findByRole("button", { name: "Responder" }));
    expect(await screen.findByText(/se custasse R\$ 22,90 por mês/)).toBeTruthy();
  });
});

describe("aviso do desconto do beta", () => {
  const seq = (seguidas) => ({ seguidas, folga: false, ultimas: [] });
  it("mostra quanto falta para as 6 semanas só no beta", async () => {
    const { FolhaSemanas } = await import("./components/ui.jsx");
    const { render, screen, cleanup } = await import("@testing-library/react");
    render(<FolhaSemanas seq={seq(2)} beta onFechar={() => {}} />);
    expect(screen.getByText(/70% de desconto/)).toBeTruthy();
    expect(screen.getByText(/Faltam 4 semanas/)).toBeTruthy();
    cleanup();
    render(<FolhaSemanas seq={seq(7)} beta onFechar={() => {}} />);
    expect(screen.getByText(/Você já chegou às 6 semanas/)).toBeTruthy();
    cleanup();
    render(<FolhaSemanas seq={seq(2)} onFechar={() => {}} />);
    expect(screen.queryByText(/70% de desconto/)).toBeNull();
    cleanup();
  });
});

describe("contas do beta no servidor", () => {
  it("o app registra o dia de uso no servidor ao abrir", async () => {
    const sb = await entrar();
    await waitFor(() => expect(sb.db.tables.uso_dias.length).toBe(1));
  });

  it("o Painel mostra as contas do beta, com situação e descontos", async () => {
    const sb = await entrar({ admin: true });
    await waitFor(() => expect(sb.db.tables.uso_dias.length).toBe(1));
    fireEvent.click(await screen.findByRole("link", { name: /Painel beta/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Contas do beta/ }));
    expect(await screen.findByText(/no beta desde/)).toBeTruthy();
    expect(screen.getByText(/dias por semana nas últimas 4/)).toBeTruthy();
  });

  it("resumoConta separa quem usa, quem esfria e quem parou, e calcula os descontos", async () => {
    const { resumoConta } = await import("./telas/Painel.jsx");
    const agora = new Date(2027, 0, 20, 12);
    const seisSemanas = ["2026-12-14", "2026-12-21", "2026-12-28", "2027-01-04", "2027-01-11", "2027-01-18"];
    const r = resumoConta({ dias: seisSemanas, feedbacks: 1, pesquisas: 0 }, agora);
    expect(r.situacao).toBe("usando");
    expect(r.ganha70).toBe(true);
    expect(r.ganha50).toBe(true);
    expect(resumoConta({ dias: ["2027-01-10"] }, agora).situacao).toBe("esfriando");
    const parado = resumoConta({ dias: ["2026-12-21"] }, agora);
    expect(parado.situacao).toBe("parado");
    expect(parado.ganha70).toBe(false);
    expect(resumoConta({ dias: [] }, agora).situacao).toBe("parado");
  });
});

describe("e-mails do Painel", () => {
  it("cria, desliga e apaga um e-mail", async () => {
    const sb = await entrar({ admin: true });
    fireEvent.click(await screen.findByRole("link", { name: /Painel beta/ }));
    fireEvent.click(await screen.findByRole("button", { name: /^E-mails/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Novo e-mail/ }));
    fireEvent.change(screen.getByLabelText(/Nome \(só você vê\)/), { target: { value: "Teste" } });
    fireEvent.change(screen.getByLabelText(/Assunto/), { target: { value: "Oi {nome}" } });
    fireEvent.change(screen.getByLabelText(/Texto \(deixe/), { target: { value: "Faz uns dias." } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(sb.db.tables.emails_auto.length).toBe(1));
    expect(sb.db.tables.emails_auto[0]).toMatchObject({ nome: "Teste", gatilho: "parado", dias: 3, ativo: true });
    fireEvent.click(await screen.findByRole("button", { name: "Desligar" }));
    await waitFor(() => expect(sb.db.tables.emails_auto[0].ativo).toBe(false));
    const confirmar = window.confirm; window.confirm = () => true;
    fireEvent.click(await screen.findByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(sb.db.tables.emails_auto.length).toBe(0));
    window.confirm = confirmar;
  });
});

describe("novidades por profissão", () => {
  const preparar = async () => {
    const sb = await entrar({ admin: true });
    sb.db.tables.novidades.push(
      { id: "n1", publico: "freela", parada: true, assunto: "Melhor para freela", corpo: "Texto freela", botao: "Abrir" },
      { id: "n2", publico: "aulas", parada: true, assunto: "Melhor para aulas", corpo: "Texto aulas", botao: "Abrir" },
    );
    sb.db.pessoasNovidades = [
      { id: "p1", nome: "Ana Lima", email: "ana@ex.com", publico: "freela", parada: true, recebe: true, situacao: "" },
      { id: "p2", nome: "Bia Reis", email: "bia@ex.com", publico: "freela", parada: true, recebe: false, situacao: "" },
    ];
    fireEvent.click(await screen.findByRole("link", { name: /Painel beta/ }));
    fireEvent.click(await screen.findByRole("button", { name: /^E-mails/ }));
    await screen.findByText("Novidades por profissão");
    return sb;
  };

  it("só envia depois de confirmar, e só para quem aceita receber", async () => {
    const sb = await preparar();
    const antes = window.confirm;
    let pergunta = "";
    window.confirm = (t) => { pergunta = t; return false; };
    fireEvent.click(screen.getByRole("button", { name: "Enviar para 1 pessoa" }));
    expect(pergunta).toContain("ana@ex.com");
    expect(pergunta).not.toContain("bia@ex.com");
    expect(sb.db.tables.novidades_envios).toHaveLength(0);
    window.confirm = () => true;
    fireEvent.click(screen.getByRole("button", { name: "Enviar para 1 pessoa" }));
    await screen.findByRole("button", { name: "Ninguém para enviar agora" });
    expect(sb.db.tables.novidades_envios.map((e) => e.user_id)).toEqual(["p1"]);
    window.confirm = antes;
  });

  it("edita o texto e manda um teste só para quem administra", async () => {
    const sb = await preparar();
    fireEvent.click(screen.getAllByRole("button", { name: "Editar texto" })[0]);
    fireEvent.change(screen.getByLabelText("Assunto"), { target: { value: "Novo assunto" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar texto" }));
    await screen.findByText("Novo assunto");
    expect(sb.db.tables.novidades[0].assunto).toBe("Novo assunto");
    fireEvent.click(screen.getAllByRole("button", { name: "Mandar teste para mim" })[0]);
    await waitFor(() => expect(sb.db.tables.novidades_envios).toHaveLength(1));
    expect(sb.db.tables.novidades_envios[0]).toMatchObject({ teste: true, id: "n1" });
  });
});
