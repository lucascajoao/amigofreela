// Demonstração local com dados fictícios (não vai para produção).
// Abra com: npm run dev  →  http://localhost:5173/dev/demo.html
import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource/bebas-neue";
import "@fontsource-variable/archivo";
import "../src/styles.css";
import "../src/acabamento.css";
import App from "../src/App.jsx";
import { criarFakeSupabase } from "../src/test/fakeSupabase.js";
import { linhasDoPacote } from "../src/lib/pacote.js";
import { linhasDasParcelas, planejar } from "../src/lib/parcelas.js";
import { linhasDaRepeticao, montarRepeticao } from "../src/lib/serie.js";

// ?agora=2027-01-06T10:20 finge que o dia é outro. ?noite muda o tema.
const agoraFalso = new URLSearchParams(location.search).get("agora");
if (agoraFalso) {
  const D = Date, dif = new D(agoraFalso).getTime() - D.now();
  globalThis.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + dif); } static now() { return D.now() + dif; } };
}
localStorage.setItem("amigofreela-novidades-2026-12", "1");
for (const k of ["amigofreela-instalar-adiado", "amigofreela-instalar-janela"]) localStorage.setItem(k, String(Date.now()));
const sb = criarFakeSupabase({ cofreAutomatico: !new URLSearchParams(location.search).has("cofre") }); // ?cofre mostra a criação do cofre
const params = new URLSearchParams(location.search);
const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"); };

if (!params.has("vazio")) {
  await sb.auth.signUp({ email: "demo@amigofreela.com", password: "demo123" });
  const u = sb.auth.session.user.id;
  const psi = ["saude", "psicologia"].includes(params.get("prof"));
  const aulas = params.get("prof") === "aulas";
  const servicos = params.get("prof") === "servicos";
  Object.assign(sb.db.tables.profiles[0], { nome: psi ? "Marina Alves" : aulas ? "Bia Prado" : servicos ? "Dani Rocha" : "Rafa Souza", profissao: psi ? "saude" : aulas ? "aulas" : servicos ? "servicos" : "freela" });
  // ?espec=psicologia&quem=cliente&retorno=0: já respondeu às perguntas da saúde. Sem espec, elas aparecem.
  if (psi && params.has("espec")) sb.db.tables.profiles[0].termos = { saude: { espec: params.get("espec"), quem: params.get("quem") || "paciente", retorno: params.get("retorno") === "1", perguntou: true } };
  const cli = (id, nome, cor) => ({ id, user_id: u, nome, cor });
  const f = (id, client_id, projeto, valor, status, prazo, extra = {}) => ({ id, user_id: u, client_id, projeto, valor, status, prazo, inicio: dia(-20), prazo_ajuste: "", pago: false, pago_em: "", status_desde: dia(-3), nf: "", obs: "", nota_id: "", ...extra });
  // Horário fixo começando na semana passada: o que já passou fica dado (e pago, se `pago`).
  const fixo = async (client_id, projeto, valor, diaSemana, hora, pago, cada = "semana") => {
    const d = new Date(); d.setDate(d.getDate() - ((d.getDay() - diaSemana + 7) % 7) - 7);
    const de = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
    const linhas = await linhasDaRepeticao({ client_id, projeto, valor, obs: "", nf: "" }, montarRepeticao(de, hora, { cada, dias: {}, fim: "sem" }));
    sb.db.tables.freelances.push(...linhas.map((x) => ({ ...x, user_id: u, nota_id: "", ...(x.prazo < dia(0) ? { status: "Finalizado", pago, pago_em: pago ? x.prazo : "" } : {}) })));
  };
  // ?parc e ?pac: telas do pagamento parcelado e do pacote na saúde.
  const F = sb.db.tables.freelances;
  const parcelar = (t, total, vezes, primeira, pagas, entrada) => {
    let l = planejar({ total: entrada ? total - entrada : total, vezes: entrada ? vezes - 1 : vezes, primeira: entrada ? dia(primeira + 30) : dia(primeira) });
    if (entrada) l = [{ prazo: dia(primeira), valor: entrada }, ...l];
    F.push(t, ...linhasDasParcelas(t, l.map((p, i) => (i < pagas ? { ...p, pago: true, pago_em: p.prazo } : p))).map((x) => ({ ...x, user_id: u })));
  };
  if (params.has("retro")) {
    // ?retro: um ano inteiro inventado, para gravar o vídeo da retrospectiva.
    localStorage.setItem(`amigofreela-retro-visto:${u}:2026`, "1");
    localStorage.setItem(`amigofreela-semanas:${u}`, JSON.stringify(["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]));
    Object.assign(sb.db.tables.profiles[0], { nome: "Rafa Souza", regime: "mei", meta: 5000 });
    sb.db.tables.clients.push(cli("pad", "Padaria Pão Quente", "#F5A03A"), cli("ag", "Agência Norte", "#B9A2F2"), cli("es", "Escola Horizonte", "#5CCDC1"), cli("lj", "Loja Bicicleta Azul", "#FF7A66"), cli("ma", "Pousada Maresia", "#84CC87"));
    const ano = [
      [["ag", "Posts de janeiro", 950], ["pad", "Cardápio de verão", 900]],
      [["ag", "Posts de fevereiro", 950], ["es", "Folder da matrícula", 1150], ["lj", "Banner do site", 800]],
      [["ag", "Posts de março", 950], ["lj", "Fotos do catálogo", 1450], ["es", "Cartazes", 1000]],
      [["ag", "Posts de abril", 950], ["pad", "Etiquetas", 500], ["ma", "Folheto", 1200]],
      [["ag", "Vídeo institucional", 2400], ["es", "Apostila", 1100], ["pad", "Vitrine", 600]],
      [["ag", "Posts de junho", 950], ["es", "Festa junina", 850], ["ma", "Site da pousada", 2000]],
      [["ag", "Posts de julho", 950], ["lj", "Adesivos", 450], ["pad", "Cardápio de inverno", 800]],
      [["ag", "Campanha dos pais", 2100], ["lj", "Catálogo", 1800], ["es", "Boletim", 800]],
      [["ag", "Posts de setembro", 950], ["pad", "Identidade visual", 3200], ["ma", "Fotos dos quartos", 1200]],
      [["ag", "Posts de outubro", 950], ["es", "Feira de ciências", 1700], ["lj", "Dia das crianças", 1800]],
      [["ag", "Black Friday", 2800], ["lj", "Loja virtual", 2300], ["ma", "Alta temporada", 800]],
      [["ag", "Posts de dezembro", 950], ["es", "Folder da matrícula 2027", 1200], ["pad", "Cesta de Natal", 1800]],
    ];
    ano.forEach((mes, m) => mes.forEach(([c, nome, valor], k) => {
      const d = (n) => `2026-${String(m + 1).padStart(2, "0")}-${String(n).padStart(2, "0")}`;
      F.push(f(`r${m}-${k}`, c, nome, valor, "Finalizado", d(4 + k * 6), { inicio: d(1), pago: true, pago_em: d(9 + k * 6) }));
    }));
    F.push(f("ab1", "ma", "Cartão de Ano Novo", 650, "Finalizado", "2026-12-22"), f("ab2", "lj", "Fotos da vitrine", 480, "Finalizado", "2026-12-28"), f("ab3", "ag", "Posts de janeiro", 950, "Em processo", "2027-01-06"));
  } else if (params.has("pac")) {
    sb.db.tables.clients.push(cli("a", "M. S.", "#F5A03A"), cli("b", "J. R.", "#B9A2F2"));
    if (params.get("pac") !== "novo") F.push(...(await linhasDoPacote({ client_id: "a", valor: 800, primeiro: dia(-64) })).map((x, i) => ({ ...x, user_id: u, nota_id: "", ...(i < 2 ? { pago: true, pago_em: x.prazo } : {}) })));
    await fixo("a", params.get("item") || "Sessão", 0, 2, "09:00", true); await fixo("b", params.get("item") || "Sessão", 220, 4, "18:00", true);
  } else if (params.has("parc")) {
    if (psi) {
      sb.db.tables.clients.push(cli("a", "M. S.", "#F5A03A"), cli("b", "J. R.", "#B9A2F2"));
      parcelar(f("t1", "a", "Implante", 0, "Finalizado", dia(-40), { hora: "09:00" }), 3600, 6, -40, 1, 1100);
      F.push(f("s1", "a", "Moldagem", 0, "Em processo", dia(1), { hora: "10:00" }), f("s2", "b", "Limpeza", 180, "Finalizado", dia(-3), { hora: "15:00" }));
    } else {
      sb.db.tables.clients.push(cli("pad", "Padaria Pão Quente", "#F5A03A"), cli("ag", "Agência Norte", "#B9A2F2"));
      if (params.get("parc") !== "novo") parcelar(f("t1", "pad", "Identidade visual", 0, "Em processo", dia(9)), 3000, 3, -33, 1);
      else F.push(f("t1", "pad", "Identidade visual", 3000, "Em processo", dia(9)));
      F.push(f("2", "ag", "Posts de janeiro", 950, "Em processo", dia(6)), f("7", "ag", "Banner do site", 820, "Finalizado", dia(-8)));
    }
  } else if (servicos) {
    sb.db.tables.clients.push(cli("jo", "Condomínio Jardim", "#F5A03A"), cli("te", "Teresa", "#B9A2F2"), cli("ot", "Otávio", "#5CCDC1"), cli("me", "Mercado da Praça", "#FF7A66"));
    sb.db.tables.freelances.push(
      f("s1", "te", "Conserto da pia", 120, "Marcado", dia(0), { hora: "14:00" }),
      f("s2", "ot", "Instalar chuveiro", 180, "Orçamento", "", { status_desde: dia(-4) }),
      f("s3", "me", "Pintura da fachada", 2400, "Em processo", dia(3), { inicio: dia(-1) }),
      f("s4", "jo", "Trocar lâmpadas do hall", 260, "Finalizado", dia(-2), { hora: "09:00", nf: "A emitir" }),
      f("s5", "te", "Vazamento no banheiro", 150, "Ajustes", dia(-6), { prazo_ajuste: dia(1), hora: "10:30", pago: true, pago_em: dia(-6) }),
      f("s6", "jo", "Revisão elétrica", 640, "Marcado", dia(2), { hora: "08:00" }),
      f("s7", "ot", "Montar armário", 220, "Finalizado", dia(-12), { pago: true, pago_em: dia(-10) }),
      f("s8", "me", "Reforma do balcão", 1900, "Orçamento", dia(1), { hora: "17:00", status_desde: dia(-1) }),
      ...(params.has("antigo") ? [f("s9", "jo", "Serviço antigo", 300, "Validação", dia(-3))] : []),
    );
  } else if (aulas && params.has("pacote")) {
    // ?prof=aulas&pacote: Ana e Duda pagam por mês; Caio, por aula. ?pacote=novo: Ana ainda não tem pacote.
    sb.db.tables.clients.push(cli("a", "Ana", "#F5A03A"), cli("b", "Caio", "#B9A2F2"), cli("c", "Duda", "#5CCDC1"));
    const mensal = async (client_id, valor, primeiro, pagos) => sb.db.tables.freelances.push(...(await linhasDoPacote({ client_id, valor, primeiro })).map((x, i) => ({ ...x, user_id: u, nota_id: "", ...(i < pagos ? { pago: true, pago_em: x.prazo } : {}) })));
    const inicio = (n, d) => { const x = new Date(); return [new Date(x.getFullYear(), x.getMonth() - n, 1)].map((m) => `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}-${d}`)[0]; };
    if (params.get("pacote") !== "novo") await mensal("a", 400, inicio(2, "05"), 3);
    await mensal("c", 360, inicio(1, "10"), 1);
    const comecou = params.get("pacote") !== "novo";
    await fixo("a", "Inglês", 0, 1, "14:00", comecou); await fixo("a", "Inglês", 0, 3, "14:00", comecou);
    await fixo("c", "Inglês", 0, 2, "09:30", true); await fixo("b", "Redação", 80, 1, "16:00", false);
  } else if (aulas) {
    sb.db.tables.clients.push(cli("a", "Ana", "#F5A03A"), cli("b", "Caio", "#B9A2F2"), cli("c", "Duda", "#5CCDC1"), cli("d", "Leo", "#FF7A66"), cli("e", "Nina", "#84CC87"));
    if (!params.has("sem")) {
      await fixo("a", "Inglês", 90, 1, "14:00", true); await fixo("a", "Inglês", 90, 3, "14:00", true);
      await fixo("b", "Redação", 80, 1, "16:00", true); await fixo("c", "Inglês", 90, 2, "09:30", true);
      await fixo("c", "Inglês", 90, 4, "09:30", true); await fixo("d", "Violão", 100, 5, "10:00", false);
      await fixo("e", "Inglês", 90, 5, "15:30", true); await fixo("d", "Violão", 100, 3, "17:00", true, "quinzena");
      sb.db.tables.freelances.push(f("r1", "b", "Reposição", 80, "Em processo", dia(-2), { hora: "18:00" }));
    } else sb.db.tables.freelances.push(f("r1", "b", "Redação", 80, "Finalizado", dia(-9), { hora: "16:00", pago: true, pago_em: dia(-9) }));
  } else if (psi && params.has("fixos")) {
    sb.db.tables.clients.push(cli("a", "M. S.", "#F5A03A"), cli("b", "J. R.", "#B9A2F2"), cli("c", "L. C.", "#5CCDC1"), cli("d", "A. P.", "#FF7A66"));
    await fixo("a", "Sessão", 220, 2, "09:00", true); await fixo("b", "Sessão", 220, 2, "10:00", true);
    await fixo("c", "Sessão", 200, 5, "11:00", false); await fixo("d", "Sessão", 220, 4, "18:00", true, "quinzena");
    await fixo("b", "Supervisão", 180, 5, "14:00", true);
  } else if (psi) {
    const nomeSaude = params.get("espec") === "medicina" ? "Consulta" : "Sessão semanal";
    sb.db.tables.clients.push(cli("a", "M. S.", "#F5A03A"), cli("b", "J. R.", "#B9A2F2"), cli("c", "L. C.", "#5CCDC1"));
    sb.db.tables.freelances.push(
      f("1", "a", nomeSaude, 220, "Em processo", dia(1), { hora: "09:00" }),
      f("2", "b", nomeSaude, 220, "Em processo", dia(2), { hora: "14:30" }),
      f("3", "c", "Avaliação inicial", 300, "Em processo", dia(-1), { hora: "10:00" }),
      f("3b", "b", "Retorno", 180, "Em processo", dia(1), { hora: "16:00" }),
      f("4", "a", nomeSaude, 220, "Finalizado", dia(-6)),
      f("5", "b", nomeSaude, 220, "Finalizado", dia(-5), { pago: true, pago_em: dia(-5) }),
      f("6", "a", nomeSaude, 220, "Finalizado", dia(-13), { pago: true, pago_em: dia(-13) }),
    );
  } else {
    sb.db.tables.clients.push(cli("pad", "Padaria Pão Quente", "#F5A03A"), cli("ag", "Agência Norte", "#B9A2F2"), cli("es", "Escola Horizonte", "#5CCDC1"), cli("lj", "Loja Bicicleta Azul", "#FF7A66"));
    sb.db.tables.notas.push({ id: "n1", user_id: u, tipo: "NFS-e", numero: "118", emitida_em: dia(-20), client_id: "ag", obs: "" });
    sb.db.tables.freelances.push(
      f("1", "pad", "Identidade visual", 1800, "Em processo", dia(1)),
      f("2", "ag", "Posts de dezembro", 950, "Em processo", dia(6)),
      f("3", "lj", "Fotos do catálogo", 600, "Em processo", dia(-2)),
      f("4", "es", "Folder da matrícula", 500, "Ajustes", dia(-30), { prazo_ajuste: dia(3) }),
      f("5", "ag", "Vídeo institucional", 2400, "Validação", dia(-5), { status_desde: dia(-6) }),
      f("6", "pad", "Cardápio", 720, "Em processo", dia(12)),
      f("7", "lj", "Banner do site", 820, "Finalizado", dia(-8), { nf: "A emitir" }),
      f("8", "ag", "Posts de novembro", 950, "Finalizado", dia(-35), { pago: true, pago_em: dia(-20), nf: "Emitida", nota_id: "n1" }),
      f("9", "ag", "Roteiro do vídeo", 400, "Finalizado", dia(-40), { pago: true, pago_em: dia(-21), nf: "Emitida", nota_id: "n1" }),
      f("10", "es", "Cartazes", 500, "Finalizado", dia(-70), { pago: true, pago_em: dia(-6) }),
      f("11", "lj", "Etiquetas", 240, "Finalizado", dia(-100), { pago: true, pago_em: dia(-90) }),
    );
  }
  // ?hora mostra o modo "Quanto vale a sua hora?" com exemplos; ?trat=amiga muda o convite.
  if (params.has("trat")) sb.db.tables.profiles[0].tratamento = params.get("trat");
  if (params.has("hora")) {
    sb.db.tables.profiles[0].hora_c = JSON.stringify({ ativo: true, ganho: 3200, custos: 400, horasSemana: 18 });
    const horas = psi ? { 4: "1.5", 5: "1.5" } : { 8: "14", 9: "12.5", 10: "9" };
    for (const x of sb.db.tables.freelances) if (horas[x.id]) x.horas_c = horas[x.id];
  }
  // Beta: ?dias=8 mostra a pesquisa; ?admin mostra o painel com exemplos.
  Object.assign(sb.db.tables.profiles[0], { plano: "beta", created_at: new Date(Date.now() - Number(params.get("dias") || 2) * 86400000).toISOString() });
  if (params.has("admin")) {
    sb.db.tables.admins.push({ user_id: u });
    const agora = (h) => new Date(Date.now() - h * 3600000).toISOString();
    sb.db.tables.beta_pedidos.push(
      { id: "p1", nome: "Júlia Martins", email: "julia@exemplo.com", whatsapp: "11912345678", profissao: "saude", profissao_detalhe: "Psicologia", como_organiza: "Planilha, Caderno ou papel", maior_dor: "Controlar quem já pagou a sessão e emitir os recibos no fim do mês.", origem: "Instagram", status: "pendente", created_at: agora(3) },
      { id: "p2", nome: "Caio Nunes", email: "caio@exemplo.com", whatsapp: "21998765432", profissao: "freela", profissao_detalhe: "", como_organiza: "De cabeça", maior_dor: "Perco prazo quando o cliente demora a responder.", origem: "Indicação", status: "pendente", created_at: agora(20) },
      { id: "p3", nome: "Bia Prado", email: "bia@exemplo.com", whatsapp: "", profissao: "outra", profissao_detalhe: "Fotógrafa de eventos", como_organiza: "Outro app", maior_dor: "", origem: "", status: "aprovado", created_at: agora(50) },
    );
    sb.db.tables.feedbacks.push(
      { id: "fb1", user_id: "x1", email: "bia@exemplo.com", tipo: "ideia", texto: "Seria ótimo ver quanto faturei no ano, mês a mês.", tela: "/dinheiro", versao: "8.0.0", aparelho: "390x844 · iPhone Safari", status: "novo", created_at: agora(2) },
      { id: "fb2", user_id: "x2", email: "leo@exemplo.com", tipo: "problema", texto: "Quando mudo a data do projeto no celular, o teclado cobre o botão Salvar.", tela: "/projeto/9/editar", versao: "8.0.0", aparelho: "412x915 · Android Chrome", status: "novo", created_at: agora(6) },
      { id: "fb3", user_id: "x3", email: "ana@exemplo.com", tipo: "elogio", texto: "O prazo pausar com o cliente é exatamente o que eu precisava.", tela: "/hoje", versao: "8.0.0", aparelho: "1440x900 · Mac Chrome", status: "lido", created_at: agora(30) },
    );
    sb.db.tables.pesquisas.push(
      { id: "q1", user_id: "x1", email: "bia@exemplo.com", rodada: "d7", desapontado: "muito", beneficio: "Não esqueço mais de cobrar.", melhorar: "Lembrete no WhatsApp.", recomenda: 9, pagaria: "", created_at: agora(10) },
      { id: "q2", user_id: "x2", email: "leo@exemplo.com", rodada: "d21", desapontado: "pouco", beneficio: "Ver o que falta receber.", melhorar: "Relatório anual.", recomenda: 7, pagaria: "talvez", created_at: agora(40) },
    );
    sb.db.tables.erros.push(
      { id: "e1", user_id: "x2", mensagem: "Cannot read properties of undefined (reading 'nome')", detalhe: "at Cliente (Clientes.jsx:88)", tela: "#/cliente/abc", versao: "8.0.0", aparelho: "412x915 · Android Chrome", created_at: agora(5) },
      { id: "e2", user_id: "x1", mensagem: "Cannot read properties of undefined (reading 'nome')", detalhe: "at Cliente (Clientes.jsx:88)", tela: "#/cliente/abc", versao: "8.0.0", aparelho: "390x844 · iPhone Safari", created_at: agora(1) },
    );
  }
  sb.auth._emit("SIGNED_IN");
}

ReactDOM.createRoot(document.getElementById("root")).render(<App sb={sb} />);
