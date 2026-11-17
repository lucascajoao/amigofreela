// Demonstração local com dados fictícios (não vai para produção).
// Abra com: npm run dev  →  http://localhost:5173/dev/demo.html
import React from "react";
import ReactDOM from "react-dom/client";
import App from "../src/App.jsx";
import { criarFakeSupabase } from "../src/test/fakeSupabase.js";

const sb = criarFakeSupabase();
const params = new URLSearchParams(location.search);
const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"); };

if (!params.has("vazio")) {
  await sb.auth.signUp({ email: "demo@amigofreela.com", password: "demo123" });
  const u = sb.auth.session.user.id;
  sb.db.tables.profiles[0].nome = "Lucas João";
  const cli = (id, nome, cor) => ({ id, user_id: u, nome, cor });
  sb.db.tables.clients.push(cli("opet", "Opet", "#E8A44A"), cli("ml", "Multiverso das Letras", "#8B6FBE"), cli("gov", "Gov SP", "#4AADA8"), cli("pol", "Poliedro", "#D4A843"));
  const f = (id, client_id, projeto, valor, status, prazo, extra = {}) => ({ id, user_id: u, client_id, projeto, valor, status, prazo, inicio: dia(-20), prazo_ajuste: "", pago: false, nf: "", obs: "", ...extra });
  sb.db.tables.freelances.push(
    f("1", "opet", "Autoria 2 EM — Cap. 5", 1200, "Em processo", dia(1)),
    f("2", "opet", "Autoria 1 EFAI — Cap. 5", 990, "Em processo", dia(6)),
    f("3", "ml", "Revisão EF6-GEO-UN8-C15", 128, "Em processo", dia(-2)),
    f("4", "gov", "AF_ART_09_04_03", 500, "Ajustes", dia(-30), { prazo_ajuste: dia(3) }),
    f("5", "opet", "Autoria 2 EM — Cap. 4", 1200, "Validação", dia(-5)),
    f("6", "pol", "Elaboração — 4º ano", 720, "Em processo", dia(12)),
    f("7", "pol", "Elaboração — 3º ano", 820, "Finalizado", dia(-8), { nf: "A emitir" }),
    f("8", "opet", "Autoria 2 EM — Cap. 3", 1200, "Finalizado", dia(-35), { pago: true, nf: "Emitida" }),
    f("9", "ml", "Revisão EF6-POR-U1-C1", 176, "Finalizado", dia(-40), { pago: true, nf: "Emitida" }),
  );
  sb.auth._emit("SIGNED_IN");
}

ReactDOM.createRoot(document.getElementById("root")).render(<App sb={sb} />);
