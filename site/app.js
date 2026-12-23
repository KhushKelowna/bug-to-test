// Shows one bug at a time and opens a new report as a GitHub issue. Without JavaScript, every bug is on the page.
const cases = [...document.querySelectorAll("#cases > article")];
const links = [...document.querySelectorAll(".lists a")];

function show(id, focus) {
  const chosen = cases.find((c) => c.id === id);
  if (!chosen) return;
  for (const c of cases) c.hidden = c !== chosen;
  for (const link of links) {
    if (link.hash === `#${id}`) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }
  if (focus) {
    chosen.scrollIntoView();
    chosen.querySelector("h2").focus({ preventScroll: true });
  }
}

const fromAddress = () => decodeURIComponent(location.hash.slice(1));
if (cases[0]) show(cases[0].id, false);
show(fromAddress(), true);
addEventListener("hashchange", () => show(fromAddress(), true));

const form = document.querySelector("#new-report");
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const value = (id) => document.getElementById(id).value.trim();
  const query = new URLSearchParams({ template: "bug.yml", title: value("title"), project: value("project"), what: value("what") });
  const status = document.getElementById("report-status");
  // GitHub refuses very long addresses.
  if (query.toString().length > 7000) {
    status.textContent = "This report is too long to pass on. Please shorten it.";
    return;
  }
  status.textContent = "Your report is open on GitHub in a new tab. It is not sent until you submit it there.";
  open(`https://github.com/KhushKelowna/bug-to-test/issues/new?${query}`, "_blank", "noopener");
});
