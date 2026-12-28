import { useRef, useState } from "react";
import { diasDeTeste } from "../lib/prazos.js";
import { ir } from "../lib/rota.js";
import { reduzirFoto } from "../lib/foto.js";
import { LISTA_PROFISSOES, REGIMES, trocaLiberadaEm, useTermos } from "../lib/profissoes.js";
import { TRATAMENTOS } from "../lib/hora.js";
import { Avatar, Campo, Girando, Icone } from "../components/ui.jsx";
import { PRECOS } from "../lib/precos.js";

const TEMAS = [
  ["papel", "Claro", "#f4ecdf", "#2b1d12", "#c95a12"],
  ["noite", "Escuro", "#15110d", "#f6eee3", "#f5a03a"],
];

export default function Perfil({ perfil, email, fotoGoogle, tema, onTema, onAviso, onExportarPeriodo, onSalvar, onTrocarProfissao, onExportar, onImportar, onApagarDados, onExcluirConta, onSair, onFeedback, admin, cofre, lembretes, emails, nomes, hora }) {
  const [nome, setNome] = useState(perfil?.nome || "");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const dias = diasDeTeste(perfil?.trial_ends_at);
  const T = useTermos();
  const liberaEm = trocaLiberadaEm(perfil, Date.now(), admin);
  const arquivoFoto = useRef(null);
  const [enviandoFoto, setEnviandoFoto] = useState(false);

  async function trocarFoto(arquivo) {
    setEnviandoFoto(true);
    try { await onSalvar({ foto: await reduzirFoto(arquivo) }); }
    catch (err) { onAviso?.(err.message, true); }
    setEnviandoFoto(false);
  }

  async function salvar(e) {
    e.preventDefault();
    setErro("");
    setSalvando(true);
    await onSalvar({ nome: nome.trim().slice(0, 120) });
    setSalvando(false);
  }

  return (
    <div style={{ maxWidth: "40rem" }}>
      <header className="cabeca perfil-cabeca">
        <div className="foto-perfil">
          <Avatar perfil={perfil} fotoGoogle={fotoGoogle} grande />
          <div className="botoes">
            <button type="button" className="botao pequeno linha" onClick={() => arquivoFoto.current?.click()} disabled={enviandoFoto}>
              <Icone nome="camera" /> {enviandoFoto ? "Enviando…" : perfil?.foto ? "Trocar foto" : "Pôr foto"}
            </button>
            {perfil?.foto && <button type="button" className="ligacao" onClick={() => onSalvar({ foto: "" })}>Tirar foto</button>}
          </div>
          <input ref={arquivoFoto} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) trocarFoto(f); }} />
        </div>
        <p className="olho">{email}</p>
        <h1 className="titulo">Perfil</h1>
      </header>

      <form className="form" onSubmit={salvar}>
        <Campo rotulo="Seu nome"><input value={nome} autoComplete="name" onChange={(e) => setNome(e.target.value)} /></Campo>
        {erro && <div key={erro} role="alert" className="aviso">{erro}</div>}
        <div><button type="submit" className="botao" disabled={!nome.trim() || salvando}>{salvando ? <><Girando /> Salvando…</> : "Salvar perfil"}</button></div>
      </form>

      <section className="secao">
        <div className="secao-cabeca"><h2>Como o app te chama</h2></div>
        <div className="chips" role="radiogroup" aria-label="Como o app te chama" style={{ marginTop: ".8rem" }}>
          {TRATAMENTOS.map(([id, rotulo]) => (
            <button key={id} type="button" role="radio" className="chip" aria-checked={perfil?.tratamento === id} aria-pressed={perfil?.tratamento === id}
              onClick={() => id !== perfil?.tratamento && onSalvar({ tratamento: id })}>{rotulo}</button>
          ))}
        </div>
        <p className="olho" style={{ fontSize: ".95rem", marginTop: ".7rem" }}>É opcional. No neutro, ou sem escolher, o app não usa “amigo” nem “amiga”.</p>
      </section>

      <section className="secao">
        <div className="secao-cabeca"><h2>O que você faz</h2></div>
        <div className="profissoes" role="radiogroup" aria-label="Profissão" style={{ marginTop: ".8rem" }}>
          {LISTA_PROFISSOES.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={(perfil?.profissao || "freela") === p.id}
              onClick={() => (onTrocarProfissao ? onTrocarProfissao(p.id) : p.id !== perfil?.profissao && onSalvar({ profissao: p.id }))}>
              <b>{p.nome}</b><small>{p.desc}</small>
            </button>
          ))}
        </div>
        <p className="olho" style={{ fontSize: ".95rem", marginTop: ".7rem" }}>
          Cada profissão tem a sua lista de {T.clientes} e {T.itens}. Ao trocar, o que você já lançou fica guardado e volta quando você escolher a profissão de novo.
          {liberaEm ? ` Próxima troca liberada em ${liberaEm.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}.` : ""}
        </p>
      </section>

      {nomes}
      {hora}

      <section className="secao">
        <div className="secao-cabeca"><h2>Como você declara</h2></div>
        <div className="profissoes" role="radiogroup" aria-label="Como você declara" style={{ marginTop: ".8rem" }}>
          {REGIMES.map(([id, nomeRegime, desc]) => (
            <button key={id} type="button" role="radio" aria-checked={perfil?.regime === id}
              onClick={() => id !== perfil?.regime && onSalvar({ regime: id })}>
              <b>{nomeRegime}</b><small>{desc}</small>
            </button>
          ))}
        </div>
        <p className="olho" style={{ fontSize: ".95rem", marginTop: ".7rem" }}>Se você for MEI, o app acompanha o limite anual de faturamento em Dinheiro.</p>
      </section>

      <section className="secao">
        <div className="secao-cabeca"><h2>Aparência</h2></div>
        <div className="temas" role="group" aria-label="Tema" style={{ marginTop: ".8rem" }}>
          {TEMAS.map(([k, rotulo, f, t, a]) => (
            <button key={k} type="button" aria-pressed={tema === k} onClick={() => onTema(k)} style={{ "--f": f, "--t": t, "--a": a }}>
              <i />{rotulo}
            </button>
          ))}
        </div>
      </section>

      <section className="secao">
        <div className="secao-cabeca"><h2>Plano</h2></div>
        <div className="plano-box" style={{ marginTop: ".8rem" }}>
          <strong>{perfil?.plano === "beta" ? "Beta: uso gratuito" : perfil?.plano === "ativo" ? "Assinatura ativa" : dias > 0 ? `Teste grátis: ${dias} ${dias === 1 ? "dia" : "dias"}` : "Teste grátis encerrado"}</strong>
          <p>{perfil?.plano === "beta" ? "Obrigado por testar! O beta é grátis até 31/01, e antes de começar a cobrar avisamos com antecedência." : `Depois do teste: ${PRECOS.mensal} por mês, ${PRECOS.trimestral} por trimestre (ou ${PRECOS.trimestralParcelas}) ou ${PRECOS.anual} por ano (ou ${PRECOS.anualParcelas}). O parcelado inclui a taxa do cartão. Se não se adaptar, cancele em até 7 dias depois de pagar e receba tudo de volta. Durante o beta, o uso é gratuito.`}</p>
          {perfil?.plano === "beta" && <p className="plano-presente">E tem um presente: quem usar o app 6 semanas seguidas durante o beta ganha 70% de desconto quando o AmigoFreela for lançado.</p>}
        </div>
        <div className="botoes" style={{ marginTop: ".8rem" }}>
          {onFeedback && <button type="button" className="botao linha" onClick={onFeedback}><Icone nome="balao" /> Dar feedback</button>}
          {admin && <button type="button" className="botao linha" onClick={() => ir("/painel")}><Icone nome="painel" /> Painel do beta</button>}
        </div>
      </section>

      {lembretes}
      {emails}
      {cofre}

      <section className="secao">
        <div className="secao-cabeca"><h2>Seus dados</h2></div>
        <div className="botoes" style={{ marginTop: ".8rem" }}>
          <button type="button" className="botao linha" onClick={onExportarPeriodo}><Icone nome="email" /> Planilhas por período e resumo para a contabilidade</button>
          <button type="button" className="botao linha" onClick={onExportar}><Icone nome="baixar" /> Exportar tudo</button>
          <button type="button" className="botao linha" onClick={onImportar}><Icone nome="subir" /> Importar planilha</button>
        </div>
        <p className="olho" style={{ fontSize: ".95rem", marginTop: ".7rem" }}>
          Arquivo CSV com as colunas Cliente, Projeto, Início, Prazo, Prazo ajuste, Valor, Status, Pago, Pago em, NF, Obs e Horas. Datas em DD/MM/AAAA.
        </p>
      </section>

      <section className="secao">
        <div className="secao-cabeca"><h2>Conta</h2></div>
        <div className="botoes" style={{ marginTop: ".8rem" }}>
          <button type="button" className="botao fantasma" onClick={onSair}><Icone nome="sair" /> Sair da conta</button>
          <button type="button" className="botao perigo" onClick={onApagarDados}><Icone nome="lixo" /> Apagar projetos e clientes</button>
          <button type="button" className="botao perigo" onClick={onExcluirConta}><Icone nome="lixo" /> Excluir minha conta</button>
        </div>
        <p className="olho" style={{ fontSize: ".95rem", marginTop: ".7rem" }}>
          Excluir a conta apaga seu login, seus {T.itens} e seus {T.clientes} de uma vez, como pede a LGPD. Não dá para desfazer.
        </p>
      </section>
    </div>
  );
}
