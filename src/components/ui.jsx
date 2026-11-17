import { C, S } from "../styles.js";

export function Spinner() {
  return <div style={{ width: 24, height: 24, border: `2px solid ${C.border}`, borderTop: `2px solid ${C.amber}`, borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />;
}

export function Splash({ texto }) {
  return (
    <div style={{ ...S.center, background: C.bg }}>
      <img src="/icon-192.png" alt="AmigoFreela" style={{ width: 72, height: 72, borderRadius: 16 }} />
      <Spinner />
      {texto && <div style={{ color: C.sub, fontSize: 14 }}>{texto}</div>}
    </div>
  );
}

export function Field({ label, children, hint }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={S.label}>{label}</label>
      {children}
      {hint && <div style={{ fontSize: 12, color: C.sub, marginTop: 5 }}>{hint}</div>}
    </div>
  );
}

export function Chip({ children, active, onClick, color, small }) {
  const ativo = active && color ? { background: color + "22", color, borderColor: color } : active ? S.chipActive : {};
  return (
    <button type="button" style={{ ...S.chip, ...(small ? S.chipSmall : {}), ...ativo }} onClick={onClick} aria-pressed={!!active}>
      {children}
    </button>
  );
}

export function KPI({ label, value, accent, onClick }) {
  return (
    <button type="button" style={{ ...S.kpi, borderTop: `2px solid ${accent}` }} onClick={onClick}>
      <div style={{ fontSize: 18, fontWeight: 700, color: accent, lineHeight: 1.1 }}>{value}</div>
      <div style={{ fontSize: 11, color: C.sub, marginTop: 6, textTransform: "uppercase", letterSpacing: 0.6 }}>{label}</div>
    </button>
  );
}

export function Toast({ toast }) {
  if (!toast) return null;
  return <div role="status" style={{ ...S.toast, ...(toast.erro ? S.toastErro : {}) }}>{toast.texto}</div>;
}
