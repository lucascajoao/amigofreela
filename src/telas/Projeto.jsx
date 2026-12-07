import { useState } from "react";
import { STATUSES, brl, fmtDate, proximosPassos, situacao } from "../lib/prazos.js";
import { ir } from "../lib/rota.js";
import { Chip, Folha, Icone, STATUS_COR, STATUS_CURTO } from "../components/ui.jsx";

const EXPLICA = {
  "Em processo": "Você está trabalhando nele. O prazo está correndo.",
  "Validação": "Está com o cliente. O prazo fica suspenso até ele responder, então não conta como atraso.",
  "Ajustes": "O cliente pediu mudanças. Vale o prazo do ajuste, não o original.",
  "Finalizado": "Entregue. Agora só falta o dinheiro cair, se ainda não caiu.",
};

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

export default function Projeto({ f, cliente, onStatus, onPago, onNF, onExcluir }) {
  const [pedirAjuste, setPedirAjuste] = useState(false);
  if (!f) {
    return (
      <div className="cabeca">
        <h1 className="titulo">Não encontrado</h1>
        <p className="lead">Esse projeto foi apagado ou o link está errado.</p>
        <div><button type="button" className="botao" onClick={() => ir("/projetos", { substituir: true })}>Ver projetos</button></div>
      </div>
    );
  }

  const sit = situacao(f);
  const idx = STATUSES.indexOf(f.status);
  const cor = STATUS_COR[f.status];

  function passo(status) {
    if (status === "Ajustes") return setPedirAjuste(true);
    onStatus(f, status);
  }

  return (
    <article className="detalhe" style={{ "--cor": cor }}>
      <header className="cabeca">
        <p className="cliente-nome" style={{ "--cor": cliente?.cor }}>{cliente?.nome || "Sem cliente"}</p>
        <h1 className="titulo">{f.projeto}</h1>
        <div className="grande-valor">
          <span className={f.pago ? "tom-feito" : ""}>{brl(f.valor)}</span>
          <span className={`tom-${sit.tom}`} style={{ fontFamily: "var(--texto)", fontSize: "1rem", fontWeight: 600 }}>{sit.texto}</span>
        </div>
      </header>

      <ol className="etapas" aria-label="Etapas">
        {STATUSES.map((s, i) => (
          <li key={s} className={`etapa${i === idx ? " agora" : i < idx ? " passou" : ""}`} aria-current={i === idx ? "step" : undefined}>
            {STATUS_CURTO[s]}
            {s === "Validação" && <i>prazo pausa</i>}
            {s === "Ajustes" && f.prazo_ajuste && <i>até {fmtDate(f.prazo_ajuste).slice(0, 5)}</i>}
          </li>
        ))}
      </ol>

      <div style={{ display: "grid", gap: "1rem" }}>
        <section className="passo-box">
          <h2>E agora?</h2>
          <p>{EXPLICA[f.status]}</p>
          <div className="botoes pilha">
            {proximosPassos(f).map(([status, rotulo], i) => (
              <button key={status} type="button" className={`botao${i ? " linha" : ""}`} onClick={() => passo(status)}>
                {rotulo} <Icone nome="seta" />
              </button>
            ))}
          </div>
        </section>

        <section className="passo-box" style={{ "--cor": f.pago ? "var(--feito)" : "var(--acento)" }}>
          <h2>{f.pago ? "Pago" : "Pagamento"}</h2>
          <p>{f.pago ? `Recebido${f.pago_em ? ` em ${fmtDate(f.pago_em)}` : ""}.` : "Quando o dinheiro cair, marque aqui."}</p>
          <button type="button" className={`botao${f.pago ? " fantasma" : ""}`} onClick={() => onPago(f)}>
            {f.pago ? "Desfazer: ainda não recebi" : <><Icone nome="check" /> Recebi o pagamento</>}
          </button>
          <span className="rotulo" style={{ marginTop: ".3rem" }}>Nota fiscal</span>
          <div className="chips">
            {["A emitir", "Emitida", "Não se aplica"].map((n) => (
              <Chip key={n} ativo={f.nf === n} onClick={() => onNF(f, f.nf === n ? "" : n)}>{n}</Chip>
            ))}
          </div>
        </section>
      </div>

      <div style={{ display: "grid", gap: "1.2rem", alignContent: "start" }}>
        <dl className="pares">
          <div><dt>Prazo</dt><dd>{fmtDate(f.prazo)}</dd></div>
          {f.prazo_ajuste && <div><dt>Prazo do ajuste</dt><dd>{fmtDate(f.prazo_ajuste)}</dd></div>}
          <div><dt>Início</dt><dd>{fmtDate(f.inicio)}</dd></div>
          <div><dt>Status desde</dt><dd>{fmtDate(f.status_desde)}</dd></div>
          {f.obs && <div><dt>Observações</dt><dd>{f.obs}</dd></div>}
        </dl>
        <div className="botoes">
          <button type="button" className="botao linha" onClick={() => ir(`/projeto/${f.id}/editar`)}><Icone nome="editar" /> Editar</button>
          <button type="button" className="botao perigo" onClick={() => onExcluir(f)}><Icone nome="lixo" /> Excluir</button>
          {cliente && <button type="button" className="botao fantasma" onClick={() => ir(`/cliente/${cliente.id}`)}>Ver {cliente.nome}</button>}
        </div>
      </div>

      {pedirAjuste && (
        <PedirPrazoAjuste projeto={f.projeto} atual={f.prazo_ajuste}
          onConfirmar={(data) => { setPedirAjuste(false); onStatus(f, "Ajustes", data); }}
          onCancelar={() => setPedirAjuste(false)} />
      )}
    </article>
  );
}

