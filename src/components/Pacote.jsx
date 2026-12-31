// Pacote mensal nas telas: a janela de criar ou mudar, o quadro na ficha da pessoa e a
// tela de um mês. As contas ficam em lib/pacote.js.
import { useState } from "react";
import { brl, brlCurto, fmtDate, hojeISO, lerValor, parseISODate, valorParaTexto } from "../lib/prazos.js";
import { cap, plural, useTermos } from "../lib/profissoes.js";
import { ir } from "../lib/rota.js";
import { antesDoPacote, mesDoPacote, nomeDe, pacoteAtual, pacotesDe, situacaoPacote, venceu } from "../lib/pacote.js";
import { aindaVem } from "../lib/serie.js";
import { BotaoQueExplica, Campo, CartaoProjeto, Chip, Folha, Girando, Icone } from "./ui.jsx";

// Concordância: "quantas sessões", "quantos atendimentos".
const quantos = (T) => `quant${T.g}s ${T.itens}`;
const um = (T) => (T.g === "a" ? "uma" : "um");

// mes: o mês que está sendo mudado; sem ele, cria um pacote novo.
export function FolhaPacote({ cliente, mes, freelas, onSalvar, onFechar }) {
  const T = useTermos();
  const hoje = hojeISO();
  const usava = mes ? null : antesDoPacote(freelas, cliente.id, "", hoje).mensalidade?.proxima; // o item "Mensalidade", se houver
  const [texto, setTexto] = useState(() => valorParaTexto(mes?.valor ?? usava?.valor));
  const [data, setData] = useState(mes?.prazo || usava?.prazo || "");
  const [daqui, setDaqui] = useState(true);
  const [tirarValor, setTirarValor] = useState(true);
  const [trocar, setTrocar] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const valor = lerValor(texto);
  const d = parseISODate(data);
  const outroMes = !!(mes && d && data.slice(0, 7) !== mes.serie_dia.slice(0, 7));
  const falta = !(valor > 0) ? "Escreva quanto você cobra por mês." : !d ? "Escolha o dia do pagamento." : outroMes ? `Escolha um dia de ${mesDoPacote(mes)}.` : "";
  const antes = mes ? null : antesDoPacote(freelas, cliente.id, data, hoje);
  const n = antes?.comValor.length || 0;
  const temProximos = !!mes && freelas.some((f) => f.serie_id === mes.serie_id && f.id !== mes.id && !f.pago && f.serie_dia > mes.serie_dia);

  async function salvar(e) {
    e.preventDefault();
    if (falta || salvando) return;
    setSalvando(true);
    const ok = await onSalvar(mes ? { valor, prazo: data, daqui: daqui && temProximos }
      : { valor, primeiro: data, tirarValor: tirarValor ? antes.comValor : [], dadas: antes.dadas, trocar: trocar && antes.mensalidade ? antes.mensalidade.saem : [] });
    if (!ok) setSalvando(false);
  }
  return (
    <Folha titulo={mes ? "Mudar o pacote" : `Pacote mensal de ${cliente.nome}`} onFechar={onFechar}>
      <form className="form" onSubmit={salvar}>
        {!mes && <p>Um valor fechado por mês, não importa {quantos(T)}. Você marca um pagamento só.</p>}
        <Campo rotulo="Valor por mês">
          <div className="dinheiro"><input id="pacote-valor" inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0" /></div>
        </Campo>
        <Campo rotulo={mes ? `Pagamento de ${mesDoPacote(mes)}` : "Primeiro pagamento"} dica={!mes && d ? `Depois, todo dia ${d.getDate()}.` : undefined}>
          <input id="pacote-data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
        </Campo>
        {temProximos && (
          <div className="campo" role="group" aria-label="Vale para">
            <span>Vale para</span>
            <div className="chips">
              <Chip ativo={daqui} onClick={() => setDaqui(true)}>{cap(mesDoPacote(mes))} em diante</Chip>
              <Chip ativo={!daqui} onClick={() => setDaqui(false)}>Só {mesDoPacote(mes)}</Chip>
            </div>
          </div>
        )}
        {(n > 0 || antes?.mensalidade) && (
          <div className="marcar">
            {n > 0 && (
              <label>
                <input type="checkbox" checked={tirarValor} onChange={(e) => setTirarValor(e.target.checked)} />
                <span><b>Pôr {T.g}s próxim{T.g}s {T.itens} no pacote</b><small>{plural(n, `${T.item} marcad${T.g} tem`, `${T.itens} marcad${T.g}s têm`)} valor próprio. Ele sai, para não cobrar duas vezes.</small></span>
              </label>
            )}
            {antes.mensalidade && (
              <label>
                <input type="checkbox" checked={trocar} onChange={(e) => setTrocar(e.target.checked)} />
                <span><b>Trocar “{antes.mensalidade.proxima.projeto}” pelo pacote</b><small>Os próximos meses saem da agenda. O que já passou continua.</small></span>
              </label>
            )}
          </div>
        )}
        {!mes && <p className="painel-dica">{cap(T.g)}s {T.itens} sem valor entram no pacote e não aparecem mais como falta receber. Se marcar {um(T)} {T.item} extra com valor, {T.g === "a" ? "ela é cobrada" : "ele é cobrado"} à parte.</p>}
        <div className="botoes pilha">
          <BotaoQueExplica type="submit" pronto={!falta} ocupado={salvando} motivo={falta} onExplicar={() => document.getElementById(valor > 0 ? "pacote-data" : "pacote-valor")?.focus()}>
            {salvando ? <><Girando /> Salvando…</> : mes ? "Salvar" : "Criar pacote"}
          </BotaoQueExplica>
          <button type="button" className="botao fantasma" data-fechar onClick={onFechar}>Cancelar</button>
        </div>
      </form>
    </Folha>
  );
}

// Na ficha do aluno ou paciente: o combinado, o que está em aberto e os meses já pagos.
export function QuadroPacote({ cliente, freelas, onCriar, onMudar, onEncerrar, onPago }) {
  const T = useTermos();
  const [verPagos, setVerPagos] = useState(false);
  const p = pacoteAtual(freelas, cliente.id);
  const meses = pacotesDe(freelas, cliente.id);
  const proximo = meses.find((f) => aindaVem(f));
  const abertos = meses.filter((f) => !f.pago && (venceu(f) || f === proximo));
  const pagos = meses.filter((f) => f.pago).reverse();
  if (!p && !meses.length) {
    return (
      <section className="pacote-convite">
        <p><b>Cobra um valor fechado por mês?</b> Crie um pacote e marque um pagamento só, não importa {quantos(T)}.</p>
        <button type="button" className="botao pequeno" onClick={() => onCriar(cliente)}><Icone nome="mais" /> Criar pacote mensal</button>
      </section>
    );
  }
  const abrir = (f) => ir(`/projeto/${f.id}`);
  return (
    <section className="secao">
      <div className="secao-cabeca"><h2>Pacote mensal</h2><small>{p ? `${brlCurto(p.valor)} todo dia ${p.dia}` : "encerrado"}</small></div>
      {p?.ate && proximo && <p className="painel-dica">O último mês é {mesDoPacote(meses.at(-1))}.</p>}
      <div className="lista-projetos">
        {[...abertos, ...(verPagos ? pagos : pagos.slice(0, 1))].map((f) => <CartaoProjeto key={f.id} f={f} cliente={cliente} onAbrir={abrir} onPago={onPago} semSelo />)}
      </div>
      <div className="botoes pacote-acoes">
        {p && !p.mes.pago && <button type="button" className="botao pequeno linha" onClick={() => onMudar(cliente, p.mes)}><Icone nome="editar" /> Mudar</button>}
        {p && proximo && !p.ate && <button type="button" className="botao pequeno linha" onClick={() => onEncerrar(cliente)}>Encerrar pacote</button>}
        {!p && <button type="button" className="botao pequeno linha" onClick={() => onCriar(cliente)}><Icone nome="mais" /> Criar outro pacote</button>}
        {pagos.length > 1 && <button type="button" className="ligacao" onClick={() => setVerPagos(!verPagos)}>{verPagos ? "Mostrar só o último pago" : `Ver os ${pagos.length} meses pagos`}</button>}
      </div>
    </section>
  );
}

// "Recebi", cobrar e nota de um pagamento com vencimento (mês do pacote ou parcela).
export function QuadroVencimento({ f, cliente, nota, titulo, dica, onPago, onNF, onCobrar }) {
  const T = useTermos();
  return (
    <section className="passo-box" style={{ "--cor": f.pago ? "var(--feito)" : "var(--acento)" }}>
      <h2>{f.pago ? "Pago" : titulo}</h2>
      <p>{f.pago ? `Recebido${f.pago_em ? ` em ${fmtDate(f.pago_em)}` : ""}.` : dica}</p>
      <button type="button" className={`botao${f.pago ? " fantasma" : ""}`} onClick={() => onPago(f)}>
        {f.pago ? "Desfazer: ainda não recebi" : <><Icone nome="check" /> Recebi o pagamento</>}
      </button>
      {venceu(f) && <button type="button" className="botao linha" onClick={() => onCobrar(f)}><Icone nome="balao" /> Cobrar {cliente?.nome || "o pagamento"}</button>}
      <span className="rotulo" style={{ marginTop: ".3rem" }}>{T.nota}</span>
      {nota ? (
        <button type="button" className="ligacao" style={{ justifySelf: "start" }} onClick={() => ir(`/nota/${nota.id}`)}>
          Está na nota {nota.tipo}{nota.numero ? ` nº ${nota.numero}` : ""} de {fmtDate(nota.emitida_em)}
        </button>
      ) : (
        <div className="chips">
          {["A emitir", "Emitida", "Não se aplica"].map((x) => <Chip key={x} ativo={f.nf === x} onClick={() => onNF(f, f.nf === x ? "" : x)}>{x}</Chip>)}
        </div>
      )}
    </section>
  );
}

// A tela de um mês do pacote (#/projeto/ID).
export function MesDoPacote({ f, cliente, nota, freelas, onPago, onNF, onCobrar, onMudar, onPular }) {
  const T = useTermos();
  const sit = situacaoPacote(f);
  const mes = f.serie_dia.slice(0, 7);
  const aulas = freelas.filter((x) => x.noPacote && x.client_id === f.client_id && (x.prazo || "").startsWith(mes));
  const feitas = aulas.filter((x) => x.status === "Finalizado").length;
  return (
    <article className="detalhe" style={{ "--cor": f.pago ? "var(--feito)" : "var(--acento)" }}>
      <header className="cabeca">
        <p className="cliente-nome" style={{ "--cor": cliente?.cor }}>{cliente?.nome || `Sem ${T.cliente}`}</p>
        <h1 className="titulo">{nomeDe(f)}</h1>
        <div className="grande-valor">
          <span className={f.pago ? "tom-feito" : ""}>{brl(f.valor)}</span>
          <span className={`tom-${sit.tom}`} style={{ fontFamily: "var(--texto)", fontSize: "1rem", fontWeight: 600 }}>{sit.texto}</span>
        </div>
      </header>
      <div style={{ display: "grid", gap: "1rem" }}>
        <QuadroVencimento f={f} cliente={cliente} nota={nota} titulo="Pagamento do mês" onPago={onPago} onNF={onNF} onCobrar={onCobrar}
          dica={`Quando o dinheiro cair, marque aqui. Vale por tod${T.g}s ${T.g}s ${T.itens} do mês.`} />
      </div>
      <div style={{ display: "grid", gap: "1.2rem", alignContent: "start" }}>
        <dl className="pares">
          <div><dt>Vencimento</dt><dd>{fmtDate(f.prazo)}</dd></div>
          <div><dt>{cap(T.itens)} no mês</dt><dd>{aulas.length ? `${aulas.length} (${feitas} já ${T.status.Finalizado.toLowerCase()}${feitas === 1 ? "" : "s"})` : `nenhum${T.g === "a" ? "a" : ""} marcad${T.g}`}</dd></div>
        </dl>
        <div className="botoes">
          {!f.pago && cliente && <button type="button" className="botao linha" onClick={() => onMudar(cliente, f)}><Icone nome="editar" /> Mudar</button>}
          <button type="button" className="botao perigo" onClick={() => onPular(f)}><Icone nome="lixo" /> {f.pago ? "Excluir" : "Não cobrar este mês"}</button>
          {cliente && <button type="button" className="botao fantasma" onClick={() => ir(`/cliente/${cliente.id}`)}>Ver {cliente.nome}</button>}
        </div>
      </div>
    </article>
  );
}

// No formulário da aula: avisa que a pessoa tem pacote ou oferece criar um.
export function PacoteNoFormulario({ cliente, freelas, temValor, onCriar }) {
  const T = useTermos();
  const p = cliente && pacoteAtual(freelas, cliente.id);
  if (p) {
    return (
      <p className="pacote-dica" role="status"><Icone nome="check" />
        <span>{temValor
          ? <>{cliente.nome} tem pacote mensal. Com valor, {T.g === "a" ? "esta" : "este"} {T.item} é extra e cobrad{T.g} à parte.</>
          : <><b>No pacote de {cliente.nome}</b>, {brlCurto(p.valor)} por mês. Só ponha valor se for {um(T)} {T.item} extra.</>}</span>
      </p>
    );
  }
  if (!cliente) return <small className="dica">Cobra um valor fechado por mês? Escolha o {T.cliente} e o botão do pacote mensal aparece aqui.</small>;
  return (
    <div className="pacote-convite no-formulario">
      <p><b>Cobra um valor fechado por mês?</b></p>
      <button type="button" className="botao pequeno" onClick={onCriar}><Icone nome="mais" /> Criar pacote mensal</button>
    </div>
  );
}

