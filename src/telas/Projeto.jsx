import { useEffect, useRef, useState } from "react";
import { brl, fmtDate, proximosPassos, situacao, valorCheio } from "../lib/prazos.js";
import { ir } from "../lib/rota.js";
import { cap, useTermos } from "../lib/profissoes.js";
import { ondeEstaPago, semCobranca } from "../lib/pacote.js";
import { Chip, Folha, Icone, STATUS_COR } from "../components/ui.jsx";
import { QuadroParcelas } from "../components/Parcelas.jsx";
import { textoPagas } from "../lib/parcelas.js";
import { QuadroRepeticao } from "../components/Serie.jsx";
import { ehSerie } from "../lib/serie.js";
import Quando from "../components/Quando.jsx";
import { HoraDoTrabalho } from "../components/Hora.jsx";

// Ao voltar para Ajustes, o prazo original já foi cumprido: pergunta o novo.
export function PedirPrazoAjuste({ projeto, atual, onConfirmar, onCancelar }) {
  const [data, setData] = useState(atual || "");
  return (
    <Folha titulo="Novo prazo para os ajustes" onFechar={onCancelar}>
      <p>{projeto ? `“${projeto}” voltou` : "O projeto voltou"} com ajustes. O prazo original já foi cumprido. Até quando você entrega os ajustes?</p>
      <label className="campo"><span>Prazo do ajuste</span>
        <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
      </label>
      <div className="botoes pilha">
        <button type="button" className="botao" disabled={!data} onClick={() => onConfirmar(data)}>Confirmar</button>
        <button type="button" className="botao fantasma" data-fechar onClick={onCancelar}>Cancelar</button>
      </div>
    </Folha>
  );
}

export default function Projeto({ f, cliente, nota, onStatus, onPago, onNF, onExcluir, onDuplicar, onCobrar, minimoHora, onHoras, freelas = [], onParcelar, onPararRepeticao }) {
  const T = useTermos();
  const [pedirAjuste, setPedirAjuste] = useState(false);
  const [perguntando, setPerguntando] = useState(null); // [etapa, pergunta]
  // "Pago" comemora só quando o pagamento acabou de entrar, não ao abrir a tela.
  const pagoAntes = useRef(f?.pago);
  const [pagouAgora, setPagouAgora] = useState(false);
  useEffect(() => { if (f?.pago && !pagoAntes.current) setPagouAgora(true); pagoAntes.current = f?.pago; }, [f?.pago]);
  if (!f) {
    return (
      <div className="cabeca">
        <h1 className="titulo">Não encontrado</h1>
        <p className="lead">Foi apagado ou o link está errado.</p>
        <div><button type="button" className="botao" onClick={() => ir("/projetos", { substituir: true })}>Ver {T.itens}</button></div>
      </div>
    );
  }

  const gratis = semCobranca(T, f); // retorno sem valor ou aula do pacote: não entra em cobrança
  const sit = f.parcelado && f.status === "Finalizado" ? { texto: textoPagas(f), tom: f.pago ? "feito" : "cobrar" } : gratis && f.status === "Finalizado" ? { texto: `${T.status.Finalizado}, ${f.noPacote ? ondeEstaPago(f) : "sem cobrança"}`, tom: "feito" } : situacao(f, new Date(), T);
  // Etapa que só aparece de vez em quando entra antes da última. Em serviços, ela ocupa o
  // lugar de Fazendo, para caber no celular.
  const comuns = T.comOrcamento && !T.etapas.includes(f.status) ? T.etapas.filter((s) => s !== "Em processo") : T.etapas;
  const etapas = T.etapas.includes(f.status) ? T.etapas : [...comuns.slice(0, -1), f.status, comuns.at(-1)];
  const idx = etapas.indexOf(f.status);
  const cor = STATUS_COR[f.status];

  function passo(status, pergunta) {
    if (T.perguntas?.[pergunta]) return setPerguntando([status, pergunta]);
    if (status === "Ajustes") return setPedirAjuste(true);
    onStatus(f, status);
  }

  return (
    <article className="detalhe" style={{ "--cor": cor }}>
      <header className="cabeca">
        <p className="cliente-nome" style={{ "--cor": cliente?.cor }}>{cliente?.nome || `Sem ${T.cliente}`}</p>
        <h1 className="titulo">{f.projeto}</h1>
        <div className="grande-valor">
          {!f.noPacote && <span className={f.pago ? "tom-feito" : ""}>{brl(valorCheio(f))}</span>}
          <span className={`tom-${sit.tom}`} style={{ fontFamily: "var(--texto)", fontSize: "1rem", fontWeight: 600 }}>{sit.texto}</span>
        </div>
      </header>

      <ol className="etapas" aria-label="Etapas" style={{ gridTemplateColumns: `repeat(${etapas.length}, 1fr)` }}>
        {etapas.map((s, i) => (
          <li key={s} className={`etapa${i === idx ? " agora" : i < idx ? " passou" : ""}`} aria-current={i === idx ? "step" : undefined}>
            {T.status[s]}
            {s === "Validação" && <i>prazo pausa</i>}
            {s === "Ajustes" && f.prazo_ajuste && <i>{T.comOrcamento ? "" : "até "}{fmtDate(f.prazo_ajuste).slice(0, 5)}</i>}
          </li>
        ))}
      </ol>

      <div style={{ display: "grid", gap: "1rem" }}>
        <section className="passo-box">
          <h2>E agora?</h2>
          <p>{(f.noPacote || f.parcelado) && f.status === "Finalizado" ? `${cap(T.item)} ${T.status.Finalizado.toLowerCase()}.` : T.explica[f.status]}</p>
          <div className="botoes pilha">
            {T.temRetorno && f.status === "Finalizado" && (
              <button type="button" className="botao" onClick={() => ir(`/novo?retorno=1${f.client_id ? `&cliente=${f.client_id}` : ""}`)}><Icone nome="repetir" /> Marcar retorno</button>
            )}
            {proximosPassos(f, T).map(([status, rotulo, pergunta], i) => (
              <button key={status} type="button" className={`botao${i || ((T.comOrcamento || T.temRetorno) && f.status === "Finalizado") ? " linha" : ""}`} onClick={() => passo(status, pergunta)}>
                {rotulo} <Icone nome="seta" />
              </button>
            ))}
            {f.status === "Orçamento" && <button type="button" className="botao linha" onClick={() => onExcluir(f)}>Não fechou: tirar da lista</button>}
          </div>
        </section>

        {f.parcelado ? <QuadroParcelas f={f} freelas={freelas} onPago={onPago} onCobrar={onCobrar} onMudar={onParcelar} />
        : f.status !== "Orçamento" && <section className="passo-box" style={{ "--cor": f.pago ? "var(--feito)" : "var(--acento)" }}>
          <h2 key={f.pago ? "pago" : "aberto"} className={f.pago && pagouAgora ? "pago-pop" : undefined}>{f.noPacote ? (f.porParcela ? "Nas parcelas" : "No pacote mensal") : gratis ? "Sem cobrança" : f.pago ? "Pago" : "Pagamento"}</h2>
          {f.noPacote ? <>
          <p>{f.porParcela ? <>O pagamento já está nas parcelas de “{f.porParcela.projeto}”.</> : "O pagamento é um só por mês."} Se for {T.g === "a" ? "uma" : "um"} {T.item} extra, toque em Editar e ponha o valor.</p>
          <button type="button" className="botao linha" onClick={() => ir(f.porParcela ? `/projeto/${f.porParcela.id}` : `/cliente/${f.client_id}`)}>{f.porParcela ? "Ver as parcelas" : "Ver o pacote"} <Icone nome="seta" /></button>
          </> : gratis ? <p>Este retorno está sem valor. Se for cobrar, toque em Editar e ponha o valor.</p> : <>
          <p>{f.pago ? `Recebido${f.pago_em ? ` em ${fmtDate(f.pago_em)}` : ""}.` : "Quando o dinheiro cair, marque aqui."}</p>
          <button type="button" className={`botao${f.pago ? " fantasma" : ""}`} onClick={() => onPago(f)}>
            {f.pago ? "Desfazer: ainda não recebi" : <><Icone nome="check" /> Recebi o pagamento</>}
          </button>
          {!f.pago && f.status === "Finalizado" && onCobrar && (
            <button type="button" className="botao linha" onClick={() => onCobrar(f)}><Icone nome="balao" /> Cobrar {cliente?.nome || "o pagamento"}</button>
          )}
          {!f.pago && !ehSerie(f) && onParcelar && (
            <button type="button" className="botao linha" onClick={() => onParcelar(f)}><Icone nome="dinheiro" /> Parcelar o pagamento</button>
          )}
          </>}
          {!f.noPacote && <>
          <span className="rotulo" style={{ marginTop: ".3rem" }}>{T.nota}</span>
          {nota ? (
            <button type="button" className="ligacao" style={{ justifySelf: "start" }} onClick={() => ir(`/nota/${nota.id}`)}>
              Está {T.nota === "Recibo" ? "no recibo" : "na nota"} {nota.tipo}{nota.numero ? ` nº ${nota.numero}` : ""} de {fmtDate(nota.emitida_em)}
            </button>
          ) : (
            <div className="chips">
              {["A emitir", "Emitida", "Não se aplica"].map((n) => (
                <Chip key={n} ativo={f.nf === n} onClick={() => onNF(f, f.nf === n ? "" : n)}>{n}</Chip>
              ))}
              {f.pago && <Chip onClick={() => ir(`/nota/nova${f.client_id ? `?cliente=${f.client_id}` : ""}`)}><Icone nome="mais" width="16" height="16" /> Cadastrar</Chip>}
            </div>
          )}
          </>}
        </section>}

        {T.agenda && ehSerie(f) && <QuadroRepeticao f={f} freelas={freelas} onParar={onPararRepeticao} />}

        {minimoHora > 0 && <HoraDoTrabalho f={f} minimo={minimoHora} onInformar={onHoras} />}
      </div>

      <div style={{ display: "grid", gap: "1.2rem", alignContent: "start" }}>
        <dl className="pares">
          <div><dt>{T.prazos?.[f.status]?.split(",")[0] || (T.prazo.split(" ")[0] === "Prazo" ? "Prazo" : "Data")}</dt><dd>{fmtDate(f.prazo)}{T.agenda && f.hora && !f.prazo_ajuste ? ` às ${f.hora}` : ""}</dd></div>
          {f.prazo_ajuste && <div><dt>{T.comOrcamento ? "Retorno" : "Prazo do ajuste"}</dt><dd>{fmtDate(f.prazo_ajuste)}{T.agenda && f.hora ? ` às ${f.hora}` : ""}</dd></div>}
          <div><dt>Início</dt><dd>{fmtDate(f.inicio)}</dd></div>
          <div><dt>Status desde</dt><dd>{fmtDate(f.status_desde)}</dd></div>
          {f.obs && <div><dt>Observações</dt><dd>{f.obs}</dd></div>}
        </dl>
        <div className="botoes">
          <button type="button" className="botao linha" onClick={() => ir(`/projeto/${f.id}/editar`)}><Icone nome="editar" /> Editar</button>
          <button type="button" className="botao linha" onClick={() => onDuplicar(f)}><Icone nome="copiar" /> Duplicar</button>
          <button type="button" className="botao perigo" onClick={() => onExcluir(f)}><Icone nome="lixo" /> Excluir</button>
          {cliente && <button type="button" className="botao fantasma" onClick={() => ir(`/cliente/${cliente.id}`)}>Ver {cliente.nome}</button>}
        </div>
      </div>

      {perguntando && (
        <Quando qual={perguntando[1]} pergunta={T.perguntas[perguntando[1]]} f={f} onCancelar={() => setPerguntando(null)}
          onConfirmar={({ prazo_ajuste, ...junto }) => { setPerguntando(null); onStatus(f, perguntando[0], prazo_ajuste, junto); }} />
      )}
      {pedirAjuste && (
        <PedirPrazoAjuste projeto={f.projeto} atual={f.prazo_ajuste}
          onConfirmar={(data) => { setPedirAjuste(false); onStatus(f, "Ajustes", data); }}
          onCancelar={() => setPedirAjuste(false)} />
      )}
    </article>
  );
}

