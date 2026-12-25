import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase as clientePadrao } from "./lib/supabase.js";
import * as api from "./lib/api.js";
import { gerarCSV, lerCSV, linhasParaFreelas } from "./lib/csv.js";
import { diasDeTeste, hojeISO } from "./lib/prazos.js";
import { ir, useRota, voltar } from "./lib/rota.js";
import { useTema } from "./lib/tema.js";
import { problemaSenha } from "./lib/validacao.js";
import { TermosProvider, cap, daProfissao, novo, termos, termosDoPerfil, trocaLiberadaEm } from "./lib/profissoes.js";
import CartaoNomes from "./components/Nomes.jsx";
import { Avatar, Carregando, Esqueleto, Folha, FolhaSemanas, GestosContext, Icone, Marca, SemanasSeguidas, Toast, querMovimento, useConfirmar } from "./components/ui.jsx";
import { FolhaCobrar } from "./components/Cobrar.jsx";
import { CartaoRetrospectiva, FolhaRetrospectiva } from "./components/Retrospectiva.jsx";
import { epocaDeRetrospectiva, retrospectiva } from "./lib/insights.js";
import { juntarSemanas, lerSemanas, registrarSemana } from "./lib/semanas.js";
import Auth from "./components/Auth.jsx";
import Onboarding from "./components/Onboarding.jsx";
import Hoje from "./telas/Hoje.jsx";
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
import JanelaNovidades from "./components/Novidades.jsx";
import { marcarNovidades, mostrarNovidades } from "./lib/novidades.js";
import { FolhaDuplicar } from "./components/Duplicar.jsx";
import { AjusteHora, ConviteHora, FolhaHoras } from "./components/Hora.jsx";
import Hora from "./telas/Hora.jsx";
import { contaDaHora, fmtHoras, horaAtiva, horasDaUltimaVez, mostrarConviteHora } from "./lib/hora.js";
import { janelaJaMostrada } from "./lib/instalar.js";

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
  const [duplicando, setDuplicando] = useState(null);
  const fecharDuplicar = useCallback(() => setDuplicando(null), []);
  // Modo "Quanto vale a sua hora?": convite (uma vez) e a pergunta das horas ao finalizar.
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
    try { await e.recarregar(); } finally { setOcultos((o) => { const n = new Set(o); n.delete(e.id); return n; }); }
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
      const daAtual = { ...dados, clientes: dados.clientes.filter(doAtual), freelas: dados.freelas.filter(doAtual), notas: dados.notas.filter(doAtual), todosFreelas: dados.freelas };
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

  const { perfil, clientes: todosClientes, freelas: todosFreelas, notas: todasNotas, pesquisasFeitas = [], admin = false } = dados;
  const T = termosDoPerfil(perfil);
  const minimoHora = horaAtiva(perfil) ? contaDaHora(perfil.hora).minimo : 0;
  // O que foi criado em outra profissão fica guardado e reaparece quando a pessoa volta para ela.
  const doAtual = daProfissao(perfil?.profissao);
  const visivel = (r) => doAtual(r) && !ocultos.has(r.id);
  const clientes = todosClientes.filter(visivel);
  const freelas = todosFreelas.filter(visivel);
  const notas = todasNotas.filter(visivel);
  const fotoGoogle = sessao.user.user_metadata?.avatar_url || sessao.user.user_metadata?.picture || "";

  if (!perfil?.nome) {
    return (
      <Onboarding nomeSugerido={sessao.user.user_metadata?.full_name || sessao.user.user_metadata?.name || ""} onConcluir={async ({ nome, tratamento, profissao, regime, clientes: novos }) => {
        await api.salvarPerfil(sb, userId, { nome, profissao, regime, ...(tratamento ? { tratamento } : {}) });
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
  const onStatus = (f, status, prazoAjuste) => otimista(f, { status, status_desde: hojeISO(), ...(prazoAjuste ? { prazo_ajuste: prazoAjuste } : {}) },
    () => api.mudarStatus(sb, f.id, status, prazoAjuste),
    () => {
      (status === "Finalizado" ? comemorar : avisar)(`Agora: ${T.status[status]}`);
      if (status === "Finalizado" && minimoHora && f.valor > 0 && !f.horas) setPedindoHoras(f);
    });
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

  // Esconde na hora, mostra "Desfazer" e só apaga depois de alguns segundos.
  async function excluirComDesfazer(id, texto, acao) {
    await concluirExclusao(); // uma exclusão de cada vez
    setOcultos((o) => new Set(o).add(id));
    const desfazer = () => {
      if (exclusao.current?.id !== id) return;
      clearTimeout(exclusao.current.timer);
      exclusao.current = null;
      setOcultos((o) => { const n = new Set(o); n.delete(id); return n; });
      avisar("Pronto, voltou");
    };
    exclusao.current = { id, acao, recarregar: carregar, timer: setTimeout(() => concluirExclusao(), 6000) };
    avisar(texto, false, { acao: { rotulo: "Desfazer", fn: desfazer } });
  }

  function onExcluirProjeto(f) {
    ir("/projetos", { substituir: true });
    return excluirComDesfazer(f.id, `${cap(T.item)} excluíd${T.g}`, () => api.excluirFreela(sb, f.id));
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
    return excluirComDesfazer(c.id, `${c.nome} excluído. Os ${T.itens} continuam.`, () => api.excluirCliente(sb, c.id));
  }

  async function salvarProjeto(f) {
    const primeiro = !f.id && todosFreelas.length === 0;
    const r = await executar(() => api.salvarFreela(sb, f), f.id ? "Alterações salvas" : `${cap(T.item)} adicionad${T.g}`);
    if (!r) return false;
    if (primeiro) setPrimeiroFeito(true);
    if (f.id) voltar(`/projeto/${f.id}`);
    else ir(r?.id ? `/projeto/${r.id}` : "/projetos", { substituir: true });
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
    try { itens = linhasParaFreelas(lerCSV(await file.text())); }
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
  const abaAtiva = { projeto: "projetos", novo: "projetos", cliente: "clientes", nota: "notas", hora: "dinheiro", perfil: "" }[tela] ?? tela;
  const abaCelular = abaAtiva === "notas" ? "dinheiro" : abaAtiva;
  const subtela = ["projeto", "novo", "cliente", "perfil", "nota", "painel", "hora"].includes(tela);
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
  if (tela === "projetos") conteudo = <Projetos key={rota.params.f || "p"} freelas={freelas} clientes={clientes} clientesPorId={clientesPorId} filtroInicial={rota.params.f} onPago={onPago} onDuplicar={setDuplicando} />;
  else if (tela === "projeto" && acao === "editar") conteudo = freela
    ? <FormProjeto key={freela.id} inicial={freela} comHoras={!!minimoHora} clientes={clientes} onNovoCliente={novoCliente} onSalvar={salvarProjeto} />
    : <Projeto f={null} />;
  else if (tela === "projeto") conteudo = <Projeto f={freela} cliente={clientesPorId[freela?.client_id]} nota={notasPorId[freela?.nota_id]} onStatus={onStatus} onPago={onPago} onNF={onNF} onExcluir={onExcluirProjeto} onDuplicar={setDuplicando} onCobrar={setCobrando} minimoHora={minimoHora} onHoras={setPedindoHoras} />;
  else if (tela === "novo") conteudo = <FormProjeto key={rota.params.primeiro ? "primeiro" : "novo"} primeiro={!!rota.params.primeiro} comHoras={!!minimoHora} clientes={clientes} clienteSugerido={rota.params.cliente} onNovoCliente={novoCliente} onSalvar={salvarProjeto} />;
  else if (tela === "notas") conteudo = <Notas notas={notas} freelas={freelas} clientesPorId={clientesPorId} onExportar={() => setExportando(true)} />;
  else if (tela === "nota") conteudo = id === "nova" || notasPorId[id]
    ? <FormNota key={id} nota={notasPorId[id]} freelas={freelas} clientes={clientes} clientesPorId={clientesPorId} clienteSugerido={rota.params.cliente} onSalvar={salvarNota} onExcluir={excluirNota} />
    : <Notas notas={notas} freelas={freelas} clientesPorId={clientesPorId} onExportar={() => setExportando(true)} />;
  else if (tela === "dinheiro") conteudo = <Dinheiro freelas={freelas} todosFreelas={todosFreelas} clientes={clientes} clientesPorId={clientesPorId} onPago={onPago}
    regime={perfil.regime} onRegime={(regime) => executar(() => api.salvarPerfil(sb, userId, { regime }), "Salvo")}
    onRetrospectiva={setRetroAno} hora={minimoHora ? perfil.hora : null}
    meta={perfil.meta} onMeta={(meta) => executar(() => api.salvarPerfil(sb, userId, { meta }), meta ? "Meta salva" : "Meta tirada")} />;
  else if (tela === "hora") conteudo = <Hora hora={perfil.hora} freelas={freelas} todosFreelas={todosFreelas} clientesPorId={clientesPorId} onInformar={setPedindoHoras}
    onSalvar={(hora) => salvarModoHora(hora, "Conta feita")} />;
  else if (tela === "clientes") conteudo = <Clientes clientes={clientes} freelas={freelas} onNovo={() => setFolhaCliente({})} />;
  else if (tela === "cliente") conteudo = <Cliente c={clientesPorId[id]} freelas={freelas} clientesPorId={clientesPorId} onEditar={(c) => setFolhaCliente(c)} onPago={onPago} minimoHora={minimoHora} />;
  else if (tela === "painel" && admin) conteudo = <Painel sb={sb} perfil={perfil} onAviso={avisar} />;
  else if (tela === "perfil") conteudo = (
    <Perfil perfil={perfil} email={sessao.user.email} fotoGoogle={fotoGoogle} tema={tema} onTema={onTema} onAviso={avisar} onExportarPeriodo={() => setExportando(true)}
      onSalvar={(p) => executar(() => api.salvarPerfil(sb, userId, p), "Perfil salvo")} onTrocarProfissao={trocarProfissao}
      onExportar={exportar} onImportar={() => arquivo.current?.click()} onApagarDados={apagarDados} onExcluirConta={excluirConta} onSair={sairDaConta} onFeedback={abrirFeedback} admin={admin}
      cofre={<CartaoSeguranca />}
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
    conteudo = <Hoje perfil={perfil} freelas={freelas} clientesPorId={clientesPorId} onPago={onPago} onImportar={() => arquivo.current?.click()}
      semanas={freelas.length > 0 && <SemanasSeguidas seq={semanas} onAbrir={() => setVerSemanas(true)} />}
      destaque={cartaoPesquisa || cartaoRetro || <CartaoInstalar />} />;
  }

  const reserva = tela === "cliente" ? "/clientes" : tela === "perfil" || tela === "painel" ? "/hoje" : tela === "nota" ? "/notas" : tela === "hora" ? "/dinheiro" : acao === "editar" ? `/projeto/${id}` : "/projetos";

  const gestos = { onPago, onAvancar: (f, status) => onStatus(f, status), onCobrar: setCobrando };

  return (
    <TermosProvider value={T}>
    <GestosContext.Provider value={gestos}>
    <div className="app">
      <aside className="lateral">
        <Marca onClick={() => ir("/hoje")} />
        <button type="button" className="botao" onClick={() => ir("/novo")}><Icone nome="mais" /> {novo(T)}</button>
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
        <button type="button" className="mais" aria-label={novo(T)} onClick={(e) => { crescerDoBotao(e.currentTarget); ir("/novo"); }}><Icone nome="mais" /></button>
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
      {novidades === "nao" && !pesquisaAberta && !feedbackAberto && <JanelaInstalar />}
      {novidades === "nao" && !conviteRespondido && tela === "hoje" && !pesquisaAberta && !feedbackAberto && mostrarConviteHora(perfil) && (
        <ConviteHora tratamento={perfil.tratamento} instalarJaVista={instalarJaVista.current} onAceitar={() => responderConvite(true)} onRecusar={() => responderConvite(false)} />
      )}
      {pedindoHoras && minimoHora > 0 && (
        <FolhaHoras key={pedindoHoras.id} f={pedindoHoras} sugestao={horasDaUltimaVez(freelas, pedindoHoras)} minimo={minimoHora} onSalvar={salvarHoras} onFechar={fecharHoras} />
      )}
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
            <li><b>Perto do prazo,</b> {T.g === "a" ? "ela" : "ele"} aparece em Hoje para você não esquecer.</li>
            <li><b>Quando entregar,</b> arraste o cartão para o lado ou toque nele para avançar a etapa.</li>
            <li><b>Quando o dinheiro cair,</b> toque em “Recebi” e o app soma tudo para você.</li>
          </ul>
          <div className="botoes pilha"><button type="button" className="botao" data-fechar onClick={() => setPrimeiroFeito(false)}>Entendi</button></div>
        </Folha>
      )}
      {janelaConfirmar}
      {crescer && <div className="cresce-veu" style={crescer} aria-hidden="true" />}
      <Toast toast={toast} />
    </div>
    </GestosContext.Provider>
    </TermosProvider>
  );
}
