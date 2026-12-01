/*
 * Protótipo clicável Polar OS (v3). Substitui o ui-canvas (CLI não instalado).
 * Barra no topo: navegação entre telas, estados (normal / carregando / vazio / erro / sem internet),
 * editar textos, largura celular/desktop.
 * Elementos com data-so="vazio erro" só aparecem nesses estados; data-so="normal" some fora do normal.
 */
(function () {
  const ICONES = {
    agendada: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
    "a-caminho": '<path d="M5 12h14M13 6l6 6-6 6"/>',
    execucao: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
    concluida: '<path d="m5 12 5 5 9-10"/>',
    atrasada: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4M12 16h.01M9 2h6"/>',
    atencao: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    offline: '<path d="M1 1l22 22M16.7 11.1A10.9 10.9 0 0 1 19 12.6M5 12.6a10.9 10.9 0 0 1 5.2-2.5M10.7 5.1A16 16 0 0 1 22.6 9M1.4 9a16 16 0 0 1 4.7-2.9M8.5 16.1a5 5 0 0 1 7 0M12 20h.01"/>',
  };
  const svg = (nome) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[nome] || ""}</svg>`;
  // selos de status: <span class="st" data-st="atrasada">Atrasada</span> ganha ícone
  document.querySelectorAll("[data-st]").forEach((el) => { el.classList.add("st", el.dataset.st); el.insertAdjacentHTML("afterbegin", svg(el.dataset.st)); });
  document.querySelectorAll("[data-icone]").forEach((el) => el.insertAdjacentHTML("afterbegin", svg(el.dataset.icone)));
  window.protoIcone = svg;

  const telas = [["index.html", "Início"], ["nova-os.html", "Nova OS"], ["painel-do-dia.html", "Painel do dia"], ["tecnico.html", "Técnico"], ["desempenho.html", "Desempenho"], ["cliente.html", "Cliente"]];
  const atual = location.pathname.split("/").pop() || "index.html";
  const barra = document.createElement("div");
  barra.className = "proto"; barra.setAttribute("role", "toolbar"); barra.setAttribute("aria-label", "Ferramentas do protótipo");
  barra.innerHTML = '<b>Protótipo</b><nav aria-label="Telas do protótipo">' + telas.map(([h, t]) => `<a href="${h}"${h === atual ? ' aria-current="page"' : ""}>${t}</a>`).join("") + "</nav>" +
    '<span class="sep" aria-hidden="true"></span>' +
    ["normal", "carregando", "vazio", "erro", "sem internet"].map((e) => `<button type="button" data-estado-bt="${e}" aria-pressed="${e === "normal"}">${e[0].toUpperCase() + e.slice(1)}</button>`).join("") +
    '<span class="sep" aria-hidden="true"></span><button type="button" data-acao="editar" aria-pressed="false">Editar textos</button><button type="button" data-acao="celular" aria-pressed="false">Celular 390</button>';
  document.body.prepend(barra);
  const aplicar = (estado) => {
    document.body.dataset.estado = estado;
    document.querySelectorAll("[data-so]").forEach((el) => { el.hidden = !el.dataset.so.split(" ").includes(estado.replace(" ", "-")); });
    barra.querySelectorAll("[data-estado-bt]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.estadoBt === estado)));
    const live = document.getElementById("estado-anuncio"); if (live) live.textContent = estado === "normal" ? "" : `Estado: ${estado}`;
  };
  barra.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.estadoBt) aplicar(b.dataset.estadoBt);
    if (b.dataset.acao === "editar") { const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(on)); document.querySelectorAll("h1,h2,h3,p,li,label,dt,dd,b,span").forEach((el) => { if (!el.closest(".proto")) el.contentEditable = on ? "true" : "false"; }); }
    if (b.dataset.acao === "celular") { const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(on)); const r = document.querySelector("[data-raiz]"); r.style.maxWidth = on ? "390px" : ""; r.style.margin = on ? "0 auto" : ""; }
  });
  const anuncio = document.createElement("p"); anuncio.id = "estado-anuncio"; anuncio.className = "sr"; anuncio.setAttribute("role", "status"); document.body.append(anuncio);
  aplicar("normal");

  // aviso: região viva criada vazia na carga (leitores de tela anunciam a troca de texto); fica 8 s
  const toast = document.createElement("div"); toast.id = "toast"; toast.className = "toast"; toast.setAttribute("role", "status"); toast.setAttribute("aria-live", "polite"); toast.hidden = true; document.body.append(toast);
  window.protoToast = (msg) => { toast.hidden = false; toast.textContent = ""; requestAnimationFrame(() => (toast.textContent = msg)); clearTimeout(toast._h); toast._h = setTimeout(() => (toast.hidden = true), 8000); };
})();
