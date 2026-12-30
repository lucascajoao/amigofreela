// Painel do beta: só aparece para administradores (o banco também confere).
// Lista de espera, feedbacks, pesquisas, erros e números gerais.
import { useCallback, useEffect, useMemo, useState } from "react";
import * as api from "../lib/api.js";
import { primeiroNome } from "../lib/prazos.js";
import { baixarCSV } from "../lib/relatorios.js";
import { Chip, Icone } from "../components/ui.jsx";
import { TIPOS_FEEDBACK } from "./Feedback.jsx";
import PainelDM from "./PainelDM.jsx";
import { SEMANAS_DESCONTO, semanaDe, sequenciaNoBeta } from "../lib/semanas.js";

const PROFISSAO = { freela: "Freelancer", servicos: "Serviços", saude: "Saúde", psicologia: "Psicologia", aulas: "Aulas", outra: "Outra" };
const TIPO = Object.fromEntries(TIPOS_FEEDBACK.map(([k, r]) => [k, r]));
const quando = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");
const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0);

function numeroWhatsapp(w) {
  const d = String(w || "").replace(/\D/g, "");
  if (!d) return "";
  return d.startsWith("55") && d.length >= 12 ? d : `55${d}`;
}

export function mensagemConvite({ nome, email }, remetente, endereco) {
  return `Oi, ${primeiroNome(nome)}! Aqui é ${remetente}, do AmigoFreela. Seu acesso ao beta foi liberado. `
    + `Para entrar: ${endereco} e use o email ${email} (se for Gmail, dá para entrar direto com o Google). `
    + `Qualquer dúvida ou ideia, é só me chamar aqui ou usar o botão "Dar feedback" dentro do app. Obrigado por testar!`;
}

export default function Painel({ sb, perfil, onAviso }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState("");
  const [aba, setAba] = useState("espera");

  const carregar = useCallback(async () => {
    try { setDados(await api.carregarPainel(sb)); setErro(""); }
    catch (err) { setErro(api.traduzErro(err)); }
  }, [sb]);
  useEffect(() => { carregar(); }, [carregar]);
  // Voltou para o app (outra aba, celular desbloqueado): busca os pedidos novos sozinho.
  useEffect(() => {
    const ver = () => { if (document.visibilityState === "visible") carregar(); };
    document.addEventListener("visibilitychange", ver);
    window.addEventListener("focus", ver);
    return () => { document.removeEventListener("visibilitychange", ver); window.removeEventListener("focus", ver); };
  }, [carregar]);

  async function agir(fn, ok) {
    try { await fn(); await carregar(); if (ok) onAviso(ok); }
    catch (err) { onAviso(api.traduzErro(err), true); }
  }

  if (erro) return <div className="aviso" role="alert">Não foi possível abrir o painel: {erro}. Confira se a migração v8 já foi rodada no Supabase.</div>;
  if (!dados) return <p className="vazio">Carregando o painel…</p>;

  const pendentes = dados.pedidos.filter((p) => p.status === "pendente").length;
  const novos = dados.feedbacks.filter((f) => f.status === "novo").length;
  const ABAS = [
    ["contas", "Contas do beta", dados.contas ? dados.contas.filter((c) => resumoConta(c).situacao === "parado").length : null],
    ["emails", "E-mails", null],
    ["dm", "DM do beta", dados.dm?.falhas?.length || null],
    ["espera", "Lista de espera", pendentes],
    ["feedbacks", "Feedbacks", novos],
    ["pesquisas", "Pesquisas", dados.pesquisas.length],
    ["erros", "Erros", dados.erros.length],
    ["numeros", "Números", null],
  ];

  return (
    <>
      <header className="cabeca">
        <p className="olho">só você vê esta área</p>
        <h1 className="titulo">Painel do beta</h1>
      </header>
      <div className="chips rolar painel-abas" role="group" aria-label="Seções do painel">
        {ABAS.map(([k, r, n]) => <Chip key={k} ativo={aba === k} onClick={() => setAba(k)}>{r}{n ? <b> {n}</b> : null}</Chip>)}
      </div>
      {aba === "contas" && <ContasBeta contas={dados.contas} />}
      {aba === "emails" && dados.novidades && <Novidades sb={sb} dados={dados.novidades} agir={agir} />}
      {aba === "emails" && <EmailsAuto sb={sb} dados={dados.emailsAuto} agir={agir} />}
      {aba === "dm" && <PainelDM sb={sb} dados={dados.dm} agir={agir} />}
      {aba === "espera" && <ListaEspera sb={sb} leva={dados.leva} pedidos={dados.pedidos} comConta={dados.resumo.emails_com_conta || []} remetente={primeiroNome(perfil.nome)} agir={agir} />}
      {aba === "feedbacks" && <Feedbacks feedbacks={dados.feedbacks} agir={agir} sb={sb} />}
      {aba === "pesquisas" && <Pesquisas pesquisas={dados.pesquisas} />}
      {aba === "erros" && <Erros erros={dados.erros} agir={agir} sb={sb} />}
      {aba === "numeros" && <Numeros resumo={dados.resumo} pedidos={dados.pedidos} feedbacks={dados.feedbacks} site={dados.site} />}
    </>
  );
}

// ── Lista de espera ──────────────────────────────────────────────────────────
function CartaoLeva({ sb, leva, agir }) {
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState("");
  const [vagas, setVagas] = useState("");
  const [erro, setErro] = useState("");
  function abrir() { setNome(leva?.nome || ""); setVagas(String(leva?.vagas || 30)); setErro(""); setEditando(true); }
  async function salvar(nova) {
    const n = parseInt(vagas, 10);
    if (!nome.trim()) return setErro("Dê um nome para a leva (ex.: janeiro).");
    if (!(n >= 1 && n <= 1000)) return setErro("O número de vagas vai de 1 a 1000.");
    setEditando(false);
    await agir(() => api.salvarLeva(sb, nome.trim().slice(0, 40), n, nova), nova ? `Leva de ${nome.trim()} aberta, com ${n} vagas livres` : "Leva atualizada");
  }
  return (
    <div className="painel-leva">
      {leva ? (
        <p><b>Leva de {leva.nome}:</b> {leva.aprovados} de {leva.vagas} vagas preenchidas {leva.cheia ? "(lotada: o site já convida para a próxima)" : `(o site mostra "${leva.restantes === 1 ? "resta 1 vaga" : `restam ${leva.restantes}`}")`}</p>
      ) : <p>Nenhuma leva aberta: o site mostra só “vagas limitadas”.</p>}
      <p className="dica-pequena">As vagas só diminuem quando você aprova alguém.</p>
      {!editando && <button type="button" className="ligacao" onClick={abrir}>Mudar vagas ou abrir nova leva</button>}
      {editando && (
        <div className="form painel-leva-form">
          <div className="duas">
            <label className="campo"><span>Nome da leva</span><input value={nome} maxLength={40} onChange={(e) => setNome(e.target.value)} /></label>
            <label className="campo"><span>Vagas</span><input type="number" inputMode="numeric" min={1} max={1000} value={vagas} onChange={(e) => setVagas(e.target.value)} /></label>
          </div>
          {erro && <div key={erro} role="alert" className="aviso">{erro}</div>}
          <div className="botoes">
            {leva && <button type="button" className="botao pequeno" onClick={() => salvar(false)}>Salvar nesta leva</button>}
            <button type="button" className={`botao pequeno ${leva ? "linha" : ""}`} onClick={() => salvar(true)}>Abrir nova leva</button>
            <button type="button" className="ligacao" onClick={() => setEditando(false)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
}

function ListaEspera({ sb, leva, pedidos, comConta, remetente, agir }) {
  const [filtro, setFiltro] = useState("pendente");
  const lista = pedidos.filter((p) => filtro === "todos" || p.status === filtro);
  const endereco = `${window.location.origin}/app`;

  function exportar() {
    const esc = (v) => { const s = String(v ?? ""); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const cab = ["Pedido em", "Nome", "Email", "WhatsApp", "Profissão", "Detalhe", "Como organiza", "Maior dificuldade", "Como conheceu", "Status"];
    const linhas = pedidos.map((p) => [quando(p.created_at), p.nome, p.email, p.whatsapp, PROFISSAO[p.profissao], p.profissao_detalhe, p.como_organiza, p.maior_dor, p.origem, p.status].map(esc).join(";"));
    baixarCSV(`amigofreela-lista-de-espera-${new Date().toISOString().slice(0, 10)}.csv`, [cab.join(";"), ...linhas].join("\n"));
  }

  return (
    <section className="painel-secao">
      <CartaoLeva sb={sb} leva={leva} agir={agir} />
      <div className="painel-filtros">
        <div className="chips" role="group" aria-label="Filtrar pedidos">
          {[["pendente", "Esperando"], ["aprovado", "Aprovados"], ["recusado", "Recusados"], ["todos", "Todos"]].map(([k, r]) => (
            <Chip key={k} ativo={filtro === k} onClick={() => setFiltro(k)}>{r} <b>{k === "todos" ? pedidos.length : pedidos.filter((p) => p.status === k).length}</b></Chip>
          ))}
        </div>
        <button type="button" className="ligacao" onClick={exportar}><Icone nome="baixar" width="16" height="16" /> Planilha</button>
      </div>
      {!lista.length && <p className="vazio">{filtro === "pendente" ? "Ninguém esperando agora." : "Nada aqui."}</p>}
      <ul className="painel-lista">
        {lista.map((p) => {
          const msg = mensagemConvite(p, remetente, endereco);
          const wpp = numeroWhatsapp(p.whatsapp);
          const entrou = comConta.includes(p.email);
          return (
            <li key={p.id} className="painel-item">
              <div className="painel-topo">
                <strong>{p.nome}</strong>
                <span className="selo-simples">{PROFISSAO[p.profissao]}{p.profissao_detalhe ? ` · ${p.profissao_detalhe}` : ""}</span>
                {p.status === "aprovado" && <span className={`selo-simples ${entrou ? "ok" : ""}`}>{entrou ? "Já criou a conta" : "Ainda não entrou"}</span>}
                <small>{quando(p.created_at)}</small>
              </div>
              <p className="painel-contato">{p.email}{p.whatsapp ? ` · ${p.whatsapp}` : ""}{p.origem ? ` · conheceu por: ${p.origem}` : ""}</p>
              {p.como_organiza && <p><b>Hoje organiza com:</b> {p.como_organiza}</p>}
              {p.maior_dor && <p><b>Maior dificuldade:</b> {p.maior_dor}</p>}
              <div className="botoes">
                {p.status !== "aprovado" && <button type="button" className="botao pequeno" onClick={() => agir(() => api.decidirPedido(sb, p.id, "aprovado"), `${primeiroNome(p.nome)} aprovado(a). O e-mail com o acesso sai sozinho em até 15 minutos (das 9h às 20h).`)}>Aprovar</button>}
                {p.status === "aprovado" && wpp && <a className="botao pequeno" href={`https://wa.me/${wpp}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">Avisar no WhatsApp</a>}
                {p.status === "aprovado" && <a className="botao pequeno linha" href={`mailto:${p.email}?subject=${encodeURIComponent("Seu acesso ao beta do AmigoFreela")}&body=${encodeURIComponent(msg)}`}>Avisar por email</a>}
                {p.status === "pendente" && <button type="button" className="ligacao" onClick={() => agir(() => api.decidirPedido(sb, p.id, "recusado"), "Pedido recusado")}>Recusar</button>}
                {p.status !== "pendente" && <button type="button" className="ligacao" onClick={() => agir(() => api.decidirPedido(sb, p.id, "pendente"), "Voltou para a espera")}>Voltar para a espera</button>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ── Contas do beta: quem está usando, quem parou e quem ganha desconto ─────────
const DIA_MS = 86400000;
const dataCurta = (iso) => (iso ? new Date(String(iso).length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "");
export const SITUACOES = [["usando", "Usando"], ["esfriando", "Esfriando"], ["parado", "Parado"]];

// Resume uma conta para o Painel. "Usando": abriu o app nos últimos 7 dias;
// "Esfriando": de 8 a 14 dias; "Parado": mais de 14 dias ou nunca.
export function resumoConta(c, agora = new Date()) {
  const dias = (c.dias || []).map((d) => String(d).slice(0, 10)).sort();
  const datas = [dias[dias.length - 1] && `${dias[dias.length - 1]}T12:00:00`, c.ultimo_trabalho, c.ultimo_login].filter(Boolean);
  const ultimo = datas.length ? new Date(Math.max(...datas.map((d) => new Date(d).getTime()))) : null;
  const semUso = ultimo ? Math.floor((agora - ultimo) / DIA_MS) : null;
  const situacao = semUso === null || semUso > 14 ? "parado" : semUso > 7 ? "esfriando" : "usando";
  const limite = new Date(agora.getTime() - 28 * DIA_MS).toISOString().slice(0, 10);
  const ultimas4 = dias.filter((d) => d > limite).length;
  const semanas = [...new Set(dias.map((d) => semanaDe(new Date(`${d}T12:00:00`))))];
  const seq = sequenciaNoBeta(semanas, agora);
  const feedbacks = Number(c.feedbacks || 0) + Number(c.pesquisas || 0);
  return {
    ultimo, semUso, situacao,
    diasPorSemana: Math.round((ultimas4 / 4) * 10) / 10,
    diasDeUso: dias.length,
    seguidas: seq.seguidas, maior: seq.maior,
    feedbacks, ganha50: feedbacks > 0, ganha70: seq.maior >= SEMANAS_DESCONTO,
  };
}

function ContasBeta({ contas }) {
  const [filtro, setFiltro] = useState("todos");
  const lista = useMemo(() => (contas || []).map((c) => ({ c, r: resumoConta(c) })), [contas]);
  if (!contas) return <p className="vazio">Rode a migração v15 no Supabase para ver as contas do beta.</p>;
  const visiveis = lista.filter(({ r }) => filtro === "todos" || (filtro === "desconto70" ? r.ganha70 : filtro === "desconto50" ? r.ganha50 : r.situacao === filtro));

  function exportar() {
    const esc = (v) => { const s = String(v ?? ""); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const cab = ["Nome", "Email", "Plano", "Profissão", "No beta desde", "Último uso", "Dias sem usar", "Situação", "Dias de uso (total)", "Dias por semana (últimas 4)", "Semanas seguidas agora", "Maior sequência no beta", "Feedbacks e pesquisas", "50%", "70%", "Trabalhos", "Clientes", "Notas"];
    const linhas = lista.map(({ c, r }) => [c.nome, c.email, c.plano, PROFISSAO[c.profissao] || c.profissao, dataCurta(c.beta_desde), r.ultimo ? dataCurta(r.ultimo.toISOString()) : "", r.semUso ?? "", r.situacao, r.diasDeUso, String(r.diasPorSemana).replace(".", ","), r.seguidas, r.maior, r.feedbacks, r.ganha50 ? "sim" : "não", r.ganha70 ? "sim" : "não", c.trabalhos, c.clientes, c.notas].map(esc).join(";"));
    baixarCSV(`amigofreela-contas-beta-${new Date().toISOString().slice(0, 10)}.csv`, [cab.join(";"), ...linhas].join("\n"));
  }

  const conta = (f) => lista.filter(({ r }) => f(r)).length;
  return (
    <section className="painel-secao">
      <p className="painel-dica">O uso conta a partir desta versão. Antes dela, o último uso vem do último login ou do último trabalho mexido.</p>
      <div className="painel-filtros">
        <div className="chips" role="group" aria-label="Filtrar contas">
          <Chip ativo={filtro === "todos"} onClick={() => setFiltro("todos")}>Todas <b>{lista.length}</b></Chip>
          {SITUACOES.map(([k, r]) => <Chip key={k} ativo={filtro === k} onClick={() => setFiltro(k)}>{r} <b>{conta((x) => x.situacao === k)}</b></Chip>)}
          <Chip ativo={filtro === "desconto50"} onClick={() => setFiltro("desconto50")}>50% <b>{conta((x) => x.ganha50)}</b></Chip>
          <Chip ativo={filtro === "desconto70"} onClick={() => setFiltro("desconto70")}>70% <b>{conta((x) => x.ganha70)}</b></Chip>
        </div>
        <button type="button" className="ligacao" onClick={exportar}><Icone nome="baixar" width="16" height="16" /> Planilha</button>
      </div>
      {!visiveis.length && <p className="vazio">Nenhuma conta aqui.</p>}
      <ul className="painel-lista">
        {visiveis.map(({ c, r }) => (
          <li key={c.id} className="painel-item">
            <div className="painel-topo">
              <strong>{c.nome || c.email}</strong>
              <span className={`selo-simples ${r.situacao === "usando" ? "ok" : ""}`}>{SITUACOES.find(([k]) => k === r.situacao)[1]}</span>
              {r.ganha50 && <span className="selo-simples">50%</span>}
              {r.ganha70 && <span className="selo-simples ok">70%</span>}
              <small>no beta desde {dataCurta(c.beta_desde)}</small>
            </div>
            <p className="painel-contato">{c.email}{c.plano !== "beta" ? ` · plano ${c.plano}` : ""}</p>
            <p><b>Último uso:</b> {r.ultimo ? `${dataCurta(r.ultimo.toISOString())} (${r.semUso === 0 ? "hoje" : r.semUso === 1 ? "ontem" : `há ${r.semUso} dias`})` : "nunca"} · <b>{String(r.diasPorSemana).replace(".", ",")}</b> dias por semana nas últimas 4</p>
            <p><b>Semanas seguidas:</b> {r.seguidas} agora, {r.maior} no máximo · <b>Feedbacks e pesquisas:</b> {r.feedbacks}</p>
            <p><b>No app:</b> {c.trabalhos} trabalhos, {c.clientes} clientes, {c.notas} notas</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ── Novidades por profissão: quem administra revisa e manda ───────────────────
const PUBLICOS = {
  freela: "Freelancer", servicos: "Serviços", aulas: "Aulas", saude: "Saúde (geral)", psicologia: "Psicologia", medicina: "Medicina",
  odontologia: "Odontologia", nutricao: "Nutrição", fisioterapia: "Fisioterapia", fonoaudiologia: "Fonoaudiologia",
};
const SITUACAO_ENVIO = { fila: "Na fila", enviado: "Enviado", falhou: "Não saiu" };

// Junta cada texto com quem recebe; os que têm gente vêm primeiro.
export function gruposDeNovidades({ textos = [], pessoas = [] }) {
  return textos
    .map((t) => ({ t, pessoas: pessoas.filter((p) => p.publico === t.publico && p.parada === t.parada) }))
    .sort((a, b) => b.pessoas.length - a.pessoas.length || a.t.publico.localeCompare(b.t.publico) || Number(a.t.parada) - Number(b.t.parada));
}
export const podeReceber = (p) => p.recebe && (!p.situacao || p.situacao === "falhou");

function Novidades({ sb, dados, agir }) {
  const [editando, setEditando] = useState(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const grupos = gruposDeNovidades(dados);
  const comGente = grupos.filter((g) => g.pessoas.length);
  const semGente = grupos.filter((g) => !g.pessoas.length);
  const vao = comGente.flatMap((g) => g.pessoas).filter(podeReceber);
  const naFila = dados.pessoas.filter((p) => p.situacao === "fila").length;
  const gente = (n) => `${n} ${n === 1 ? "pessoa" : "pessoas"}`;

  async function fazer(fn, ok) {
    if (ocupado) return;
    setOcupado(true);
    try { await agir(fn, ok); } finally { setOcupado(false); }
  }
  async function salvar(ev) {
    ev.preventDefault();
    const e = { ...editando, assunto: editando.assunto.trim(), corpo: editando.corpo.trim(), botao: editando.botao.trim() || "Abrir o AmigoFreela" };
    if (!e.assunto || !e.corpo) { setErro("Preencha assunto e texto."); return; }
    setErro("");
    await fazer(() => api.salvarNovidade(sb, e), "Texto salvo");
    setEditando(null);
  }
  function enviar() {
    if (!window.confirm(`Enviar as novidades para ${gente(vao.length)}?\n\n${vao.map((p) => p.email).join("\n")}`)) return;
    fazer(() => api.enviarNovidades(sb, dados.edicao, vao.map((p) => p.id)), "Na fila. Os e-mails saem em até 15 minutos, das 9h às 20h.");
  }

  const cartao = ({ t, pessoas }) => (
    <li key={t.id} className="painel-item">
      <div className="painel-topo">
        <strong>{PUBLICOS[t.publico] || t.publico}</strong>
        <span className="selo-simples">{t.parada ? "Conta parada" : "Usando"}</span>
        <small>{gente(pessoas.length)}</small>
      </div>
      {editando?.id === t.id ? (
        <form className="form-email-auto" onSubmit={salvar}>
          <label>Assunto<input value={editando.assunto} maxLength={150} onChange={(e) => setEditando({ ...editando, assunto: e.target.value })} /></label>
          <label>Texto (deixe uma linha em branco entre os parágrafos)<textarea rows={14} value={editando.corpo} maxLength={4000} onChange={(e) => setEditando({ ...editando, corpo: e.target.value })} /></label>
          <label>Texto do botão<input value={editando.botao} maxLength={40} onChange={(e) => setEditando({ ...editando, botao: e.target.value })} /></label>
          {erro && <p className="aviso" role="alert">{erro}</p>}
          <div className="botoes">
            <button type="submit" className="botao pequeno" disabled={ocupado}>Salvar texto</button>
            <button type="button" className="botao pequeno linha" onClick={() => { setEditando(null); setErro(""); }}>Cancelar</button>
          </div>
        </form>
      ) : (
        <>
          {pessoas.map((p) => (
            <p key={p.id} className="painel-contato">{primeiroNome(p.nome)} · {p.email}{p.recebe ? "" : " · desligou as novidades, não recebe"}{p.situacao ? ` · ${SITUACAO_ENVIO[p.situacao]}` : ""}</p>
          ))}
          <p><b>Assunto:</b> {t.assunto}</p>
          <p className="painel-corpo-email">{t.corpo}</p>
          <div className="botoes">
            <button type="button" className="botao pequeno linha" onClick={() => { setErro(""); setEditando({ ...t }); }}>Editar texto</button>
            <button type="button" className="botao pequeno linha" disabled={ocupado} onClick={() => fazer(() => api.testarNovidade(sb, t.id), "O teste chega só para você, em até 15 minutos")}>Mandar teste para mim</button>
          </div>
        </>
      )}
    </li>
  );

  return (
    <section className="painel-secao" aria-label="Novidades por profissão">
      <h2 className="painel-titulo">Novidades por profissão</h2>
      <p className="painel-dica">Cada pessoa recebe um e-mail só, o da profissão dela. Conta parada é a que está há mais de 7 dias sem abrir o app. Nada sai sem você tocar em Enviar.</p>
      <div className="botoes">
        <button type="button" className="botao" disabled={!vao.length || ocupado || !!editando} onClick={enviar}>{vao.length ? `Enviar para ${gente(vao.length)}` : "Ninguém para enviar agora"}</button>
        {naFila > 0 && <button type="button" className="ligacao" disabled={ocupado} onClick={() => fazer(() => api.cancelarNovidades(sb, dados.edicao), "Tirado da fila")}>Cancelar os {naFila} na fila</button>}
      </div>
      <ul className="painel-lista">{comGente.map(cartao)}</ul>
      {semGente.length > 0 && <details><summary>Textos sem ninguém para receber agora ({semGente.length})</summary><ul className="painel-lista">{semGente.map(cartao)}</ul></details>}
    </section>
  );
}

// ── E-mails para quem parou e pedido de feedback (o servidor manda sozinho) ───
const GATILHOS = { parado: "Parou de usar", feedback: "Pedido de feedback" };
const VAZIO_EMAIL = { nome: "", gatilho: "parado", dias: 3, assunto: "", corpo: "", botao: "Abrir o AmigoFreela", ativo: true };

function EmailsAuto({ sb, dados, agir }) {
  const [editando, setEditando] = useState(null);
  const [erro, setErro] = useState("");
  if (!dados) return <p className="vazio">Rode a migração v15 no Supabase para editar os e-mails.</p>;
  const enviados = (id) => dados.envios.filter((e) => e.email_id === id).length;
  const lista = [...dados.emails].sort((a, b) => a.gatilho.localeCompare(b.gatilho) || a.dias - b.dias);

  async function salvar(ev) {
    ev.preventDefault();
    const e = editando;
    const dias = Number(e.dias);
    if (!e.nome.trim() || !e.assunto.trim() || !e.corpo.trim()) { setErro("Preencha nome, assunto e texto."); return; }
    if (!Number.isInteger(dias) || dias < 1 || dias > 120) { setErro("Os dias vão de 1 a 120."); return; }
    setErro("");
    await agir(() => api.salvarEmailAuto(sb, { ...e, dias, nome: e.nome.trim(), assunto: e.assunto.trim(), corpo: e.corpo.trim(), botao: (e.botao || "").trim() || "Abrir o AmigoFreela" }), e.id ? "E-mail atualizado" : "E-mail criado");
    setEditando(null);
  }

  if (editando) {
    const set = (k) => (ev) => setEditando({ ...editando, [k]: ev.target.type === "checkbox" ? ev.target.checked : ev.target.value });
    return (
      <form className="painel-secao form-email-auto" onSubmit={salvar}>
        <label>Nome (só você vê)<input value={editando.nome} onChange={set("nome")} maxLength={80} /></label>
        <label>Quando vai
          <select value={editando.gatilho} onChange={set("gatilho")}>
            <option value="parado">Quem parou de usar</option>
            <option value="feedback">Pedido de feedback</option>
          </select>
        </label>
        <label>{editando.gatilho === "parado" ? "Dias sem abrir o app" : "Dias de uso no total"}<input type="number" min="1" max="120" value={editando.dias} onChange={set("dias")} /></label>
        <label>Assunto<input value={editando.assunto} onChange={set("assunto")} maxLength={150} /></label>
        <label>Texto (deixe uma linha em branco entre os parágrafos; {"{nome}"} vira o primeiro nome)
          <textarea rows={10} value={editando.corpo} onChange={set("corpo")} maxLength={4000} />
        </label>
        <label>Texto do botão<input value={editando.botao} onChange={set("botao")} maxLength={40} /></label>
        <label className="linha-check"><input type="checkbox" checked={editando.ativo} onChange={set("ativo")} /> Ligado</label>
        <p className="painel-dica">O e-mail abre com &quot;Oi, nome!&quot; e leva o botão para o app e o link de parar de receber.</p>
        {erro && <p className="aviso" role="alert">{erro}</p>}
        <div className="botoes">
          <button type="submit" className="botao">Salvar</button>
          <button type="button" className="botao linha" onClick={() => { setEditando(null); setErro(""); }}>Cancelar</button>
        </div>
      </form>
    );
  }

  return (
    <section className="painel-secao">
      <p className="painel-dica">Saem sozinhos para contas do beta, das 9h às 20h: no máximo um e-mail do AmigoFreela por dia e nunca dois destes em menos de 3 dias. Cada e-mail ligado vai uma vez por pausa, e quem volta a usar zera a contagem. Quem desligou os lembretes em Perfil → E-mails ou clicou em parar de receber não recebe.</p>
      <div className="botoes"><button type="button" className="botao" onClick={() => setEditando({ ...VAZIO_EMAIL })}><Icone nome="mais" /> Novo e-mail</button></div>
      {!lista.length && <p className="vazio">Nenhum e-mail criado.</p>}
      <ul className="painel-lista">
        {lista.map((e) => (
          <li key={e.id} className="painel-item">
            <div className="painel-topo">
              <strong>{e.nome}</strong>
              <span className="selo-simples">{GATILHOS[e.gatilho]} · {e.dias} {e.dias === 1 ? "dia" : "dias"}</span>
              <span className={`selo-simples ${e.ativo ? "ok" : ""}`}>{e.ativo ? "Ligado" : "Desligado"}</span>
              <small>{enviados(e.id)} enviados</small>
            </div>
            <p><b>Assunto:</b> {e.assunto}</p>
            <p className="painel-corpo-email">{e.corpo}</p>
            <div className="botoes">
              <button type="button" className="botao pequeno linha" onClick={() => setEditando({ ...e })}>Editar</button>
              <button type="button" className="botao pequeno linha" onClick={() => agir(() => api.salvarEmailAuto(sb, { id: e.id, ativo: !e.ativo }), e.ativo ? "E-mail desligado" : "E-mail ligado")}>{e.ativo ? "Desligar" : "Ligar"}</button>
              <button type="button" className="ligacao" onClick={() => { if (window.confirm(`Apagar o e-mail "${e.nome}"?`)) agir(() => api.excluirEmailAuto(sb, e.id), "E-mail apagado"); }}>Apagar</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ── Feedbacks ────────────────────────────────────────────────────────────────
function Feedbacks({ feedbacks, agir, sb }) {
  const [status, setStatus] = useState("novo");
  const [tipo, setTipo] = useState("");
  const lista = feedbacks.filter((f) => (status === "todos" || f.status === status) && (!tipo || f.tipo === tipo));
  return (
    <section className="painel-secao">
      <div className="chips" role="group" aria-label="Filtrar por situação">
        {[["novo", "Novos"], ["lido", "Lidos"], ["resolvido", "Resolvidos"], ["todos", "Todos"]].map(([k, r]) => (
          <Chip key={k} ativo={status === k} onClick={() => setStatus(k)}>{r} <b>{k === "todos" ? feedbacks.length : feedbacks.filter((f) => f.status === k).length}</b></Chip>
        ))}
      </div>
      <div className="chips" role="group" aria-label="Filtrar por tipo">
        <Chip ativo={!tipo} onClick={() => setTipo("")}>Todos os tipos</Chip>
        {TIPOS_FEEDBACK.map(([k, r]) => <Chip key={k} ativo={tipo === k} onClick={() => setTipo(k)}>{r}</Chip>)}
      </div>
      {!lista.length && <p className="vazio">Nenhum feedback aqui.</p>}
      <ul className="painel-lista">
        {lista.map((f) => (
          <li key={f.id} className={`painel-item tipo-${f.tipo}`}>
            <div className="painel-topo">
              <strong>{TIPO[f.tipo]}</strong>
              <span className="selo-simples">{f.email}</span>
              <small>{quando(f.created_at)}</small>
            </div>
            <p className="painel-texto">{f.texto}</p>
            <p className="painel-contato">Tela: {f.tela || "?"} · versão {f.versao || "?"} · {f.aparelho}</p>
            <div className="botoes">
              {f.status !== "lido" && <button type="button" className="botao pequeno linha" onClick={() => agir(() => api.mudarStatusFeedback(sb, f.id, "lido"))}>Marcar como lido</button>}
              {f.status !== "resolvido" && <button type="button" className="botao pequeno linha" onClick={() => agir(() => api.mudarStatusFeedback(sb, f.id, "resolvido"))}>Resolvido</button>}
              {f.email && <a className="ligacao" href={`mailto:${f.email}?subject=${encodeURIComponent("Sobre o seu feedback no AmigoFreela")}&body=${encodeURIComponent(`\n\n— Você escreveu:\n${f.texto}`)}`}>Responder por email</a>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ── Pesquisas ────────────────────────────────────────────────────────────────
export function resumoPesquisas(lista) {
  const n = lista.length;
  const muito = lista.filter((p) => p.desapontado === "muito").length;
  const notas = lista.map((p) => p.recomenda).filter((v) => v !== null && v !== undefined);
  const promotores = notas.filter((v) => v >= 9).length;
  const detratores = notas.filter((v) => v <= 6).length;
  const pag = lista.filter((p) => p.pagaria);
  return {
    n, muito, pctMuito: pct(muito, n),
    pouco: lista.filter((p) => p.desapontado === "pouco").length,
    nada: lista.filter((p) => p.desapontado === "nada").length,
    nps: notas.length ? Math.round(((promotores - detratores) / notas.length) * 100) : null, notas: notas.length,
    pagaria: { total: pag.length, sim: pag.filter((p) => p.pagaria === "sim").length, talvez: pag.filter((p) => p.pagaria === "talvez").length, nao: pag.filter((p) => p.pagaria === "nao").length },
  };
}

function Pesquisas({ pesquisas }) {
  const [rodada, setRodada] = useState("");
  const lista = pesquisas.filter((p) => !rodada || p.rodada === rodada);
  const r = useMemo(() => resumoPesquisas(lista), [lista]);
  return (
    <section className="painel-secao">
      <div className="chips" role="group" aria-label="Filtrar por rodada">
        {[["", "Todas"], ["d7", "7 dias"], ["d21", "21 dias"]].map(([k, t]) => <Chip key={k} ativo={rodada === k} onClick={() => setRodada(k)}>{t}</Chip>)}
      </div>
      {!r.n ? <p className="vazio">Ainda sem respostas. A pesquisa aparece para cada pessoa no 7º e no 21º dia de uso.</p> : (
        <>
          <div className="placar painel-placar">
            <div><strong className={r.pctMuito >= 40 ? "tom-feito" : "tom-cobrar"}>{r.pctMuito}%</strong><span>muito desapontados</span></div>
            <div><strong>{r.nps === null ? "–" : r.nps}</strong><span>NPS ({r.notas} notas)</span></div>
            <div><strong>{r.n}</strong><span>respostas</span></div>
          </div>
          <p className="dica-pequena">
            <b>Como ler:</b> se 40% ou mais disserem que ficariam “muito desapontados” sem o app, é sinal forte de que ele resolve um problema real
            (hoje: {r.muito} muito, {r.pouco} um pouco, {r.nada} tanto faz). NPS acima de 30 é bom; acima de 50, ótimo.
          </p>
          {r.pagaria.total > 0 && (
            <p className="dica-pequena"><b>Assinaria por R$ 16,90/mês?</b> {r.pagaria.sim} sim ({pct(r.pagaria.sim, r.pagaria.total)}%), {r.pagaria.talvez} talvez, {r.pagaria.nao} não.</p>
          )}
          <ul className="painel-lista">
            {lista.map((p) => (
              <li key={p.id} className="painel-item">
                <div className="painel-topo">
                  <strong>{{ muito: "Muito desapontado", pouco: "Um pouco", nada: "Tanto faz" }[p.desapontado]}</strong>
                  <span className="selo-simples">{p.rodada === "d7" ? "7 dias" : "21 dias"}</span>
                  {p.recomenda !== null && <span className="selo-simples">nota {p.recomenda}</span>}
                  {p.pagaria && <span className="selo-simples">assinaria: {{ sim: "sim", talvez: "talvez", nao: "não" }[p.pagaria]}</span>}
                  <small>{p.email} · {quando(p.created_at)}</small>
                </div>
                {p.beneficio && <p><b>De melhor:</b> {p.beneficio}</p>}
                {p.melhorar && <p><b>Melhoraria:</b> {p.melhorar}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

// ── Erros ────────────────────────────────────────────────────────────────────
export function agruparErros(erros) {
  const grupos = new Map();
  for (const e of erros) {
    const g = grupos.get(e.mensagem) || { mensagem: e.mensagem, ids: [], pessoas: new Set(), versoes: new Set(), ultimo: e, total: 0 };
    g.ids.push(e.id); g.pessoas.add(e.user_id); g.versoes.add(e.versao); g.total++;
    if (e.created_at > g.ultimo.created_at) g.ultimo = e;
    grupos.set(e.mensagem, g);
  }
  return [...grupos.values()].sort((a, b) => b.total - a.total);
}

function Erros({ erros, agir, sb }) {
  const grupos = agruparErros(erros);
  return (
    <section className="painel-secao">
      <p className="dica-pequena">Erros que aconteceram no aparelho de alguém, enviados sozinhos. Repetidos ficam agrupados. Depois de corrigir, apague o grupo.</p>
      {!grupos.length && <p className="vazio">Nenhum erro registrado. Ótimo sinal.</p>}
      <ul className="painel-lista">
        {grupos.map((g) => (
          <li key={g.mensagem} className="painel-item tipo-problema">
            <div className="painel-topo">
              <strong className="painel-mono">{g.mensagem}</strong>
              <span className="selo-simples">{g.total}× · {g.pessoas.size} {g.pessoas.size === 1 ? "pessoa" : "pessoas"}</span>
              <small>último: {quando(g.ultimo.created_at)}</small>
            </div>
            <p className="painel-contato">Tela: {g.ultimo.tela || "?"} · versões: {[...g.versoes].join(", ")} · {g.ultimo.aparelho}</p>
            {g.ultimo.detalhe && <details><summary>Detalhe técnico</summary><pre className="painel-mono">{g.ultimo.detalhe}</pre></details>}
            <div className="botoes">
              <button type="button" className="ligacao" onClick={() => agir(() => api.limparErros(sb, g.ids), "Grupo apagado")}>Apagar este grupo</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ── Números ──────────────────────────────────────────────────────────────────
function Numeros({ resumo, pedidos, feedbacks, site = [] }) {
  const porProf = resumo.por_profissao || {};
  const funil = api.funilDoSite(site);
  const visitas = funil.total.visita;
  return (
    <section className="painel-secao">
      <div className="placar painel-placar">
        <div><strong>{resumo.contas ?? 0}</strong><span>contas</span></div>
        <div><strong>{resumo.com_projeto ?? 0}</strong><span>já cadastraram algo</span></div>
        <div><strong>{resumo.ativos_7d ?? 0}</strong><span>ativos nos últimos 7 dias</span></div>
      </div>
      <div className="placar painel-placar">
        <div><strong>{pedidos.filter((p) => p.status === "pendente").length}</strong><span>esperando aprovação</span></div>
        <div><strong>{pedidos.filter((p) => p.status === "aprovado").length}</strong><span>aprovados</span></div>
        <div><strong>{feedbacks.length}</strong><span>feedbacks</span></div>
      </div>
      <h2 className="painel-sub">Site nos últimos 30 dias</h2>
      {visitas === 0
        ? <p className="vazio">Ainda sem visitas contadas. Os números começam a aparecer a partir desta versão.</p>
        : <>
            <ul className="painel-barras" aria-label="Do site ao pedido">
              {api.PASSOS_SITE.map(([k, rotulo]) => (
                <li key={k}><span>{rotulo}</span><i style={{ width: `${pct(funil.total[k], visitas)}%` }} /><b>{funil.total[k]}</b></li>
              ))}
            </ul>
            <p className="painel-dica">De cada 100 visitas, {pct(funil.total.enviou, visitas)} viraram pedido. Contamos só números, sem cookies e sem saber quem é quem.</p>
            <h3 className="painel-sub">De onde vieram</h3>
            <ul className="painel-barras">
              {funil.origens.map(([o, n]) => <li key={o}><span>{o}</span><i style={{ width: `${pct(n, visitas)}%` }} /><b>{n}</b></li>)}
            </ul>
            <p className="painel-dica">Para saber a origem, divulgue links com ?ref=, por exemplo <b>amigofreela.com.br/?ref=linkedin</b> ou <b>?ref=whatsapp</b>.</p>
          </>}
      <h2 className="painel-sub">Contas por profissão</h2>
      <ul className="painel-barras">
        {Object.entries(porProf).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
          <li key={k}><span>{PROFISSAO[k] || k}</span><i style={{ width: `${pct(n, resumo.contas)}%` }} /><b>{n}</b></li>
        ))}
      </ul>
    </section>
  );
}
