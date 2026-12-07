// Aplica o tema salvo antes de o app aparecer (evita piscar claro/escuro).
try {
  var t = localStorage.getItem("amigofreela-tema") || "auto";
  if (t === "auto") t = matchMedia("(prefers-color-scheme: dark)").matches ? "noite" : "papel";
  document.documentElement.dataset.tema = t;
} catch (e) {}
