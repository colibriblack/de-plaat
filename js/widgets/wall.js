// „An die Wand damit": Bettys Motive an der eigenen Wand ansehen.
import { whatsapp } from "/js/widgets/message.js";

export async function setupWall() {
  const root = document.querySelector("[data-wall]");
  const load = (file) => fetch(`/data/${file}.json`, { cache: "no-store" })
    .then((response) => response.json())
    .then((data) => (Array.isArray(data.items) ? data.items : []))
    .catch(() => []);
  const items = (await Promise.all([load("artworks"), load("photographs")])).flat();
  if (!items.length) {
    return;
  }

  const room = root.querySelector("[data-wall-room]");
  const image = root.querySelector("[data-wall-image]");
  const form = root.querySelector("[data-wall-form]");
  const ask = root.querySelector("[data-wall-ask]");
  const names = { weiss: "weiße", hellgrau: "hellgraue", schild: "dunkelgraue", rot: "mutige" };
  const frames = { schwarz: "schwarzer Rahmen", holz: "Holzrahmen", ohne: "ohne Rahmen" };

  const thumbs = items.map((item, index) => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "motiv";
    input.value = String(index);
    input.checked = index === 0;
    input.setAttribute("aria-label", item.title);
    const thumb = document.createElement("img");
    thumb.src = item.image;
    thumb.alt = "";
    thumb.loading = "lazy";
    thumb.decoding = "async";
    thumb.draggable = false;
    label.append(input, thumb);
    return label;
  });
  root.querySelector("[data-wall-motifs]").replaceChildren(...thumbs);

  let shown = -1;
  const update = async () => {
    const data = new FormData(form);
    const index = Number(data.get("motiv") || 0);
    const item = items[index];
    room.dataset.wand = data.get("wand");
    room.dataset.rahmen = data.get("rahmen");
    ask.href = whatsapp(`Moin De Plaat, ich interessiere mich für „${item.title}“ (${item.label || "Bild"}). Bei mir: ${names[data.get("wand")]} Wand, ${frames[data.get("rahmen")]}. Welche Größen gibt es?`);
    if (index === shown) {
      return;
    }
    const first = shown < 0;
    shown = index;
    root.querySelector("[data-wall-title]").textContent = item.title;
    root.querySelector("[data-wall-text]").textContent = item.text || "";
    root.querySelector("[data-wall-status]").textContent = item.status || "auf Anfrage";
    if (first) {
      return;
    }
    image.classList.add("is-changing");
    const next = new Image();
    next.src = item.image;
    await Promise.all([next.decode().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 230))]);
    if (shown === index) {
      image.width = next.naturalWidth;
      image.height = next.naturalHeight;
      image.src = item.image;
      image.alt = item.alt || item.title;
      image.classList.remove("is-changing");
    }
  };
  form.addEventListener("change", update);
  form.addEventListener("submit", (event) => event.preventDefault());
  update();
}
