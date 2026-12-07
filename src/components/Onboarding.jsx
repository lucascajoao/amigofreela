import { useState } from "react";
import { CORES_CLIENTE } from "../telas/Clientes.jsx";
import { Icone } from "./ui.jsx";
import { soDigitos, whatsappValido } from "../lib/validacao.js";

// Primeira entrada, em três passos curtos: nome, WhatsApp e primeiros clientes.
export default function Onboarding({ nomeSugerido = "", onConcluir }) {
  const [passo, setPasso] = useState(0);
  const [nome, setNome] = useState(nomeSugerido);
  const [wpp, setWpp] = useState("");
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
    if (passo === 0 && !nome.trim()) return setErro("Como podemos te chamar?");
    if (passo === 1 && !whatsappValido(wpp)) return setErro("Esse número não parece um WhatsApp. Use o DDD, por exemplo (13) 99999-8888.");
    if (passo < 2) return setPasso(passo + 1);
    const lista = novoCliente.trim() && !clientes.includes(novoCliente.trim()) ? [...clientes, novoCliente.trim()] : clientes;
    setSalvando(true);
    try {
      await onConcluir({ nome: nome.trim().slice(0, 120), whatsapp: soDigitos(wpp), clientes: lista.map((n, i) => ({ nome: n, cor: CORES_CLIENTE[i % CORES_CLIENTE.length] })) });
    } catch (err) {
      setErro(err.message || "Não foi possível salvar.");
      setSalvando(false);
    }
  }

  const primeiro = nome.trim().split(/\s+/)[0];

  return (
    <form className="passos-tela" onSubmit={avancar}>
      <div className="progresso" aria-label={`Passo ${passo + 1} de 3`}>{[0, 1, 2].map((i) => <i key={i} className={i <= passo ? "on" : ""} />)}</div>

      {passo === 0 && <>
        <p className="olho">Bem-vindo ao AmigoFreela</p>
        <h1>Como podemos te chamar?</h1>
        <label className="campo"><span>Seu nome</span>
          <input autoFocus autoComplete="name" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Como quer ser chamado" />
        </label>
      </>}

      {passo === 1 && <>
        <p className="olho">Prazer, {primeiro}.</p>
        <h1>Qual é o seu WhatsApp?</h1>
        <label className="campo"><span>WhatsApp (opcional)</span>
          <input autoFocus type="tel" inputMode="tel" autoComplete="tel" value={wpp} onChange={(e) => setWpp(e.target.value)} placeholder="(13) 99999-9999" />
          <small>Para avisos de prazo, quando esse recurso chegar. Nada de spam.</small>
        </label>
      </>}

      {passo === 2 && <>
        <p className="olho">Último passo</p>
        <h1>Para quem você trabalha?</h1>
        <div className="campo">
          <span>Seus clientes</span>
          <div style={{ display: "flex", gap: ".5rem" }}>
            <input className="entrada" autoFocus value={novoCliente} onChange={(e) => setNovoCliente(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCliente(); } }} placeholder="Nome do cliente" />
            <button type="button" className="botao" style={{ flex: "none", padding: "0 1rem" }} onClick={addCliente} aria-label="Adicionar cliente"><Icone nome="mais" /></button>
          </div>
          <small>Editoras, agências, empresas. Dá para adicionar mais depois.</small>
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

      {erro && <div role="alert" className="aviso">{erro}</div>}
      <div className="botoes">
        <button type="submit" className="botao" disabled={salvando}>
          {salvando ? "Salvando…" : passo < 2 ? <>Continuar <Icone nome="seta" /></> : <>Começar <Icone nome="seta" /></>}
        </button>
        {passo > 0 && <button type="button" className="botao fantasma" onClick={() => setPasso(passo - 1)}>Voltar</button>}
      </div>
    </form>
  );
}
