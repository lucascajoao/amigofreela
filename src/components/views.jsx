import { useMemo, useState } from "react";
import { C, S, STATUS_CFG } from "../styles.js";
import { Chip, KPI } from "./ui.jsx";
import {
  STATUSES, brl, diasRestantes, fmtDate, isAtrasado, isConcluido, mesKey, nomeMes, prazoEfetivo, saudacao, urgencia,
} from "../lib/prazos.js";

const corDe = (cli) => cli?.cor || C.sub2;

function linhaPrazo(f) {
  const u = urgencia(f), d = diasRestantes(f);
  if (u === "suspenso") return { texto: "⏸ Prazo suspenso (validação)", cor: C.purple };
  if (u === "done") return { texto: `Entregue · ${fmtDate(f.prazo)}`, cor: C.sub };
  if (d === null) return { texto: "Sem prazo", cor: C.sub };
  if (u === "atrasado") return { texto: `${Math.abs(d)} dia${Math.abs(d) > 1 ? "s" : ""} de atraso`, cor: C.red, forte: true };
  if (d === 0) return { texto: "Entrega hoje", cor: C.red, forte: true };
  if (u === "critico" || u === "urgente") return { texto: `${d === 1 ? "Falta 1 dia" : `Faltam ${d} dias`} · ${fmtDate(prazoEfetivo(f))}`, cor: u === "critico" ? C.red : C.yellow };
  return { texto: `Prazo ${fmtDate(prazoEfetivo(f))}${f.status === "Ajustes" ? " (ajuste)" : ""}`, cor: C.sub2 };
}

export function CardFreela({ f, cliente, onOpen, onTogglePago, dim }) {
  const sc = STATUS_CFG[f.status] || STATUS_CFG["Em processo"];
  const lp = linhaPrazo(f);
  return (
    <div role="button" tabIndex={0} style={{ ...S.card, borderLeft: `3px solid ${corDe(cliente)}`, opacity: dim ? 0.55 : 1 }}
      onClick={() => onOpen(f)} onKeyDown={(e) => e.key === "Enter" && onOpen(f)}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12, color: corDe(cliente), fontWeight: 700, marginBottom: 3 }}>{cliente?.nome || "Sem cliente"}</div>
          <div style={{ fontSize: 15, color: C.text, fontWeight: 600, lineHeight: 1.3 }}>{f.projeto}</div>
        </div>
        <div style={{ textAlign: "right", flexShrink: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>{brl(f.valor)}</div>
          <span style={{ ...S.pill, ...sc, marginTop: 5 }}>{f.status}</span>
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, gap: 8 }}>
        <span style={{ fontSize: 13, color: lp.cor, fontWeight: lp.forte ? 700 : 400 }}>{lp.texto}{f.nf === "A emitir" ? " · NF a emitir" : ""}</span>
        <button type="button" style={{ ...S.pagoBtn, ...(f.pago ? { background: "#5FA86D25", color: C.green } : { background: C.card2, color: C.sub2 }) }}
          onClick={(e) => { e.stopPropagation(); onTogglePago(f); }}>
          {f.pago ? "✓ Pago" : "Marcar pago"}
        </button>
      </div>
    </div>
  );
}

// ── Início ───────────────────────────────────────────────────────────────────
export function Inicio({ nome, freelas, clientesPorId, onOpen, onTogglePago, onIrLista, onNovo }) {
  const s = saudacao();
  const ativos = freelas.filter((f) => !isConcluido(f));
  const recebido = freelas.filter((f) => f.pago).reduce((a, f) => a + f.valor, 0);
  const aReceber = freelas.filter((f) => !f.pago).reduce((a, f) => a + f.valor, 0);
  const nfPend = freelas.filter((f) => f.nf === "A emitir").length;
  const atrasados = freelas.filter((f) => isAtrasado(f));
  const proximos = freelas
    .filter((f) => !isAtrasado(f) && diasRestantes(f) !== null)
    .sort((a, b) => diasRestantes(a) - diasRestantes(b))
    .slice(0, 5);

  return (
    <div style={S.section}>
      <div style={S.saudacao}>
        <span style={{ fontSize: 26 }}>{s.emoji}</span>
        <div>
          <div style={S.saudacaoTexto}>{s.texto}, {nome}!</div>
          <div style={S.saudacaoSub}>{freelas.length} projeto{freelas.length !== 1 ? "s" : ""} · {ativos.length} em andamento</div>
        </div>
      </div>

      {freelas.length === 0 ? (
        <div style={{ ...S.empty, paddingTop: 40 }}>
          Nenhum projeto ainda.
          <button type="button" style={{ ...S.saveBtn, marginTop: 16 }} onClick={onNovo}>Cadastrar o primeiro freela</button>
          <div style={{ marginTop: 12, fontSize: 13 }}>Já usa planilha? Importe pelo seu perfil (toque nas iniciais, no alto).</div>
        </div>
      ) : (
        <>
          <div style={S.kpiGrid}>
            <KPI label="A receber" value={brl(aReceber)} accent={C.yellow} onClick={() => onIrLista({ pago: "nao" })} />
            <KPI label="Recebido" value={brl(recebido)} accent={C.green} onClick={() => onIrLista({ pago: "sim" })} />
            <KPI label="Atrasados" value={String(atrasados.length)} accent={C.red} onClick={() => onIrLista({ atrasados: true })} />
            <KPI label="NF a emitir" value={String(nfPend)} accent={C.purple} onClick={() => onIrLista({ nf: true })} />
          </div>

          {atrasados.length > 0 && (
            <div style={S.alertBox}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.red, marginBottom: 6 }}>Atrasados de verdade</div>
              {atrasados.map((f) => (
                <div key={f.id} role="button" tabIndex={0} onClick={() => onOpen(f)} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14, padding: "5px 0", cursor: "pointer" }}>
                  <span>{f.projeto}</span>
                  <span style={{ color: C.red, fontWeight: 700, whiteSpace: "nowrap" }}>{Math.abs(diasRestantes(f))}d</span>
                </div>
              ))}
            </div>
          )}

          <div style={S.blockTitle}>Próximos prazos</div>
          {proximos.length === 0 && <div style={S.empty}>Nenhum prazo correndo agora.</div>}
          {proximos.map((f) => <CardFreela key={f.id} f={f} cliente={clientesPorId[f.client_id]} onOpen={onOpen} onTogglePago={onTogglePago} />)}
        </>
      )}
    </div>
  );
}

// ── Prazos ───────────────────────────────────────────────────────────────────
export function Prazos({ freelas, clientesPorId, onOpen, onTogglePago }) {
  const abertos = freelas.filter((f) => f.status !== "Finalizado");
  const d = (f) => diasRestantes(f);
  const grupos = [
    ["Atrasados", abertos.filter((f) => isAtrasado(f))],
    ["Hoje e amanhã", abertos.filter((f) => d(f) !== null && d(f) >= 0 && d(f) <= 1)],
    ["Próximos 7 dias", abertos.filter((f) => d(f) !== null && d(f) >= 2 && d(f) <= 7)],
    ["Mais adiante", abertos.filter((f) => d(f) !== null && d(f) > 7)],
    ["Em validação (prazo suspenso)", abertos.filter((f) => f.status === "Validação")],
    ["Sem prazo definido", abertos.filter((f) => f.status !== "Validação" && d(f) === null)],
  ];
  const ordena = (arr) => [...arr].sort((a, b) => (prazoEfetivo(a) || "9").localeCompare(prazoEfetivo(b) || "9"));
  return (
    <div style={{ padding: "4px 16px 24px" }}>
      {abertos.length === 0 && <div style={S.empty}>Nenhum projeto em aberto.</div>}
      {grupos.map(([titulo, itens]) => itens.length > 0 && (
        <div key={titulo}>
          <div style={S.blockTitle}>{titulo} · {itens.length}</div>
          {ordena(itens).map((f) => <CardFreela key={f.id} f={f} cliente={clientesPorId[f.client_id]} onOpen={onOpen} onTogglePago={onTogglePago} />)}
        </div>
      ))}
    </div>
  );
}

// ── Financeiro ───────────────────────────────────────────────────────────────
export function Financeiro({ freelas, clientesPorId }) {
  const meses = [...new Set(freelas.map((f) => mesKey(f.prazo)).filter(Boolean))].sort().reverse();
  const semData = freelas.filter((f) => !f.prazo);
  if (!freelas.length) return <div style={S.empty}>Os valores aparecem aqui conforme você cadastra projetos.</div>;
  const bloco = (titulo, itens) => {
    const total = itens.reduce((a, f) => a + f.valor, 0);
    const rec = itens.filter((f) => f.pago).reduce((a, f) => a + f.valor, 0);
    return (
      <div key={titulo} style={{ background: C.card, borderRadius: 14, marginBottom: 14, border: `1px solid ${C.border}`, overflow: "hidden" }}>
        <div style={{ fontFamily: "'Playfair Display',serif", fontSize: 17, fontWeight: 700, padding: "14px 16px 10px" }}>{titulo}</div>
        <div style={{ display: "flex", borderTop: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}` }}>
          {[["Total", total, C.amber], ["Recebido", rec, C.green], ["A receber", total - rec, C.yellow]].map(([l, v, cor], i) => (
            <div key={l} style={{ flex: 1, padding: "10px 12px", borderLeft: i ? `1px solid ${C.border}` : "none" }}>
              <div style={{ color: cor, fontWeight: 700, fontSize: 14 }}>{brl(v)}</div>
              <div style={{ fontSize: 11, color: C.sub, marginTop: 3, textTransform: "uppercase" }}>{l}</div>
            </div>
          ))}
        </div>
        <div style={{ padding: "6px 0" }}>
          {itens.map((f) => (
            <div key={f.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 16px" }}>
              <span style={{ width: 8, height: 8, borderRadius: "50%", background: corDe(clientesPorId[f.client_id]), flexShrink: 0 }} />
              <span style={{ fontSize: 13, color: C.sub2, flex: 1 }}>{f.projeto}</span>
              <span style={{ fontSize: 13, color: f.pago ? C.green : C.text, fontWeight: 600 }}>{brl(f.valor)}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };
  return (
    <div style={{ padding: "4px 16px 24px" }}>
      <div style={{ ...S.blockTitle, marginTop: 12 }}>Por mês de entrega</div>
      {meses.map((m) => bloco(nomeMes(m), freelas.filter((f) => mesKey(f.prazo) === m)))}
      {semData.length > 0 && bloco("Sem prazo definido", semData)}
    </div>
  );
}

// ── Clientes ─────────────────────────────────────────────────────────────────
export function Clientes({ freelas, clientes, onOpen, onEditarCliente, onNovoCliente }) {
  const [aberto, setAberto] = useState(null);
  return (
    <div style={{ padding: "12px 16px 24px" }}>
      <button type="button" style={{ ...S.ghostBtn, marginTop: 0, marginBottom: 14 }} onClick={onNovoCliente}>＋ Novo cliente</button>
      {clientes.length === 0 && <div style={S.empty}>Cadastre os clientes para quem você trabalha.</div>}
      {clientes.map((c) => {
        const itens = freelas.filter((f) => f.client_id === c.id);
        const total = itens.reduce((a, f) => a + f.valor, 0);
        const rec = itens.filter((f) => f.pago).reduce((a, f) => a + f.valor, 0);
        const ab = aberto === c.id;
        return (
          <div key={c.id} style={{ background: C.card, borderRadius: 14, marginBottom: 12, border: `1px solid ${C.border}`, borderLeft: `3px solid ${c.cor}`, overflow: "hidden" }}>
            <div role="button" tabIndex={0} style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 16px", cursor: "pointer" }} onClick={() => setAberto(ab ? null : c.id)}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: c.cor }}>{c.nome}</div>
                <div style={{ fontSize: 13, color: C.sub, marginTop: 2 }}>{itens.length} projeto{itens.length !== 1 ? "s" : ""} · {itens.filter((f) => !isConcluido(f)).length} em aberto</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{brl(total)}</div>
                <div style={{ fontSize: 12, color: C.green }}>{brl(rec)} recebido</div>
              </div>
              <span style={{ color: C.sub }}>{ab ? "▲" : "▼"}</span>
            </div>
            {ab && (
              <div style={{ borderTop: `1px solid ${C.border}` }}>
                {itens.length === 0 && <div style={{ ...S.empty, padding: 16 }}>Nenhum projeto com este cliente.</div>}
                {[...itens].sort((a, b) => (b.prazo || "").localeCompare(a.prazo || "")).map((f) => (
                  <div key={f.id} role="button" tabIndex={0} onClick={() => onOpen(f)} style={{ display: "flex", gap: 8, padding: "10px 16px", cursor: "pointer", borderBottom: `1px solid ${C.border}` }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 14 }}>{f.projeto}</div>
                      <div style={{ fontSize: 12, color: C.sub }}>Prazo {fmtDate(prazoEfetivo(f))}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 14, fontWeight: 700 }}>{brl(f.valor)}</div>
                      <span style={{ ...S.pill, ...STATUS_CFG[f.status] }}>{f.status}</span>
                    </div>
                  </div>
                ))}
                <button type="button" style={{ ...S.linkBtn, display: "block", margin: "6px auto" }} onClick={() => onEditarCliente(c)}>Editar cliente</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Lista ────────────────────────────────────────────────────────────────────
export function Lista({ freelas, clientes, clientesPorId, filtroInicial, onOpen, onTogglePago }) {
  const [busca, setBusca] = useState("");
  const [cli, setCli] = useState("todos");
  const [st, setSt] = useState("todos");
  const [mes, setMes] = useState("todos");
  const [pago, setPago] = useState(filtroInicial?.pago || "todos");
  const [atrasados, setAtrasados] = useState(!!filtroInicial?.atrasados);
  const [nf, setNf] = useState(!!filtroInicial?.nf);
  const [ord, setOrd] = useState("prazo");
  const [verConcluidos, setVerConcluidos] = useState(false);
  const meses = useMemo(() => [...new Set(freelas.map((f) => mesKey(f.prazo)).filter(Boolean))].sort().reverse(), [freelas]);

  const filtra = (arr) => arr
    .filter((f) => cli === "todos" || f.client_id === cli)
    .filter((f) => st === "todos" || f.status === st)
    .filter((f) => mes === "todos" || mesKey(f.prazo) === mes)
    .filter((f) => pago === "todos" || (pago === "sim" ? f.pago : !f.pago))
    .filter((f) => !atrasados || isAtrasado(f))
    .filter((f) => !nf || f.nf === "A emitir")
    .filter((f) => {
      const q = busca.trim().toLowerCase();
      return !q || f.projeto.toLowerCase().includes(q) || (clientesPorId[f.client_id]?.nome || "").toLowerCase().includes(q);
    })
    .sort((a, b) => {
      if (ord === "valor") return b.valor - a.valor;
      if (ord === "cliente") return (clientesPorId[a.client_id]?.nome || "").localeCompare(clientesPorId[b.client_id]?.nome || "");
      return (prazoEfetivo(a) || "9").localeCompare(prazoEfetivo(b) || "9");
    });

  const ativos = filtra(freelas.filter((f) => !isConcluido(f)));
  const concluidos = filtra(freelas.filter((f) => isConcluido(f)));
  const filtrosRapidos = atrasados || nf;

  return (
    <div>
      <div style={{ padding: "12px 16px 8px" }}>
        <input style={S.input} placeholder="Buscar projeto ou cliente" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar" />
      </div>
      {filtrosRapidos && (
        <div style={{ padding: "0 16px 8px" }}>
          <Chip active small onClick={() => { setAtrasados(false); setNf(false); }}>{atrasados ? "Só atrasados" : "Só NF a emitir"} ✕</Chip>
        </div>
      )}
      <div style={S.scrollRow}>
        <Chip small active={cli === "todos"} onClick={() => setCli("todos")}>Todos os clientes</Chip>
        {clientes.map((c) => <Chip small key={c.id} active={cli === c.id} color={c.cor} onClick={() => setCli(c.id)}>{c.nome}</Chip>)}
      </div>
      <div style={S.scrollRow}>
        <Chip small active={st === "todos"} onClick={() => setSt("todos")}>Todos os status</Chip>
        {STATUSES.map((s) => <Chip small key={s} active={st === s} color={STATUS_CFG[s].color} onClick={() => setSt(s)}>{s}</Chip>)}
      </div>
      <div style={S.scrollRow}>
        <Chip small active={mes === "todos"} onClick={() => setMes("todos")}>Todos os meses</Chip>
        {meses.map((m) => <Chip small key={m} active={mes === m} onClick={() => setMes(m)}>{nomeMes(m)}</Chip>)}
      </div>
      <div style={S.scrollRow}>
        {[["todos", "Pagos e não pagos"], ["nao", "Não pagos"], ["sim", "Pagos"]].map(([k, l]) => <Chip small key={k} active={pago === k} onClick={() => setPago(k)}>{l}</Chip>)}
        <span style={{ width: 8 }} />
        {[["prazo", "Por prazo"], ["valor", "Por valor"], ["cliente", "Por cliente"]].map(([k, l]) => <Chip small key={k} active={ord === k} onClick={() => setOrd(k)}>{l}</Chip>)}
      </div>

      <div style={{ padding: "4px 16px 24px" }}>
        <div style={{ ...S.blockTitle, marginTop: 8 }}>{ativos.length} em andamento</div>
        {ativos.map((f) => <CardFreela key={f.id} f={f} cliente={clientesPorId[f.client_id]} onOpen={onOpen} onTogglePago={onTogglePago} />)}
        {concluidos.length > 0 && (
          <button type="button" style={{ ...S.ghostBtn, color: C.sub2, borderColor: C.border }} onClick={() => setVerConcluidos(!verConcluidos)}>
            {verConcluidos ? "▲ Esconder" : "▼ Mostrar"} {concluidos.length} concluído{concluidos.length !== 1 ? "s" : ""} e pago{concluidos.length !== 1 ? "s" : ""}
          </button>
        )}
        {verConcluidos && <div style={{ marginTop: 10 }}>{concluidos.map((f) => <CardFreela key={f.id} f={f} cliente={clientesPorId[f.client_id]} onOpen={onOpen} onTogglePago={onTogglePago} dim />)}</div>}
      </div>
    </div>
  );
}
