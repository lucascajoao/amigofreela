import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase as clientePadrao } from "./lib/supabase.js";
import * as api from "./lib/api.js";
import { gerarCSV, lerCSV, linhasParaFreelas } from "./lib/csv.js";
import { diasDeTeste, primeiroNome } from "./lib/prazos.js";
import { C, CORES_CLIENTE, CSS, S } from "./styles.js";
import { Splash, Toast } from "./components/ui.jsx";
import Auth from "./components/Auth.jsx";
import Onboarding from "./components/Onboarding.jsx";
import { Clientes, Financeiro, Inicio, Lista, Prazos } from "./components/views.jsx";
import { ClienteModal, FormFreela, Perfil } from "./components/forms.jsx";

const ABAS = [
  ["inicio", "◈", "Início"],
  ["prazos", "◷", "Prazos"],
  ["financeiro", "R$", "Financeiro"],
  ["clientes", "⬡", "Clientes"],
  ["lista", "≡", "Lista"],
];

export default function App({ sb = clientePadrao }) {
  const [sessao, setSessao] = useState(undefined); // undefined = ainda verificando
  const [recuperando, setRecuperando] = useState(false);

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
  if (sessao === undefined) return <><style>{CSS}</style><Splash /></>;
  if (recuperando && sessao) return <><style>{CSS}</style><NovaSenha sb={sb} onPronto={() => setRecuperando(false)} /></>;
  if (!sessao) return <><style>{CSS}</style><Auth sb={sb} /></>;
  return <><style>{CSS}</style><Principal sb={sb} sessao={sessao} /></>;
}

function SemConfiguracao() {
  return (
    <div style={{ ...S.center, background: C.bg, color: C.text, fontFamily: "sans-serif", textAlign: "center" }}>
      <style>{CSS}</style>
      <h1 style={{ fontSize: 20 }}>Falta configurar o Supabase</h1>
      <p style={{ color: C.sub2, maxWidth: 340, lineHeight: 1.5 }}>
        Cadastre VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY nas variáveis de ambiente da Vercel e publique de novo.
      </p>
    </div>
  );
}

function NovaSenha({ sb, onPronto }) {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState(false);
  async function salvar(e) {
    e.preventDefault();
    if (senha.length < 6) return setErro("A senha precisa ter pelo menos 6 caracteres.");
    try { await api.definirNovaSenha(sb, senha); setOk(true); setTimeout(onPronto, 1200); }
    catch (err) { setErro(api.traduzErro(err)); }
  }
  return (
    <div style={{ ...S.root, justifyContent: "center", padding: 24 }}>
      <form onSubmit={salvar} style={{ maxWidth: 380, width: "100%", margin: "0 auto" }}>
        <h1 style={{ fontFamily: "'Playfair Display',serif", fontSize: 22, marginBottom: 16 }}>Criar nova senha</h1>
        <input style={{ ...S.input, marginBottom: 14 }} type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Mínimo de 6 caracteres" />
        {erro && <div role="alert" style={S.errorBox}>{erro}</div>}
        {ok && <div role="status" style={S.okBox}>Senha atualizada.</div>}
        <button type="submit" style={S.saveBtn}>Salvar senha</button>
      </form>
    </div>
  );
}

function Principal({ sb, sessao }) {
  const userId = sessao.user.id;
  const [dados, setDados] = useState(null);
  const [erroCarga, setErroCarga] = useState("");
  const [aba, setAba] = useState("inicio");
  const [tela, setTela] = useState(null); // { tipo: "freela" | "perfil", payload }
  const [filtroLista, setFiltroLista] = useState(null);
  const [clienteModal, setClienteModal] = useState(null);
  const resolverNovoCliente = useRef(null);
  const [toast, setToast] = useState(null);

  const avisar = useCallback((texto, erro = false) => {
    setToast({ texto, erro });
    setTimeout(() => setToast(null), erro ? 5000 : 2400);
  }, []);

  const carregar = useCallback(async () => {
    try {
      setDados(await api.carregarTudo(sb, userId));
      setErroCarga("");
    } catch (err) {
      setErroCarga(api.traduzErro(err));
    }
  }, [sb, userId]);

  useEffect(() => { carregar(); }, [carregar]);

  // Executa uma ação, mostra o erro real se falhar e recarrega os dados.
  async function executar(acao, sucesso) {
    try {
      const r = await acao();
      await carregar();
      if (sucesso) avisar(typeof sucesso === "function" ? sucesso(r) : sucesso);
      return r ?? true;
    } catch (err) {
      console.error(err);
      avisar(api.traduzErro(err), true);
      return false;
    }
  }

  const clientesPorId = useMemo(() => Object.fromEntries((dados?.clientes || []).map((c) => [c.id, c])), [dados]);

  if (erroCarga) {
    return (
      <div style={{ ...S.center, color: C.text }}>
        <div style={S.errorBox}>Não foi possível carregar seus dados: {erroCarga}</div>
        <button type="button" style={{ ...S.saveBtn, maxWidth: 300 }} onClick={carregar}>Tentar de novo</button>
        <button type="button" style={S.linkBtn} onClick={() => api.sair(sb)}>Sair</button>
      </div>
    );
  }
  if (!dados) return <Splash texto="Carregando seus projetos…" />;

  const { perfil, clientes, freelas } = dados;

  if (!perfil?.nome) {
    return (
      <Onboarding onConcluir={async ({ nome, whatsapp, clientes: novos }) => {
        await api.salvarPerfil(sb, userId, { nome, whatsapp });
        for (const c of novos) await api.salvarCliente(sb, c);
        await carregar();
      }} />
    );
  }

  const nome = primeiroNome(perfil.nome);
  const dias = diasDeTeste(perfil.trial_ends_at);

  function abrirFreela(f) { setTela({ tipo: "freela", payload: f || {} }); }
  function voltar() { setTela(null); }
  function irLista(filtro) { setFiltroLista(filtro); setAba("lista"); }

  function novoCliente() {
    return new Promise((resolve) => { resolverNovoCliente.current = resolve; setClienteModal({}); });
  }
  function fecharClienteModal(resultado = null) {
    resolverNovoCliente.current?.(resultado);
    resolverNovoCliente.current = null;
    setClienteModal(null);
  }

  async function exportar() {
    const csv = gerarCSV(freelas, clientesPorId);
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `amigofreela-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
    avisar("Planilha exportada");
  }

  async function importar(arquivo) {
    let itens;
    try { itens = linhasParaFreelas(lerCSV(await arquivo.text())); }
    catch (err) { return avisar(err.message, true); }
    if (!itens.length) return avisar("Nenhum projeto encontrado na planilha.", true);
    if (!window.confirm(`Importar ${itens.length} projeto${itens.length > 1 ? "s" : ""}?`)) return;
    const ok = await executar(() => api.importarFreelas(sb, itens, clientes, CORES_CLIENTE),
      (r) => `${r.projetos} projetos importados${r.clientesNovos ? `, ${r.clientesNovos} clientes novos` : ""}`);
    if (ok) voltar();
  }

  const titulo = tela?.tipo === "perfil" ? "Seu perfil" : tela?.tipo === "freela" ? (tela.payload.id ? "Editar projeto" : "Novo projeto") : ABAS.find((a) => a[0] === aba)[2];

  return (
    <div style={S.root}>
      <header style={S.header}>
        {tela
          ? <button type="button" style={S.iconBtn} onClick={voltar} aria-label="Voltar">←</button>
          : <button type="button" style={S.avatar} onClick={() => setTela({ tipo: "perfil" })} aria-label="Abrir perfil">{perfil.nome.slice(0, 2).toUpperCase()}</button>}
        <span style={S.headerTitle}>{titulo}</span>
        {tela ? <span style={{ width: 36 }} /> : <button type="button" style={S.addBtn} onClick={() => abrirFreela()} aria-label="Novo projeto">＋</button>}
      </header>
      {!tela && perfil.plano === "trial" && dias !== null && (
        <div style={S.trialBar}>Teste grátis · {dias} dia{dias !== 1 ? "s" : ""} restante{dias !== 1 ? "s" : ""}</div>
      )}

      <main style={S.main}>
        {tela?.tipo === "perfil" && (
          <Perfil perfil={perfil} email={sessao.user.email}
            onSalvar={(p) => executar(() => api.salvarPerfil(sb, userId, p), "Perfil salvo")}
            onExportar={exportar} onImportar={importar}
            onApagarDados={async () => { if (await executar(() => api.apagarMeusDados(sb), "Dados apagados")) voltar(); }}
            onSair={() => api.sair(sb)} />
        )}
        {tela?.tipo === "freela" && (
          <FormFreela key={tela.payload.id || "novo"} inicial={tela.payload} clientes={clientes} onNovoCliente={novoCliente}
            onSalvar={async (f) => { const ok = await executar(() => api.salvarFreela(sb, f), f.id ? "Projeto atualizado" : "Projeto adicionado"); if (ok) voltar(); return ok; }}
            onExcluir={async (id) => { if (await executar(() => api.excluirFreela(sb, id), "Projeto excluído")) voltar(); }} />
        )}
        {!tela && aba === "inicio" && <Inicio nome={nome} freelas={freelas} clientesPorId={clientesPorId} onOpen={abrirFreela} onTogglePago={(f) => executar(() => api.marcarPago(sb, f.id, !f.pago))} onIrLista={irLista} onNovo={() => abrirFreela()} />}
        {!tela && aba === "prazos" && <Prazos freelas={freelas} clientesPorId={clientesPorId} onOpen={abrirFreela} onTogglePago={(f) => executar(() => api.marcarPago(sb, f.id, !f.pago))} />}
        {!tela && aba === "financeiro" && <Financeiro freelas={freelas} clientesPorId={clientesPorId} />}
        {!tela && aba === "clientes" && <Clientes freelas={freelas} clientes={clientes} onOpen={abrirFreela} onEditarCliente={(c) => setClienteModal(c)} onNovoCliente={() => setClienteModal({})} />}
        {!tela && aba === "lista" && <Lista key={JSON.stringify(filtroLista)} freelas={freelas} clientes={clientes} clientesPorId={clientesPorId} filtroInicial={filtroLista} onOpen={abrirFreela} onTogglePago={(f) => executar(() => api.marcarPago(sb, f.id, !f.pago))} />}
      </main>

      {!tela && (
        <nav style={S.nav}>
          {ABAS.map(([k, icone, rotulo]) => (
            <button type="button" key={k} aria-label={rotulo} style={{ ...S.navBtn, ...(aba === k ? S.navActive : {}) }} onClick={() => { setAba(k); if (k !== "lista") setFiltroLista(null); }} aria-current={aba === k ? "page" : undefined}>
              <span aria-hidden="true" style={{ fontSize: 16, fontWeight: 700 }}>{icone}</span>
              <span style={{ fontSize: 11 }}>{rotulo}</span>
            </button>
          ))}
        </nav>
      )}

      {clienteModal && (
        <ClienteModal inicial={clienteModal}
          onSalvar={async (c) => {
            const r = await executar(() => api.salvarCliente(sb, c), c.id ? "Cliente atualizado" : "Cliente adicionado");
            if (r) fecharClienteModal(c.id ? null : r);
            return r;
          }}
          onExcluir={async (id) => { if (await executar(() => api.excluirCliente(sb, id), "Cliente excluído")) fecharClienteModal(); }}
          onFechar={() => fecharClienteModal()} />
      )}
      <Toast toast={toast} />
    </div>
  );
}
