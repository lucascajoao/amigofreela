import { useState } from "react";
import { cadastrar, entrar, enviarRedefinicao, traduzErro } from "../lib/api.js";

export default function Auth({ sb }) {
  const [modo, setModo] = useState("entrar"); // entrar | cadastrar | esqueci
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");

  function trocar(m) { setModo(m); setErro(""); setAviso(""); }

  async function enviar(e) {
    e.preventDefault();
    setErro(""); setAviso("");
    const mail = email.trim();
    if (!mail) return setErro("Informe seu email.");
    if (modo !== "esqueci" && senha.length < 6) return setErro("A senha precisa ter pelo menos 6 caracteres.");
    setCarregando(true);
    try {
      if (modo === "entrar") {
        await entrar(sb, mail, senha);
      } else if (modo === "cadastrar") {
        const data = await cadastrar(sb, mail, senha);
        if (!data?.session) setAviso("Conta criada! Enviamos um link para o seu email. Confirme e depois entre.");
      } else {
        await enviarRedefinicao(sb, mail);
        setAviso("Se esse email tiver conta, você vai receber um link para criar uma nova senha.");
      }
    } catch (err) {
      setErro(traduzErro(err));
    } finally {
      setCarregando(false);
    }
  }

  const botao = { entrar: "Entrar", cadastrar: "Criar conta grátis", esqueci: "Enviar link" }[modo];

  return (
    <div className="entrada-tela">
      <section className="vitrine">
        <div className="marca"><img src="/icon-192.png" alt="" /> <span>Amigo<b>Freela</b></span></div>
        <h1>Seus freelas<br /><em className="carimbo">em dia.</em></h1>
        <p className="lead">Prazos, clientes e pagamentos num lugar só. Feito por um freelancer, para quem vive de entregar.</p>
        <ul>
          <li><b>Prazos</b>Quando o trabalho está com o cliente, o prazo pausa. Quando volta com ajustes, você define o novo.</li>
          <li><b>Dinheiro</b>Quanto falta receber, de quem, e quanto já entrou no mês.</li>
          <li><b>Planilha</b>Traga sua planilha antiga e leve seus dados quando quiser.</li>
        </ul>
      </section>

      <form className="cartao-entrada" onSubmit={enviar} noValidate>
        {modo === "esqueci" ? (
          <h2 style={{ fontSize: "2.4rem" }}>Recuperar senha</h2>
        ) : (
          <div className="abas-entrada" role="group" aria-label="Entrar ou criar conta">
            <button type="button" aria-pressed={modo === "entrar"} onClick={() => trocar("entrar")}>Entrar</button>
            <button type="button" aria-pressed={modo === "cadastrar"} onClick={() => trocar("cadastrar")}>Criar conta</button>
          </div>
        )}
        {modo === "cadastrar" && <p className="olho">15 dias grátis, sem cartão.</p>}

        <label className="campo"><span>Email</span>
          <input type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {modo !== "esqueci" && (
          <label className="campo"><span>Senha</span>
            <input type="password" autoComplete={modo === "cadastrar" ? "new-password" : "current-password"}
              placeholder={modo === "cadastrar" ? "Mínimo de 6 caracteres" : ""} value={senha} onChange={(e) => setSenha(e.target.value)} />
          </label>
        )}

        {erro && <div role="alert" className="aviso">{erro}</div>}
        {aviso && <div role="status" className="aviso ok">{aviso}</div>}

        <button type="submit" className="botao cheio" disabled={carregando}>{carregando ? "Aguarde…" : botao}</button>

        {modo === "entrar" && <button type="button" className="ligacao" onClick={() => trocar("esqueci")}>Esqueci minha senha</button>}
        {modo === "esqueci" && <button type="button" className="ligacao" onClick={() => trocar("entrar")}>Voltar para entrar</button>}
      </form>
    </div>
  );
}
