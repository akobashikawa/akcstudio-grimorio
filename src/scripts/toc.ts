// Highlights the outline link that matches the section currently in view.
export function initTocTracking(): void {
  const links = [
    ...document.querySelectorAll<HTMLAnchorElement>("[data-heading]"),
  ];
  if (links.length === 0) return;

  const update = () => {
    let current = "";
    for (const link of links) {
      const heading = document.getElementById(link.dataset.heading || "");
      if (heading && heading.getBoundingClientRect().top <= 150) {
        current = link.dataset.heading || "";
      }
    }
    links.forEach((link) => {
      const selected = link.dataset.heading === current;
      link.classList.toggle("active", selected);
      if (selected) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  };

  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  update();
}
