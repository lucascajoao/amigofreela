// Três perguntas para quem é da saúde: área, cliente ou paciente, e se tem retorno.
// As respostas só mudam as palavras do app (profissoes.js). Aparecem no cadastro, uma vez
// para quem já está nesse modo, e no Perfil para mudar depois. Nada sobre pacientes.
import { useState } from "react";
import { ESPECIALIDADES, LISTA_ESPECIALIDADES, personalizar, termos } from "../lib/profissoes.js";
import { Chip, Folha, Girando } from "./ui.jsx";

export function PerguntasSaude({ r, onMudar }) {
  const T = personalizar(termos("saude"), r);
  const retorno = typeof r.retorno === "boolean" ? r.retorno : ESPECIALIDADES[r.espec]?.retorno;
  return (
    <>
      <div className="campo" role="group" aria-label="Qual é a sua área?">
        <span>Qual é a sua área?</span>
        <div className="chips">
          {/* Trocar de área volta o retorno para o mais comum nela. */}
          {LISTA_ESPECIALIDADES.map((e) => <Chip key={e.id} ativo={r.espec === e.id} onClick={() => onMudar({ ...r, espec: e.id, retorno: undefined })}>{e.nome}</Chip>)}
        </div>
      </div>
      <div className="campo" role="group" aria-label="Você diz paciente ou cliente?">
        <span>Você diz paciente ou cliente?</span>
        <div className="chips">
          <Chip ativo={r.quem === "paciente"} onClick={() => onMudar({ ...r, quem: "paciente" })}>Paciente</Chip>
          <Chip ativo={r.quem === "cliente"} onClick={() => onMudar({ ...r, quem: "cliente" })}>Cliente</Chip>
        </div>
      </div>
      <div className="campo" role="group" aria-label="Você marca retorno?">
        <span>Você marca retorno?</span>
        <div className="chips">
          <Chip ativo={retorno === true} onClick={() => onMudar({ ...r, retorno: true })}>Sim</Chip>
          <Chip ativo={retorno === false} onClick={() => onMudar({ ...r, retorno: false })}>Não</Chip>
        </div>
        <small>Com retorno, cada {T.item} realizad{T.g} ganha um botão para marcar a volta, com ou sem cobrança.</small>
      </div>
      <p className="dica" role="status">O app vai falar em <b>{T.itens}</b> e <b>{T.clientes}</b>.</p>
    </>
  );
}

// O que fica guardado: só o que foi respondido, e que a pergunta já foi feita.
export function respostasSaude(r) {
  const saida = { perguntou: true };
  if (ESPECIALIDADES[r.espec]) saida.espec = r.espec;
  if (r.quem) saida.quem = r.quem;
  if (typeof r.retorno === "boolean") saida.retorno = r.retorno;
  else if (saida.espec) saida.retorno = ESPECIALIDADES[r.espec].retorno;
  return saida;
}
// Junta com o que já estava guardado. A resposta nova vale mais que um nome trocado à mão.
export function juntarSaude(pref, r) {
  const novas = respostasSaude(r);
  const { espec, quem, retorno, nomes, ...resto } = pref || {};
  const ficam = { ...(nomes || {}) };
  if (novas.quem && novas.quem !== quem) { delete ficam.cliente; delete ficam.clientes; }
  if (novas.espec && novas.espec !== espec) { delete ficam.item; delete ficam.itens; }
  return { ...resto, ...(Object.keys(ficam).length ? { nomes: ficam } : {}), ...novas };
}

export function FolhaSaude({ pref, onSalvar, onPular, onFechar }) {
  const [r, setR] = useState(() => ({ espec: pref?.espec, quem: pref?.quem, retorno: pref?.retorno }));
  const [salvando, setSalvando] = useState(false);
  const vazio = !r.espec && !r.quem && typeof r.retorno !== "boolean";
  async function salvar(e) {
    e.preventDefault();
    if (vazio) return;
    setSalvando(true);
    try { await onSalvar(r); } finally { setSalvando(false); }
  }
  return (
    <Folha titulo="O app do seu jeito" onFechar={onFechar}>
      <form className="form" onSubmit={salvar}>
        <p data-foco tabIndex={-1} style={{ outline: "none" }}>Três perguntas para o app usar as suas palavras. Dá para mudar depois no Perfil.</p>
        <PerguntasSaude r={r} onMudar={setR} />
        <div className="botoes pilha">
          <button type="submit" className="botao" disabled={vazio || salvando}>{salvando ? <><Girando /> Salvando…</> : "Usar assim"}</button>
          <button type="button" className="botao fantasma" data-fechar onClick={onPular || onFechar}>{onPular ? "Agora não" : "Cancelar"}</button>
        </div>
      </form>
    </Folha>
  );
}
