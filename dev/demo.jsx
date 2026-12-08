// Demonstração local com dados fictícios (não vai para produção).
// Abra com: npm run dev  →  http://localhost:5173/dev/demo.html
import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource/bebas-neue";
import "@fontsource-variable/archivo";
import "@fontsource-variable/newsreader/opsz-italic.css";
import "../src/styles.css";
import App from "../src/App.jsx";
import { criarFakeSupabase } from "../src/test/fakeSupabase.js";

const sb = criarFakeSupabase();
const params = new URLSearchParams(location.search);
const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"); };

if (!params.has("vazio")) {
  await sb.auth.signUp({ email: "demo@amigofreela.com", password: "demo123" });
  const u = sb.auth.session.user.id;
  const psi = params.get("prof") === "psicologia";
  Object.assign(sb.db.tables.profiles[0], { nome: psi ? "Marina Alves" : "Rafa Souza", profissao: psi ? "psicologia" : "freela" });
  const cli = (id, nome, cor) => ({ id, user_id: u, nome, cor });
  const f = (id, client_id, projeto, valor, status, prazo, extra = {}) => ({ id, user_id: u, client_id, projeto, valor, status, prazo, inicio: dia(-20), prazo_ajuste: "", pago: false, pago_em: "", status_desde: dia(-3), nf: "", obs: "", nota_id: "", ...extra });
  if (psi) {
    sb.db.tables.clients.push(cli("a", "M. S.", "#F5A03A"), cli("b", "J. R.", "#B9A2F2"), cli("c", "L. C.", "#5CCDC1"));
    sb.db.tables.freelances.push(
      f("1", "a", "Sessão semanal", 220, "Em processo", dia(1)),
      f("2", "b", "Sessão semanal", 220, "Em processo", dia(2)),
      f("3", "c", "Avaliação inicial", 300, "Em processo", dia(-1)),
      f("4", "a", "Sessão semanal", 220, "Finalizado", dia(-6)),
      f("5", "b", "Sessão semanal", 220, "Finalizado", dia(-5), { pago: true, pago_em: dia(-5) }),
      f("6", "a", "Sessão semanal", 220, "Finalizado", dia(-13), { pago: true, pago_em: dia(-13) }),
    );
  } else {
    sb.db.tables.clients.push(cli("pad", "Padaria Pão Quente", "#F5A03A"), cli("ag", "Agência Norte", "#B9A2F2"), cli("es", "Escola Horizonte", "#5CCDC1"), cli("lj", "Loja Bicicleta Azul", "#FF7A66"));
    sb.db.tables.notas.push({ id: "n1", user_id: u, tipo: "NFS-e", numero: "118", emitida_em: dia(-20), client_id: "ag", obs: "" });
    sb.db.tables.freelances.push(
      f("1", "pad", "Identidade visual", 1800, "Em processo", dia(1)),
      f("2", "ag", "Posts de dezembro", 950, "Em processo", dia(6)),
      f("3", "lj", "Fotos do catálogo", 600, "Em processo", dia(-2)),
      f("4", "es", "Folder da matrícula", 500, "Ajustes", dia(-30), { prazo_ajuste: dia(3) }),
      f("5", "ag", "Vídeo institucional", 2400, "Validação", dia(-5), { status_desde: dia(-6) }),
      f("6", "pad", "Cardápio", 720, "Em processo", dia(12)),
      f("7", "lj", "Banner do site", 820, "Finalizado", dia(-8), { nf: "A emitir" }),
      f("8", "ag", "Posts de novembro", 950, "Finalizado", dia(-35), { pago: true, pago_em: dia(-20), nf: "Emitida", nota_id: "n1" }),
      f("9", "ag", "Roteiro do vídeo", 400, "Finalizado", dia(-40), { pago: true, pago_em: dia(-21), nf: "Emitida", nota_id: "n1" }),
      f("10", "es", "Cartazes", 500, "Finalizado", dia(-70), { pago: true, pago_em: dia(-6) }),
      f("11", "lj", "Etiquetas", 240, "Finalizado", dia(-100), { pago: true, pago_em: dia(-90) }),
    );
  }
  sb.auth._emit("SIGNED_IN");
}

ReactDOM.createRoot(document.getElementById("root")).render(<App sb={sb} />);
