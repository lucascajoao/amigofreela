// Perfil → E-mails: o que a pessoa quer receber por e-mail e em que faixa de horário.
// Quem envia é o servidor (função emails). Todo mundo começa com tudo ligado.
import { useEffect, useState } from "react";
import * as api from "../lib/api.js";
import { useTermos } from "../lib/profissoes.js";

const PADRAO = { resumo: true, prazos: true, lancamentos: true, novidades: true, janela_inicio: 8, janela_fim: 20 };
const opcoes = (T) => [
  ["resumo", "Resumo a cada 2 ou 3 dias, cada vez num horário diferente"],
  ["prazos", T.agenda ? `Lembrete d${T.g === "a" ? "as" : "os"} ${T.itens} de hoje e de amanhã` : "Aviso quando um prazo cai hoje ou amanhã"],
  ["lancamentos", "Lembrete quando passar uma semana sem nada lançado"],
  ["novidades", "Novidades do app para a sua profissão, de vez em quando"],
];

export default function CartaoEmails({ sb, userId, email, onAviso }) {
  const T = useTermos();
  const OPCOES = opcoes(T);
  const [prefs, setPrefs] = useState(PADRAO);
  const [existe, setExiste] = useState(false);
  const [carregado, setCarregado] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let vivo = true;
    api.carregarEmails(sb)
      .then((d) => { if (!vivo) return; if (d) { setPrefs(d); setExiste(true); } setCarregado(true); })
      .catch(() => { if (vivo) { setFalhou(true); setCarregado(true); } });
    return () => { vivo = false; };
  }, [sb]);

  async function mudar(campo, valor) {
    const novo = { ...prefs, [campo]: valor };
    if (novo.janela_fim <= novo.janela_inicio) {
      if (campo === "janela_inicio") novo.janela_fim = Math.min(novo.janela_inicio + 1, 22);
      else novo.janela_inicio = Math.max(novo.janela_fim - 1, 6);
    }
    const antes = prefs;
    setPrefs(novo);
    setSalvando(true);
    try {
      await api.salvarEmails(sb, userId, novo, existe);
      setExiste(true);
      if (campo in Object.fromEntries(OPCOES)) onAviso?.(valor ? "E-mail ligado" : "E-mail desligado");
    } catch (err) {
      setPrefs(antes);
      onAviso?.(api.traduzErro(err), true);
    } finally {
      setSalvando(false);
    }
  }

  if (!carregado) return null;
  // Sem conseguir ler os ajustes (sem internet, por exemplo), não mostra opções que não daria para salvar.
  if (falhou) return (
    <section className="secao lembretes" aria-labelledby="emails-titulo">
      <div className="secao-cabeca"><h2 id="emails-titulo">E-mails</h2></div>
      <p className="letras-pequenas">Não foi possível carregar seus ajustes de e-mail agora. Tente de novo com internet.</p>
    </section>
  );
  const horas = (de, ate) => Array.from({ length: ate - de + 1 }, (_, i) => de + i);
  const algum = prefs.resumo || prefs.prazos || prefs.lancamentos || prefs.novidades;

  return (
    <section className="secao lembretes" aria-labelledby="emails-titulo">
      <div className="secao-cabeca"><h2 id="emails-titulo">E-mails</h2></div>
      {email && <p className="letras-pequenas">Enviados para {email}. No máximo um por dia.</p>}
      {OPCOES.map(([campo, rotulo]) => (
        <label key={campo} className="lembrete-linha">
          <input type="checkbox" role="switch" className="interruptor" checked={prefs[campo]} disabled={salvando} onChange={(e) => mudar(campo, e.target.checked)} />
          <span>{rotulo}</span>
        </label>
      ))}
      {algum && <>
        <div className="lembrete-hora" role="group" aria-label="Horário dos e-mails">
          <span>Entre</span>
          <select className="seletor" aria-label="A partir de" value={prefs.janela_inicio} disabled={salvando} onChange={(e) => mudar("janela_inicio", Number(e.target.value))}>
            {horas(6, 21).map((h) => <option key={h} value={h}>{h}h</option>)}
          </select>
          <span>e</span>
          <select className="seletor" aria-label="Até" value={prefs.janela_fim} disabled={salvando} onChange={(e) => mudar("janela_fim", Number(e.target.value))}>
            {horas(7, 22).map((h) => <option key={h} value={h}>{h}h</option>)}
          </select>
        </div>
        <p className="letras-pequenas">
          Os e-mails mostram só quantidades e datas: nomes e valores continuam protegidos no app.
        </p>
      </>}
    </section>
  );
}
