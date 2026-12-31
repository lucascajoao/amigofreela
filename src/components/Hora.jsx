// Peças do modo "Quanto vale a sua hora?": convite, pergunta das horas ao finalizar,
// resultado na tela do trabalho, cartão em Dinheiro e chave no Perfil.
import { useEffect, useState } from "react";
import { brlCurto, valorCheio } from "../lib/prazos.js";
import { ir } from "../lib/rota.js";
import { useTermos } from "../lib/profissoes.js";
import { janelaJaMostrada } from "../lib/instalar.js";
import { abaixoDoMinimo, analiseDasHoras, contaDaHora, entraNaConta, fmtHoras, fmtPorHora, horasParaTexto, lerHoras, perguntaDaHora, porHora } from "../lib/hora.js";
import { BotaoQueExplica, Campo, Chip, Folha, Girando, Icone } from "./ui.jsx";

// Aparece sozinho em Hoje, uma vez, e nunca junto com outra janela: se a de instalar
// abrir nesta visita, o convite fica para a próxima.
export const ESPERA_CONVITE = 2500;
export function ConviteHora({ tratamento, instalarJaVista = true, onAceitar, onRecusar }) {
  const T = useTermos();
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    if (aberto) return;
    const t = setInterval(() => {
      if (!instalarJaVista && janelaJaMostrada()) return clearInterval(t);
      if (document.querySelector('[role="dialog"]')) return; // espera a outra fechar
      clearInterval(t);
      setAberto(true);
    }, ESPERA_CONVITE);
    return () => clearInterval(t);
  }, [aberto, instalarJaVista]);
  if (!aberto) return null;
  return (
    <Folha titulo={perguntaDaHora(tratamento)} onFechar={onRecusar}>
      <p>São três perguntas rápidas. O app calcula o mínimo que a sua hora precisa valer e depois mostra quanto cada {T.item} e cada {T.cliente} rendeu por hora de verdade.</p>
      <p className="dica">Suas respostas e as horas são cifradas no aparelho antes de serem guardadas. No app, só a sua conta vê.</p>
      <div className="botoes pilha">
        <button type="button" className="botao" onClick={onAceitar}>Quero saber</button>
        <button type="button" className="botao fantasma" data-fechar onClick={onRecusar}>Agora não</button>
      </div>
      <p className="dica">Se preferir deixar para depois, é só ligar no Perfil.</p>
    </Folha>
  );
}

// Campo de horas: aceita 10, 1,5, 1h30 ou 45 min.
function CampoHoras({ id, rotulo, dica, valor, onMudar }) {
  return (
    <Campo rotulo={rotulo} dica={dica}>
      <input id={id} value={valor} onChange={(e) => onMudar(e.target.value)} placeholder="Ex.: 10 ou 1h30" maxLength={12} autoComplete="off" />
    </Campo>
  );
}

export function FolhaHoras({ f, sugestao, minimo, onSalvar, onFechar }) {
  const T = useTermos();
  const [texto, setTexto] = useState(horasParaTexto(f.horas));
  const [salvando, setSalvando] = useState(false);
  const horas = lerHoras(texto);
  async function gravar(h) {
    if (salvando) return;
    setSalvando(true);
    const ok = await onSalvar(f, h);
    if (ok === false) setSalvando(false);
  }
  return (
    <Folha titulo="Quantas horas levou?" onFechar={onFechar}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); if (horas) gravar(horas); }}>
        <p><b>{f.projeto}</b>{valorCheio(f) > 0 ? ` · ${brlCurto(valorCheio(f))}` : ""}</p>
        <CampoHoras id="campo-horas" rotulo="Tempo total" dica={T.dicaHoras} valor={texto} onMudar={setTexto} />
        {!!sugestao && !texto && <div className="chips"><Chip onClick={() => setTexto(horasParaTexto(sugestao))}>Igual à última vez: {fmtHoras(sugestao)}</Chip></div>}
        {horas > 0 && valorCheio(f) > 0 && <p role="status" className="hora-previa">Dá <b>{fmtPorHora(valorCheio(f) / horas)}</b> por hora. Seu mínimo é {fmtPorHora(minimo)}.</p>}
        <div className="botoes pilha">
          <BotaoQueExplica type="submit" pronto={horas > 0} ocupado={salvando} motivo="Escreva o tempo, como 10, 1,5 ou 1h30."
            onExplicar={() => document.getElementById("campo-horas")?.focus()}>{salvando ? <><Girando /> Salvando…</> : "Salvar horas"}</BotaoQueExplica>
          {f.horas > 0
            ? <button type="button" className="botao fantasma" onClick={() => gravar(0)}>Tirar as horas</button>
            : <button type="button" className="botao fantasma" data-fechar onClick={onFechar}>Pular</button>}
        </div>
      </form>
    </Folha>
  );
}

// Na tela do trabalho finalizado.
export function HoraDoTrabalho({ f, minimo, onInformar }) {
  const T = useTermos();
  if (f.status !== "Finalizado") return null;
  const v = porHora(f);
  const abaixo = v !== null && abaixoDoMinimo(v, minimo);
  return (
    <section className="passo-box" style={{ "--cor": v === null ? "var(--linha-forte)" : abaixo ? "var(--perto)" : "var(--feito)" }}>
      <h2>{v === null ? "Valor da hora" : `${fmtPorHora(v)} por hora`}</h2>
      {v !== null
        ? <p>{fmtHoras(f.horas)} de trabalho. {abaixo
            ? <>Seu mínimo é {fmtPorHora(minimo)}: para esse tempo, o valor seria a partir de <b>{brlCurto(Math.ceil(minimo * f.horas))}</b>.</>
            : <>Seu mínimo é {fmtPorHora(minimo)}, então {T.g === "a" ? "esta" : "este"} {T.item} ficou dentro da conta.</>}</p>
        : <p>{f.horas > 0 ? `${fmtHoras(f.horas)} de trabalho. Falta o valor para fazer a conta.` : `Quantas horas ${T.g === "a" ? "esta" : "este"} ${T.item} levou? Sem isso, não entra na conta.`}</p>}
      <button type="button" className="botao linha" onClick={() => onInformar(f)}><Icone nome="relogio" /> {f.horas > 0 ? "Mudar horas" : "Informar horas"}</button>
    </section>
  );
}

// Em Dinheiro, só com o modo ligado.
export function CartaoHora({ hora, freelas }) {
  const T = useTermos();
  const { minimo } = contaDaHora(hora);
  const a = analiseDasHoras(freelas, minimo);
  return (
    <section className="secao meta-mes" aria-labelledby="hora-titulo">
      <div className="secao-cabeca">
        <h2 id="hora-titulo">Sua hora</h2>
        <button type="button" className="ligacao" onClick={() => ir("/hora")}>Ver análise</button>
      </div>
      <p className="hora-resumo">Mínimo de <b>{fmtPorHora(minimo)}</b>. {a.quantos
        ? <>Na prática, sua hora rendeu <b className={abaixoDoMinimo(a.porHora, minimo) ? "tom-perto" : "tom-feito"}>{fmtPorHora(a.porHora)}</b>, em média.</>
        : <>Informe as horas de um {T.g === "a" ? "trabalho" : T.item} finalizado para comparar.</>}</p>
    </section>
  );
}

// No cliente: quanto ele pagou por hora.
export function HoraDoCliente({ freelas, minimo }) {
  const lista = freelas.filter(entraNaConta);
  if (!lista.length) return null;
  const { porHora: v, horas } = analiseDasHoras(lista, minimo);
  return <p className="como-paga">Rende em média <b className={abaixoDoMinimo(v, minimo) ? "tom-perto" : "tom-feito"}>{fmtPorHora(v)} por hora</b> em {fmtHoras(horas)} de trabalho. Seu mínimo é {fmtPorHora(minimo)}.</p>;
}

// No Perfil: liga, desliga e apaga as respostas.
export function AjusteHora({ hora, onMudar }) {
  const conta = contaDaHora(hora);
  const ligado = !!(hora?.ativo && conta);
  return (
    <section className="secao lembretes" id="ajuste-hora" aria-labelledby="ajuste-hora-titulo">
      <div className="secao-cabeca"><h2 id="ajuste-hora-titulo">Quanto vale a sua hora</h2></div>
      <label className="lembrete-linha">
        <input type="checkbox" role="switch" className="interruptor" checked={ligado}
          onChange={(e) => {
            if (!e.target.checked) return onMudar({ ...hora, ativo: false }, "Modo desligado");
            if (!conta) return ir("/hora");
            onMudar({ ...hora, ativo: true }, "Modo ligado");
          }} />
        <span>Calcular o valor da minha hora</span>
      </label>
      <p className="letras-pequenas">{ligado
        ? `Seu mínimo hoje é ${fmtPorHora(conta.minimo)} por hora. Ao finalizar um trabalho, o app pergunta quantas horas levou.`
        : "É opcional. O app faz três perguntas e, ao finalizar um trabalho, pergunta quantas horas levou."}</p>
      {conta && (
        <div className="botoes">
          {ligado && <button type="button" className="ligacao" onClick={() => ir("/hora")}>Ver análise</button>}
          <button type="button" className="ligacao" onClick={() => onMudar({ ativo: false }, "Respostas apagadas")}>Apagar minhas respostas</button>
        </div>
      )}
    </section>
  );
}
