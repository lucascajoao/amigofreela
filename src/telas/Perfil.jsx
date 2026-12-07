import { useState } from "react";
import { diasDeTeste } from "../lib/prazos.js";
import { Campo, Icone } from "../components/ui.jsx";
import { formatarWhatsapp, soDigitos, whatsappValido } from "../lib/validacao.js";

const TEMAS = [
  ["auto", "Auto", "var(--fundo-2)", "var(--tinta)", "linear-gradient(90deg,#15110d 50%,#f4ecdf 50%)"],
  ["noite", "Noite", "#15110d", "#f6eee3", "#f5a03a"],
  ["papel", "Papel", "#f4ecdf", "#2b1d12", "#c95a12"],
];

export default function Perfil({ perfil, email, tema, onTema, onSalvar, onExportar, onImportar, onApagarDados, onExcluirConta, onSair }) {
  const [nome, setNome] = useState(perfil?.nome || "");
  const [wpp, setWpp] = useState(formatarWhatsapp(perfil?.whatsapp || ""));
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const dias = diasDeTeste(perfil?.trial_ends_at);

  async function salvar(e) {
    e.preventDefault();
    setErro("");
    if (!whatsappValido(wpp)) return setErro("Esse número não parece um WhatsApp. Use o DDD, por exemplo (13) 99999-8888.");
    setSalvando(true);
    await onSalvar({ nome: nome.trim().slice(0, 120), whatsapp: soDigitos(wpp) });
    setSalvando(false);
  }

  return (
    <div style={{ maxWidth: "40rem" }}>
      <header className="cabeca">
        <p className="olho">{email}</p>
        <h1 className="titulo">Perfil</h1>
      </header>

      <form className="form" onSubmit={salvar}>
        <Campo rotulo="Seu nome"><input value={nome} autoComplete="name" onChange={(e) => setNome(e.target.value)} /></Campo>
        <Campo rotulo="WhatsApp" dica="Para avisos de prazo, quando esse recurso chegar.">
          <input type="tel" inputMode="tel" autoComplete="tel" value={wpp} onChange={(e) => setWpp(e.target.value)} placeholder="(13) 99999-9999" />
        </Campo>
        {erro && <div role="alert" className="aviso">{erro}</div>}
        <div><button type="submit" className="botao" disabled={!nome.trim() || salvando}>{salvando ? "Salvando…" : "Salvar perfil"}</button></div>
      </form>

      <section className="secao">
        <div className="secao-cabeca"><h2>Aparência</h2></div>
        <div className="temas" role="group" aria-label="Tema" style={{ marginTop: ".8rem" }}>
          {TEMAS.map(([k, rotulo, f, t, a]) => (
            <button key={k} type="button" aria-pressed={tema === k} onClick={() => onTema(k)} style={{ "--f": f, "--t": t, "--a": a }}>
              <i />{rotulo}
            </button>
          ))}
        </div>
      </section>

      <section className="secao">
        <div className="secao-cabeca"><h2>Plano</h2></div>
        <div className="plano-box" style={{ marginTop: ".8rem" }}>
          <strong>{perfil?.plano === "ativo" ? "Assinatura ativa" : dias > 0 ? `Teste grátis: ${dias} ${dias === 1 ? "dia" : "dias"}` : "Teste grátis encerrado"}</strong>
          <p>Depois do teste: R$ 16,90 por mês ou R$ 169 por ano. Durante o beta, o uso é gratuito.</p>
        </div>
      </section>

      <section className="secao">
        <div className="secao-cabeca"><h2>Seus dados</h2></div>
        <div className="botoes" style={{ marginTop: ".8rem" }}>
          <button type="button" className="botao linha" onClick={onExportar}><Icone nome="baixar" /> Exportar planilha</button>
          <button type="button" className="botao linha" onClick={onImportar}><Icone nome="subir" /> Importar planilha</button>
        </div>
        <p className="olho" style={{ fontSize: ".95rem", marginTop: ".7rem" }}>
          Arquivo CSV com as colunas Cliente, Projeto, Início, Prazo, Prazo ajuste, Valor, Status, Pago, Pago em, NF e Obs. Datas em DD/MM/AAAA.
        </p>
      </section>

      <section className="secao">
        <div className="secao-cabeca"><h2>Conta</h2></div>
        <div className="botoes" style={{ marginTop: ".8rem" }}>
          <button type="button" className="botao fantasma" onClick={onSair}><Icone nome="sair" /> Sair da conta</button>
          <button type="button" className="botao perigo" onClick={onApagarDados}><Icone nome="lixo" /> Apagar projetos e clientes</button>
          <button type="button" className="botao perigo" onClick={onExcluirConta}><Icone nome="lixo" /> Excluir minha conta</button>
        </div>
        <p className="olho" style={{ fontSize: ".95rem", marginTop: ".7rem" }}>
          Excluir a conta apaga seu login, seus projetos e seus clientes de uma vez, como pede a LGPD. Não dá para desfazer.
        </p>
      </section>
    </div>
  );
}
