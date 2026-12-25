// Plattenkiste: Bettys Empfehlungen durchblättern.
import { whatsapp } from "/js/widgets/message.js";

const nameOf = (record) => (record.title && !record.wish ? `${record.artist}, ${record.title}` : record.artist);

export function setupCrate(records, onChange) {
  const root = document.querySelector("[data-crate]");
  const card = root.querySelector("[data-crate-card]");
  const count = root.querySelector("[data-crate-count]");
  const ask = root.querySelector("[data-crate-ask]");
  let current = 0;

  const show = (index) => {
    current = (index + records.length) % records.length;
    const record = records[current];
    const title = document.createElement("h3");
    title.textContent = record.wish ? "Und deine Platte?" : nameOf(record);
    const text = document.createElement("p");
    text.textContent = record.text;
    card.replaceChildren(title, text);
    count.textContent = `${current + 1} von ${records.length}`;
    ask.textContent = record.wish ? "Platte suchen lassen" : "Nach dieser Platte fragen";
    ask.href = whatsapp(record.wish
      ? "Moin De Plaat, ich suche eine Platte: "
      : `Moin De Plaat, habt ihr ${nameOf(record)} da?`);
    onChange(current);
  };

  root.querySelector("[data-crate-prev]").addEventListener("click", () => show(current - 1));
  root.querySelector("[data-crate-next]").addEventListener("click", () => show(current + 1));
  root.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      show(current + (event.key === "ArrowRight" ? 1 : -1));
    }
  });

  // Auf dem Handy: über die Karte wischen
  let startX = null;
  card.addEventListener("pointerdown", (event) => { startX = event.clientX; });
  card.addEventListener("pointerup", (event) => {
    if (startX !== null && Math.abs(event.clientX - startX) > 44) {
      show(current + (event.clientX < startX ? 1 : -1));
    }
    startX = null;
  });
  show(0);
  return { show, nameOf };
}

export { nameOf };
