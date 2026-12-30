import { useMemo, useState } from "react";
import { brl, brlCurto, fmtDate, hojeISO, isoDe, mesKey, nomeMes, soma } from "../lib/prazos.js";
import { cap, plural, useTermos } from "../lib/profissoes.js";
import { nomeDe } from "../lib/pacote.js";
import { aindaVem } from "../lib/serie.js";
import { ir, voltar } from "../lib/rota.js";
import { baixarCSV, csvNotas, csvProjetos, notasDoPeriodo, projetosDoPeriodo, resumoContador } from "../lib/relatorios.js";
import { Campo, Chip, Folha, Icone } from "../components/ui.jsx";

// Alternador no topo de Dinheiro e Notas (no celular as duas dividem a mesma aba).
export function TrocaDinheiro({ atual }) {
  const T = useTermos();
  return (
    <div className="troca" role="group" aria-label="Dinheiro ou notas">
      <button type="button" aria-pressed={atual === "dinheiro"} onClick={() => ir("/dinheiro", { substituir: true })}>Dinheiro</button>
      <button type="button" aria-pressed={atual === "notas"} onClick={() => ir("/notas", { substituir: true })}>{T.notas}</button>
    </div>
  );
}

export function Notas({ notas, freelas, clientesPorId, onExportar }) {
  const T = useTermos();
  const semNota = freelas.filter((f) => f.pago && f.valor > 0 && !f.nota_id && f.nf !== "Não se aplica");
  const porMes = useMemo(() => {
    const grupos = new Map();
    for (const n of notas) {
      const k = mesKey(n.emitida_em);
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(n);
    }
    return [...grupos.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [notas]);
  const totalNota = (n) => soma(freelas.filter((f) => f.nota_id === n.id));

  return (
    <>
      <TrocaDinheiro atual="notas" />
      <header className="cabeca">
        <p className="olho">o que você já faturou</p>
        <h1 className="titulo">{T.notas}</h1>
        <div className="botoes" style={{ marginTop: ".6rem" }}>
          <button type="button" className="botao" onClick={() => ir("/nota/nova")}><Icone nome="mais" /> Cadastrar {T.nota.toLowerCase()}</button>
          <button type="button" className="botao linha" onClick={onExportar}><Icone nome="email" /> Planilha e resumo para a contabilidade</button>
        </div>
      </header>

      {semNota.length > 0 && (
        <button type="button" className="aviso aviso-acao" onClick={() => ir("/nota/nova")}>
          <span><b>{plural(semNota.length, "recebimento", "recebimentos")} sem {T.nota.toLowerCase()}</b> · {brlCurto(soma(semNota))}</span>
          <span className="ligacao">Cadastrar agora</span>
        </button>
      )}

      {notas.length === 0 ? (
        <section className="vazio-guia">
          <h2>Nenhum{T.nota === "Recibo" ? "" : "a"} {T.nota.toLowerCase()} ainda</h2>
          <p>Depois de emitir {T.nota === "Recibo" ? "o recibo" : "a nota"} no site da prefeitura ou no emissor nacional, registre aqui e escolha quais {T.itens} pagos entram. Assim você sabe o que ainda falta emitir.</p>
          <div className="botoes"><button type="button" className="botao" onClick={() => ir("/nota/nova")}><Icone nome="mais" /> Registrar {T.nota === "Recibo" ? "recibo" : "nota"}</button></div>
        </section>
      ) : porMes.map(([mes, lista]) => (
        <section className="secao" key={mes}>
          <div className="secao-cabeca"><h2>{nomeMes(mes)}</h2><small>{brlCurto(lista.reduce((a, n) => a + totalNota(n), 0))}</small></div>
          <ul className="lista-notas">
            {lista.map((n) => {
              const itens = freelas.filter((f) => f.nota_id === n.id);
              return (
                <li key={n.id}>
                  <button type="button" onClick={() => ir(`/nota/${n.id}`)}>
                    <span className="n-tipo">{n.tipo}{n.numero ? ` nº ${n.numero}` : ""}</span>
                    <strong>{brlCurto(soma(itens))}</strong>
                    <small>{fmtDate(n.emitida_em)}{n.client_id ? ` · ${clientesPorId[n.client_id]?.nome || ""}` : ""} · {plural(itens.length, T.item, T.itens)}</small>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}

export function FormNota({ nota, freelas, clientes, clientesPorId, clienteSugerido, onSalvar, onExcluir }) {
  const T = useTermos();
  const editando = !!nota?.id;
  const [n, setN] = useState(() => ({ tipo: T.tiposNota[0], numero: "", emitida_em: hojeISO(), client_id: clienteSugerido || "", obs: "", ...nota }));
  const idsAntes = useMemo(() => (nota?.id ? freelas.filter((f) => f.nota_id === nota.id).map((f) => f.id) : []), [nota, freelas]);
  const [marcados, setMarcados] = useState(idsAntes);
  const [verNaoPagos, setVerNaoPagos] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const u = (k, v) => setN((p) => ({ ...p, [k]: v }));

  const candidatos = freelas
    .filter((f) => idsAntes.includes(f.id) || marcados.includes(f.id) || (!f.nota_id && !f.noPacote && !f.parcelado && (f.pago || (verNaoPagos && !aindaVem(f))) && (!n.client_id || f.client_id === n.client_id)))
    .sort((a, b) => (b.pago_em || b.prazo || "").localeCompare(a.pago_em || a.prazo || ""));
  const total = soma(freelas.filter((f) => marcados.includes(f.id)));
  const alternar = (id) => setMarcados((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));

  async function salvar(e) {
    e.preventDefault();
    setSalvando(true);
    const ok = await onSalvar(n, marcados, idsAntes);
    if (!ok) setSalvando(false);
  }

  return (
    <form className="form" onSubmit={salvar} style={{ maxWidth: "44rem", paddingBottom: "1rem" }}>
      <header className="cabeca" style={{ paddingBottom: 0 }}>
        <p className="olho">{editando ? `Editar ${T.nota.toLowerCase()}` : `Nova ${T.nota.toLowerCase()}`}</p>
        <h1 className="titulo pequeno">{editando ? `${n.tipo}${n.numero ? ` nº ${n.numero}` : ""}` : `Cadastrar ${T.nota.toLowerCase()}`}</h1>
      </header>

      <div className="campo">
        <span>Tipo</span>
        <div className="chips">{T.tiposNota.map((t) => <Chip key={t} ativo={n.tipo === t} onClick={() => u("tipo", t)}>{t}</Chip>)}</div>
        {n.tipo === "Receita Saúde" && <small>O recibo do Receita Saúde é emitido no app da Receita. Aqui você registra o número para controle e para a contabilidade.</small>}
      </div>
      <div className="duas">
        <Campo rotulo="Número"><input value={n.numero} onChange={(e) => u("numero", e.target.value)} placeholder="Ex.: 123" inputMode="numeric" /></Campo>
        <Campo rotulo="Emitida em"><input type="date" value={n.emitida_em} onChange={(e) => u("emitida_em", e.target.value)} /></Campo>
      </div>
      <Campo rotulo={`Tomador (${T.cliente})`} dica="Para quem a nota foi emitida. Escolher filtra a lista abaixo.">
        <select value={n.client_id} onChange={(e) => u("client_id", e.target.value)}>
          <option value="">Não informar</option>
          {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      </Campo>

      <div className="campo">
        <span>{cap(T.itens)} desta {T.nota.toLowerCase()}</span>
        {candidatos.length === 0
          ? <p className="vazio" style={{ padding: ".6rem 0" }}>Nenhum {T.item} pago sem {T.nota.toLowerCase()}{n.client_id ? ` para ${clientesPorId[n.client_id]?.nome}` : ""}.</p>
          : (
            <ul className="marcar">
              {candidatos.map((f) => (
                <li key={f.id}>
                  <label>
                    <input type="checkbox" checked={marcados.includes(f.id)} onChange={() => alternar(f.id)} />
                    <span>
                      <b>{nomeDe(f)}</b>
                      <small>{clientesPorId[f.client_id]?.nome || `Sem ${T.cliente}`} · {f.pago ? `pago em ${fmtDate(f.pago_em)}` : "ainda não pago"}</small>
                    </span>
                    <em>{brlCurto(f.valor)}</em>
                  </label>
                </li>
              ))}
            </ul>
          )}
        <button type="button" className="ligacao" style={{ justifySelf: "start" }} onClick={() => setVerNaoPagos(!verNaoPagos)}>
          {verNaoPagos ? "Mostrar só os pagos" : "Mostrar também os ainda não pagos"}
        </button>
      </div>

      <div className="total-nota"><span>Total da {T.nota.toLowerCase()}</span><strong>{brl(total)}</strong></div>

      <Campo rotulo="Observações"><textarea value={n.obs} onChange={(e) => u("obs", e.target.value)} placeholder="Opcional" /></Campo>

      <div className="botoes">
        <button type="submit" className="botao" disabled={salvando}>{salvando ? "Salvando…" : editando ? "Salvar alterações" : `Cadastrar ${T.nota.toLowerCase()}`}</button>
        {editando && <button type="button" className="botao perigo" onClick={() => onExcluir(nota)}><Icone nome="lixo" /> Excluir</button>}
        <button type="button" className="botao fantasma" onClick={() => voltar("/notas")}>Cancelar</button>
      </div>
    </form>
  );
}

// ── Exportar: planilhas e resumo para a contabilidade ─────────────────────────────
function periodoPronto(k, agora = new Date()) {
  const y = agora.getFullYear(), m = agora.getMonth();
  if (k === "mes") return [isoDe(new Date(y, m, 1)), isoDe(new Date(y, m + 1, 0))];
  if (k === "passado") return [isoDe(new Date(y, m - 1, 1)), isoDe(new Date(y, m, 0))];
  if (k === "ano") return [`${y}-01-01`, `${y}-12-31`];
  if (k === "anoPassado") return [`${y - 1}-01-01`, `${y - 1}-12-31`];
  return ["", ""];
}

const CHAVE_CONTADOR = "amigofreela-contador";

export function FolhaExportar({ nome, freelas, notas, clientesPorId, onFechar, onAviso }) {
  const T = useTermos();
  const [pronto, setPronto] = useState("passado");
  const [[de, ate], setPeriodo] = useState(() => periodoPronto("passado"));
  const [base, setBase] = useState("recebidos");
  const [verResumo, setVerResumo] = useState(false);
  const [contador, setContador] = useState(() => { try { return localStorage.getItem(CHAVE_CONTADOR) || ""; } catch { return ""; } });
  const mudarContador = (v) => { setContador(v); try { localStorage.setItem(CHAVE_CONTADOR, v.trim()); } catch { /* ok */ } };
  const escolher = (k) => { setPronto(k); setPeriodo(periodoPronto(k)); };

  const projetos = projetosDoPeriodo(freelas, { de, ate, base });
  const notasP = notasDoPeriodo(notas, { de, ate });
  const sufixo = `${de || "inicio"}_${ate || "hoje"}`;
  const resumo = resumoContador({ nome, T, de, ate, freelas, notas, clientesPorId });
  const assunto = `Resumo financeiro ${de ? fmtDate(de) : ""}${ate ? ` a ${fmtDate(ate)}` : ""}`.trim();

  function baixarProjetos() {
    baixarCSV(`amigofreela-${T.itens}-${sufixo}.csv`, csvProjetos(projetos, clientesPorId));
    onAviso("Planilha baixada");
  }
  function baixarNotas() {
    baixarCSV(`amigofreela-notas-${sufixo}.csv`, csvNotas(notasP, freelas, clientesPorId));
    onAviso("Planilha baixada");
  }
  async function copiar() {
    try { await navigator.clipboard.writeText(resumo); onAviso("Resumo copiado"); }
    catch { onAviso("Não foi possível copiar. Selecione o texto e copie.", true); }
  }

  return (
    <Folha titulo="Planilhas e resumo" onFechar={onFechar}>
      <div className="campo">
        <span>Período</span>
        <div className="chips">
          {[["passado", "Mês passado"], ["mes", "Este mês"], ["ano", "Este ano"], ["anoPassado", "Ano passado"], ["tudo", "Tudo"]].map(([k, r]) => (
            <Chip key={k} ativo={pronto === k} onClick={() => escolher(k)}>{r}</Chip>
          ))}
        </div>
      </div>
      <div className="duas">
        <Campo rotulo="De"><input type="date" value={de} onChange={(e) => { setPronto(""); setPeriodo([e.target.value, ate]); }} /></Campo>
        <Campo rotulo="Até"><input type="date" value={ate} onChange={(e) => { setPronto(""); setPeriodo([de, e.target.value]); }} /></Campo>
      </div>

      <div className="campo">
        <span>Planilha de {T.itens}</span>
        <div className="chips">
          <Chip ativo={base === "recebidos"} onClick={() => setBase("recebidos")}>Recebidos no período</Chip>
          <Chip ativo={base === "prazo"} onClick={() => setBase("prazo")}>Pela data / prazo</Chip>
        </div>
      </div>
      <div className="botoes pilha">
        <button type="button" className="botao linha" onClick={baixarProjetos} disabled={!projetos.length}>
          <Icone nome="baixar" /> {cap(T.itens)} ({projetos.length} · {brlCurto(soma(projetos))})
        </button>
        <button type="button" className="botao linha" onClick={baixarNotas} disabled={!notasP.length}>
          <Icone nome="baixar" /> {T.notas} ({notasP.length})
        </button>
        <button type="button" className="botao" onClick={() => setVerResumo(!verResumo)}>
          <Icone nome="email" /> Resumo para a contabilidade
        </button>
      </div>

      {verResumo && (
        <div className="campo">
          <span>Resumo</span>
          <input type="email" value={contador} onChange={(e) => mudarContador(e.target.value)} placeholder="Email da contabilidade (fica salvo neste aparelho)" aria-label="Email da contabilidade" />
          <textarea readOnly value={resumo} rows={10} className="resumo" onFocus={(e) => e.target.select()} />
          <small>Baixe as planilhas acima e anexe no email. O email abre no seu aplicativo de email, já com o texto.</small>
          <div className="botoes">
            <a className="botao pequeno" href={`mailto:${encodeURIComponent(contador.trim())}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(resumo)}`}>
              <Icone nome="email" /> Abrir no email
            </a>
            <button type="button" className="botao pequeno linha" onClick={copiar}><Icone nome="copiar" /> Copiar texto</button>
          </div>
        </div>
      )}
      <button type="button" className="botao fantasma" data-fechar onClick={onFechar}>Fechar</button>
    </Folha>
  );
}
