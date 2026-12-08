(() => {
  const links = [
    ["Home","index.html"],
    ["About URWA","about.html"],
    ["Programmes","programmes.html"],
    ["Classes","classes.html"],
    ["Our Teachers","teachers.html"],
    ["Events","events.html"],
    ["Community","community.html"],
    ["Departments","departments.html"],
    ["Become a Teacher","become-teacher.html"],
    ["Enroll","enroll.html"],
    ["Contact","contact.html"],
    ["Mission & Values","mission.html"]
  ];
  const path = location.pathname.split("/").pop() || "index.html";
  const nav = document.querySelector("header nav, .navbar nav, #nav");
  if (!nav) return;
  const header = nav.closest("header") || nav.closest(".navbar");
  if (header) header.classList.add("site-header");
  const groups = [
    ["Learning", [["Programmes","programmes.html"],["Classes","classes.html"],["Our Teachers","teachers.html"]]],
    ["Community", [["Community","community.html"],["Departments","departments.html"],["Events","events.html"],["Become a Teacher","become-teacher.html"]]],
    ["About", [["Our Story","about.html"],["Mission & Values","mission.html"]]]
  ];
  const item = (label, href) => '<a href="/' + href + '"' + (path === href ? ' aria-current="page"' : "") + '>' + label + '</a>';
  nav.innerHTML = item("Home","index.html") + groups.map(([label, children]) =>
    '<details><summary>' + label + '</summary><div class="dd">' +
    children.map(([name, href]) => item(name,href)).join("") +
    '</div></details>'
  ).join("") + item("Contact","contact.html");
  nav.setAttribute("aria-label","Main navigation");
  nav.id = "nav";
  let acts = header && header.querySelector(".acts");
  if (!acts && header) {
    acts = document.createElement("div");
    acts.className = "acts";
    header.querySelector(".bar,.nav-inner")?.appendChild(acts);
  }
  if (acts && !acts.querySelector("#burger")) {
    const button = document.createElement("button");
    button.id = "burger"; button.type = "button"; button.textContent = "☰";
    button.setAttribute("aria-label","Open navigation");
    button.setAttribute("aria-controls","nav");
    button.setAttribute("aria-expanded","false");
    acts.appendChild(button);
  }
  const burger = document.querySelector("#burger");
  if (!burger) return;
  burger.setAttribute("aria-controls","nav");
  const close = () => {
    nav.classList.remove("open");
    burger.setAttribute("aria-expanded","false");
    burger.setAttribute("aria-label","Open navigation");
    burger.textContent = "☰";
    nav.querySelectorAll("details[open]").forEach(d => d.removeAttribute("open"));
  };
  burger.addEventListener("click", () => {
    const open = !nav.classList.contains("open");
    nav.classList.toggle("open",open);
    burger.setAttribute("aria-expanded",String(open));
    burger.setAttribute("aria-label",open ? "Close navigation" : "Open navigation");
    burger.textContent = open ? "×" : "☰";
  });
  nav.addEventListener("click", e => {
    const a = e.target.closest("a");
    if (a) close();
  });
  document.addEventListener("click", e => {
    if (nav.classList.contains("open") && !header.contains(e.target)) close();
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
})();