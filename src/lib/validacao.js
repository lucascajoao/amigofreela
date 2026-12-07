// Regras de senha e telefone, iguais no app e no banco (schema.sql).

// Senha nova: pelo menos 8 caracteres, com letra e número. Devolve o erro ou "".
export function problemaSenha(senha) {
  if (senha.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  if (!/[a-zA-Z]/.test(senha) || !/\d/.test(senha)) return "Use letras e números na senha.";
  return "";
}

// WhatsApp: guarda só os dígitos, com DDD (10 ou 11) ou com 55 na frente (12 ou 13).
export function soDigitos(v) {
  return String(v || "").replace(/\D/g, "");
}

export function whatsappValido(v) {
  const d = soDigitos(v);
  return d === "" || /^(55)?[1-9][0-9]9?[0-9]{8}$/.test(d);
}

export function formatarWhatsapp(v) {
  let d = soDigitos(v);
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return v || "";
}
