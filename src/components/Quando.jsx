// Pergunta o dia (e o horário, se fizer sentido) antes de mudar a etapa de um serviço:
// quando vai ser, quando termina, quando é o retorno. Os textos vêm de T.perguntas.
import { useState } from "react";
import { hojeISO } from "../lib/prazos.js";
import { Folha } from "./ui.jsx";

// O que a resposta muda no serviço. `qual` é a chave de T.perguntas.
export function mudancaDe(qual, data, hora = "") {
  if (qual === "retorno") return { prazo_ajuste: data, hora };
  if (qual === "comecar") return { prazo: data, hora: "", inicio: hojeISO() }; // a data vira a do término
  return { prazo: data, hora };
}

export default function Quando({ qual, pergunta: P, f, onConfirmar, onCancelar }) {
  const hoje = hojeISO();
  const sugestao = qual === "retorno" ? f.prazo_ajuste : f.prazo;
  const [data, setData] = useState(sugestao >= hoje ? sugestao : "");
  const [hora, setHora] = useState(qual === "marcar" && f.prazo >= hoje ? f.hora || "" : "");
  const confirmar = (d, h) => onConfirmar(mudancaDe(qual, d, h));
  return (
    <Folha titulo={P.titulo} onFechar={onCancelar}>
      <p>{P.texto}</p>
      <div className={P.comHora ? "duas" : undefined}>
        <label className="campo"><span>{P.campo}</span>
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
        </label>
        {P.comHora && (
          <label className="campo"><span>Horário</span>
            <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
          </label>
        )}
      </div>
      <div className="botoes pilha">
        <button type="button" className="botao" disabled={!data} onClick={() => confirmar(data, hora)}>{P.botao}</button>
        {P.semData && <button type="button" className="botao linha" onClick={() => confirmar("", "")}>{P.semData}</button>}
        <button type="button" className="botao fantasma" data-fechar onClick={onCancelar}>Cancelar</button>
      </div>
    </Folha>
  );
}
