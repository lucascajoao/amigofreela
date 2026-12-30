import { useRef, useState } from "react";
import { hojeISO, lerValor, valorParaTexto } from "../lib/prazos.js";
import { ir, voltar } from "../lib/rota.js";
import { cap, novo, useTermos } from "../lib/profissoes.js";
import { BotaoQueExplica, Campo, Chip, Girando, Icone, STATUS_COR } from "../components/ui.jsx";
import { horasParaTexto, lerHoras } from "../lib/hora.js";
import { EscolherRepeticao, SEM_REPETIR, faltaNaRepeticao } from "../components/Serie.jsx";
import { textoFim, textoRepete } from "../lib/serie.js";
import { PacoteNoFormulario } from "../components/Pacote.jsx";
import { ParcelasNoFormulario } from "../components/Parcelas.jsx";
import { parcelamentoQueCobre } from "../lib/parcelas.js";
import Quando from "../components/Quando.jsx";
import { PedirPrazoAjuste } from "./Projeto.jsx";

const NF = ["A emitir", "Emitida", "Não se aplica"];

export default function FormProjeto({ inicial, clientes, clienteSugerido, dataSugerida = "", nomeSugerido = "", repetindo = false, primeiro = false, comHoras = false, freelas = [], onPacote, onParcelar, onNovoCliente, onSalvar }) {
  const T = useTermos();
  const editando = !!inicial?.id;
  const [f, setF] = useState(() => ({
    client_id: clienteSugerido || (clientes.length === 1 ? clientes[0].id : ""),
    projeto: nomeSugerido, inicio: editando ? "" : hojeISO(), prazo: dataSugerida, prazo_ajuste: "",
    status: T.inicial || "Em processo", pago: false, nf: "", obs: "", hora: "", ...inicial,
  }));
  const [valorTexto, setValorTexto] = useState(() => valorParaTexto(inicial?.valor));
  const [horasTexto, setHorasTexto] = useState(() => horasParaTexto(inicial?.horas));
  const [erroHoras, setErroHoras] = useState(false);
  const mostraHoras = comHoras && (f.status === "Finalizado" || inicial?.horas > 0);
  const [pedirAjuste, setPedirAjuste] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [repete, setRepete] = useState(SEM_REPETIR);
  const [plano, setPlano] = useState(null); // o valor dividido em parcelas, ainda não salvo
  const parcelado = inicial?.parcelado;
  const campoNome = useRef(null);
  const u = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const temNome = f.projeto.trim().length > 0;
  // Horário fixo: só para quem trabalha com hora marcada, e se já não estiver se repetindo.
  // Orçamento, retorno e o que já está em andamento não se repetem.
  const podeRepetir = T.agenda && !repetindo && !parcelado && !plano && (!T.inicial || f.status === T.inicial);
  // Orçamento não aprovado, horário fixo e o que já foi pago não se parcelam.
  const podeParcelar = !!onParcelar && !parcelado && !f.pago && f.status !== "Orçamento" && !repetindo && !(podeRepetir && repete.cada);
  const coberto = T.pacote && !plano && !lerValor(valorTexto) ? parcelamentoQueCobre(freelas, { ...f, valor: 0 }) : null;
  const etapas = (T.comOrcamento && !T.etapas.includes(f.status) ? [...T.etapas.slice(0, -1), f.status, T.etapas.at(-1)] : T.etapas)
    .filter((s) => s !== "Orçamento" || !(parcelado || plano));
  const faltaRepetir = podeRepetir ? faltaNaRepeticao(repete, f.prazo, T) : "";
  const valido = temNome && !faltaRepetir;

  function escolherStatus(s) {
    if (s === "Ajustes" && f.status !== "Ajustes") return setPedirAjuste(true);
    u("status", s);
  }

  async function salvar(e) {
    e.preventDefault();
    if (!valido || salvando) return;
    if (f.status === "Ajustes" && !f.prazo_ajuste) return setPedirAjuste(true);
    if (mostraHoras && horasTexto.trim() && !lerHoras(horasTexto)) { setErroHoras(true); return document.getElementById("form-horas")?.focus(); }
    setSalvando(true);
    const mudouStatus = !editando || f.status !== inicial.status;
    const ok = await onSalvar({ ...f, valor: lerValor(valorTexto), ...(mostraHoras ? { horas: lerHoras(horasTexto) } : {}), status_desde: mudouStatus ? hojeISO() : f.status_desde }, podeRepetir && repete.cada ? repete : null, podeParcelar ? plano : null);
    if (!ok) setSalvando(false);
  }

  const escolhaDaEtapa = (
    <div className="campo">
      <span>Em que pé está</span>
      <div className="chips">
        {etapas.map((s) => <Chip key={s} cor={STATUS_COR[s]} ativo={f.status === s} onClick={() => escolherStatus(s)}>{T.status[s]}</Chip>)}
      </div>
      {f.status === "Validação" && <small>Com o cliente: o prazo fica suspenso e não conta como atraso.</small>}
      {f.status === "Orçamento" && <small>O valor só entra em “a receber” depois que o {T.cliente} aprovar.</small>}
    </div>
  );

  async function parcelar() {
    const p = await onParcelar(f.projeto.trim(), lerValor(valorTexto), plano);
    if (p) { setPlano(p); setValorTexto(valorParaTexto(p.total)); }
  }

  return (
    <form className="form" onSubmit={salvar} style={{ maxWidth: "40rem", paddingBottom: "1rem" }}>
      <header className="cabeca" style={{ paddingBottom: 0 }}>
        <p className="olho">{editando ? `Editar ${T.item}` : primeiro ? `${T.g === "a" ? "Sua primeira" : "Seu primeiro"} ${T.item}` : novo(T)}</p>
        <h1 className="titulo pequeno">{editando ? f.projeto || cap(T.item) : "O que você vai fazer?"}</h1>
        {primeiro && <p className="dica">Registre agora e o app já começa a acompanhar {T.agenda ? "sua agenda" : "seus prazos"} e pagamentos.</p>}
      </header>

      <Campo rotulo={cap(T.item)}>
        <input ref={campoNome} value={f.projeto} onChange={(e) => u("projeto", e.target.value)} placeholder={T.exItem} autoFocus={!editando} />
      </Campo>

      <div className="campo">
        <span>{cap(T.cliente)}</span>
        <div className="chips">
          {clientes.map((c) => <Chip key={c.id} bolinha cor={c.cor} ativo={f.client_id === c.id} onClick={() => u("client_id", c.id)}>{c.nome}</Chip>)}
          {f.client_id && <Chip onClick={() => u("client_id", "")}>Sem {T.cliente}</Chip>}
          <Chip onClick={async () => { const novo = await onNovoCliente(); if (novo) u("client_id", novo.id); }}><Icone nome="mais" width="16" height="16" /> Novo {T.cliente}</Chip>
        </div>
      </div>

      {!parcelado && !plano && <Campo rotulo="Valor" dica={T.temRetorno && /^retorno/i.test(f.projeto.trim()) ? "Se o retorno não for cobrado, deixe em branco." : undefined}>
        <div className="dinheiro">
          <input inputMode="decimal" value={valorTexto} onChange={(e) => setValorTexto(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0" aria-label="Valor em reais" />
        </div>
      </Campo>}

      {(parcelado || podeParcelar) && <ParcelasNoFormulario plano={plano} parcelado={parcelado} onAbrir={parcelar} onTirar={() => setPlano(null)} />}
      {coberto && <p className="pacote-dica" role="status"><Icone nome="check" /><span><b>Já está nas parcelas de “{coberto.projeto}”.</b> Só ponha valor se for cobrar à parte.</span></p>}

      {T.pacote && onPacote && !parcelado && !plano && !coberto && (
        <PacoteNoFormulario cliente={clientes.find((c) => c.id === f.client_id)} freelas={freelas} temValor={lerValor(valorTexto) > 0}
          onCriar={async () => { if (await onPacote(clientes.find((c) => c.id === f.client_id))) setValorTexto(""); }} />
      )}

      {T.comOrcamento && escolhaDaEtapa}

      {T.agenda ? (
        <>
        <div className="duas">
          <Campo rotulo={T.prazos?.[f.status] || T.prazo}><input type="date" value={f.prazo} onChange={(e) => u("prazo", e.target.value)} /></Campo>
          <Campo rotulo={T.comOrcamento && f.status === "Ajustes" ? "Horário do retorno" : "Horário"}><input type="time" value={f.hora} onChange={(e) => u("hora", e.target.value)} /></Campo>
        </div>
        {podeRepetir
          ? <EscolherRepeticao r={repete} prazo={f.prazo} hora={f.hora} onMudar={setRepete} />
          : repetindo && <p className="repetir-resumo"><Icone nome="repetir" /><span>Repete {textoRepete(inicial)}, {textoFim(inicial.serie_regra)}. Ao salvar, você escolhe se muda só {T.g === "a" ? "esta ou as próximas" : "este ou os próximos"} também.</span></p>}
        </>
      ) : editando ? (
        <div className="duas">
          <Campo rotulo="Início"><input type="date" value={f.inicio} onChange={(e) => u("inicio", e.target.value)} /></Campo>
          <Campo rotulo={T.prazo}><input type="date" value={f.prazo} onChange={(e) => u("prazo", e.target.value)} /></Campo>
        </div>
      ) : (
        <Campo rotulo={T.prazo}><input type="date" value={f.prazo} onChange={(e) => u("prazo", e.target.value)} /></Campo>
      )}

      <Detalhes aberto={editando} semEtapa={T.comOrcamento}>
      {!editando && !T.agenda && (
        <Campo rotulo="Início"><input type="date" value={f.inicio} onChange={(e) => u("inicio", e.target.value)} /></Campo>
      )}

      {!T.comOrcamento && escolhaDaEtapa}

      {f.status === "Ajustes" && (
        <Campo rotulo={T.comOrcamento ? "Data do retorno" : "Prazo do ajuste"}><input type="date" value={f.prazo_ajuste} onChange={(e) => u("prazo_ajuste", e.target.value)} /></Campo>
      )}

      {mostraHoras && (
        <Campo rotulo="Quantas horas levou" dica={T.dicaHoras}>
          <input id="form-horas" value={horasTexto} onChange={(e) => { setHorasTexto(e.target.value); setErroHoras(false); }} placeholder="Ex.: 10 ou 1h30" maxLength={12} autoComplete="off" />
        </Campo>
      )}
      {erroHoras && <div role="alert" className="aviso">Não entendi o tempo. Escreva como 10, 1,5 ou 1h30.</div>}

      <div className="duas">
        {!parcelado && !plano && <div className="campo">
          <span>Pagamento</span>
          <div className="chips">
            <Chip ativo={!f.pago} onClick={() => u("pago", false)}>A receber</Chip>
            <Chip ativo={f.pago} cor="var(--feito)" onClick={() => u("pago", true)}>Pago</Chip>
          </div>
        </div>}
        {!parcelado && <div className="campo">
          <span>{T.nota}</span>
          <select value={f.nf} onChange={(e) => u("nf", e.target.value)} aria-label={T.nota}>
            <option value="">—</option>
            {NF.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>}
      </div>

      <Campo rotulo="Observações">
        <textarea value={f.obs} onChange={(e) => u("obs", e.target.value)} placeholder={T.exObs} />
      </Campo>
      </Detalhes>

      <div className="botoes">
        <BotaoQueExplica type="submit" pronto={valido} ocupado={salvando}
          motivo={temNome ? faltaRepetir : `Falta dar um nome ${T.g === "a" ? "à" : "ao"} ${T.item}.`} onExplicar={() => { if (!temNome) campoNome.current?.focus(); }}>
          {salvando ? <><Girando /> Salvando…</> : editando ? "Salvar alterações" : repete.cada && podeRepetir ? `Adicionar ${T.itens}` : `Adicionar ${T.item}`}
        </BotaoQueExplica>
        {primeiro
          ? <button type="button" className="botao fantasma" onClick={() => ir("/hoje", { substituir: true })}>Fazer isso depois</button>
          : <button type="button" className="botao fantasma" onClick={() => voltar("/projetos")}>Cancelar</button>}
      </div>

      {pedirAjuste && !T.perguntas?.retorno && (
        <PedirPrazoAjuste projeto={f.projeto} atual={f.prazo_ajuste}
          onConfirmar={(data) => { setF((p) => ({ ...p, status: "Ajustes", prazo_ajuste: data })); setPedirAjuste(false); }}
          onCancelar={() => setPedirAjuste(false)} />
      )}
      {pedirAjuste && T.perguntas?.retorno && (
        <Quando qual="retorno" pergunta={T.perguntas.retorno} f={f} onCancelar={() => setPedirAjuste(false)}
          onConfirmar={(m) => { setF((p) => ({ ...p, status: "Ajustes", ...m })); setPedirAjuste(false); }} />
      )}
    </form>
  );
}

function Detalhes({ aberto, semEtapa, children }) {
  if (aberto) return children;
  return (
    <details className="mais-detalhes">
      <summary>Mais detalhes <small>{semEtapa ? "" : "etapa, "}pagamento, nota e observações</small></summary>
      <div className="mais-detalhes-corpo">{children}</div>
    </details>
  );
}
