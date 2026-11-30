/*
 * Editor leve dos mockups (substitui o ui-canvas, cujo CLI não está instalado):
 *  - "Editar textos": liga/desliga edição direta de qualquer texto marcado [data-editavel] (ou da página toda);
 *  - "Celular" / "Desktop": troca a largura de visualização;
 *  - "Baixar HTML": salva a versão editada para virar componente.
 */
(function () {
  const barra = document.createElement("div");
  barra.className = "proto"; barra.setAttribute("role", "toolbar"); barra.setAttribute("aria-label", "Ferramentas do protótipo");
  barra.innerHTML = '<b>Protótipo Polar OS — ' + document.title + '</b>' +
    '<button type="button" data-acao="editar" aria-pressed="false">Editar textos</button>' +
    '<button type="button" data-acao="celular" aria-pressed="false">Celular (390)</button>' +
    '<button type="button" data-acao="desktop" aria-pressed="true">Desktop</button>' +
    '<button type="button" data-acao="baixar">Baixar HTML</button>';
  document.body.prepend(barra);
  const raiz = document.querySelector("[data-raiz]") || document.body;
  barra.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const a = b.dataset.acao;
    if (a === "editar") {
      const on = b.getAttribute("aria-pressed") !== "true";
      b.setAttribute("aria-pressed", String(on)); document.body.classList.toggle("editando", on);
      raiz.querySelectorAll("[data-editavel]").forEach((el) => (el.contentEditable = on ? "true" : "false"));
      if (!raiz.querySelector("[data-editavel]")) raiz.contentEditable = on ? "true" : "false";
    }
    if (a === "celular" || a === "desktop") {
      barra.querySelectorAll('[data-acao="celular"],[data-acao="desktop"]').forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      raiz.style.maxWidth = a === "celular" ? "390px" : ""; raiz.style.margin = a === "celular" ? "0 auto" : "";
    }
    if (a === "baixar") {
      const html = "<!doctype html>\n" + document.documentElement.outerHTML.replace(/<div class="proto"[\s\S]*?<\/div>/, "");
      const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([html], { type: "text/html" })), download: location.pathname.split("/").pop() || "mockup.html" });
      link.click();
    }
  });
})();
