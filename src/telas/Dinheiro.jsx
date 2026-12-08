import { useState } from "react";
import { brlCurto, mesCurto, mesKey, nomeMes, porMes, soma } from "../lib/prazos.js";
import { ir } from "../lib/rota.js";
import { CartaoProjeto } from "../components/ui.jsx";
import { useTermos } from "../lib/profissoes.js";
import { TrocaDinheiro } from "./Notas.jsx";

export default function Dinheiro({ freelas, clientes, clientesPorId, onPago }) {
  const T = useTermos();
  const meses = porMes(freelas, 6);
  const [mesSel, setMesSel] = useState(meses[meses.length - 1].mes);
  const abrir = (f) => ir(`/projeto/${f.id}`);

  const aReceber = soma(freelas.filter((f) => !f.pago));
  const ano = String(new Date().getFullYear());
  const recebidoAno = soma(freelas.filter((f) => f.pago && (f.pago_em || f.prazo || "").startsWith(ano)));
  const maior = Math.max(1, ...meses.map((m) => m.total));

  const devedores = clientes
    .map((c) => ({ c, itens: freelas.filter((f) => f.client_id === c.id && !f.pago) }))
    .concat([{ c: { id: "", nome: `Sem ${T.cliente}`, cor: "var(--tinta-3)" }, itens: freelas.filter((f) => !f.client_id && !f.pago) }])
    .filter((d) => d.itens.length)
    .sort((a, b) => soma(b.itens) - soma(a.itens));

  const doMes = freelas.filter((f) => mesKey(f.prazo) === mesSel).sort((a, b) => (a.prazo || "").localeCompare(b.prazo || ""));
  const totalMes = soma(doMes);
  const recMes = soma(doMes.filter((f) => f.pago));

  if (!freelas.length) {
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
        <h1 className="titulo"><em>{brlCurto(aReceber)}</em></h1>
        <p className="lead">Em {ano} você já recebeu <strong>{brlCurto(recebidoAno)}</strong>.</p>
      </header>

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
            : <div className="lista-projetos">{doMes.map((f) => <CartaoProjeto key={f.id} f={f} cliente={clientesPorId[f.client_id]} onAbrir={abrir} onPago={f.status === "Finalizado" ? onPago : undefined} semSelo />)}</div>}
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
                    <small>{itens.length} {itens.length === 1 ? T.item : T.itens}{(() => { const e = itens.filter((f) => f.status === "Finalizado").length; return e ? ` · ${e} já ${e === 1 ? "entregue" : "entregues"}, falta pagar` : ""; })()}</small>
                  </li>
                ))}
              </ul>
            )}
        </section>
      </div>
    </>
  );
}
