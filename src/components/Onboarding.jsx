import { useState } from "react";
import { C, CORES_CLIENTE, S } from "../styles.js";
import { Chip, Field } from "./ui.jsx";

// Primeira entrada: nome, WhatsApp e os primeiros clientes.
export default function Onboarding({ onConcluir }) {
  const [nome, setNome] = useState("");
  const [wpp, setWpp] = useState("");
  const [novoCliente, setNovoCliente] = useState("");
  const [clientes, setClientes] = useState([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  function addCliente() {
    const n = novoCliente.trim();
    if (!n || clientes.some((c) => c.toLowerCase() === n.toLowerCase())) return setNovoCliente("");
    setClientes([...clientes, n]);
    setNovoCliente("");
  }

  async function concluir(e) {
    e.preventDefault();
    if (!nome.trim()) return setErro("Informe seu nome.");
    setSalvando(true); setErro("");
    try {
      await onConcluir({ nome, whatsapp: wpp, clientes: clientes.map((n, i) => ({ nome: n, cor: CORES_CLIENTE[i % CORES_CLIENTE.length] })) });
    } catch (err) {
      setErro(err.message || "Não foi possível salvar.");
      setSalvando(false);
    }
  }

  return (
    <div style={{ ...S.root, justifyContent: "center", padding: 24 }}>
      <form onSubmit={concluir} style={{ width: "100%", maxWidth: 380, margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <img src="/icon-192.png" alt="" style={{ width: 64, height: 64, borderRadius: 14, marginBottom: 12 }} />
          <h1 style={{ fontFamily: "'Playfair Display',serif", fontSize: 25 }}>Bem-vindo!</h1>
          <div style={{ fontSize: 14, color: C.sub, marginTop: 6 }}>Três informações e você começa.</div>
        </div>

        <Field label="Seu nome *">
          <input style={S.input} autoComplete="name" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Como quer ser chamado" />
        </Field>

        <Field label="WhatsApp" hint="Para avisos de prazo, quando esse recurso chegar.">
          <input style={S.input} type="tel" autoComplete="tel" inputMode="tel" value={wpp} onChange={(e) => setWpp(e.target.value)} placeholder="(13) 99999-9999" />
        </Field>

        <Field label="Seus clientes" hint="Editoras, agências, empresas para quem você trabalha. Dá para adicionar depois.">
          <div style={{ display: "flex", gap: 8 }}>
            <input style={S.input} value={novoCliente} onChange={(e) => setNovoCliente(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCliente(); } }} placeholder="Nome do cliente" />
            <button type="button" style={{ ...S.addBtn, width: 46, height: 46, borderRadius: 10, flexShrink: 0 }} onClick={addCliente} aria-label="Adicionar cliente">＋</button>
          </div>
          {clientes.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
              {clientes.map((c, i) => (
                <Chip key={c} active color={CORES_CLIENTE[i % CORES_CLIENTE.length]} onClick={() => setClientes(clientes.filter((x) => x !== c))}>{c} ✕</Chip>
              ))}
            </div>
          )}
        </Field>

        {erro && <div role="alert" style={S.errorBox}>{erro}</div>}
        <button type="submit" style={{ ...S.saveBtn, opacity: salvando ? 0.6 : 1 }} disabled={salvando}>{salvando ? "Salvando…" : "Começar →"}</button>
      </form>
    </div>
  );
}
