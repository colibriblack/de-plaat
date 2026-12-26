// Im Winter kommt Oma Lottes Käsekuchen auf Wunsch mit Eierlikör. Winter heißt hier: Dezember bis Februar.
const MONTHS = [12, 1, 2];

export function isWinter(date = new Date()) {
  const month = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", month: "numeric" }).format(date));
  return MONTHS.includes(month);
}

const LINES = {
  poured: "So gehört das. Löffel liegt schon da.",
  drunk: "Prost. Dem Kuchen fehlt trotzdem nichts.",
  full: "Bitte sehr. Frisch eingeschenkt."
};

// Knöpfe unter dem Text. Der Becher selbst steht auf der 3D-Bühne, act() gibt den Wunsch dorthin weiter.
export function setupEggcup(winter, act) {
  const text = document.querySelector("[data-winter]");
  text.hidden = !winter;
  text.closest("section").classList.toggle("is-winter", winter);
  if (!winter) {
    return () => {};
  }
  const actions = document.querySelector("[data-eggcup-actions]");
  const line = document.querySelector("[data-stir-hint]");
  const buttons = [...actions.querySelectorAll("[data-eggcup]")];
  const find = (name) => buttons.find((button) => button.dataset.eggcup === name);
  let full = true;

  for (const button of buttons) {
    button.addEventListener("click", () => act(button.dataset.eggcup));
  }

  return (news) => {
    if (news === "ready") {
      actions.hidden = false;
      return;
    }
    if (news === "tap") {
      act(full ? "pour" : "fill");
      return;
    }
    const busy = !(news in LINES);
    // aria-disabled statt disabled, damit der Tastaturfokus nicht verloren geht
    buttons.forEach((button) => button.setAttribute("aria-disabled", String(busy)));
    if (busy) {
      return;
    }
    const hadFocus = actions.contains(document.activeElement);
    full = news === "full";
    find("pour").hidden = !full;
    find("drink").hidden = !full;
    find("fill").hidden = full;
    if (hadFocus) {
      find(full ? "pour" : "fill").focus({ preventScroll: true });
    }
    line.textContent = LINES[news];
  };
}
