// Perfil → nomes do app: a função na produção (autor, editor, revisor, cotejo)
// e "Personalizar tudo", onde a pessoa renomeia etapas e termos como quiser.
import { useState } from "react";
import { ESPECIALIDADES, FUNCOES, LISTA_FUNCOES, MAX_NOME, comPref, limparNome, personalizar, prefDe, temFuncoes, termos, useTermos } from "../lib/profissoes.js";
import { FolhaSaude, juntarSaude } from "./PerguntasSaude.jsx";
import { Campo, Chip, Folha, Girando } from "./ui.jsx";

export default function CartaoNomes({ perfil, onSalvar }) {
  const T = useTermos();
  const pref = prefDe(perfil) || {};
  const [editando, setEditando] = useState(false);
  const [respondendo, setRespondendo] = useState(false);
  const saude = T.id === "saude";
  const mostraFuncao = temFuncoes(perfil?.profissao);
  const salvar = (mudar, aviso) => onSalvar(comPref(perfil, mudar), aviso);

  const escolherFuncao = (id) => salvar((p) => ({ ...p, funcao: id, dispensou: true }), id ? `Etapas de ${FUNCOES[id].nome.toLowerCase()}` : "Etapas no padrão");
  const voltarAoPadrao = () => { setEditando(false); salvar(() => ({ dispensou: true, ...(saude ? { perguntou: true } : {}) }), "Tudo no padrão"); };

  return (
    <section className="secao" aria-labelledby="nomes-titulo">
      <div className="secao-cabeca"><h2 id="nomes-titulo">Nomes no app</h2></div>

      {mostraFuncao && !pref.funcao && !pref.dispensou && (
        <div className="balao-funcao" role="group" aria-label="Ajustar as etapas à sua função">
          <p><b>Quer que as etapas combinem com o seu trabalho?</b> Diga qual é a sua função na produção e o app troca os nomes na hora.</p>
          <div className="chips" style={{ marginTop: ".6rem" }}>
            {LISTA_FUNCOES.map((f) => <Chip key={f.id} onClick={() => escolherFuncao(f.id)}>{f.nome}</Chip>)}
          </div>
          <button type="button" className="ligacao" style={{ marginTop: ".7rem" }} onClick={() => salvar((p) => ({ ...p, dispensou: true }))}>Agora não</button>
        </div>
      )}

      {mostraFuncao && (pref.funcao || pref.dispensou) && (
        <>
          <p className="olho" style={{ fontSize: ".95rem", marginTop: ".7rem" }}>Sua função na produção</p>
          <div className="profissoes" role="radiogroup" aria-label="Sua função na produção" style={{ marginTop: ".5rem" }}>
            {LISTA_FUNCOES.map((f) => (
              <button key={f.id} type="button" role="radio" aria-checked={pref.funcao === f.id} onClick={() => pref.funcao !== f.id && escolherFuncao(f.id)}>
                <b>{f.nome}</b><small>{f.desc}</small>
              </button>
            ))}
            <button type="button" role="radio" aria-checked={!pref.funcao} onClick={() => pref.funcao && escolherFuncao(null)}>
              <b>Outra</b><small>Usar os nomes padrão</small>
            </button>
          </div>
        </>
      )}

      {saude && (
        <div style={{ marginTop: ".8rem" }}>
          <p>{[ESPECIALIDADES[pref.espec]?.nome || "Área não informada", `${T.itens} e ${T.clientes}`, T.temRetorno ? "com retorno" : "sem retorno"].join(" · ")}</p>
          <button type="button" className="botao pequeno" style={{ marginTop: ".6rem" }} onClick={() => setRespondendo(true)}>Mudar área e palavras</button>
        </div>
      )}
      {respondendo && <FolhaSaude pref={pref} onFechar={() => setRespondendo(false)}
        onSalvar={async (r) => { await salvar((p) => juntarSaude(p, r), "Pronto, do seu jeito"); setRespondendo(false); }} />}

      <p className="olho" style={{ fontSize: ".95rem", marginTop: ".8rem" }}>
        Etapas agora: {T.etapas.map((s) => T.status[s]).join(" → ")}.
      </p>
      <div className="botoes" style={{ marginTop: ".7rem" }}>
        <button type="button" className="botao pequeno linha" onClick={() => setEditando(true)}>Personalizar tudo</button>
        {T.personalizado && <button type="button" className="ligacao" onClick={voltarAoPadrao}>Voltar ao padrão</button>}
      </div>

      {editando && <FolhaNomes perfil={perfil} pref={pref} onFechar={() => setEditando(false)} onVoltarAoPadrao={voltarAoPadrao}
        onSalvar={async (nomes) => { await salvar((p) => ({ ...p, nomes, dispensou: true }), "Nomes salvos"); setEditando(false); }} />}
    </section>
  );
}

function FolhaNomes({ perfil, pref, onFechar, onSalvar, onVoltarAoPadrao }) {
  // Os nomes de base (profissão + função), sem o que a pessoa já trocou: servem de exemplo nos campos.
  const base = personalizar(termos(perfil?.profissao), { ...pref, nomes: undefined });
  const etapas = base.etapasNomes || base.etapas;
  const campos = [
    ["cliente", "Quem contrata (um)", base.cliente],
    ["clientes", "Quem contrata (vários)", base.clientes],
    ["item", "Cada trabalho (um)", base.item],
    ["itens", "Cada trabalho (vários)", base.itens],
    ...etapas.map((s) => [`status.${s}`, `Etapa ${etapas.indexOf(s) + 1}`, base.status[s]]),
  ];
  const [nomes, setNomes] = useState(() => ({ ...(pref.nomes || {}) }));
  const [salvando, setSalvando] = useState(false);

  async function salvar(e) {
    e.preventDefault();
    const limpos = Object.fromEntries(Object.entries(nomes).map(([k, v]) => [k, limparNome(v)]).filter(([, v]) => v));
    setSalvando(true);
    try { await onSalvar(limpos); } finally { setSalvando(false); }
  }

  return (
    <Folha titulo="Personalizar tudo" onFechar={onFechar}>
      <form className="form" onSubmit={salvar}>
        <p className="dica">Troque o nome que quiser. O que ficar em branco usa o padrão. Muda só como as coisas aparecem para você; nada do que já foi lançado é alterado.</p>
        {campos.map(([k, rotulo, padrao]) => (
          <Campo key={k} rotulo={rotulo}>
            <input value={nomes[k] || ""} placeholder={padrao} maxLength={MAX_NOME} onChange={(e) => setNomes((n) => ({ ...n, [k]: e.target.value }))} />
          </Campo>
        ))}
        <div className="botoes">
          <button type="submit" className="botao" disabled={salvando}>{salvando ? <><Girando /> Salvando…</> : "Salvar nomes"}</button>
          <button type="button" className="botao linha" onClick={onVoltarAoPadrao}>Voltar ao padrão</button>
        </div>
      </form>
    </Folha>
  );
}
