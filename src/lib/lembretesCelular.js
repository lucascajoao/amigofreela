// Agenda no celular os lembretes planejados em lembretes.js.
// Só faz algo dentro do app de celular (Capacitor); no navegador, nada acontece.
import { LocalNotifications } from "@capacitor/local-notifications";
import { noCelular } from "./plataforma.js";

const JA_AVISADOS = "amigofreela-lembretes-avisados"; // avisos de "uma vez só" (ex.: MEI)

function avisados() {
  try { return JSON.parse(localStorage.getItem(JA_AVISADOS) || "{}"); } catch { return {}; }
}

// Tira os avisos de "uma vez só" que já foram mostrados; anota os novos.
export function filtrarUmaVez(lista, agora = new Date()) {
  const vistos = avisados();
  const saida = lista.filter((l) => !(l.umaVez && vistos[l.chave] && new Date(vistos[l.chave]) <= agora));
  for (const l of saida) if (l.umaVez && !vistos[l.chave]) vistos[l.chave] = l.quando.toISOString();
  try { localStorage.setItem(JA_AVISADOS, JSON.stringify(vistos)); } catch { /* segue */ }
  return saida;
}

export async function permissaoLembretes(pedir = false) {
  if (!noCelular()) return "indisponivel";
  let { display } = await LocalNotifications.checkPermissions();
  if (display !== "granted" && pedir) ({ display } = await LocalNotifications.requestPermissions());
  return display; // granted | denied | prompt
}

let preparado = false;
// Liga o toque na notificação (abre a tela certa) e o botão "Marcar como pago".
export async function prepararLembretes({ aoAbrir, aoMarcarPago }) {
  if (!noCelular() || preparado) return;
  preparado = true;
  await LocalNotifications.registerActionTypes({
    types: [{ id: "cobranca", actions: [{ id: "pago", title: "Marcar como pago" }] }],
  });
  await LocalNotifications.addListener("localNotificationActionPerformed", ({ actionId, notification }) => {
    const extra = notification.extra || {};
    if (actionId === "pago" && extra.freelaId) aoMarcarPago(extra.freelaId);
    else if (extra.rota) aoAbrir(extra.rota);
  });
}

// Troca tudo o que estava agendado pela lista nova.
export async function agendarLembretes(lista) {
  if (!noCelular()) return 0;
  if ((await permissaoLembretes(false)) !== "granted") return 0;
  const { notifications: pendentes } = await LocalNotifications.getPending();
  if (pendentes.length) await LocalNotifications.cancel({ notifications: pendentes.map((n) => ({ id: n.id })) });
  const novos = filtrarUmaVez(lista);
  if (!novos.length) return 0;
  await LocalNotifications.schedule({
    notifications: novos.map((l) => ({
      id: l.id,
      title: l.titulo,
      body: l.texto,
      schedule: { at: l.quando, allowWhileIdle: true },
      // Sem hora cravada: pedir hora exata faz o Android tirar a pessoa do app e
      // abrir "Alarmes e lembretes" nas configurações. O aviso pode atrasar um pouco.
      isExactNotification: false,
      extra: { rota: l.rota, freelaId: l.freelaId || null },
      ...(l.acao ? { actionTypeId: l.acao } : {}),
    })),
  });
  return novos.length;
}

export async function cancelarLembretes() {
  if (!noCelular()) return;
  const { notifications } = await LocalNotifications.getPending();
  if (notifications.length) await LocalNotifications.cancel({ notifications: notifications.map((n) => ({ id: n.id })) });
}
