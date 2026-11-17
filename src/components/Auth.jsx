import { useState } from "react";
import { C, S } from "../styles.js";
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

  const titulo = { entrar: "Entrar", cadastrar: "Criar conta grátis", esqueci: "Recuperar senha" }[modo];

  return (
    <div style={{ ...S.root, justifyContent: "center", padding: 24 }}>
      <form onSubmit={enviar} style={{ width: "100%", maxWidth: 380, margin: "0 auto" }} noValidate>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <img src="/logo.png" alt="AmigoFreela" style={{ width: "100%", maxWidth: 300 }} />
          <div style={{ fontSize: 14, color: C.sub, marginTop: 8 }}>Prazos, clientes e pagamentos dos seus freelas.</div>
        </div>

        <h1 style={{ fontFamily: "'Playfair Display',serif", fontSize: 22, marginBottom: 16 }}>{titulo}</h1>

        <label style={S.label} htmlFor="email">Email</label>
        <input id="email" style={{ ...S.input, marginBottom: 12 }} type="email" autoComplete="email" inputMode="email"
          value={email} onChange={(e) => setEmail(e.target.value)} />

        {modo !== "esqueci" && (
          <>
            <label style={S.label} htmlFor="senha">Senha</label>
            <input id="senha" style={{ ...S.input, marginBottom: 16 }} type="password"
              autoComplete={modo === "cadastrar" ? "new-password" : "current-password"}
              placeholder={modo === "cadastrar" ? "Mínimo de 6 caracteres" : ""}
              value={senha} onChange={(e) => setSenha(e.target.value)} />
          </>
        )}

        {erro && <div role="alert" style={S.errorBox}>{erro}</div>}
        {aviso && <div role="status" style={S.okBox}>{aviso}</div>}

        <button type="submit" style={{ ...S.saveBtn, opacity: carregando ? 0.6 : 1 }} disabled={carregando}>
          {carregando ? "Aguarde…" : modo === "esqueci" ? "Enviar link" : titulo}
        </button>

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 14 }}>
          {modo === "entrar" && <>
            <button type="button" style={S.linkBtn} onClick={() => trocar("cadastrar")}>Não tenho conta — criar grátis (15 dias)</button>
            <button type="button" style={S.linkBtn} onClick={() => trocar("esqueci")}>Esqueci minha senha</button>
          </>}
          {modo !== "entrar" && <button type="button" style={S.linkBtn} onClick={() => trocar("entrar")}>Já tenho conta — entrar</button>}
        </div>
      </form>
    </div>
  );
}
