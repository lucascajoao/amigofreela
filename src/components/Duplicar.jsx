import { useState } from "react";
import { hojeISO } from "../lib/prazos.js";
import { MAX_COPIAS, copiaDe, nomesDasCopias } from "../lib/duplicar.js";
import { useTermos } from "../lib/profissoes.js";
import { BotaoQueExplica, Campo, Folha, Girando } from "./ui.jsx";

// Vários trabalhos iguais, só muda o número: copia o primeiro e já sugere os próximos.
export function FolhaDuplicar({ f, freelas, onCriar, onFechar }) {
  const T = useTermos();
  const [quantas, setQuantas] = useState(1);
  const [editados, setEditados] = useState({});
  // Prazo que já passou não vai para a cópia, senão ela nasceria atrasada.
  const [prazo, setPrazo] = useState(() => (f.prazo >= hojeISO() ? f.prazo : ""));
  const [salvando, setSalvando] = useState(false);
  const existentes = freelas.filter((x) => x.client_id === f.client_id).map((x) => x.projeto);
  const nomes = nomesDasCopias(f.projeto, quantas, editados, existentes);
  const vazio = nomes.findIndex((n) => !n.trim());

  function mudarQuantas(n) {
    setQuantas(n);
    // Quem saiu da lista não volta com o texto antigo.
    setEditados((e) => Object.fromEntries(Object.entries(e).filter(([i]) => Number(i) < n)));
  }

  async function criar(e) {
    e.preventDefault();
    if (vazio >= 0 || salvando) return;
    setSalvando(true);
    const ok = await onCriar(nomes.map((projeto) => copiaDe(f, { projeto, prazo, hoje: hojeISO(), status: T.inicial || T.etapas[0] })));
    if (!ok) setSalvando(false);
  }

  return (
    <Folha titulo={`Duplicar ${T.item}`} onFechar={onFechar}>
      <form className="form" onSubmit={criar}>
        <p>Copia {T.cliente}, valor e observações. Confira só o número.</p>
        <div className="campo">
          <span>Quantas cópias</span>
          <div className="quantas" role="group" aria-label="Quantas cópias">
            <button type="button" aria-label="Uma cópia a menos" disabled={quantas <= 1} onClick={() => mudarQuantas(quantas - 1)}>−</button>
            <output aria-live="polite">{quantas}</output>
            <button type="button" aria-label="Uma cópia a mais" disabled={quantas >= MAX_COPIAS} onClick={() => mudarQuantas(quantas + 1)}>+</button>
          </div>
        </div>
        <div className="campo">
          <span>{quantas === 1 ? "Nome" : "Nomes"}</span>
          {nomes.map((n, i) => (
            <input key={i} id={`copia-${i}`} value={n} maxLength={300} autoComplete="off" aria-label={`Nome da cópia ${i + 1}`}
              onChange={(e) => setEditados((x) => ({ ...x, [i]: e.target.value }))} />
          ))}
          {quantas > 1 && <small>Mudou o número de um? Os seguintes continuam a contagem.</small>}
        </div>
        <Campo rotulo={T.prazo}><input type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} /></Campo>
        <div className="botoes pilha">
          <BotaoQueExplica type="submit" pronto={vazio < 0} ocupado={salvando}
            motivo="Falta o nome de uma das cópias." onExplicar={() => document.getElementById(`copia-${vazio}`)?.focus()}>
            {salvando ? <><Girando /> Salvando…</> : quantas === 1 ? "Criar cópia" : `Criar ${quantas} cópias`}
          </BotaoQueExplica>
          <button type="button" className="botao fantasma" data-fechar onClick={onFechar}>Cancelar</button>
        </div>
      </form>
    </Folha>
  );
}
