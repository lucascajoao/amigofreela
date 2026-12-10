// Aplica o tema antes de o app aparecer (evita piscar). Claro ("papel") para todos;
// escuro ("noite") só para quem escolheu no Perfil.
try {
  var t = localStorage.getItem("amigofreela-tema") === "noite" ? "noite" : "papel";
  document.documentElement.dataset.tema = t;
  if (t === "papel") document.querySelector("meta[name=theme-color]")?.setAttribute("content", "#f4ecdf");
} catch (e) { document.documentElement.dataset.tema = "papel"; }
