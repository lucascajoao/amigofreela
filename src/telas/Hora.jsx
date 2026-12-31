import { useState } from "react";
import { brlCurto, lerValor, valorParaTexto, valorCheio } from "../lib/prazos.js";
import { ir, voltar } from "../lib/rota.js";
import { plural, useTermos } from "../lib/profissoes.js";
import { MAX_HORAS_SEMANA, SEMANAS_NO_MES, abaixoDoMinimo, analiseDasHoras, contaDaHora, fmtHoras, fmtPorHora, lerHoras, horasParaTexto, mediaRecebida, porHora } from "../lib/hora.js";
import { BotaoQueExplica, Campo, Girando } from "../components/ui.jsx";

export default function Hora({ hora, freelas, todosFreelas = freelas, clientesPorId, onSalvar, onInformar }) {
  const [refazer, setRefazer] = useState(false);
  const conta = hora?.ativo ? contaDaHora(hora) : null;
  if (!conta || refazer) {
    return <Questionario hora={hora} onCancelar={refazer ? () => setRefazer(false) : () => voltar("/dinheiro")}
      onSalvar={async (r) => { const ok = await onSalvar({ ...r, ativo: true }); if (ok) { setRefazer(false); window.scrollTo(0, 0); } return ok; }} />;
  }
  return <Analise conta={conta} freelas={freelas} todosFreelas={todosFreelas} clientesPorId={clientesPorId} onRefazer={() => { setRefazer(true); window.scrollTo(0, 0); }} onInformar={onInformar} />;
}

function Questionario({ hora, onSalvar, onCancelar }) {
  const T = useTermos();
  const [ganho, setGanho] = useState(valorParaTexto(hora?.ganho));
  const [custos, setCustos] = useState(hora?.ganho ? valorParaTexto(hora.custos) || "0" : "");
  const [horas, setHoras] = useState(horasParaTexto(hora?.horasSemana));
  const [salvando, setSalvando] = useState(false);
  const horasSemana = lerHoras(horas);
  const demais = horasSemana > MAX_HORAS_SEMANA;
  const respostas = { ganho: lerValor(ganho), custos: lerValor(custos), horasSemana };
  const faltaGanho = !(respostas.ganho > 0), faltaCustos = !custos.trim(), faltaHoras = !horasSemana || demais;
  const pronto = !faltaGanho && !faltaCustos && !faltaHoras;
  const conta = pronto ? contaDaHora(respostas) : null;
  const so = (v) => v.replace(/[^\d.,]/g, "");

  async function salvar(e) {
    e.preventDefault();
    if (!pronto || salvando) return;
    setSalvando(true);
    if (!(await onSalvar(respostas))) setSalvando(false);
  }
  return (
    <form className="form" onSubmit={salvar} style={{ maxWidth: "40rem", paddingBottom: "1rem" }}>
      <header className="cabeca" style={{ paddingBottom: 0 }}>
        <p className="olho">três perguntas</p>
        <h1 className="titulo pequeno">Quanto vale a sua hora?</h1>
        <p className="lead">Pode ser um valor aproximado. Dá para mudar quando quiser.</p>
      </header>
      <Campo rotulo={`1. Quanto você quer ganhar por mês com seus ${T.g === "a" ? "trabalhos" : T.itens}?`} dica="O que sobra para você. As contas de casa entram aqui.">
        <div className="dinheiro"><input id="hora-ganho" inputMode="decimal" value={ganho} onChange={(e) => setGanho(so(e.target.value))} placeholder="Ex.: 3.000" /></div>
      </Campo>
      <Campo rotulo="2. Quanto você gasta por mês para trabalhar?" dica="Internet, programas, material, transporte, contador, impostos. Se não gasta nada, escreva 0.">
        <div className="dinheiro"><input id="hora-custos" inputMode="decimal" value={custos} onChange={(e) => setCustos(so(e.target.value))} placeholder="Ex.: 400" /></div>
      </Campo>
      <Campo rotulo="3. Quantas horas por semana você consegue cobrar?" dica={T.dicaHorasSemana}>
        <input id="hora-semana" value={horas} onChange={(e) => setHoras(e.target.value)} placeholder="Ex.: 20" maxLength={8} autoComplete="off" />
      </Campo>
      {demais && <div role="alert" className="aviso">Isso passa de {MAX_HORAS_SEMANA} horas por semana. Confira o número.</div>}
      {conta && <p role="status" className="hora-previa">Sua hora precisa valer pelo menos <b>{fmtPorHora(conta.minimo)}</b>.</p>}
      <div className="botoes">
        <BotaoQueExplica type="submit" pronto={pronto} ocupado={salvando}
          motivo={faltaGanho ? "Falta dizer quanto você quer ganhar." : faltaCustos ? "Falta dizer quanto você gasta. Pode ser 0." : "Falta dizer quantas horas por semana, como 20."}
          onExplicar={() => document.getElementById(faltaGanho ? "hora-ganho" : faltaCustos ? "hora-custos" : "hora-semana")?.focus()}>
          {salvando ? <><Girando /> Salvando…</> : "Ver minha análise"}
        </BotaoQueExplica>
        <button type="button" className="botao fantasma" onClick={onCancelar}>Cancelar</button>
      </div>
    </form>
  );
}

function Analise({ conta, freelas, todosFreelas, clientesPorId, onRefazer, onInformar }) {
  const T = useTermos();
  const [todos, setTodos] = useState(false);
  const { minimo } = conta;
  const a = analiseDasHoras(freelas, minimo);
  const media = mediaRecebida(todosFreelas);
  const tom = (v) => (abaixoDoMinimo(v, minimo) ? "tom-perto" : "tom-feito");
  const nome = (id) => clientesPorId[id]?.nome || `Sem ${T.cliente}`;
  const diferenca = (v) => {
    const d = Math.round(v) - minimo;
    return d === 0 ? "no seu mínimo" : `${fmtPorHora(Math.abs(d))} ${d < 0 ? "abaixo" : "acima"} do seu mínimo`;
  };
  const pior = a.clientes.length ? a.clientes[a.clientes.length - 1] : null;
  const trabalhos = todos ? a.trabalhos : a.trabalhos.slice(0, 5);

  return (
    <div style={{ maxWidth: "46rem" }}>
      <header className="cabeca">
        <p className="olho">sua hora precisa valer pelo menos</p>
        <h1 className="titulo"><em>{fmtPorHora(minimo)}</em></h1>
        <p className="lead">Para sobrar <strong>{brlCurto(conta.ganho)}</strong> por mês{conta.custos ? <> e pagar <strong>{brlCurto(conta.custos)}</strong> de custos</> : ""}, cobrando {fmtHoras(conta.horasSemana)} por semana.</p>
        <div><button type="button" className="ligacao" onClick={onRefazer}>Mudar minhas respostas</button></div>
      </header>

      {a.quantos > 0 && (
        <section className="previsao" style={{ borderLeftColor: `var(--${abaixoDoMinimo(a.porHora, minimo) ? "perto" : "feito"})` }} aria-label="Na prática">
          <p><b>Na prática, seus {T.g === "a" ? "trabalhos" : T.itens} renderam {fmtPorHora(a.porHora)} por hora</b>, {diferenca(a.porHora)}.</p>
          <small>{a.abaixo === 0
            ? `Nenhum ficou abaixo do mínimo, em ${fmtHoras(a.horas)} de trabalho.`
            : `${a.abaixo} de ${a.quantos} ${a.abaixo === 1 ? "ficou" : "ficaram"} abaixo do mínimo, em ${fmtHoras(a.horas)} de trabalho.`}
            {pior && a.clientes.length > 1 && abaixoDoMinimo(pior.porHora, minimo) ? ` O menor valor por hora é de ${nome(pior.id)}: ${fmtPorHora(pior.porHora)}.` : ""}</small>
        </section>
      )}

      {a.clientes.length > 0 && (
        <section className="secao">
          <div className="secao-cabeca"><h2>Por {T.cliente}</h2><small>do maior para o menor</small></div>
          <ul className="devedores">
            {a.clientes.map((c) => (
              <li key={c.id || "sem"} style={{ "--cor": clientesPorId[c.id]?.cor || "var(--tinta-3)" }}>
                <strong>{nome(c.id)}</strong>
                <span className={`v ${tom(c.porHora)}`}>{fmtPorHora(c.porHora)}/h</span>
                <small>{plural(c.quantos, T.item, T.itens)} em {fmtHoras(c.horas)} · {diferenca(c.porHora)}</small>
              </li>
            ))}
          </ul>
        </section>
      )}

      {a.trabalhos.length > 0 && (
        <section className="secao">
          <div className="secao-cabeca"><h2>Por {T.item}</h2><small>{a.quantos} na conta</small></div>
          <ul className="devedores">
            {trabalhos.map((f) => (
              <li key={f.id} style={{ "--cor": clientesPorId[f.client_id]?.cor || "var(--tinta-3)" }}>
                <strong><button type="button" className="ligacao" style={{ color: "inherit", fontSize: "1rem", textAlign: "left" }} onClick={() => ir(`/projeto/${f.id}`)}>{f.projeto}</button></strong>
                <span className={`v ${tom(porHora(f))}`}>{fmtPorHora(porHora(f))}/h</span>
                <small>{brlCurto(valorCheio(f))} em {fmtHoras(f.horas)}{abaixoDoMinimo(porHora(f), minimo) ? ` · no seu mínimo, seria a partir de ${brlCurto(Math.ceil(minimo * f.horas))}` : ""}</small>
              </li>
            ))}
          </ul>
          {!todos && a.trabalhos.length > 5 && <button type="button" className="ligacao" onClick={() => setTodos(true)}>Ver os outros {a.trabalhos.length - 5}</button>}
        </section>
      )}

      {a.semHoras.length > 0 && (
        <section className="secao">
          <div className="secao-cabeca"><h2>Falta informar as horas</h2><small>{a.semHoras.length}</small></div>
          <p className="painel-dica">{a.quantos ? "Estes ficam fora da conta até você dizer quanto tempo levaram." : "Diga quanto tempo levou um destes e o app já compara com o seu mínimo."} Vale um tempo aproximado.</p>
          <ul className="devedores hora-faltam">
            {a.semHoras.slice(0, 5).map((f) => (
              <li key={f.id} style={{ "--cor": clientesPorId[f.client_id]?.cor || "var(--tinta-3)" }}>
                <strong>{f.projeto}</strong>
                <button type="button" className="botao pequeno linha" aria-label={`Informar horas de ${f.projeto}`} onClick={() => onInformar(f)}>Informar</button>
                <small>{nome(f.client_id)} · {brlCurto(valorCheio(f))}</small>
              </li>
            ))}
          </ul>
        </section>
      )}

      {a.quantos === 0 && a.semHoras.length === 0 && (
        <p className="vazio">Quando você finalizar um trabalho com valor, o app pergunta quantas horas levou e mostra aqui quanto ele rendeu por hora.</p>
      )}

      {media !== null && (
        <section className="secao">
          <div className="secao-cabeca"><h2>No seu ritmo</h2></div>
          <p className="hora-ritmo">Sua conta pede <b>{brlCurto(conta.precisa)}</b> por mês. Nos 3 últimos meses completos, entraram em média <b className={media < conta.precisa ? "tom-perto" : "tom-feito"}>{brlCurto(Math.round(media))}</b> por mês, pelo que você marcou como pago.</p>
        </section>
      )}

      <p className="painel-dica" style={{ marginTop: "1.6rem" }}>
        Esta é uma estimativa feita só com os números que você informou, não uma tabela de mercado. A conta: ganho desejado mais custos, dividido por {fmtHoras(conta.horasMes)} por mês ({fmtHoras(conta.horasSemana)} × {SEMANAS_NO_MES} semanas, o que deixa umas 4 semanas livres no ano). Para desligar, vá em <button type="button" className="ligacao" onClick={() => ir("/perfil")}>Perfil</button>.
      </p>
    </div>
  );
}
