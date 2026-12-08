// Reduz a foto escolhida para um quadrado de 256 px em JPEG (uns 15 a 30 KB),
// pequeno o bastante para ficar no próprio perfil, sem servidor de arquivos.
export async function reduzirFoto(arquivo, lado = 256) {
  if (!arquivo?.type?.startsWith("image/")) throw new Error("Escolha um arquivo de imagem (JPG ou PNG).");
  if (arquivo.size > 15 * 1024 * 1024) throw new Error("Essa imagem é muito grande. Use uma de até 15 MB.");
  const img = await carregar(arquivo);
  const menor = Math.min(img.width, img.height);
  const canvas = document.createElement("canvas");
  canvas.width = lado; canvas.height = lado;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, lado, lado);
  ctx.drawImage(img, (img.width - menor) / 2, (img.height - menor) / 2, menor, menor, 0, 0, lado, lado);
  let q = 0.85, url = canvas.toDataURL("image/jpeg", q);
  while (url.length > 190000 && q > 0.4) { q -= 0.15; url = canvas.toDataURL("image/jpeg", q); }
  return url;
}

function carregar(arquivo) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Não foi possível abrir essa imagem.")); };
    img.src = url;
  });
}
