import { useRef, useState } from "react";
import { C, CORES_CLIENTE, S, STATUS_CFG } from "../styles.js";
import { Chip, Field } from "./ui.jsx";
import { STATUSES, diasDeTeste } from "../lib/prazos.js";

const NF_OPTS = ["A emitir", "Emitida", "Não se aplica"];

// ── Projeto ──────────────────────────────────────────────────────────────────
export function FormFreela({ inicial, clientes, onSalvar, onExcluir, onNovoCliente }) {
  const [f, setF] = useState({
    client_id: clientes.length === 1 ? clientes[0].id : "",
    projeto: "", inicio: "", prazo: "", prazo_ajuste: "", valor: "",
    status: "Em processo", pago: false, nf: "", obs: "", ...inicial,
  });
  const [pedirAjuste, setPedirAjuste] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const u = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const valido = f.projeto.trim() && String(f.valor) !== "";

  function escolherStatus(s) {
    // Voltou para ajustes: o prazo original já foi cumprido, então pergunta o novo.
    if (s === "Ajustes" && f.status !== "Ajustes") return setPedirAjuste(true);
    u("status", s);
  }

  async function salvar(e) {
    e.preventDefault();
    if (!valido) return;
    if (f.status === "Ajustes" && !f.prazo_ajuste) return setPedirAjuste(true);
    setSalvando(true);
    const ok = await onSalvar(f);
    if (!ok) setSalvando(false);
  }

  return (
    <form onSubmit={salvar} style={{ padding: "16px 16px 40px" }}>
      <Field label="Cliente">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {clientes.map((c) => <Chip key={c.id} active={f.client_id === c.id} color={c.cor} onClick={() => u("client_id", c.id)}>{c.nome}</Chip>)}
          {f.client_id && <Chip small onClick={() => u("client_id", "")}>Sem cliente</Chip>}
          <Chip onClick={async () => { const novo = await onNovoCliente(); if (novo) u("client_id", novo.id); }}>＋ Novo cliente</Chip>
        </div>
      </Field>

      <Field label="Projeto ou serviço *">
        <input style={S.input} value={f.projeto} onChange={(e) => u("projeto", e.target.value)} placeholder="Ex.: Revisão do capítulo 4" />
      </Field>

      <Field label="Valor (R$) *">
        <input style={S.input} type="number" inputMode="decimal" min="0" step="0.01" value={f.valor} onChange={(e) => u("valor", e.target.value)} placeholder="0,00" />
      </Field>

      <div style={{ display: "flex", gap: 10 }}>
        <div style={{ flex: 1 }}><Field label="Início"><input style={S.input} type="date" value={f.inicio} onChange={(e) => u("inicio", e.target.value)} /></Field></div>
        <div style={{ flex: 1 }}><Field label="Prazo"><input style={S.input} type="date" value={f.prazo} onChange={(e) => u("prazo", e.target.value)} /></Field></div>
      </div>

      <Field label="Status" hint={f.status === "Validação" ? "Em validação o prazo fica suspenso: o trabalho está com o cliente." : null}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {STATUSES.map((s) => <Chip key={s} active={f.status === s} color={STATUS_CFG[s].color} onClick={() => escolherStatus(s)}>{s}</Chip>)}
        </div>
      </Field>

      {f.status === "Ajustes" && (
        <Field label="Prazo do ajuste">
          <input style={S.input} type="date" value={f.prazo_ajuste} onChange={(e) => u("prazo_ajuste", e.target.value)} />
        </Field>
      )}

      <Field label="Nota fiscal">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {NF_OPTS.map((n) => <Chip key={n} small active={f.nf === n} onClick={() => u("nf", f.nf === n ? "" : n)}>{n}</Chip>)}
        </div>
      </Field>

      <Field label="Pagamento">
        <div style={{ display: "flex", gap: 8 }}>
          <Chip active={!f.pago} onClick={() => u("pago", false)}>A receber</Chip>
          <Chip active={f.pago} color={C.green} onClick={() => u("pago", true)}>✓ Pago</Chip>
        </div>
      </Field>

      <Field label="Observações">
        <textarea style={{ ...S.input, height: 80, resize: "vertical" }} value={f.obs} onChange={(e) => u("obs", e.target.value)} />
      </Field>

      <button type="submit" style={{ ...S.saveBtn, opacity: valido && !salvando ? 1 : 0.45 }} disabled={!valido || salvando}>
        {salvando ? "Salvando…" : f.id ? "Salvar alterações" : "Adicionar projeto"}
      </button>
      {f.id && <button type="button" style={S.dangerBtn} onClick={() => window.confirm("Excluir este projeto?") && onExcluir(f.id)}>Excluir projeto</button>}

      {pedirAjuste && (
        <PrazoAjusteModal projeto={f.projeto} atual={f.prazo_ajuste}
          onConfirmar={(data) => { setF((p) => ({ ...p, status: "Ajustes", prazo_ajuste: data })); setPedirAjuste(false); }}
          onCancelar={() => setPedirAjuste(false)} />
      )}
    </form>
  );
}

function PrazoAjusteModal({ projeto, atual, onConfirmar, onCancelar }) {
  const [data, setData] = useState(atual || "");
  return (
    <div style={S.modalOverlay} role="dialog" aria-modal="true" aria-label="Prazo do ajuste">
      <div style={S.modalBox}>
        <div style={S.modalTitle}>Novo prazo para os ajustes</div>
        <div style={{ fontSize: 14, color: C.sub2, lineHeight: 1.5 }}>
          {projeto ? `"${projeto}" voltou` : "O projeto voltou"} para ajustes. O prazo original já foi cumprido; qual é o prazo para entregar os ajustes?
        </div>
        <input style={{ ...S.input, marginTop: 14 }} type="date" value={data} onChange={(e) => setData(e.target.value)} autoFocus />
        <button type="button" style={{ ...S.saveBtn, opacity: data ? 1 : 0.45 }} disabled={!data} onClick={() => onConfirmar(data)}>Confirmar</button>
        <button type="button" style={{ ...S.dangerBtn, color: C.sub2, borderColor: C.border }} onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  );
}

// ── Cliente (janela) ─────────────────────────────────────────────────────────
export function ClienteModal({ inicial, onSalvar, onExcluir, onFechar }) {
  const [c, setC] = useState({ nome: "", cor: CORES_CLIENTE[0], ...inicial });
  const [salvando, setSalvando] = useState(false);
  async function salvar(e) {
    e.preventDefault();
    if (!c.nome.trim()) return;
    setSalvando(true);
    const ok = await onSalvar(c);
    if (!ok) setSalvando(false);
  }
  return (
    <div style={S.modalOverlay} role="dialog" aria-modal="true" aria-label="Cliente">
      <form style={S.modalBox} onSubmit={salvar}>
        <div style={S.modalTitle}>{c.id ? "Editar cliente" : "Novo cliente"}</div>
        <Field label="Nome"><input style={S.input} value={c.nome} onChange={(e) => setC({ ...c, nome: e.target.value })} autoFocus /></Field>
        <Field label="Cor">
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {CORES_CLIENTE.map((cor) => (
              <button type="button" key={cor} aria-label={`Cor ${cor}`} onClick={() => setC({ ...c, cor })}
                style={{ width: 34, height: 34, borderRadius: "50%", background: cor, border: c.cor === cor ? `3px solid ${C.text}` : "3px solid transparent", cursor: "pointer" }} />
            ))}
          </div>
        </Field>
        <button type="submit" style={{ ...S.saveBtn, opacity: c.nome.trim() && !salvando ? 1 : 0.45 }} disabled={!c.nome.trim() || salvando}>Salvar</button>
        {c.id && <button type="button" style={S.dangerBtn} onClick={() => window.confirm("Excluir este cliente? Os projetos dele ficam sem cliente.") && onExcluir(c.id)}>Excluir cliente</button>}
        <button type="button" style={{ ...S.dangerBtn, color: C.sub2, borderColor: C.border }} onClick={onFechar}>Cancelar</button>
      </form>
    </div>
  );
}

// ── Perfil ───────────────────────────────────────────────────────────────────
export function Perfil({ perfil, email, onSalvar, onExportar, onImportar, onApagarDados, onSair }) {
  const [nome, setNome] = useState(perfil?.nome || "");
  const [wpp, setWpp] = useState(perfil?.whatsapp || "");
  const [salvando, setSalvando] = useState(false);
  const arquivo = useRef(null);
  const dias = diasDeTeste(perfil?.trial_ends_at);

  async function salvar(e) {
    e.preventDefault();
    setSalvando(true);
    await onSalvar({ nome, whatsapp: wpp });
    setSalvando(false);
  }

  return (
    <div style={{ padding: "16px 16px 40px" }}>
      <form onSubmit={salvar}>
        <div style={{ fontSize: 13, color: C.sub, marginBottom: 16 }}>Conectado como {email}</div>
        <Field label="Nome"><input style={S.input} value={nome} onChange={(e) => setNome(e.target.value)} /></Field>
        <Field label="WhatsApp"><input style={S.input} type="tel" value={wpp} onChange={(e) => setWpp(e.target.value)} /></Field>
        <button type="submit" style={{ ...S.saveBtn, opacity: nome.trim() && !salvando ? 1 : 0.45 }} disabled={!nome.trim() || salvando}>{salvando ? "Salvando…" : "Salvar perfil"}</button>
      </form>

      <div style={{ marginTop: 22, padding: "14px 16px", background: C.card2, borderRadius: 12, border: `1px solid ${C.border}` }}>
        <div style={{ fontSize: 12, color: C.sub, textTransform: "uppercase", letterSpacing: 0.6 }}>Plano</div>
        <div style={{ fontSize: 16, fontWeight: 700, color: C.amber, marginTop: 4 }}>
          {perfil?.plano === "ativo" ? "Assinatura ativa" : dias > 0 ? `Teste grátis: ${dias} dia${dias !== 1 ? "s" : ""} restante${dias !== 1 ? "s" : ""}` : "Teste grátis encerrado"}
        </div>
        <div style={{ fontSize: 13, color: C.sub, marginTop: 4 }}>Depois do teste: R$16,90 por mês. Durante o beta, o uso é gratuito.</div>
      </div>

      <div style={S.blockTitle}>Seus dados</div>
      <button type="button" style={{ ...S.ghostBtn, marginTop: 0 }} onClick={onExportar}>Exportar planilha (CSV)</button>
      <button type="button" style={S.ghostBtn} onClick={() => arquivo.current?.click()}>Importar planilha (CSV)</button>
      <input ref={arquivo} type="file" accept=".csv,text/csv" style={{ display: "none" }}
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) onImportar(file); }} />
      <div style={{ fontSize: 12, color: C.sub, marginTop: 8, lineHeight: 1.5 }}>
        Colunas aceitas: Cliente, Projeto, Início, Prazo, Prazo ajuste, Valor, Status, Pago, NF, Obs. Datas em DD/MM/AAAA ou AAAA-MM-DD.
      </div>

      <button type="button" style={{ ...S.dangerBtn, marginTop: 28 }} onClick={() => window.confirm("Apagar TODOS os seus projetos e clientes? Não dá para desfazer.") && onApagarDados()}>Apagar meus projetos e clientes</button>
      <button type="button" style={{ ...S.dangerBtn, color: C.sub2, borderColor: C.border }} onClick={onSair}>Sair da conta</button>
    </div>
  );
}
