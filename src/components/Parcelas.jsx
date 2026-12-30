// Pagamento parcelado nas telas: a janela de dividir ou mudar, o quadro no trabalho e a
// tela de uma parcela. As contas ficam em lib/parcelas.js.
import { useState } from "react";
import { brl, brlCurto, fmtDate, hojeISO, lerValor, valorParaTexto } from "../lib/prazos.js";
import { cap, useTermos } from "../lib/profissoes.js";
import { ir } from "../lib/rota.js";
import { situacaoPacote, venceu } from "../lib/pacote.js";
import { CADA } from "../lib/serie.js";
import { MAX_PARCELAS, ajustar, faltaNoPlano, fraseDoPlano, mudarVezes, nomeDoTrabalho, parcelasDe, planejar, qualParcela, somar } from "../lib/parcelas.js";
import { BotaoQueExplica, Campo, Chip, Folha, Girando, Icone } from "./ui.jsx";
import { QuadroVencimento } from "./Pacote.jsx";

const NOMES_CADA = Object.fromEntries(CADA);

// O que a janela mostra ao abrir. As que têm valor diferente das outras (uma entrada, por
// exemplo) contam como mudadas à mão, para não serem refeitas sem querer.
function planoInicial(parcelas, plano, total) {
  if (parcelas?.length) {
    const comum = parcelas.filter((p) => !p.pago).at(-1)?.valor;
    return { total: somar(parcelas), cada: parcelas[0].serie_regra.cada, lista: parcelas.map(({ id, prazo, valor, pago, pago_em }) => ({ id, prazo, valor, pago, pago_em, fixa: Math.abs(valor - comum) > 0.011 })) };
  }
  if (plano) return { ...plano, lista: plano.lista.map(({ pago, pago_em, ...p }) => p), jaPagas: plano.lista.some((p) => p.pago) };
  return { total: total || 0, cada: "mes", lista: [] };
}

// parcelas: as que já existem (mudar); plano: o que foi montado no formulário e ainda não salvo.
export function FolhaParcelas({ nome, total, parcelas, plano, onSalvar, onJuntar, onFechar }) {
  const T = useTermos();
  const mudando = !!parcelas?.length;
  const hoje = hojeISO();
  const [ini] = useState(() => planoInicial(parcelas, plano, total));
  const [textoTotal, setTextoTotal] = useState(() => valorParaTexto(ini.total));
  const [lista, setLista] = useState(ini.lista);
  const [vezes, setVezes] = useState(ini.lista.length || 3);
  const [cada, setCada] = useState(ini.cada);
  const [editando, setEditando] = useState(null); // { i, texto }: o valor que está sendo escrito
  const [jaPagas, setJaPagas] = useState(!!ini.jaPagas);
  const [salvando, setSalvando] = useState(false);
  const valorTotal = lerValor(textoTotal);
  const pagas = lista.filter((p) => p.pago && p.id).length;
  const minimo = Math.max(2, pagas);
  const passadas = mudando ? [] : lista.filter((p) => p.prazo && p.prazo < hoje);
  const falta = faltaNoPlano(lista, valorTotal);
  const sobra = Math.round((valorTotal - somar(lista)) * 100) / 100;

  function mudarTotal(t) {
    const limpo = t.replace(/[^\d.,]/g, "");
    setTextoTotal(limpo);
    setLista((l) => ajustar(l, lerValor(limpo)));
  }
  // Montando: a primeira data e o intervalo refazem as datas de todas.
  const refazer = (primeira, novoCada = cada) => {
    const nova = primeira ? planejar({ total: valorTotal, vezes, primeira, cada: novoCada }) : [];
    setLista((l) => nova.map((p, i) => (l[i] ? { ...l[i], prazo: p.prazo } : p)));
  };
  function escolherVezes(n) { setVezes(n); if (lista.length) setLista(mudarVezes(lista, n, valorTotal, cada)); }
  function escolherCada(c) { setCada(c); if (lista.length) refazer(lista[0].prazo, c); }
  const trocar = (i, campos) => lista.map((p, j) => (j === i ? { ...p, ...campos } : p));
  function escreverValor(i, t) {
    const texto = t.replace(/[^\d.,]/g, "");
    setEditando({ i, texto });
    setLista(ajustar(trocar(i, { valor: lerValor(texto), fixa: true }), valorTotal));
  }

  async function salvar(e) {
    e.preventDefault();
    if (falta || salvando) return;
    setSalvando(true);
    const ok = await onSalvar({ total: valorTotal, cada, lista: jaPagas ? lista.map((p) => (p.prazo < hoje ? { ...p, pago: true, pago_em: p.prazo } : p)) : lista });
    if (!ok) setSalvando(false);
  }
  const explicar = () => document.getElementById(!(valorTotal > 0) ? "parcelas-total" : lista.length ? "parcela-valor-0" : "parcelas-primeira")?.focus();

  return (
    <Folha titulo={mudando ? "Mudar as parcelas" : "Parcelar o pagamento"} onFechar={onFechar}>
      <form className="form" onSubmit={salvar}>
        <p>{mudando ? "O que já foi pago fica como está." : <>Divida o valor{nome ? <> de <b>{nome}</b></> : ""} e marque cada parcela quando o dinheiro cair.</>}</p>
        <Campo rotulo="Valor total">
          <div className="dinheiro"><input id="parcelas-total" inputMode="decimal" value={textoTotal} onChange={(e) => mudarTotal(e.target.value)} placeholder="0" /></div>
        </Campo>
        <div className="campo" role="group" aria-label="Número de parcelas">
          <span>Em quantas vezes</span>
          <div className="quantas">
            <button type="button" aria-label="Menos" disabled={vezes <= minimo} onClick={() => escolherVezes(vezes - 1)}>−</button>
            <output aria-live="polite">{vezes}</output>
            <button type="button" aria-label="Mais" disabled={vezes >= MAX_PARCELAS} onClick={() => escolherVezes(vezes + 1)}>+</button>
          </div>
        </div>
        {!mudando && <>
          <Campo rotulo="Primeira parcela"><input id="parcelas-primeira" type="date" value={lista[0]?.prazo || ""} onChange={(e) => refazer(e.target.value)} /></Campo>
          <div className="campo" role="group" aria-label="De quanto em quanto tempo">
            <span>De quanto em quanto tempo</span>
            <div className="chips">{["mes", "quinzena", "semana"].map((k) => <Chip key={k} ativo={cada === k} onClick={() => escolherCada(k)}>{NOMES_CADA[k]}</Chip>)}</div>
          </div>
        </>}
        {lista.length > 0 && valorTotal > 0 && (
          <div className="campo">
            <span>Parcelas</span>
            <ol className="plano-parcelas">
              {lista.map((p, i) => (
                <li key={p.id || i}>
                  <b>{i + 1}</b>
                  {p.pago && p.id ? <span className="tom-feito plano-paga"><Icone nome="check" /> Paga{p.pago_em ? ` em ${fmtDate(p.pago_em)}` : ""}</span>
                    : <input type="date" aria-label={`Data da parcela ${i + 1}`} value={p.prazo} onChange={(e) => setLista(trocar(i, { prazo: e.target.value }))} />}
                  {p.pago && p.id ? <span className="plano-valor">{brl(p.valor)}</span>
                    : <div className="dinheiro"><input id={`parcela-valor-${i}`} inputMode="decimal" aria-label={`Valor da parcela ${i + 1}`} value={editando?.i === i ? editando.texto : valorParaTexto(p.valor)}
                        onChange={(e) => escreverValor(i, e.target.value)} onBlur={() => setEditando(null)} placeholder="0" /></div>}
                </li>
              ))}
            </ol>
            <small>Tem entrada ou uma parcela diferente? Mude o valor dela e as outras se ajustam ao total.</small>
            {sobra !== 0 && lista.every((p) => p.valor > 0) && (
              <div className="aviso" role="status">
                As parcelas somam {brl(somar(lista))}: {sobra > 0 ? "faltam" : "passam"} {brl(Math.abs(sobra))}.{" "}
                <button type="button" className="botao pequeno linha" onClick={() => setTextoTotal(valorParaTexto(somar(lista)))}>Mudar o total para {brlCurto(somar(lista))}</button>
              </div>
            )}
          </div>
        )}
        {passadas.length > 0 && (
          <div className="marcar">
            <label>
              <input type="checkbox" checked={jaPagas} onChange={(e) => setJaPagas(e.target.checked)} />
              <span><b>{passadas.length === 1 ? "A que já venceu foi paga" : `As ${passadas.length} que já venceram foram pagas`}</b><small>Cada uma entra como recebida no dia do vencimento.</small></span>
            </label>
          </div>
        )}
        {T.pacote && !mudando && <p className="painel-dica">{cap(T.g)}s {T.itens} sem valor deste {T.cliente}, até a última parcela, já ficam como combinad{T.g}s, sem cobrar à parte.</p>}
        <div className="botoes pilha">
          <BotaoQueExplica type="submit" pronto={!falta} ocupado={salvando} motivo={falta} onExplicar={explicar}>
            {salvando ? <><Girando /> Salvando…</> : mudando ? "Salvar" : `Parcelar em ${vezes}x`}
          </BotaoQueExplica>
          {onJuntar && pagas === 0 && <button type="button" className="botao linha" onClick={onJuntar}>Voltar a um pagamento só</button>}
          <button type="button" className="botao fantasma" data-fechar onClick={onFechar}>Cancelar</button>
        </div>
      </form>
    </Folha>
  );
}

// Na tela do trabalho: quanto já entrou e cada parcela, com o "Recebi" dela.
export function QuadroParcelas({ f, freelas, onPago, onCobrar, onMudar }) {
  const { total, recebido, quantas } = f.parcelado;
  const pct = total ? Math.round((recebido / total) * 100) : 0;
  return (
    <section className="passo-box" style={{ "--cor": f.pago ? "var(--feito)" : "var(--acento)" }}>
      <h2>{f.pago ? "Tudo pago" : `Pagamento em ${quantas}x`}</h2>
      <p><b className="tom-feito">{brlCurto(recebido)}</b> de {brlCurto(total)} {f.pago ? "recebidos" : `já ${recebido === 1 ? "entrou" : "entraram"}`}.</p>
      <div className="meta-mei-barra" role="meter" aria-label="Quanto já foi recebido" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: `${pct}%` }} /></div>
      <ol className="lista-parcelas">
        {parcelasDe(freelas, f.id).map((p) => {
          const sit = situacaoPacote(p);
          const qual = qualParcela(p);
          return (
            <li key={p.id}>
              <button type="button" className="parcela-abrir" onClick={() => ir(`/projeto/${p.id}`)} aria-label={`Abrir a ${qual}`}>
                <b>{p.serie_regra.parcela}ª · {brl(p.valor)}</b><small className={`tom-${sit.tom}`}>{sit.texto}</small>
              </button>
              {venceu(p) && <button type="button" className="rapido cobrar" aria-label={`Cobrar a ${qual}`} onClick={() => onCobrar(p)}>Cobrar</button>}
              <button type="button" className={`rapido${p.pago ? " feito" : ""}`} aria-label={p.pago ? `Desmarcar pagamento da ${qual}` : `Marcar a ${qual} como paga`} onClick={() => onPago(p)}>
                {p.pago ? <><Icone nome="check" /> Pago</> : "Recebi"}
              </button>
            </li>
          );
        })}
      </ol>
      {!f.pago && <button type="button" className="botao linha" onClick={() => onMudar(f)}><Icone nome="editar" /> Mudar as parcelas</button>}
    </section>
  );
}

// A tela de uma parcela (#/projeto/ID). Sem o trabalho (apagado em outro aparelho), dá para excluir.
export function TelaParcela({ f, cliente, nota, trabalho, onPago, onNF, onCobrar, onMudar, onExcluir }) {
  const T = useTermos();
  const sit = situacaoPacote(f);
  return (
    <article className="detalhe" style={{ "--cor": f.pago ? "var(--feito)" : "var(--acento)" }}>
      <header className="cabeca">
        <p className="cliente-nome" style={{ "--cor": cliente?.cor }}>{cliente?.nome || `Sem ${T.cliente}`}</p>
        <h1 className="titulo">{cap(qualParcela(f))}</h1>
        <div className="grande-valor">
          <span className={f.pago ? "tom-feito" : ""}>{brl(f.valor)}</span>
          <span className={`tom-${sit.tom}`} style={{ fontFamily: "var(--texto)", fontSize: "1rem", fontWeight: 600 }}>{sit.texto}</span>
        </div>
      </header>
      <div style={{ display: "grid", gap: "1rem" }}>
        <QuadroVencimento f={f} cliente={cliente} nota={nota} titulo="Pagamento da parcela" dica="Quando o dinheiro cair, marque aqui." onPago={onPago} onNF={onNF} onCobrar={onCobrar} />
      </div>
      <div style={{ display: "grid", gap: "1.2rem", alignContent: "start" }}>
        <dl className="pares">
          <div><dt>{cap(T.item)}</dt><dd>{trabalho?.projeto || nomeDoTrabalho(f)}</dd></div>
          <div><dt>Vencimento</dt><dd>{fmtDate(f.prazo)}</dd></div>
          {trabalho && <div><dt>Total</dt><dd>{brl(trabalho.parcelado.total)} em {trabalho.parcelado.quantas}x</dd></div>}
        </dl>
        <div className="botoes">
          {trabalho && <button type="button" className="botao linha" onClick={() => ir(`/projeto/${trabalho.id}`)}>Ver {T.g === "a" ? "a" : "o"} {T.item} <Icone nome="seta" /></button>}
          {trabalho && !trabalho.pago && <button type="button" className="botao linha" onClick={() => onMudar(trabalho)}><Icone nome="editar" /> Mudar as parcelas</button>}
          {!trabalho && <button type="button" className="botao perigo" onClick={() => onExcluir(f)}><Icone nome="lixo" /> Excluir</button>}
        </div>
      </div>
    </article>
  );
}

// No formulário: o botão, ou o resumo do que já foi dividido.
export function ParcelasNoFormulario({ plano, parcelado, onAbrir, onTirar }) {
  if (parcelado) {
    return <p className="pacote-dica"><Icone nome="check" /><span><b>{brlCurto(parcelado.total)} em {parcelado.quantas}x.</b> Para mudar o valor ou as datas, use “Mudar as parcelas” na tela anterior.</span></p>;
  }
  if (!plano) return <button type="button" className="botao pequeno linha abrir-parcelas" onClick={onAbrir}><Icone nome="dinheiro" /> Parcelar o pagamento</button>;
  return (
    <div className="pacote-convite no-formulario">
      <p><b>{fraseDoPlano(plano.lista, brlCurto)}</b></p>
      <div className="botoes">
        <button type="button" className="botao pequeno linha" onClick={onAbrir}><Icone nome="editar" /> Mudar</button>
        <button type="button" className="botao pequeno fantasma" onClick={onTirar}>Não parcelar</button>
      </div>
    </div>
  );
}
