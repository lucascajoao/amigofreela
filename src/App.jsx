import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase as clientePadrao } from "./lib/supabase.js";
import * as api from "./lib/api.js";
import { gerarCSV, lerCSV, linhasParaFreelas } from "./lib/csv.js";
import { diasDeTeste, hojeISO, valorCheio } from "./lib/prazos.js";
import { ir, lerRota, useRota, voltar } from "./lib/rota.js";
import { useTema } from "./lib/tema.js";
import { problemaSenha } from "./lib/validacao.js";
import { TermosProvider, cap, comPref, daProfissao, faltaPerguntarSaude, novo, prefDe, termos, termosDoPerfil, trocaLiberadaEm } from "./lib/profissoes.js";
import CartaoNomes from "./components/Nomes.jsx";
import { Avatar, Carregando, Esqueleto, Folha, FolhaSemanas, GestosContext, Icone, Marca, SemanasSeguidas, Toast, querMovimento, useConfirmar } from "./components/ui.jsx";
import { FolhaCobrar } from "./components/Cobrar.jsx";
import { CartaoRetrospectiva, FolhaRetrospectiva } from "./components/Retrospectiva.jsx";
import { epocaDeRetrospectiva, retrospectiva } from "./lib/insights.js";
import { juntarSemanas, lerSemanas, registrarSemana } from "./lib/semanas.js";
import Auth from "./components/Auth.jsx";
import Onboarding from "./components/Onboarding.jsx";
import Hoje from "./telas/Hoje.jsx";
import Agenda from "./components/Agenda.jsx";
import Projetos from "./telas/Projetos.jsx";
import Projeto from "./telas/Projeto.jsx";
import FormProjeto from "./telas/FormProjeto.jsx";
import Dinheiro from "./telas/Dinheiro.jsx";
import { CORES_CLIENTE, Cliente, Clientes, FolhaCliente } from "./telas/Clientes.jsx";
import Perfil from "./telas/Perfil.jsx";
import { FolhaExportar, FormNota, Notas } from "./telas/Notas.jsx";
import { CartaoPesquisa, FolhaFeedback, FolhaPesquisa, adiarPesquisa, pesquisaAdiada, rodadaPendente } from "./telas/Feedback.jsx";
import Painel from "./telas/Painel.jsx";
import Falha from "./components/Falha.jsx";
import CartaoInstalar, { JanelaInstalar } from "./components/Instalar.jsx";
import PortaoCofre, { CartaoSeguranca } from "./components/Cofre.jsx";
import { configurarRelatoErros, relatar } from "./lib/erros.js";
import { lerPrefs, planejarLembretes, salvarPrefs } from "./lib/lembretes.js";
import { agendarLembretes, cancelarLembretes, permissaoLembretes, prepararLembretes } from "./lib/lembretesCelular.js";
import CartaoLembretes, { mostrarLembretes } from "./components/Lembretes.jsx";
import CartaoEmails from "./components/EmailAvisos.jsx";
import CartaoAgendaCelular from "./components/AgendaCelular.jsx";
import JanelaNovidades from "./components/Novidades.jsx";
import { marcarNovidades, mostrarNovidades } from "./lib/novidades.js";
import { FolhaSaude, juntarSaude } from "./components/PerguntasSaude.jsx";
import { FolhaDuplicar } from "./components/Duplicar.jsx";
import { AjusteHora, ConviteHora, FolhaHoras } from "./components/Hora.jsx";
import Hora from "./telas/Hora.jsx";
import { contaDaHora, fmtHoras, horaAtiva, horasDaUltimaVez, mostrarConviteHora } from "./lib/hora.js";
import { janelaJaMostrada } from "./lib/instalar.js";
import { FolhaEscolha } from "./components/Serie.jsx";
import { FolhaPacote, MesDoPacote } from "./components/Pacote.jsx";
import { FolhaParcelas, TelaParcela } from "./components/Parcelas.jsx";
import { ehParcela, linhasDasParcelas, marcarParcelados, parcelasDe } from "./lib/parcelas.js";
import { ehPacote, ehPagamento, linhasDoPacote, marcarNoPacote, mesDoPacote, mesesQueSaem, mudarPacote, semCobranca } from "./lib/pacote.js";
import { aindaVem, completar, ehSerie, encerrar, horariosIrmaos, linhasDaRepeticao, montarRepeticao, mudarProximas, oQueMudou, proximas, repeteAinda, reporUltima, textoRepete } from "./lib/serie.js";

// Abas: [rota, rótulo, ícone]. "Notas" aparece na lateral; no celular fica dentro de Dinheiro.
const abasDe = (T) => [
  ["hoje", "Hoje", "hoje"],
  ["projetos", cap(T.itens), "projetos"],
  ["dinheiro", "Dinheiro", "dinheiro"],
  ["notas", T.notas, "nota"],
  ["clientes", cap(T.clientes), "clientes"],
];

export default function App({ sb = clientePadrao }) {
  const [sessao, setSessao] = useState(undefined); // undefined = ainda verificando
  const [recuperando, setRecuperando] = useState(false);
  const [tema, setTema] = useTema();

  useEffect(() => {
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => setSessao(data.session ?? null));
    const { data } = sb.auth.onAuthStateChange((evento, s) => {
      if (evento === "PASSWORD_RECOVERY") setRecuperando(true);
      setSessao(s ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, [sb]);

  if (!sb) return <SemConfiguracao />;
  if (sessao === undefined) return <Carregando />;
  if (recuperando && sessao) return <NovaSenha sb={sb} onPronto={() => setRecuperando(false)} />;
  if (!sessao) return <Auth sb={sb} />;
  return <Falha><PortaoCofre key={sessao.user.id} sb={sb} userId={sessao.user.id}><Principal sb={sb} sessao={sessao} tema={tema} onTema={setTema} /></PortaoCofre></Falha>;
}

function SemConfiguracao() {
  return (
    <div className="carregando">
      <h1 style={{ fontSize: "2.6rem" }}>Falta configurar o Supabase</h1>
      <p style={{ maxWidth: "34ch" }}>Cadastre VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY nas variáveis de ambiente da Vercel e publique de novo.</p>
    </div>
  );
}

function NovaSenha({ sb, onPronto }) {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState(false);
  async function salvar(e) {
    e.preventDefault();
    if (problemaSenha(senha)) return setErro(problemaSenha(senha));
    try { await api.definirNovaSenha(sb, senha); setOk(true); setTimeout(onPronto, 1200); }
    catch (err) { setErro(api.traduzErro(err)); }
  }
  return (
    <form className="passos-tela" onSubmit={salvar} style={{ alignContent: "center" }}>
      <h1>Criar nova senha</h1>
      <label className="campo"><span>Nova senha</span>
        <input type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="8 ou mais, com letras e números" />
      </label>
      {erro && <div key={erro} role="alert" className="aviso">{erro}</div>}
      {ok && <div role="status" className="aviso ok">Senha atualizada.</div>}
      <button type="submit" className="botao cheio">Salvar senha</button>
    </form>
  );
}

function Principal({ sb, sessao, tema, onTema }) {
  const userId = sessao.user.id;
  const rota = useRota();
  const [dados, setDados] = useState(null);
  const [erroCarga, setErroCarga] = useState("");
  const [folhaCliente, setFolhaCliente] = useState(null);
  const [exportando, setExportando] = useState(false);
  const resolverNovoCliente = useRef(null);
  const arquivo = useRef(null);
  const [toast, setToast] = useState(null);
  // O "+" cresce até virar a tela de novo projeto: guarda de onde ele saiu.
  const [crescer, setCrescer] = useState(null);
  const crescerDoBotao = (el) => {
    if (!querMovimento() || !el?.getBoundingClientRect) return;
    const r = el.getBoundingClientRect();
    const px = (n) => `${Math.max(0, Math.round(n))}px`;
    setCrescer({ "--t": px(r.top), "--l": px(r.left), "--r": px(window.innerWidth - r.right), "--b": px(window.innerHeight - r.bottom) });
    setTimeout(() => setCrescer(null), 650);
  };
  const [confirmar, janelaConfirmar] = useConfirmar();
  const [feedbackAberto, setFeedbackAberto] = useState(false);
  const [pesquisaAberta, setPesquisaAberta] = useState(false);
  const [, setAdiou] = useState(0);
  const abrirFeedback = useCallback(() => setFeedbackAberto(true), []);
  const fecharFeedback = useCallback(() => setFeedbackAberto(false), []);
  const fecharPesquisa = useCallback(() => setPesquisaAberta(false), []);
  // null = ainda não decidido; true = mostrar agora; false = não mostrar (ou já fechada).
  // Na mesma visita em que aparece, a janela de instalar fica para a próxima.
  const [novidades, setNovidades] = useState(null);
  const fecharNovidades = useCallback(() => setNovidades(false), []);
  const [cobrando, setCobrando] = useState(null);
  const [escolha, setEscolha] = useState(null); // "só esta" ou "as próximas também"
  const [pacoteAberto, setPacoteAberto] = useState(null); // { cliente, mes?, resolver? }
  const [parcelasAbertas, setParcelasAbertas] = useState(null); // { nome, total, parcelas?, plano?, onSalvar, onJuntar }
  const [duplicando, setDuplicando] = useState(null);
  const fecharDuplicar = useCallback(() => setDuplicando(null), []);
  // Modo "Quanto vale a sua hora?": convite (uma vez) e a pergunta das horas ao finalizar.
  const [saudeVista, setSaudeVista] = useState(false); // fechou as perguntas da saúde nesta visita
  const [conviteRespondido, setConviteRespondido] = useState(false);
  const instalarJaVista = useRef(janelaJaMostrada());
  const [pedindoHoras, setPedindoHoras] = useState(null);
  const fecharHoras = useCallback(() => setPedindoHoras(null), []);
  const [retroAno, setRetroAno] = useState(null);
  const [retroVista, setRetroVista] = useState(0);
  const [semanas, setSemanas] = useState(null);
  const [verSemanas, setVerSemanas] = useState(false);
  const [primeiroFeito, setPrimeiroFeito] = useState(false);

  useEffect(() => { configurarRelatoErros(sb); }, [sb]);

  const avisar = useCallback((texto, erro = false, extra = {}) => {
    setToast({ texto, erro, id: Date.now(), ...extra });
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.acao ? 6000 : toast.erro ? 5000 : 2600);
    return () => clearTimeout(t);
  }, [toast]);
  // Pagamento recebido ou trabalho entregue: aviso verde e uma vibração curta.
  const comemorar = useCallback((texto) => {
    try { navigator.vibrate?.(30); } catch { /* sem vibração neste aparelho */ }
    avisar(texto, false, { festa: true });
  }, [avisar]);

  // Semanas seguidas usando o app: conta uma vez por semana, ao abrir.
  useEffect(() => {
    const seq = registrarSemana(userId);
    setSemanas(seq);
    if (seq.marco) setTimeout(() => comemorar(`${seq.marco} semanas seguidas usando o AmigoFreela`), 900);
    // O servidor guarda o dia de uso (para o Painel e o desconto do beta) e
    // devolve as semanas, que valem também se a pessoa trocar de aparelho.
    let ativo = true;
    api.registrarUso(sb, lerSemanas(userId)).then((doServidor) => {
      if (ativo && doServidor) setSemanas((s) => ({ ...juntarSemanas(userId, doServidor), marco: s?.marco || null }));
    });
    return () => { ativo = false; };
  }, [userId, comemorar, sb]);

  // Excluir com "Desfazer": o item some na hora e só é apagado de verdade depois
  // de alguns segundos. Se a pessoa sair do app antes, a exclusão vai na hora.
  const [ocultos, setOcultos] = useState(() => new Set());
  const exclusao = useRef(null);
  const concluirExclusao = useCallback(async () => {
    const e = exclusao.current;
    if (!e) return;
    exclusao.current = null;
    clearTimeout(e.timer);
    try { await e.acao(); }
    catch (err) { relatar(err, "exclusão"); avisar(api.traduzErro(err), true); }
    try { await e.recarregar(); } finally { setOcultos((o) => { const n = new Set(o); e.ids.forEach((x) => n.delete(x)); return n; }); }
  }, [avisar]);
  useEffect(() => {
    const sair = () => { if (document.visibilityState === "hidden") concluirExclusao(); };
    document.addEventListener("visibilitychange", sair);
    window.addEventListener("pagehide", concluirExclusao);
    return () => { document.removeEventListener("visibilitychange", sair); window.removeEventListener("pagehide", concluirExclusao); };
  }, [concluirExclusao]);

  // Só vale a carga mais recente: uma que começou antes da última mudança traria
  // dados velhos e desfaria na tela o que a pessoa acabou de fazer.
  const carga = useRef(0);
  const carregar = useCallback(async () => {
    const vez = ++carga.current;
    try {
      const novos = await api.carregarTudo(sb, userId, (err) => relatar(err, "alteração feita sem internet foi recusada"));
      if (vez !== carga.current) return;
      setDados(novos);
      setErroCarga("");
    } catch (err) {
      if (vez === carga.current) setErroCarga(api.traduzErro(err));
    }
  }, [sb, userId]);

  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => {
    if (novidades === null && dados?.perfil) setNovidades(mostrarNovidades(dados.perfil) ? true : "nao");
  }, [dados, novidades]);
  // Horários fixos: ao abrir, completa a agenda para continuar uns seis meses à frente.
  const completando = useRef(false);
  useEffect(() => {
    if (!dados?.perfil?.nome || dados.semConexao || dados.pendentes || completando.current) return;
    completando.current = true;
    (async () => {
      const novas = await completar(dados.freelas.filter(daProfissao(dados.perfil.profissao)), undefined, termos(dados.perfil.profissao).inicial);
      if (!novas.length) { completando.current = false; return; }
      await api.completarSerie(sb, novas);
      await carregar();
      completando.current = false;
    })().catch((err) => relatar(err, "completar a agenda")); // tenta de novo na próxima vez que abrir
  }, [dados, sb, carregar]);
  // A internet voltou: envia o que ficou guardado e atualiza.
  useEffect(() => {
    const voltou = () => carregar();
    window.addEventListener("online", voltou);
    return () => window.removeEventListener("online", voltou);
  }, [carregar]);

  // Lembretes no celular: tocar abre a tela certa; "Marcar como pago" já registra.
  const [prefsLembretes, setPrefsLembretes] = useState(lerPrefs);
  useEffect(() => {
    prepararLembretes({
      aoAbrir: (r) => ir(r),
      aoMarcarPago: async (id) => {
        try { await api.marcarPago(sb, id, true); await carregar(); avisar("Pagamento registrado"); }
        catch (err) { avisar(api.traduzErro(err), true); }
      },
    }).catch((err) => relatar(err, "lembretes"));
  }, [sb, carregar, avisar]);
  // Sempre que os dados ou os ajustes mudam, refaz a agenda de lembretes.
  useEffect(() => {
    if (!dados?.perfil?.nome) return;
    (async () => {
      if (prefsLembretes.ativo) await permissaoLembretes(true);
      const doAtual = daProfissao(dados.perfil.profissao);
      const marcados = marcarParcelados(dados.freelas);
      const daAtual = { ...dados, clientes: dados.clientes.filter(doAtual), freelas: marcados.filter(doAtual), notas: dados.notas.filter(doAtual), todosFreelas: marcados };
      await agendarLembretes(planejarLembretes(daAtual, termosDoPerfil(dados.perfil), prefsLembretes));
    })().catch((err) => relatar(err, "lembretes"));
  }, [dados, prefsLembretes]);
  function mudarLembretes(p) { salvarPrefs(p); setPrefsLembretes(p); }

  async function sairDaConta() {
    await concluirExclusao(); // uma exclusão com "Desfazer" ainda na espera vai antes de sair
    const n = await api.alteracoesPendentes();
    if (n) {
      const ok = await api.enviarAlteracoes(sb).catch(() => false);
      if (!ok) {
        const sim = await confirmar({ titulo: "Sair sem enviar?", texto: `Há ${n} ${n === 1 ? "alteração" : "alterações"} feitas sem internet que ainda não foram enviadas. Se sair agora, elas se perdem.`, sim: "Sair mesmo assim", perigo: true });
        if (!sim) return;
      }
    }
    await cancelarLembretes().catch(() => {});
    await api.sair(sb);
  }

  // Executa uma ação, mostra o erro real se falhar e recarrega os dados.
  async function executar(acao, sucesso) {
    try {
      const r = await acao();
      await carregar();
      if (sucesso) avisar(typeof sucesso === "function" ? sucesso(r) : sucesso);
      return r ?? true;
    } catch (err) {
      console.error(err);
      relatar(err, "ação do usuário");
      avisar(api.traduzErro(err), true);
      return false;
    }
  }

  const clientesPorId = useMemo(() => Object.fromEntries((dados?.clientes || []).map((c) => [c.id, c])), [dados]);

  if (erroCarga) {
    return (
      <div className="carregando">
        <div className="aviso" style={{ textAlign: "left" }}>Não foi possível carregar seus dados: {erroCarga}</div>
        <button type="button" className="botao" onClick={carregar}>Tentar de novo</button>
        <button type="button" className="ligacao" onClick={() => api.sair(sb)}>Sair</button>
      </div>
    );
  }
  if (!dados) return <Esqueleto />;

  const { perfil, clientes: todosClientes, notas: todasNotas, pesquisasFeitas = [], admin = false } = dados;
  const todosFreelas = marcarParcelados(dados.freelas);
  const T = termosDoPerfil(perfil);
  const minimoHora = horaAtiva(perfil) ? contaDaHora(perfil.hora).minimo : 0;
  // O que foi criado em outra profissão fica guardado e reaparece quando a pessoa volta para ela.
  const doAtual = daProfissao(perfil?.profissao);
  const visivel = (r) => doAtual(r) && !ocultos.has(r.id);
  const clientes = todosClientes.filter(visivel);
  const marcar = (lista) => marcarNoPacote(lista, !!T.pacote);
  const freelas = marcar(todosFreelas.filter(visivel));
  // Os meses do pacote e as parcelas não são trabalhos: só aparecem onde se fala de dinheiro e do cliente.
  const pagamentos = freelas.filter(ehPagamento);
  const pacotes = pagamentos.filter(ehPacote);
  const aulas = pagamentos.length ? freelas.filter((f) => !ehPagamento(f)) : freelas;
  const notas = todasNotas.filter(visivel);
  const fotoGoogle = sessao.user.user_metadata?.avatar_url || sessao.user.user_metadata?.picture || "";

  if (!perfil?.nome) {
    return (
      <Onboarding nomeSugerido={sessao.user.user_metadata?.full_name || sessao.user.user_metadata?.name || ""} onConcluir={async ({ nome, tratamento, profissao, regime, termos: nomes, clientes: novos }) => {
        await api.salvarPerfil(sb, userId, { nome, profissao, regime, ...(tratamento ? { tratamento } : {}), ...(nomes ? { termos: nomes } : {}) });
        for (const c of novos) await api.salvarCliente(sb, c);
        marcarNovidades();
        await carregar();
        // Termina o cadastro já no primeiro lançamento; dá para deixar para depois.
        ir("/novo?primeiro=1", { substituir: true });
      }} />
    );
  }

  // ── Ações ────────────────────────────────────────────────────────────────
  // A tela muda no toque; o servidor confirma por trás. Se der erro, volta ao que era.
  async function otimista(f, mudanca, acao, depois) {
    carga.current++;
    setDados((d) => d && { ...d, freelas: d.freelas.map((x) => (x.id === f.id ? { ...x, ...mudanca } : x)) });
    try {
      await acao();
      depois?.();
      carregar();
      return true;
    } catch (err) {
      relatar(err, "ação do usuário");
      avisar(api.traduzErro(err), true);
      await carregar();
      return false;
    }
  }
  const onPago = (f) => otimista(f, { pago: !f.pago, pago_em: f.pago ? null : hojeISO() }, () => api.marcarPago(sb, f.id, !f.pago),
    () => (f.pago ? avisar("Pagamento desmarcado") : comemorar("Pagamento registrado")));
  // Retorno sem valor e aula do pacote não têm o que cobrar: ao ser feito, já fica resolvido (e volta atrás junto).
  // No parcelado, o que falta receber está nas parcelas: o trabalho em si fica resolvido ao terminar.
  const pagoDoGratis = (f, status) => (f.parcelado ? { pago: status === "Finalizado", pago_em: status === "Finalizado" ? hojeISO() : "" }
    : !semCobranca(T, f) || !!f.pago === (status === "Finalizado") ? {}
    : status === "Finalizado" ? { pago: true, pago_em: hojeISO() } : { pago: false, pago_em: "" });
  // junto: o que mais muda com a etapa (data, horário e início de um serviço).
  function onStatus(f, status, prazoAjuste, junto = {}) {
    const extra = { ...junto, ...pagoDoGratis(f, status) };
    return otimista(f, { status, status_desde: hojeISO(), ...(prazoAjuste ? { prazo_ajuste: prazoAjuste } : {}), ...extra },
    () => api.mudarStatus(sb, f.id, status, prazoAjuste, extra),
    () => {
      (status === "Finalizado" ? comemorar : avisar)(`Agora: ${T.status[status]}`);
      if (status === "Finalizado" && minimoHora && valorCheio(f) > 0 && !f.horas) setPedindoHoras(f);
    });
  }
  async function salvarHoras(f, horas) {
    const ok = await otimista(f, { horas }, () => api.salvarHoras(sb, f.id, horas), () => avisar(horas ? `Anotado: ${fmtHoras(horas)}` : "Horas tiradas"));
    if (ok) setPedindoHoras(null);
    return ok;
  }
  const salvarModoHora = (hora, aviso) => executar(async () => { await api.salvarPerfil(sb, userId, { hora }); return true; }, aviso);
  // O convite só aparece uma vez por conta: qualquer resposta (ou fechar) fica guardada.
  function responderConvite(aceitou) {
    setConviteRespondido(true);
    salvarModoHora({ ativo: false });
    if (aceitou) ir("/hora");
  }
  const onNF = (f, nf) => otimista(f, { nf }, () => api.marcarNF(sb, f.id, nf), () => avisar(nf ? `${T.nota}: ${nf.toLowerCase()}` : `${T.nota}: limpo`));

  // Aulas passadas que ninguém marcou: todas de uma vez.
  async function confirmarTodas(lista) {
    const n = lista.length;
    const feito = T.status.Finalizado.toLowerCase();
    const sim = n === 1 || await confirmar({ titulo: `Marcar ${n} como ${feito}s?`, texto: T.g === "a"
      ? "Elas vão para a lista de cobrança, menos as que já foram pagas. Se alguma não aconteceu, exclua antes."
      : "Eles vão para a lista de cobrança, menos os que já foram pagos. Se algum não aconteceu, exclua antes.", sim: "Marcar" });
    if (!sim) return;
    await executar(async () => { await api.mudarStatusDeVarios(sb, lista.map((f) => f.id), "Finalizado");
      for (const f of lista) if (semCobranca(T, f) && !f.pago) await api.marcarPago(sb, f.id, true);
      return true; }, `${n} ${n === 1 ? T.item : T.itens}: ${feito}${n === 1 ? "" : "s"}`);
  }

  // Pergunta se a mudança vale só para esta ou também para as próximas. null = desistiu.
  function perguntarAlcance(f, { titulo, texto, perigo }) {
    const frente = proximas(freelas, f);
    const irmaos = horariosIrmaos(freelas, f);
    if (!frente.length && !irmaos.length) return Promise.resolve("uma");
    const a = T.g === "a";
    const opcoes = [{ id: "uma", rotulo: a ? "Só esta" : "Só este", dica: a ? "As outras continuam como estão." : "Os outros continuam como estão." }];
    if (frente.length) opcoes.push({ id: "proximas", rotulo: a ? "Esta e as próximas" : "Este e os próximos", dica: `${cap(textoRepete(f))}. ${a ? "As passadas e as já pagas não mudam." : "Os passados e os já pagos não mudam."}` });
    if (irmaos.length) opcoes.push({ id: "todas", rotulo: a ? "Esta e as próximas, nos outros dias também" : "Este e os próximos, nos outros dias também", dica: `Todos os horários fixos de ${clientesPorId[f.client_id]?.nome || T.cliente}.` });
    return new Promise((resolve) => setEscolha({ titulo, texto, perigo, opcoes, resolve }));
  }
  function responderEscolha(r) { escolha?.resolve(r); setEscolha(null); }

  // Esconde na hora, mostra "Desfazer" e só apaga depois de alguns segundos.
  async function excluirComDesfazer(ids, texto, acao) {
    await concluirExclusao(); // uma exclusão de cada vez
    const lista = [].concat(ids);
    const id = lista[0];
    setOcultos((o) => new Set([...o, ...lista]));
    const desfazer = () => {
      if (exclusao.current?.id !== id) return;
      clearTimeout(exclusao.current.timer);
      exclusao.current = null;
      setOcultos((o) => { const n = new Set(o); lista.forEach((x) => n.delete(x)); return n; });
      avisar("Pronto, voltou");
    };
    exclusao.current = { id, ids: lista, acao, recarregar: carregar, timer: setTimeout(() => concluirExclusao(), 6000) };
    avisar(texto, false, { acao: { rotulo: "Desfazer", fn: desfazer } });
  }

  async function onExcluirProjeto(f) {
    if (f.parcelado || ehParcela(f)) return excluirParcelado(f);
    // Uma aula já dada ou paga sai sozinha: apagar o passado não mexe no horário fixo.
    const aberta = ehSerie(f) && f.status !== "Finalizado" && !f.pago;
    const alcance = aberta ? await perguntarAlcance(f, { titulo: `Excluir ${T.item}`, texto: `${T.g === "a" ? "Ela" : "Ele"} se repete ${textoRepete(f)}. O que sai da agenda?`, perigo: true }) : "uma";
    if (!alcance) return;
    ir(ehSerie(f) ? "/hoje" : "/projetos", { substituir: true });
    if (alcance === "uma") {
      return excluirComDesfazer(f.id, `${cap(T.item)} excluíd${T.g}`, async () => {
        const seguinte = aberta ? await reporUltima(freelas, f, T.inicial) : [];
        if (seguinte.length) await api.completarSerie(sb, seguinte);
        await api.excluirFreela(sb, f.id);
      });
    }
    const saem = [f, ...proximas(freelas, f, { irmaos: alcance === "todas" })];
    return excluirComDesfazer(saem.map((x) => x.id), `${saem.length} ${T.itens} saíram da agenda`,
      () => api.encerrarSerie(sb, saem.map((x) => x.id), encerrar(freelas, saem)));
  }

  // O horário fixo acabou: esta fica, as próximas saem.
  async function onPararRepeticao(f) {
    const saem = proximas(freelas, f);
    const a = T.g === "a";
    const sim = await confirmar({ titulo: "Parar de repetir?", texto: `${saem.length ? `${a ? "As próximas" : "Os próximos"} (${saem.length}) saem da agenda. ` : ""}${a ? `Esta fica, e as que já foram ${T.status.Finalizado.toLowerCase()}s ou pagas também.` : `Este fica, e os que já foram ${T.status.Finalizado.toLowerCase()}s ou pagos também.`}`, sim: "Parar de repetir", nao: "Voltar" });
    if (!sim) return;
    const acao = () => api.encerrarSerie(sb, saem.map((x) => x.id), encerrar(freelas, saem, new Set([f.serie_id])));
    if (!saem.length) return executar(async () => { await acao(); return true; }, "Não repete mais");
    return excluirComDesfazer(saem.map((x) => x.id), "Não repete mais", acao);
  }

  // ── Pacote mensal ────────────────────────────────────────────────────────
  // Abre a janela e espera: devolve true se o pacote foi criado ou mudado.
  const abrirPacote = (cliente, mes) => new Promise((resolver) => setPacoteAberto({ cliente, mes, resolver }));
  function fecharPacote(ok = false) { pacoteAberto?.resolver(ok); setPacoteAberto(null); }
  async function salvarPacote(r) {
    const { cliente, mes } = pacoteAberto;
    const ok = await executar(async () => {
      if (mes) {
        const { esta, outras } = mudarPacote(freelas, mes, r, r.daqui);
        await api.mudarSerie(sb, esta, outras);
        return true;
      }
      await api.criarFreelas(sb, await linhasDoPacote({ client_id: cliente.id, valor: r.valor, primeiro: r.primeiro }));
      await api.tirarValor(sb, r.tirarValor.map((f) => f.id));
      await api.marcarPagos(sb, r.dadas.map((f) => f.id));
      if (r.trocar.length) await api.encerrarSerie(sb, r.trocar.map((f) => f.id), encerrar(freelas, r.trocar));
      return true;
    }, mes ? "Pacote mudado" : `Pacote de ${cliente.nome} criado`);
    if (ok) fecharPacote(true);
    return ok;
  }
  // Os meses que já venceram continuam para cobrar; saem só os que ainda viriam.
  async function encerrarPacote(cliente) {
    const [proximo] = mesesQueSaem(freelas, cliente.id);
    if (!proximo) return;
    const mes = mesDoPacote(proximo);
    const quando = await new Promise((resolve) => setEscolha({ resolve, perigo: true, titulo: "Encerrar o pacote", texto: `O que já foi pago ou já venceu continua com ${cliente.nome}.`, opcoes: [
      { id: "proximo", rotulo: `Depois de ${mes}`, dica: `${cap(mes)} ainda é cobrado e é o último.` },
      { id: "agora", rotulo: "Agora", dica: `${cap(mes)} já não é cobrado.` },
    ] }));
    if (!quando) return;
    const saem = mesesQueSaem(freelas, cliente.id, quando === "proximo" ? proximo.prazo : "");
    const series = new Set(pacotes.filter((f) => f.client_id === cliente.id && !f.serie_regra.ate).map((f) => f.serie_id));
    return excluirComDesfazer(saem.map((f) => f.id), `Pacote de ${cliente.nome} encerrado`, () => api.encerrarSerie(sb, saem.map((f) => f.id), encerrar(freelas, saem, series)));
  }
  function pularMes(f) {
    ir(f.client_id ? `/cliente/${f.client_id}` : "/dinheiro", { substituir: true });
    return excluirComDesfazer(f.id, `${cap(mesDoPacote(f))} saiu do pacote`, async () => {
      const seguinte = f.pago ? [] : await reporUltima(freelas, f);
      if (seguinte.length) await api.completarSerie(sb, seguinte);
      await api.excluirFreela(sb, f.id);
    });
  }

  // ── Pagamento parcelado ──────────────────────────────────────────────────
  // Monta o plano no formulário, antes de salvar. Devolve o plano, ou null se desistir.
  const montarParcelas = (nome, total, plano) => new Promise((resolve) => setParcelasAbertas({ nome, total, plano,
    onSalvar: (p) => { setParcelasAbertas(null); resolve(p); return true; }, onFechar: () => { setParcelasAbertas(null); resolve(null); } }));
  const gravarPlano = (trabalho, plano) => api.parcelar(sb, trabalho, linhasDasParcelas(trabalho, plano.lista, plano.cada));
  const fecharParcelas = () => setParcelasAbertas(null);
  // Na tela do trabalho: divide ou muda na hora.
  function abrirParcelas(f) {
    const atuais = parcelasDe(freelas, f.id);
    if (!f.parcelado) {
      return setParcelasAbertas({ nome: f.projeto, total: f.valor, onFechar: fecharParcelas, onSalvar: async (plano) => {
        const ok = await executar(async () => { await gravarPlano(f, plano); return true; }, `Pagamento em ${plano.lista.length}x`);
        if (ok) fecharParcelas();
        return ok;
      } });
    }
    setParcelasAbertas({ nome: f.projeto, parcelas: atuais, onFechar: fecharParcelas,
      onSalvar: async ({ lista, cada }) => {
        const ficam = new Set(lista.map((p) => p.id));
        const saem = atuais.filter((p) => !ficam.has(p.id));
        const nf = atuais.every((p) => p.nf === "Não se aplica") ? "Não se aplica" : "";
        const ok = await executar(async () => { await api.mudarParcelas(sb, linhasDasParcelas({ ...f, nf, nota_id: "" }, lista, cada), saem.map((p) => p.id)); return true; }, "Parcelas mudadas");
        if (ok) fecharParcelas();
        return ok;
      },
      onJuntar: async () => {
        const ok = await executar(async () => { await api.juntarParcelas(sb, f, f.parcelado.total, atuais); return true; }, "Agora é um pagamento só");
        if (ok) fecharParcelas();
      } });
  }
  // O trabalho sai com as parcelas dele; parcela sozinha só sobra se o trabalho já não existe.
  async function excluirParcelado(f) {
    const ids = [f.id, ...parcelasDe(freelas, f.id).map((p) => p.id)];
    if (f.parcelado?.pagas) {
      const sim = await confirmar({ titulo: `Excluir com as parcelas?`, texto: `${f.parcelado.pagas === 1 ? "Uma parcela já foi paga e sai" : `${f.parcelado.pagas} parcelas já foram pagas e saem`} também do que você recebeu.`, sim: "Excluir", perigo: true });
      if (!sim) return;
    }
    ir("/projetos", { substituir: true });
    return excluirComDesfazer(ids, f.parcelado ? `${cap(T.item)} e parcelas saíram` : "Parcela excluída", () => api.excluirVarios(sb, ids));
  }

  async function salvarNota(n, ids, idsAntes) {
    const r = await executar(() => api.salvarNota(sb, n, ids, idsAntes), n.id ? "Alterações salvas" : `${T.nota} cadastrad${T.nota === "Recibo" ? "o" : "a"}`);
    if (!r) return false;
    ir("/notas", { substituir: true });
    return true;
  }

  function excluirNota(n) {
    ir("/notas", { substituir: true });
    return excluirComDesfazer(n.id, `Excluíd${T.nota === "Recibo" ? "o" : "a"}. Os ${T.itens} voltam para “a emitir”.`, () => api.excluirNota(sb, n.id));
  }

  function novoCliente() {
    return new Promise((resolve) => { resolverNovoCliente.current = resolve; setFolhaCliente({}); });
  }
  function fecharFolhaCliente(resultado = null) {
    resolverNovoCliente.current?.(resultado);
    resolverNovoCliente.current = null;
    setFolhaCliente(null);
  }

  async function salvarCliente(c) {
    const r = await executar(() => api.salvarCliente(sb, c), c.id ? "Salvo" : `${cap(T.cliente)} adicionado`);
    if (r) fecharFolhaCliente(c.id ? null : r);
    return r;
  }

  function excluirCliente(c) {
    fecharFolhaCliente();
    ir("/clientes", { substituir: true });
    // As que só existiam por causa do horário fixo saem junto; o que já aconteceu fica.
    const futuras = freelas.filter((f) => f.client_id === c.id && aindaVem(f));
    const texto = futuras.length ? `${c.nome} saiu, com os horários fixos. O que já passou continua.` : `${c.nome} excluído. Os ${T.itens} continuam.`;
    return excluirComDesfazer([c.id, ...futuras.map((f) => f.id)], texto, async () => {
      if (futuras.length) await api.encerrarSerie(sb, futuras.map((f) => f.id), encerrar(freelas, futuras));
      await api.excluirCliente(sb, c.id);
    });
  }

  async function salvarProjeto(f, repeticao, plano) {
    const primeiro = !f.id && todosFreelas.length === 0;
    // Um retorno que era sem cobrança e ganhou valor volta a ter o que receber.
    const era = f.id && freelas.find((x) => x.id === f.id);
    const { noPacote: _, porParcela: __, ...linha } = f;
    if (f.parcelado) return salvarParcelado(linha, era);
    if (plano) return salvarComParcelas(linha, plano, primeiro);
    [f] = marcar([linha, ...freelas.filter((x) => x.id !== f.id)]);
    if (era && era.pago && f.pago && semCobranca(T, era) && !semCobranca(T, f)) f = { ...f, pago: false, pago_em: "" };
    // Lançada já como dada, dentro do pacote: não há o que cobrar.
    if (f.noPacote && f.status === "Finalizado" && !f.pago) f = { ...f, pago: true, pago_em: hojeISO() };
    if (repeticao) return salvarRepetindo(f, repeticao, primeiro);
    const antes = f.id && ehSerie(f) ? freelas.find((x) => x.id === f.id) : null;
    if (antes && oQueMudou(antes, f).algo) {
      const alcance = await perguntarAlcance(antes, { titulo: "Mudar o quê?", texto: `${T.g === "a" ? "Esta" : "Este"} ${T.item} se repete ${textoRepete(antes)}.` });
      if (!alcance) return false;
      if (alcance !== "uma" && (f.prazo || !antes.prazo)) {
        const { esta, outras } = mudarProximas(freelas, antes, f, { irmaos: alcance === "todas" });
        const ok = await executar(async () => { await api.mudarSerie(sb, esta, outras); return true; }, `${outras.length + 1} ${T.itens} ${T.g === "a" ? "mudadas" : "mudados"}`);
        if (ok) voltar(`/projeto/${f.id}`);
        return ok;
      }
    }
    const r = await executar(() => api.salvarFreela(sb, f), f.id ? "Alterações salvas" : `${cap(T.item)} adicionad${T.g}`);
    if (!r) return false;
    if (primeiro) setPrimeiroFeito(true);
    if (f.id) voltar(`/projeto/${f.id}`);
    else ir(r?.id ? `/projeto/${r.id}` : "/projetos", { substituir: true });
    return true;
  }

  // Trabalho novo (ou que ainda era um pagamento só) já com as parcelas. Primeiro ele é salvo
  // com o valor total; se as parcelas falharem, continua certo como um pagamento só.
  async function salvarComParcelas(f, plano, primeiro) {
    const r = await executar(async () => {
      const salvo = await api.salvarFreela(sb, { ...f, valor: plano.total, pago: false, pago_em: "" });
      const id = f.id || salvo.id;
      await gravarPlano({ ...f, id }, plano);
      return { id };
    }, `${f.id ? "Alterações salvas" : `${cap(T.item)} adicionad${T.g}`}, em ${plano.lista.length}x`);
    if (!r) return false;
    if (primeiro) setPrimeiroFeito(true);
    if (f.id) voltar(`/projeto/${f.id}`); else ir(`/projeto/${r.id}`, { substituir: true });
    return true;
  }
  // Editar um trabalho parcelado: o nome e o cliente vão junto para as parcelas.
  async function salvarParcelado({ parcelado, ...f }, era) {
    const feito = f.status === "Finalizado";
    const r = await executar(async () => {
      await api.salvarFreela(sb, { ...f, valor: 0, nf: "", pago: feito, pago_em: feito ? f.pago_em || hojeISO() : "" });
      if (era && (era.projeto !== f.projeto || era.client_id !== f.client_id)) {
        const atuais = parcelasDe(freelas, f.id);
        await api.mudarParcelas(sb, linhasDasParcelas(f, atuais, atuais[0].serie_regra.cada));
      }
      return true;
    }, "Alterações salvas");
    if (r) voltar(`/projeto/${f.id}`);
    return r;
  }

  // Marca uma vez e o app marca as outras. Se a aula já existe, ela vira a primeira.
  async function salvarRepetindo(f, repeticao, primeiro) {
    const linhas = await linhasDaRepeticao(f, montarRepeticao(f.prazo, f.hora, repeticao), undefined, T.inicial);
    if (!linhas.length) return false;
    const { serie_id, serie_dia, serie_regra } = linhas[0];
    const esta = { ...f, serie_id, serie_dia, serie_regra };
    const r = await executar(async () => {
      if (f.id) { await api.completarSerie(sb, linhas.slice(1)); await api.salvarFreela(sb, esta); }
      else await api.criarFreelas(sb, [{ ...esta, id: linhas[0].id }, ...linhas.slice(1)]);
      return true;
    }, repeticao.fim === "sem" ? `Pronto: marcad${T.g} e se repetindo` : `${linhas.length} ${T.itens} na agenda`);
    if (!r) return false;
    if (primeiro) setPrimeiroFeito(true);
    ir(`/agenda?dia=${f.prazo}`, { substituir: true });
    return true;
  }

  async function criarCopias(copias) {
    const r = await executar(() => api.criarFreelas(sb, copias), copias.length === 1 ? `${cap(T.item)} adicionad${T.g}` : `${copias.length} ${T.itens} adicionad${T.g}s`);
    if (!r) return false;
    setDuplicando(null);
    ir(r.length === 1 ? `/projeto/${r[0].id}` : "/projetos");
    return true;
  }

  async function trocarProfissao(id) {
    if (id === (perfil.profissao || "freela")) return;
    const libera = trocaLiberadaEm(perfil, Date.now(), admin);
    if (libera) return avisar(`Você já trocou de profissão duas vezes. A próxima troca fica liberada em ${libera.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}.`, true);
    const nova = termos(id);
    const trocas = perfil.trocas_profissao || 0;
    const limite = admin
      ? "Como você administra o app, pode trocar quantas vezes quiser."
      : trocas === 0
      ? "Depois desta, você ainda tem mais uma troca livre. A partir da terceira, dá para trocar uma vez a cada 15 dias."
      : trocas === 1
        ? "Esta é a última troca livre. Depois dela, a próxima só fica liberada 15 dias depois."
        : "Depois desta, a próxima troca só fica liberada 15 dias depois.";
    const sim = await confirmar({
      titulo: `Trocar para ${nova.nome}?`,
      texto: `Seus ${T.clientes} e ${T.itens} ficam guardados e voltam se você escolher ${T.nome} de novo. Como ${nova.nome}, você começa com a lista vazia. ${limite}`,
      sim: "Trocar",
    });
    if (sim) await executar(() => api.trocarProfissao(sb, userId, id), `Agora: ${nova.nome}`);
  }

  function exportar() {
    const csv = gerarCSV(todosFreelas, clientesPorId);
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `amigofreela-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
    avisar("Planilha exportada");
  }

  async function importar(file) {
    let itens;
    try { itens = linhasParaFreelas(lerCSV(await file.text()), T.inicial); }
    catch (err) { return avisar(err.message, true); }
    if (!itens.length) return avisar("Nenhum projeto encontrado na planilha.", true);
    const sim = await confirmar({ titulo: `Importar ${itens.length} ${itens.length === 1 ? T.item : T.itens}?`, texto: `Os ${T.clientes} que ainda não existem são criados automaticamente.`, sim: "Importar" });
    if (!sim) return;
    const ok = await executar(() => api.importarFreelas(sb, itens, clientes, CORES_CLIENTE),
      (r) => `${r.projetos} ${T.itens} importados${r.clientesNovos ? `, ${r.clientesNovos} ${T.clientes} novos` : ""}`);
    if (ok) ir("/projetos");
  }

  async function apagarDados() {
    const sim = await confirmar({ titulo: "Apagar tudo?", texto: `Todos os seus ${T.itens}, ${T.clientes} e ${T.notas.toLowerCase()} serão apagados. Não dá para desfazer. Se quiser, exporte a planilha antes.`, sim: "Apagar tudo", perigo: true, segurar: true });
    if (sim && (await executar(() => api.apagarMeusDados(sb), "Dados apagados"))) ir("/hoje", { substituir: true });
  }

  async function excluirConta() {
    const sim = await confirmar({ titulo: "Excluir sua conta?", texto: "Seu login, seus projetos e seus clientes serão apagados para sempre. Se quiser guardar uma cópia, exporte a planilha antes.", sim: "Excluir minha conta", perigo: true, segurar: true });
    if (!sim) return;
    try { await api.excluirMinhaConta(sb); await cancelarLembretes().catch(() => {}); }
    catch (err) { avisar(api.traduzErro(err), true); }
  }

  // ── Qual tela mostrar ───────────────────────────────────────────────────
  const [tela = "hoje", id, acao] = rota.partes;
  const abaAtiva = tela === "projeto" && pagamentos.some((f) => f.id === id) ? "dinheiro" : { projeto: "projetos", novo: "projetos", cliente: "clientes", nota: "notas", hora: "dinheiro", agenda: "hoje", perfil: "" }[tela] ?? tela;
  const abaCelular = abaAtiva === "notas" ? "dinheiro" : abaAtiva;
  const subtela = ["projeto", "novo", "cliente", "perfil", "nota", "painel", "hora", "agenda"].includes(tela);
  const freela = id ? freelas.find((f) => f.id === id) : null;
  const dias = diasDeTeste(perfil.trial_ends_at);
  const ABAS = admin ? [...abasDe(T), ["painel", "Painel beta", "painel"]] : abasDe(T);
  const ABAS_CELULAR = ABAS.filter(([k]) => k !== "notas" && k !== "painel");
  const rodada = rodadaPendente(perfil, pesquisasFeitas);
  const diasDeUso = perfil.created_at ? Math.floor((Date.now() - new Date(perfil.created_at).getTime()) / 86400000) : 0;
  const cartaoPesquisa = rodada && !pesquisaAdiada()
    ? <CartaoPesquisa dias={diasDeUso} onResponder={() => setPesquisaAberta(true)} onAdiar={() => { adiarPesquisa(); setAdiou((n) => n + 1); }} />
    : null;
  const notasPorId = Object.fromEntries(notas.map((n) => [n.id, n]));

  let conteudo;
  if (tela === "projetos") conteudo = <Projetos key={rota.params.f || "p"} freelas={aulas} clientes={clientes} clientesPorId={clientesPorId} filtroInicial={rota.params.f} onPago={onPago} onDuplicar={setDuplicando} />;
  else if (tela === "projeto" && ehPacote(freela)) conteudo = <MesDoPacote f={freela} cliente={clientesPorId[freela.client_id]} nota={notasPorId[freela.nota_id]} freelas={freelas}
    onPago={onPago} onNF={onNF} onCobrar={setCobrando} onMudar={abrirPacote} onPular={pularMes} />;
  else if (tela === "projeto" && ehParcela(freela)) conteudo = <TelaParcela f={freela} cliente={clientesPorId[freela.client_id]} nota={notasPorId[freela.nota_id]} trabalho={freelas.find((f) => f.id === freela.serie_id)}
    onPago={onPago} onNF={onNF} onCobrar={setCobrando} onMudar={abrirParcelas} onExcluir={onExcluirProjeto} />;
  else if (tela === "projeto" && acao === "editar") conteudo = freela
    ? <FormProjeto key={freela.id} inicial={freela} comHoras={!!minimoHora} clientes={clientes} freelas={freelas} onPacote={abrirPacote} onParcelar={montarParcelas} onNovoCliente={novoCliente} onSalvar={salvarProjeto} repetindo={ehSerie(freela) && repeteAinda(freelas, freela)} />
    : <Projeto f={null} />;
  else if (tela === "projeto") conteudo = <Projeto f={freela} cliente={clientesPorId[freela?.client_id]} nota={notasPorId[freela?.nota_id]} onStatus={onStatus} onPago={onPago} onNF={onNF} onExcluir={onExcluirProjeto} onDuplicar={setDuplicando} onCobrar={setCobrando} minimoHora={minimoHora} onHoras={setPedindoHoras} freelas={freelas} onParcelar={abrirParcelas} onPararRepeticao={onPararRepeticao} />;
  else if (tela === "novo") conteudo = <FormProjeto key={rota.params.primeiro ? "primeiro" : rota.params.retorno ? "retorno" : "novo"} primeiro={!!rota.params.primeiro} comHoras={!!minimoHora} clientes={clientes} freelas={freelas} onPacote={abrirPacote} onParcelar={montarParcelas} clienteSugerido={rota.params.cliente} dataSugerida={rota.params.data} nomeSugerido={rota.params.retorno && T.temRetorno ? "Retorno" : ""} onNovoCliente={novoCliente} onSalvar={salvarProjeto} />;
  else if (tela === "notas") conteudo = <Notas notas={notas} freelas={freelas} clientesPorId={clientesPorId} onExportar={() => setExportando(true)} />;
  else if (tela === "nota") conteudo = id === "nova" || notasPorId[id]
    ? <FormNota key={id} nota={notasPorId[id]} freelas={freelas} clientes={clientes} clientesPorId={clientesPorId} clienteSugerido={rota.params.cliente} onSalvar={salvarNota} onExcluir={excluirNota} />
    : <Notas notas={notas} freelas={freelas} clientesPorId={clientesPorId} onExportar={() => setExportando(true)} />;
  else if (tela === "dinheiro") conteudo = <Dinheiro freelas={freelas} todosFreelas={todosFreelas} clientes={clientes} clientesPorId={clientesPorId} onPago={onPago}
    regime={perfil.regime} onRegime={(regime) => executar(() => api.salvarPerfil(sb, userId, { regime }), "Salvo")}
    onRetrospectiva={setRetroAno} hora={minimoHora ? perfil.hora : null}
    meta={perfil.meta} onMeta={(meta) => executar(() => api.salvarPerfil(sb, userId, { meta }), meta ? "Meta salva" : "Meta tirada")} />;
  else if (tela === "hora") conteudo = <Hora hora={perfil.hora} freelas={aulas} todosFreelas={todosFreelas} clientesPorId={clientesPorId} onInformar={setPedindoHoras}
    onSalvar={(hora) => salvarModoHora(hora, "Conta feita")} />;
  else if (tela === "agenda") conteudo = <Agenda key={T.id} freelas={aulas} clientesPorId={clientesPorId} diaInicial={rota.params.dia} onStatus={onStatus} onPago={onPago} />;
  else if (tela === "clientes") conteudo = <Clientes clientes={clientes} freelas={freelas} onNovo={() => setFolhaCliente({})} />;
  else if (tela === "cliente") conteudo = <Cliente c={clientesPorId[id]} freelas={freelas} clientesPorId={clientesPorId} onEditar={(c) => setFolhaCliente(c)} onPago={onPago} minimoHora={minimoHora} pacote={{ onCriar: abrirPacote, onMudar: abrirPacote, onEncerrar: encerrarPacote }} />;
  else if (tela === "painel" && admin) conteudo = <Painel sb={sb} perfil={perfil} onAviso={avisar} />;
  else if (tela === "perfil") conteudo = (
    <Perfil perfil={perfil} email={sessao.user.email} fotoGoogle={fotoGoogle} tema={tema} onTema={onTema} onAviso={avisar} onExportarPeriodo={() => setExportando(true)}
      onSalvar={(p) => executar(() => api.salvarPerfil(sb, userId, p), "Perfil salvo")} onTrocarProfissao={trocarProfissao}
      onExportar={exportar} onImportar={() => arquivo.current?.click()} onApagarDados={apagarDados} onExcluirConta={excluirConta} onSair={sairDaConta} onFeedback={abrirFeedback} admin={admin}
      cofre={<CartaoSeguranca />}
      agenda={<CartaoAgendaCelular sb={sb} userId={userId} nomes={prefDe(perfil)?.nomes} onAviso={avisar} confirmar={confirmar} />}
      emails={<CartaoEmails sb={sb} userId={userId} email={sessao.user.email} onAviso={avisar} />}
      hora={<AjusteHora hora={perfil.hora} onMudar={salvarModoHora} />}
      nomes={<CartaoNomes perfil={perfil} onSalvar={(t, aviso) => executar(() => api.salvarPerfil(sb, userId, { termos: t }), aviso)} />}
      lembretes={mostrarLembretes() ? <CartaoLembretes prefs={prefsLembretes} onMudar={mudarLembretes} regime={perfil.regime} /> : null} />
  );
  else {
    const anoRetro = epocaDeRetrospectiva();
    const chaveRetro = `amigofreela-retro-visto:${userId}:${anoRetro}`;
    let cartaoRetro = null;
    if (anoRetro && retroVista >= 0 && !localStorage.getItem(chaveRetro) && retrospectiva(freelas, clientesPorId, anoRetro).total > 0) {
      const dispensar = () => { try { localStorage.setItem(chaveRetro, "1"); } catch { /* segue */ } setRetroVista((n) => n + 1); };
      cartaoRetro = <CartaoRetrospectiva ano={anoRetro} onAbrir={() => { dispensar(); setRetroAno(anoRetro); }} onDispensar={dispensar} />;
    }
    conteudo = <Hoje key={T.id} onStatus={onStatus} onConfirmarTodas={confirmarTodas} perfil={perfil} freelas={aulas} pagamentos={pagamentos} clientesPorId={clientesPorId} onPago={onPago} onImportar={() => arquivo.current?.click()}
      semanas={freelas.length > 0 && <SemanasSeguidas selo seq={semanas} onAbrir={() => setVerSemanas(true)} />}
      destaque={cartaoPesquisa || cartaoRetro || <CartaoInstalar />} />;
  }

  // Quem é da saúde e ainda não respondeu: pergunta uma vez, em Hoje ou logo depois de trocar no Perfil.
  const perguntarSaude = novidades === "nao" && !saudeVista && (tela === "hoje" || tela === "perfil") && !pesquisaAberta && !feedbackAberto && faltaPerguntarSaude(perfil);
  function pularSaude() {
    setSaudeVista(true);
    executar(async () => { await api.salvarPerfil(sb, userId, { termos: comPref(perfil, (p) => ({ ...p, perguntou: true })) }); return true; });
  }
  async function salvarSaude(r) {
    const ok = await executar(async () => { await api.salvarPerfil(sb, userId, { termos: comPref(perfil, (p) => juntarSaude(p, r)) }); return true; }, "Pronto, do seu jeito");
    if (ok) setSaudeVista(true);
  }

  const reserva = tela === "projeto" && ehParcela(freela) ? `/projeto/${freela.serie_id}` : tela === "projeto" && ehPacote(freela) ? (freela.client_id ? `/cliente/${freela.client_id}` : "/dinheiro") : tela === "cliente" ? "/clientes" : ["perfil", "painel", "agenda"].includes(tela) ? "/hoje" : tela === "nota" ? "/notas" : tela === "hora" ? "/dinheiro" : acao === "editar" ? `/projeto/${id}` : "/projetos";

  // Na agenda, o + já leva o dia escolhido.
  const rotaNovo = () => { const d = tela === "agenda" && lerRota().params.dia; return d ? `/novo?data=${d}` : "/novo"; };

  const gestos = { onPago, onAvancar: (f, status) => onStatus(f, status), onCobrar: setCobrando };

  return (
    <TermosProvider value={T}>
    <GestosContext.Provider value={gestos}>
    <div className="app">
      <aside className="lateral">
        <Marca onClick={() => ir("/hoje")} />
        <button type="button" className="botao" onClick={() => ir(rotaNovo())}><Icone nome="mais" /> {novo(T)}</button>
        <nav aria-label="Seções">
          {ABAS.map(([k, rotulo, icone]) => (
            <a key={k} href={`#/${k}`} aria-current={abaAtiva === k ? "page" : undefined} onClick={(e) => { e.preventDefault(); ir(`/${k}`); }}>
              <Icone nome={icone} />{rotulo}
            </a>
          ))}
        </nav>
        <div className="rodape-lateral">
          <button type="button" className="botao-feedback" onClick={abrirFeedback}><Icone nome="balao" /> Dar feedback</button>
          <button type="button" className="quem" onClick={() => ir("/perfil")} aria-current={tela === "perfil" ? "page" : undefined}>
            <Avatar perfil={perfil} fotoGoogle={fotoGoogle} />
            <span><b style={{ color: "var(--tinta)", fontWeight: 600 }}>{perfil.nome}</b><br />Perfil e ajustes</span>
          </button>
        </div>
      </aside>

      <div className="principal">
        {(dados.semConexao || dados.pendentes > 0) && (
          <div className="faixa-offline" role="status">
            {dados.semConexao ? <><b>Sem internet.</b> Você pode continuar usando: </> : <><b>Enviando…</b> </>}
            {dados.pendentes > 0
              ? `${dados.pendentes} ${dados.pendentes === 1 ? "alteração guardada" : "alterações guardadas"} neste aparelho, ${dados.semConexao ? "vão" : "indo"} para a nuvem quando a conexão voltar.`
              : "o que você fizer fica guardado e é enviado quando a conexão voltar."}
          </div>
        )}
        {perfil.plano === "beta" && (
          <button type="button" className="faixa-teste" onClick={abrirFeedback}>Você está no <b>beta</b>: conte o que está achando</button>
        )}
        {perfil.plano === "trial" && dias !== null && (
          <button type="button" className="faixa-teste" onClick={() => ir("/perfil")}>Teste grátis: <b>{dias} {dias === 1 ? "dia" : "dias"}</b></button>
        )}
        <header className={`topo${subtela ? "" : " so-celular"}`}>
          {subtela
            ? <button type="button" className="voltar" onClick={() => voltar(reserva)}><Icone nome="voltar" width="20" height="20" /> Voltar</button>
            : <Marca onClick={() => ir("/hoje")} />}
          <span style={{ marginLeft: "auto" }} />
          <button type="button" className="botao-icone so-celular-inline" onClick={abrirFeedback} aria-label="Dar feedback"><Icone nome="balao" /></button>
          {tela !== "perfil" && <button type="button" className="botao-avatar" onClick={() => ir("/perfil")} aria-label="Abrir perfil"><Avatar perfil={perfil} fotoGoogle={fotoGoogle} /></button>}
        </header>
        <main className="conteudo" key={tela} data-tela={tela}>{conteudo}</main>
      </div>

      <nav className="navegacao" aria-label="Seções">
        {ABAS_CELULAR.slice(0, 2).map(([k, rotulo, icone]) => (
          <a key={k} href={`#/${k}`} aria-current={abaCelular === k ? "page" : undefined} onClick={(e) => { e.preventDefault(); ir(`/${k}`); }}>
            <Icone nome={icone} /><span>{rotulo}</span>
          </a>
        ))}
        <button type="button" className="mais" aria-label={novo(T)} onClick={(e) => { crescerDoBotao(e.currentTarget); ir(rotaNovo()); }}><Icone nome="mais" /></button>
        {ABAS_CELULAR.slice(2).map(([k, rotulo, icone]) => (
          <a key={k} href={`#/${k}`} aria-current={abaCelular === k ? "page" : undefined} onClick={(e) => { e.preventDefault(); ir(`/${k}`); }}>
            <Icone nome={icone} /><span>{rotulo}</span>
          </a>
        ))}
      </nav>

      <input ref={arquivo} type="file" accept=".csv,text/csv" hidden
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) importar(file); }} />

      {folhaCliente && (
        <FolhaCliente inicial={folhaCliente} onSalvar={salvarCliente} onExcluir={excluirCliente} onFechar={() => fecharFolhaCliente()} />
      )}
      {exportando && (
        <FolhaExportar nome={perfil.nome} freelas={todosFreelas} notas={todasNotas} clientesPorId={clientesPorId} onFechar={() => setExportando(false)} onAviso={avisar} />
      )}
      {feedbackAberto && <FolhaFeedback sb={sb} userId={userId} tela={`/${rota.partes.join("/")}`} onFechar={fecharFeedback} onAviso={avisar} />}
      {pesquisaAberta && rodada && <FolhaPesquisa sb={sb} rodada={rodada} onFechar={fecharPesquisa} onAviso={avisar} onPronto={async () => { setPesquisaAberta(false); await carregar(); }} />}
      {novidades === true && !pesquisaAberta && !feedbackAberto && (
        <JanelaNovidades regime={perfil.regime} onFechar={fecharNovidades} onVerEmails={() => ir("/perfil")} onFeedback={abrirFeedback} />
      )}
      {perguntarSaude && (
        <FolhaSaude pref={prefDe(perfil)} onFechar={pularSaude} onPular={pularSaude} onSalvar={salvarSaude} />
      )}
      {novidades === "nao" && !perguntarSaude && !pesquisaAberta && !feedbackAberto && <JanelaInstalar />}
      {novidades === "nao" && !perguntarSaude && !conviteRespondido && tela === "hoje" && !pesquisaAberta && !feedbackAberto && mostrarConviteHora(perfil) && (
        <ConviteHora tratamento={perfil.tratamento} instalarJaVista={instalarJaVista.current} onAceitar={() => responderConvite(true)} onRecusar={() => responderConvite(false)} />
      )}
      {pedindoHoras && minimoHora > 0 && (
        <FolhaHoras key={pedindoHoras.id} f={pedindoHoras} sugestao={horasDaUltimaVez(freelas, pedindoHoras)} minimo={minimoHora} onSalvar={salvarHoras} onFechar={fecharHoras} />
      )}
      {pacoteAberto && <FolhaPacote {...pacoteAberto} freelas={freelas} onSalvar={salvarPacote} onFechar={() => fecharPacote()} />}
      {parcelasAbertas && <FolhaParcelas {...parcelasAbertas} />}
      {duplicando && <FolhaDuplicar f={duplicando} freelas={freelas} onCriar={criarCopias} onFechar={fecharDuplicar} />}
      {cobrando && (
        <FolhaCobrar f={cobrando} cliente={clientesPorId[cobrando.client_id]} perfil={perfil} freelas={todosFreelas} onAviso={avisar}
          onFechar={() => setCobrando(null)} onPago={(f) => { setCobrando(null); onPago(f); }} />
      )}
      {retroAno && <FolhaRetrospectiva ano={retroAno} freelas={freelas} clientesPorId={clientesPorId} perfil={perfil} onFechar={() => setRetroAno(null)} onAviso={avisar} />}
      {verSemanas && semanas && <FolhaSemanas seq={semanas} beta={perfil?.plano === "beta"} onFechar={() => setVerSemanas(false)} />}
      {primeiroFeito && (
        <Folha titulo="Pronto, está anotado" onFechar={() => setPrimeiroFeito(false)}>
          <p>Daqui para frente o app cuida disso com você:</p>
          <ul className="lista-aha">
            <li><b>{T.comOrcamento ? "Perto do dia," : "Perto do prazo,"}</b> {T.g === "a" ? "ela" : "ele"} aparece em Hoje para você não esquecer.</li>
            <li><b>{T.comOrcamento ? "Quando concluir," : "Quando entregar,"}</b> arraste o cartão para o lado ou toque nele para avançar a etapa.</li>
            <li><b>Quando o dinheiro cair,</b> toque em “Recebi” e o app soma tudo para você.</li>
          </ul>
          <div className="botoes pilha"><button type="button" className="botao" data-fechar onClick={() => setPrimeiroFeito(false)}>Entendi</button></div>
        </Folha>
      )}
      {escolha && <FolhaEscolha {...escolha} onEscolher={responderEscolha} onFechar={() => responderEscolha(null)} />}
      {janelaConfirmar}
      {crescer && <div className="cresce-veu" style={crescer} aria-hidden="true" />}
      <Toast toast={toast} />
    </div>
    </GestosContext.Provider>
    </TermosProvider>
  );
}
