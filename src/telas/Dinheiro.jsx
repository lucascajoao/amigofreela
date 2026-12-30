import { useState } from "react";
import { brlCurto, fmtCurto, hojeISO, lerValor, mesCurto, mesKey, nomeMes, porMes, semOrcamentos, soma, valorParaTexto } from "../lib/prazos.js";
import { ir } from "../lib/rota.js";
import { BotaoQueExplica, CartaoProjeto, Contador } from "../components/ui.jsx";
import { comoPaga, previsaoEntrada } from "../lib/insights.js";
import { useTermos } from "../lib/profissoes.js";
import { ehPacote, ehPagamento } from "../lib/pacote.js";
import { ehParcela } from "../lib/parcelas.js";
import { semFuturas } from "../lib/serie.js";
import { TrocaDinheiro } from "./Notas.jsx";
import { CartaoHora } from "../components/Hora.jsx";

// Limite anual do MEI por ano (Lei Complementar 238/2026): R$ 81 mil até 2026,
// R$ 110 mil em 2027 e R$ 140 mil a partir de 2028.
export function limiteMei(ano) {
  const a = Number(ano) || new Date().getFullYear();
  if (a >= 2028) return 140000;
  if (a === 2027) return 110000;
  return 81000;
}
export const LIMITE_MEI = 81000; // limite até 2026; use limiteMei(ano) para o ano certo
const NOMES_MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

// Quanto entrou em cada mês de um ano (pela data em que o pagamento caiu).
export function fechamentoDoAno(freelas, ano) {
  const meses = Array(12).fill(0);
  const anos = new Set([String(new Date().getFullYear())]);
  for (const f of freelas) {
    if (!f.pago) continue;
    const d = f.pago_em || f.prazo || "";
    if (!d) continue;
    anos.add(d.slice(0, 4));
    if (d.startsWith(ano)) meses[Number(d.slice(5, 7)) - 1] += Number(f.valor) || 0;
  }
  const total = meses.reduce((a, b) => a + b, 0);
  return { meses, total, anos: [...anos].sort().reverse() };
}

function FechamentoAno({ freelas, regime, onRegime, onRetrospectiva }) {
  const [ano, setAno] = useState(String(new Date().getFullYear()));
  const { meses, total, anos } = fechamentoDoAno(freelas, ano);
  const limite = limiteMei(ano);
  const pctMei = Math.min(100, Math.round((total / limite) * 100));
  return (
    <section className="secao fechamento" aria-labelledby="fechamento-titulo">
      <div className="secao-cabeca">
        <h2 id="fechamento-titulo">Fechamento do ano</h2>
        <select className="seletor" value={ano} onChange={(e) => setAno(e.target.value)} aria-label="Ano">
          {anos.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>
      <div className="placar">
        <div><strong className="tom-feito">{brlCurto(total)}</strong><span>recebido em {ano}</span></div>
        <div><strong>{brlCurto(total / Math.max(1, meses.filter((v) => v > 0).length))}</strong><span>média por mês com entrada</span></div>
      </div>
      {regime === "mei" && (
        <div className="meta-mei">
          <div className="meta-mei-texto"><b>Limite do MEI:</b> {pctMei}% do limite anual de {brlCurto(limite)}</div>
          <div className={`meta-mei-barra${pctMei >= 80 ? " alerta" : ""}`} role="meter" aria-label="Uso do limite do MEI" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pctMei}><i style={{ width: `${pctMei}%` }} /></div>
          {pctMei >= 80 && <small className="tom-cobrar">Perto do limite. Vale conversar com a contabilidade antes de passar.</small>}
        </div>
      )}
      {!regime && onRegime && (
        <div className="meta-mei">
          <div className="meta-mei-texto">Você é MEI? Se for, o app acompanha o limite anual ({brlCurto(limite)} em {ano}) para você.</div>
          <div className="botoes">
            <button type="button" className="botao pequeno" onClick={() => onRegime("mei")}>Sou MEI</button>
            <button type="button" className="botao pequeno linha" onClick={() => onRegime("outro")}>Não sou MEI</button>
          </div>
        </div>
      )}
      <table className="tabela-meses">
        <caption>Recebido por mês em {ano}. Serve de base para o Carnê-Leão (quem recebe de pessoa física) e para a declaração anual.</caption>
        <thead><tr><th scope="col">Mês</th><th scope="col">Recebido</th></tr></thead>
        <tbody>{meses.map((v, i) => <tr key={i} className={v ? "" : "zero"}><th scope="row">{NOMES_MES[i]}</th><td>{brlCurto(v)}</td></tr>)}</tbody>
        <tfoot><tr><th scope="row">Total</th><td>{brlCurto(total)}</td></tr></tfoot>
      </table>
      {onRetrospectiva && total > 0 && (
        <button type="button" className="botao linha" style={{ justifySelf: "start" }} onClick={() => onRetrospectiva(ano)}>Ver a retrospectiva de {ano}</button>
      )}
      <p className="painel-dica">Valores pelo que você marcou como pago no app. Confira sempre com a contabilidade: o app organiza, mas não substitui a orientação dela.</p>
    </section>
  );
}

// Quanto entrou no mês corrente (pela data em que o pagamento caiu).
export function recebidoNoMes(freelas, agora = new Date()) {
  const mes = hojeISO(agora).slice(0, 7);
  return soma(freelas.filter((f) => f.pago && (f.pago_em || f.prazo || "").startsWith(mes)));
}

function MetaMes({ freelas, meta, onMeta }) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState("");
  const recebido = recebidoNoMes(freelas);
  const mes = nomeMes(hojeISO().slice(0, 7)).split(" ")[0].toLowerCase();
  const pct = meta ? Math.min(100, Math.round((recebido / meta) * 100)) : 0;

  function abrirEdicao() { setTexto(meta ? valorParaTexto(meta) : ""); setEditando(true); }
  async function salvar(e) {
    e.preventDefault();
    const v = lerValor(texto);
    if (v <= 0) return;
    await onMeta(v);
    setEditando(false);
  }

  if (editando || !meta) {
    return (
      <section className="secao meta-mes" aria-labelledby="meta-titulo">
        <h2 id="meta-titulo">Meta de {mes}</h2>
        {!meta && !editando && <p className="painel-dica">Quanto você quer receber por mês? O app mostra quanto falta.</p>}
        <form className="meta-mes-form" onSubmit={salvar}>
          <label className="campo">
            <span>Meta do mês (R$)</span>
            <input id="meta-valor" inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: 3.000" />
          </label>
          <div className="botoes">
            <BotaoQueExplica type="submit" className="botao pequeno" pronto={lerValor(texto) > 0} motivo="Escreva quanto você quer receber no mês."
              onExplicar={() => document.getElementById("meta-valor")?.focus()}>Salvar meta</BotaoQueExplica>
            {editando && meta ? <button type="button" className="botao pequeno linha" onClick={() => setEditando(false)}>Cancelar</button> : null}
            {editando && meta ? <button type="button" className="ligacao" onClick={async () => { await onMeta(null); setEditando(false); }}>Tirar meta</button> : null}
          </div>
        </form>
      </section>
    );
  }

  const falta = Math.max(0, meta - recebido);
  return (
    <section className="secao meta-mes" aria-labelledby="meta-titulo">
      <div className="secao-cabeca">
        <h2 id="meta-titulo">Meta de {mes}</h2>
        <button type="button" className="ligacao" onClick={abrirEdicao}>Mudar meta</button>
      </div>
      <div className="meta-mei-texto">
        <b>{brlCurto(recebido)}</b> de {brlCurto(meta)}
        {falta > 0 ? <> · faltam {brlCurto(falta)}</> : <> · meta batida!</>}
      </div>
      <div className={`meta-mei-barra${pct >= 100 ? " batida" : ""}`} role="meter" aria-label={`Meta de ${mes}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: `${pct}%` }} /></div>
    </section>
  );
}

export default function Dinheiro({ freelas, todosFreelas = freelas, clientes, clientesPorId, onPago, regime, onRegime, meta, onMeta, onRetrospectiva, hora }) {
  const T = useTermos();
  const contam = semOrcamentos(freelas); // orçamento não aprovado ainda não é dinheiro
  const meses = porMes(contam, 6);
  const [mesSel, setMesSel] = useState(meses[meses.length - 1].mes);
  const abrir = (f) => ir(`/projeto/${f.id}`);

  // O que se repete daqui para a frente ainda não é dívida: entra só na previsão.
  const abertos = semFuturas(freelas).filter((f) => !f.pago && !f.noPacote && !f.parcelado);
  const aReceber = soma(abertos);
  const ano = String(new Date().getFullYear());
  const recebidoAno = soma(freelas.filter((f) => f.pago && (f.pago_em || f.prazo || "").startsWith(ano)));
  const maior = Math.max(1, ...meses.map((m) => m.total));
  const previsao = previsaoEntrada(freelas);

  const devedores = clientes
    .map((c) => ({ c, itens: abertos.filter((f) => f.client_id === c.id) }))
    .concat([{ c: { id: "", nome: `Sem ${T.cliente}`, cor: "var(--tinta-3)" }, itens: abertos.filter((f) => !f.client_id) }])
    .filter((d) => d.itens.length)
    .sort((a, b) => soma(b.itens) - soma(a.itens));

  const doMes = contam.filter((f) => mesKey(f.prazo) === mesSel && !f.noPacote && !f.parcelado).sort((a, b) => (a.prazo || "").localeCompare(b.prazo || ""));
  const totalMes = soma(doMes);
  const recMes = soma(doMes.filter((f) => f.pago));

  if (!freelas.length && !todosFreelas.length) {
    return (
      <>
      <TrocaDinheiro atual="dinheiro" />
      <header className="cabeca">
        <h1 className="titulo">Dinheiro</h1>
        <p className="lead">Os valores aparecem aqui conforme você cadastra {T.itens}.</p>
      </header>
      </>
    );
  }

  return (
    <>
      <TrocaDinheiro atual="dinheiro" />
      <header className="cabeca">
        <p className="olho">quanto ainda vai entrar</p>
        <h1 className="titulo"><em><Contador valor={aReceber} formatar={brlCurto} /></em></h1>
        <p className="lead">Em {ano} você já recebeu <strong>{brlCurto(recebidoAno)}</strong>.</p>
      </header>

      {previsao.total > 0 && (
        <section className="previsao" aria-label="Previsão de entrada">
          <p><b>Nos próximos 30 dias podem entrar {brlCurto(previsao.total)}</b>, se tudo for pago em dia.</p>
          <small>
            {[previsao.entregues > 0 && `${brlCurto(previsao.entregues)} do que já foi ${T.entregue} e falta receber`,
              previsao.emAndamento > 0 && `${brlCurto(previsao.emAndamento)} ${T.comPrazoAte} ${fmtCurto(previsao.ate)}`].filter(Boolean).join(" e ")}.
          </small>
        </section>
      )}

      {onMeta && <MetaMes freelas={todosFreelas} meta={meta} onMeta={onMeta} />}
      {hora && <CartaoHora hora={hora} freelas={freelas} />}

      <div className="duas-colunas">
        <section className="secao">
          <div className="secao-cabeca"><h2>Por mês</h2><small>pela data {T.g === "a" ? "da" : "do"} {T.item}</small></div>
          <div className="grafico" role="group" aria-label="Valores por mês">
            {meses.map((m) => (
              <button key={m.mes} type="button" className="barra-mes" aria-pressed={m.mes === mesSel} onClick={() => setMesSel(m.mes)}
                aria-label={`${nomeMes(m.mes)}: ${brlCurto(m.total)}`}>
                <div className="pilha">
                  <div className="rec" style={{ height: `${(m.recebido / maior) * 100}%` }} />
                  <div className="falta" style={{ height: `${(m.aReceber / maior) * 100}%` }} />
                </div>
                <span className="mes">{mesCurto(m.mes)}</span>
              </button>
            ))}
          </div>
          <div className="legenda">
            <span><i style={{ background: "var(--feito)" }} />Recebido</span>
            <span><i style={{ border: "1.5px solid var(--acento)" }} />A receber</span>
          </div>

          <div className="placar" style={{ marginTop: "1.4rem" }}>
            <div><strong>{brlCurto(totalMes)}</strong><span>{nomeMes(mesSel).split(" ")[0]}</span></div>
            <div><strong className="tom-feito">{brlCurto(recMes)}</strong><span>Recebido</span></div>
            <div><strong className="tom-cobrar">{brlCurto(totalMes - recMes)}</strong><span>Falta</span></div>
          </div>
          {doMes.length === 0
            ? <p className="vazio">Nada com data em {nomeMes(mesSel).toLowerCase()}.</p>
            : <div className="lista-projetos">{doMes.map((f) => <CartaoProjeto key={f.id} f={f} cliente={clientesPorId[f.client_id]} onAbrir={abrir} onPago={f.status === "Finalizado" || ehPagamento(f) ? onPago : undefined} semSelo />)}</div>}
        </section>

        <section className="secao">
          <div className="secao-cabeca"><h2>Quem te deve</h2><small>{devedores.length} {devedores.length === 1 ? T.cliente : T.clientes}</small></div>
          {devedores.length === 0
            ? <p className="vazio">Ninguém. Está tudo pago.</p>
            : (
              <ul className="devedores">
                {devedores.map(({ c, itens }) => (
                  <li key={c.id || "sem"} style={{ "--cor": c.cor }}>
                    <strong>{c.id ? <button type="button" className="ligacao" style={{ color: "inherit", fontSize: "1rem" }} onClick={() => ir(`/cliente/${c.id}`)}>{c.nome}</button> : c.nome}</strong>
                    <span className="v">{brlCurto(soma(itens))}</span>
                    <small>{(() => { const p = itens.filter(ehPacote).length, x = itens.filter(ehParcela).length, a = itens.length - p - x; return [p && `${p} ${p === 1 ? "mês" : "meses"} do pacote`, x && `${x} ${x === 1 ? "parcela" : "parcelas"}`, a && `${a} ${a === 1 ? T.item : T.itens}`].filter(Boolean).join(", ").replace(/, ([^,]*)$/, " e $1"); })()}{(() => { const e = itens.filter((f) => f.status === "Finalizado").length; return e ? ` · ${e} já ${e === 1 ? T.entregue : T.entregues}, falta pagar` : ""; })()}</small>
                    {c.id && (() => { const p = comoPaga(todosFreelas, c.id); const partes = [p.diasTipicos != null && `costuma pagar ${p.diasTipicos === 0 ? `no dia ${p.porPacote ? "do vencimento" : T.daEntrega}` : `uns ${p.diasTipicos} dias depois ${p.porPacote ? "do vencimento" : T.daEntrega}`}`, p.devendoHa && `${p.devendoTipo === "trabalho" ? T.entregue : p.devendoTipo === "parcela" ? "parcela vencida" : "venceu"} há ${p.devendoHa} ${p.devendoHa === 1 ? "dia" : "dias"}`].filter(Boolean); return partes.length ? <small className="como-paga">{partes.join(" · ")}</small> : null; })()}
                  </li>
                ))}
              </ul>
            )}
        </section>
      </div>
      <FechamentoAno freelas={todosFreelas} regime={regime} onRegime={onRegime} onRetrospectiva={onRetrospectiva} />
    </>
  );
}
