export const C = {
  bg: "#0D0D0D", card: "#141414", card2: "#1A1A1A", border: "#262626",
  amber: "#E8A44A", teal: "#4AADA8", red: "#D95F5F", green: "#5FA86D",
  purple: "#8B6FBE", yellow: "#D4A843", text: "#F0EDE6", sub: "#8A847E", sub2: "#A9A29D",
};

export const CORES_CLIENTE = ["#E8A44A", "#4AADA8", "#8B6FBE", "#D4A843", "#D95F5F", "#5FA86D", "#6FA3D9", "#C77DB5"];

export const STATUS_CFG = {
  "Em processo": { color: C.amber, background: "#E8A44A18", borderColor: "#E8A44A40" },
  "Validação": { color: C.purple, background: "#8B6FBE18", borderColor: "#8B6FBE40" },
  "Ajustes": { color: C.teal, background: "#4AADA818", borderColor: "#4AADA840" },
  "Finalizado": { color: C.green, background: "#5FA86D18", borderColor: "#5FA86D40" },
};

export const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;800&family=Archivo:wght@400;500;600;700&display=swap');
  *{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent;}
  body{background:${C.bg};}
  input,textarea,button,select{font-family:'Archivo',sans-serif;}
  input[type=date]{color-scheme:dark;}
  ::-webkit-scrollbar{display:none;}
  @keyframes spin{to{transform:rotate(360deg);}}
  button:disabled{cursor:not-allowed;}
`;

export const S = {
  root: { fontFamily: "'Archivo',sans-serif", background: C.bg, minHeight: "100vh", maxWidth: 480, margin: "0 auto", display: "flex", flexDirection: "column", color: C.text },
  center: { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "100vh", padding: 24, gap: 16 },
  header: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "12px 16px", background: C.card, borderBottom: `1px solid ${C.border}`, position: "sticky", top: 0, zIndex: 20 },
  headerTitle: { fontFamily: "'Playfair Display',serif", fontWeight: 800, fontSize: 18, color: C.text },
  iconBtn: { background: "none", border: "none", color: C.text, fontSize: 22, cursor: "pointer", padding: "4px 8px", minWidth: 36 },
  addBtn: { background: C.amber, color: "#0D0D0D", border: "none", borderRadius: "50%", width: 36, height: 36, fontSize: 22, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 },
  avatar: { width: 36, height: 36, borderRadius: "50%", background: C.amber + "30", border: `2px solid ${C.amber}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, color: C.amber, cursor: "pointer" },
  main: { flex: 1, paddingBottom: 84 },
  nav: { position: "fixed", bottom: 0, left: "50%", transform: "translateX(-50%)", width: "100%", maxWidth: 480, background: C.card, borderTop: `1px solid ${C.border}`, display: "flex", zIndex: 20, paddingBottom: "env(safe-area-inset-bottom)" },
  navBtn: { flex: 1, background: "none", border: "none", color: C.sub, padding: "10px 0 12px", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 3 },
  navActive: { color: C.amber },
  toast: { position: "fixed", bottom: 92, left: "50%", transform: "translateX(-50%)", background: C.card2, color: C.text, padding: "10px 18px", borderRadius: 20, fontSize: 14, fontWeight: 500, boxShadow: "0 4px 20px rgba(0,0,0,0.6)", zIndex: 60, border: `1px solid ${C.border}`, maxWidth: "90%", textAlign: "center" },
  toastErro: { borderColor: C.red, color: "#F2B8B0" },
  section: { padding: "16px 16px 24px" },
  saudacao: { display: "flex", alignItems: "center", gap: 14, padding: "16px", background: C.card2, borderRadius: 14, border: `1px solid ${C.border}` },
  saudacaoTexto: { fontFamily: "'Playfair Display',serif", fontSize: 21, fontWeight: 700, color: C.text },
  saudacaoSub: { fontSize: 13, color: C.sub, marginTop: 3 },
  kpiGrid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, margin: "16px 0" },
  kpi: { background: C.card, borderRadius: 12, padding: "12px 14px", border: `1px solid ${C.border}`, textAlign: "left", cursor: "pointer", color: C.text, fontFamily: "inherit" },
  alertBox: { background: "#D95F5F14", border: `1px solid ${C.red}55`, borderRadius: 12, padding: "12px 14px", marginBottom: 16 },
  blockTitle: { fontSize: 12, color: C.sub, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, margin: "18px 0 10px" },
  card: { background: C.card, borderRadius: 12, padding: 14, marginBottom: 10, cursor: "pointer", border: `1px solid ${C.border}` },
  pill: { borderRadius: 20, padding: "2px 9px", fontSize: 11, fontWeight: 600, display: "inline-block", border: "1px solid" },
  pagoBtn: { borderRadius: 20, padding: "5px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer", border: "none", fontFamily: "inherit" },
  empty: { textAlign: "center", color: C.sub, padding: "32px 16px", fontSize: 14, lineHeight: 1.5 },
  ghostBtn: { width: "100%", background: "none", color: C.teal, border: `1px solid ${C.teal}55`, borderRadius: 12, padding: 12, fontSize: 14, fontWeight: 600, cursor: "pointer", marginTop: 12, fontFamily: "inherit" },
  input: { width: "100%", background: C.card2, border: `1px solid ${C.border}`, borderRadius: 10, padding: "12px 14px", fontSize: 16, color: C.text, outline: "none" },
  label: { fontSize: 12, color: C.sub, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 6, display: "block" },
  chip: { background: C.card2, border: `1px solid ${C.border}`, borderRadius: 20, padding: "7px 14px", fontSize: 13, color: C.sub2, cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit" },
  chipSmall: { padding: "5px 11px", fontSize: 12 },
  chipActive: { background: C.amber + "22", color: C.amber, borderColor: C.amber },
  scrollRow: { overflowX: "auto", display: "flex", gap: 8, padding: "0 16px 8px" },
  saveBtn: { width: "100%", background: C.amber, color: "#0D0D0D", border: "none", borderRadius: 12, padding: 14, fontSize: 16, fontWeight: 700, cursor: "pointer", marginTop: 8, fontFamily: "inherit" },
  dangerBtn: { width: "100%", background: "none", color: C.red, border: `1px solid ${C.red}55`, borderRadius: 12, padding: 12, fontSize: 14, cursor: "pointer", marginTop: 10, fontFamily: "inherit" },
  linkBtn: { background: "none", border: "none", color: C.sub2, fontSize: 14, cursor: "pointer", padding: 8, fontFamily: "inherit", textDecoration: "underline" },
  errorBox: { background: "#D95F5F18", border: `1px solid ${C.red}55`, borderRadius: 10, padding: "10px 14px", fontSize: 14, color: "#F2B8B0", marginBottom: 12 },
  okBox: { background: "#5FA86D18", border: `1px solid ${C.green}55`, borderRadius: 10, padding: "10px 14px", fontSize: 14, color: "#B6DDBD", marginBottom: 12 },
  modalOverlay: { position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 20 },
  modalBox: { background: C.card, borderRadius: 16, padding: 24, width: "100%", maxWidth: 400, border: `1px solid ${C.border}` },
  modalTitle: { fontFamily: "'Playfair Display',serif", fontSize: 19, fontWeight: 700, color: C.text, marginBottom: 6 },
  trialBar: { fontSize: 12, color: C.amber, background: C.amber + "14", borderBottom: `1px solid ${C.amber}33`, padding: "6px 16px", textAlign: "center" },
};
