import { useState } from "react";
import { CORES_CLIENTE } from "../telas/Clientes.jsx";
import { TRATAMENTOS } from "../lib/hora.js";
import { Chip, Girando, Icone } from "./ui.jsx";
import { PerguntasSaude, respostasSaude } from "./PerguntasSaude.jsx";
import { LISTA_PROFISSOES, REGIMES, personalizar, termos } from "../lib/profissoes.js";

// Primeira entrada, em passos curtos: nome, o que faz, como declara (MEI ou outro)
// e primeiros clientes. Quem é da saúde responde também às perguntas que mudam as palavras.
// O WhatsApp fica no perfil, para quando os avisos por lá chegarem.
export default function Onboarding({ nomeSugerido = "", onConcluir }) {
  const [passo, setPasso] = useState(0);
  const [nome, setNome] = useState(nomeSugerido);
  const [tratamento, setTratamento] = useState("");
  const [profissao, setProfissao] = useState("freela");
  const [regime, setRegime] = useState("");
  const [saude, setSaude] = useState({});
  const passos = ["nome", "profissao", ...(profissao === "saude" ? ["saude"] : []), "regime", "clientes"];
  const tela = passos[passo];
  const ULTIMO = passos.length - 1;
  const T = profissao === "saude" ? personalizar(termos("saude"), respostasSaude(saude)) : termos(profissao);
  const [novoCliente, setNovoCliente] = useState("");
  const [clientes, setClientes] = useState([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  function addCliente() {
    const n = novoCliente.trim();
    if (n && !clientes.some((c) => c.toLowerCase() === n.toLowerCase())) setClientes([...clientes, n]);
    setNovoCliente("");
  }

  async function avancar(e) {
    e.preventDefault();
    setErro("");
    if (tela === "nome" && !nome.trim()) return setErro("Como podemos te chamar?");
    if (tela === "regime" && !regime) return setErro("Escolha uma opção. Se não souber, marque a última.");
    if (passo < ULTIMO) return setPasso(passo + 1);
    const lista = novoCliente.trim() && !clientes.includes(novoCliente.trim()) ? [...clientes, novoCliente.trim()] : clientes;
    setSalvando(true);
    try {
      await onConcluir({ nome: nome.trim().slice(0, 120), tratamento, profissao, regime, ...(profissao === "saude" ? { termos: { saude: respostasSaude(saude) } } : {}), clientes: lista.map((n, i) => ({ nome: n, cor: CORES_CLIENTE[i % CORES_CLIENTE.length] })) });
    } catch (err) {
      setErro(err.message || "Não foi possível salvar.");
      setSalvando(false);
    }
  }

  const primeiro = nome.trim().split(/\s+/)[0];

  return (
    <form className="passos-tela" onSubmit={avancar}>
      <div className="progresso" aria-label={`Passo ${passo + 1} de ${ULTIMO + 1}`}>{passos.map((p, i) => <i key={p} className={i <= passo ? "on" : ""} />)}</div>

      {tela === "nome" && <>
        <p className="olho">Bem-vindo ao AmigoFreela</p>
        <h1>Como podemos te chamar?</h1>
        <label className="campo"><span>Seu nome</span>
          <input autoFocus autoComplete="name" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Como quer ser chamado" />
        </label>
        <div className="campo" role="group" aria-label="Como o app te chama">
          <span>O app te chama de <small>(opcional)</small></span>
          <div className="chips">
            {TRATAMENTOS.map(([id, rotulo]) => <Chip key={id} ativo={tratamento === id} onClick={() => setTratamento(tratamento === id ? "" : id)}>{rotulo}</Chip>)}
          </div>
        </div>
      </>}

      {tela === "profissao" && <>
        <p className="olho">Prazer, {primeiro}.</p>
        <h1>O que você faz?</h1>
        <div className="profissoes" role="radiogroup" aria-label="Profissão">
          {LISTA_PROFISSOES.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={profissao === p.id} onClick={() => setProfissao(p.id)}>
              <b>{p.nome}</b><small>{p.desc}</small>
            </button>
          ))}
        </div>
        <small className="dica">Isso muda as palavras do app (cliente ou paciente, projeto ou aula). Dá para trocar depois no perfil.</small>
      </>}

      {tela === "saude" && <>
        <p className="olho">Para o app usar as suas palavras.</p>
        <h1>Como você atende?</h1>
        <PerguntasSaude r={saude} onMudar={setSaude} />
        <small className="dica">Pode deixar em branco e continuar. Dá para mudar depois no Perfil.</small>
      </>}

      {tela === "regime" && <>
        <p className="olho">Para o app acompanhar o que importa para você.</p>
        <h1>Como você declara o que recebe?</h1>
        <div className="profissoes" role="radiogroup" aria-label="Como você declara">
          {REGIMES.map(([id, nomeRegime, desc]) => (
            <button key={id} type="button" role="radio" aria-checked={regime === id} onClick={() => setRegime(id)}>
              <b>{nomeRegime}</b><small>{desc}</small>
            </button>
          ))}
        </div>
        <small className="dica">Se você for MEI, o app avisa quando estiver perto do limite anual de faturamento.</small>
      </>}

      {tela === "clientes" && <>
        <p className="olho">Último passo</p>
        <h1>{T.perguntaClientes}</h1>
        <div className="campo">
          <span>Seus {T.clientes}</span>
          <div style={{ display: "flex", gap: ".5rem" }}>
            <input className="entrada" autoFocus value={novoCliente} onChange={(e) => setNovoCliente(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCliente(); } }} placeholder={T.exCliente} />
            <button type="button" className="botao" style={{ flex: "none", padding: "0 1rem" }} onClick={addCliente} aria-label={`Adicionar ${T.cliente}`}><Icone nome="mais" /></button>
          </div>
          <small>{T.exClientesOnboarding}</small>
        </div>
        {clientes.length > 0 && (
          <ul className="lista-simples">
            {clientes.map((c, i) => (
              <li key={c} style={{ "--cor": CORES_CLIENTE[i % CORES_CLIENTE.length] }}>
                {c}
                <button type="button" className="icone-botao" aria-label={`Tirar ${c}`} onClick={() => setClientes(clientes.filter((x) => x !== c))}><Icone nome="x" /></button>
              </li>
            ))}
          </ul>
        )}
      </>}

      {erro && <div key={erro} role="alert" className="aviso">{erro}</div>}
      <div className="botoes">
        <button type="submit" className="botao" disabled={salvando}>
          {salvando ? <><Girando /> Salvando…</> : passo < ULTIMO ? <>Continuar <Icone nome="seta" /></> : <>Começar <Icone nome="seta" /></>}
        </button>
        {passo > 0 && <button type="button" className="botao fantasma" onClick={() => setPasso(passo - 1)}>Voltar</button>}
      </div>
    </form>
  );
}
