(() => {
  const language = document.querySelector(".lang-switch");
  const backToTop = document.createElement("button");
  backToTop.type = "button";
  backToTop.className = "profile-back-top";
  backToTop.hidden = true;
  backToTop.setAttribute("aria-label", "回到顶部");
  backToTop.title = "回到顶部";
  backToTop.textContent = "↑";
  document.body.append(backToTop);

  function updateVisibility() {
    backToTop.hidden = window.scrollY <= 64;
  }

  backToTop.addEventListener("click", () => {
    language?.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "instant" : "smooth" });
  });

  window.addEventListener("scroll", updateVisibility, { passive: true });
  window.addEventListener("pageshow", updateVisibility);
  updateVisibility();
})();
