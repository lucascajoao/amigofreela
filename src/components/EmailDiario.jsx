// Perfil → E-mail diário: um resumo por dia, cada dia num horário diferente
// dentro da janela escolhida. Quem envia é o servidor (função email-diario).
import { useEffect, useState } from "react";
import * as api from "../lib/api.js";

const PADRAO = { ativo: false, janela_inicio: 8, janela_fim: 20 };

export default function CartaoEmailDiario({ sb, userId, email, onAviso }) {
  const [prefs, setPrefs] = useState(PADRAO);
  const [existe, setExiste] = useState(false);
  const [carregado, setCarregado] = useState(false);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let vivo = true;
    api.carregarEmailDiario(sb)
      .then((d) => { if (!vivo) return; if (d) { setPrefs(d); setExiste(true); } setCarregado(true); })
      .catch(() => vivo && setCarregado(true));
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
      await api.salvarEmailDiario(sb, userId, novo, existe);
      setExiste(true);
      if (campo === "ativo") onAviso?.(valor ? "E-mail diário ligado" : "E-mail diário desligado");
    } catch (err) {
      setPrefs(antes);
      onAviso?.(api.traduzErro(err), true);
    } finally {
      setSalvando(false);
    }
  }

  if (!carregado) return null;
  const horas = (de, ate) => Array.from({ length: ate - de + 1 }, (_, i) => de + i);

  return (
    <section className="secao lembretes" aria-labelledby="email-diario-titulo">
      <div className="secao-cabeca"><h2 id="email-diario-titulo">E-mail diário</h2></div>
      <label className="lembrete-linha principal-linha">
        <input type="checkbox" checked={prefs.ativo} disabled={salvando} onChange={(e) => mudar("ativo", e.target.checked)} />
        <span>Receber um resumo do dia por e-mail{email ? ` em ${email}` : ""}</span>
      </label>
      {prefs.ativo && <>
        <label className="lembrete-hora">
          <span>Entre</span>
          <select className="seletor" value={prefs.janela_inicio} disabled={salvando} onChange={(e) => mudar("janela_inicio", Number(e.target.value))}>
            {horas(6, 21).map((h) => <option key={h} value={h}>{h}h</option>)}
          </select>
          <span>e</span>
          <select className="seletor" value={prefs.janela_fim} disabled={salvando} onChange={(e) => mudar("janela_fim", Number(e.target.value))}>
            {horas(7, 22).map((h) => <option key={h} value={h}>{h}h</option>)}
          </select>
        </label>
        <p className="letras-pequenas">
          Uma vez por dia, cada dia num horário diferente dentro dessa faixa. O e-mail mostra só quantidades e datas:
          nomes e valores continuam protegidos no app.
        </p>
      </>}
    </section>
  );
}
