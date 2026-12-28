// „Press deine eigene Plaat": eine persönliche Schallplatte als Bild.
// Alles entsteht im Browser, nichts wird hochgeladen.
import { drawLabel, drawWordmark, fitText, loadWordmark, makeCanvas } from "/js/art.js";

const SIZE = 1080;
const COLORS = {
  rot: { base: "#c81f27", dark: "#8f1119", shine: "255,226,222" },
  schwarz: { base: "#1d1a1b", dark: "#0c0a0b", shine: "235,235,240" },
  nebel: { base: "#d6d2d3", dark: "#aaa5a7", shine: "255,255,255" },
  nordsee: { base: "#2f6f86", dark: "#1b4555", shine: "222,240,246" }
};

function drawVinyl(color) {
  const canvas = makeCanvas(SIZE);
  const context = canvas.getContext("2d");
  const c = SIZE / 2;
  const radius = 452;
  context.fillStyle = color.base;
  context.beginPath();
  context.arc(c, c, radius, 0, Math.PI * 2);
  context.fill();
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 160; r < radius - 10; r += 1.7) {
    context.strokeStyle = random() > 0.5 ? `rgba(0,0,0,${0.03 + random() * 0.13})` : `rgba(255,255,255,${random() * 0.07})`;
    context.lineWidth = 1;
    context.beginPath();
    context.arc(c, c, r, 0, Math.PI * 2);
    context.stroke();
  }
  context.strokeStyle = color.dark;
  for (const r of [236, 312, 382, radius - 7]) {
    context.lineWidth = 3;
    context.beginPath();
    context.arc(c, c, r, 0, Math.PI * 2);
    context.stroke();
  }
  return canvas;
}

function drawShine(color) {
  const canvas = makeCanvas(SIZE);
  const context = canvas.getContext("2d");
  const c = SIZE / 2;
  const gradient = context.createConicGradient(-0.5, c, c);
  const stops = [[0, 0], [0.06, 0.05], [0.1, 0.5], [0.14, 0.05], [0.2, 0], [0.36, 0], [0.41, 0.16], [0.46, 0], [0.56, 0.05], [0.6, 0.42], [0.64, 0.05], [0.7, 0], [0.86, 0], [0.91, 0.14], [0.96, 0], [1, 0]];
  for (const [at, alpha] of stops) {
    gradient.addColorStop(at, `rgba(${color.shine},${alpha})`);
  }
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(c, c, 446, 0, Math.PI * 2);
  context.arc(c, c, 152, 0, Math.PI * 2, true);
  context.fill();
  return canvas;
}

export async function setupPressing(reducedMotion, onVoucher) {
  const root = document.querySelector("[data-pressing]");
  const canvas = root.querySelector("[data-pressing-canvas]");
  const form = root.querySelector("[data-pressing-form]");
  const status = root.querySelector("[data-pressing-status]");
  const share = root.querySelector("[data-pressing-share]");
  const context = canvas.getContext("2d");
  const wordmark = await loadWordmark();
  const label = makeCanvas(640);
  let vinyl;
  let shine;
  let colorName = "";
  let angle = 0;
  let speed = 0.55;
  let reading = 0;
  let visible = false;

  const values = () => {
    const data = new FormData(form);
    return { name: String(data.get("name") || "").trim(), titel: String(data.get("titel") || "").trim(), farbe: data.get("farbe") || "rot" };
  };

  const press = () => {
    const { name, titel, farbe } = values();
    if (farbe !== colorName) {
      colorName = farbe;
      vinyl = drawVinyl(COLORS[farbe]);
      shine = drawShine(COLORS[farbe]);
    }
    const paint = label.getContext("2d");
    paint.clearRect(0, 0, 640, 640);
    drawLabel(paint, 640, {
      wordmark,
      accent: farbe === "schwarz" || farbe === "rot" ? "#d5232a" : COLORS[farbe].dark,
      title: titel || "Musik an. Welt aus.",
      lines: [name ? `für ${name}` : "für dich"],
      rim: "De Plaat, Marktstraße 8, Esens"
    });
  };

  const render = (rotation) => {
    const c = SIZE / 2;
    context.fillStyle = "#64626a";
    context.fillRect(0, 0, SIZE, SIZE);
    const shadow = context.createRadialGradient(c + 10, c + 26, 380, c + 10, c + 26, 520);
    shadow.addColorStop(0, "rgba(20,14,16,0.6)");
    shadow.addColorStop(1, "rgba(20,14,16,0)");
    context.fillStyle = shadow;
    context.fillRect(0, 0, SIZE, SIZE);
    context.drawImage(vinyl, 0, 0);
    context.drawImage(shine, 0, 0);
    context.save();
    context.translate(c, c);
    context.rotate(rotation);
    context.drawImage(label, -158, -158, 316, 316);
    context.restore();
    context.fillStyle = "#64626a";
    context.beginPath();
    context.arc(c, c, 10, 0, Math.PI * 2);
    context.fill();
  };

  // Das Bild zum Mitnehmen: Etikett gerade und groß genug zum Lesen
  const makePicture = () => {
    const { name, titel, farbe } = values();
    const picture = makeCanvas(SIZE);
    const paint = picture.getContext("2d");
    const color = COLORS[farbe];
    paint.fillStyle = "#e4e2df";
    paint.fillRect(0, 0, SIZE, SIZE);
    const size = 1360;
    const x = SIZE - 760;
    const y = -390;
    paint.drawImage(vinyl, x, y, size, size);
    paint.drawImage(shine, x, y, size, size);
    paint.drawImage(label, x + size / 2 - 199, y + size / 2 - 199, 398, 398);
    paint.fillStyle = "#e4e2df";
    paint.beginPath();
    paint.arc(x + size / 2, y + size / 2, 12, 0, Math.PI * 2);
    paint.fill();
    paint.fillStyle = "#e4e2df";
    paint.fillRect(0, 760, SIZE, SIZE - 760);
    paint.fillStyle = color.base === "#d6d2d3" ? "#64626a" : color.base;
    paint.fillRect(0, 760, SIZE, 10);
    paint.fillStyle = "#1e1a1b";
    paint.textAlign = "left";
    fitText(paint, titel || "Musik an. Welt aus.", 940, 92);
    paint.fillText(titel || "Musik an. Welt aus.", 70, 884);
    fitText(paint, name ? `Für ${name}` : "Für dich", 640, 52, "italic 400");
    paint.fillText(name ? `Für ${name}` : "Für dich", 70, 970);
    drawWordmark(paint, wordmark, 890, 950, 230, "#1e1a1b");
    return new Promise((resolve) => picture.toBlob(resolve, "image/png"));
  };

  press();
  render(0);
  form.addEventListener("input", () => {
    press();
    // Beim Schreiben dreht sich das Etikett gerade, damit man mitlesen kann
    reading = performance.now() + 3200;
    if (!visible) {
      angle = 0;
    }
    render(angle);
    status.textContent = "";
  });
  form.addEventListener("submit", (event) => event.preventDefault());

  // Drehen, solange die Platte zu sehen ist
  let grab = null;
  let last = 0;
  const frame = (now) => {
    if (!visible) {
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!grab && now < reading) {
      speed = 0;
      angle = Math.atan2(Math.sin(angle), Math.cos(angle));
      angle -= angle * Math.min(1, dt * 7);
      render(angle);
    } else if (!grab) {
      speed += (0.55 - speed) * Math.min(1, dt * 1.4);
      angle += speed * dt;
      render(angle);
    }
    requestAnimationFrame(frame);
  };
  const pointerAngle = (event) => {
    const rect = canvas.getBoundingClientRect();
    return Math.atan2(event.clientY - rect.top - rect.height / 2, event.clientX - rect.left - rect.width / 2);
  };
  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    grab = { angle: pointerAngle(event), time: event.timeStamp };
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!grab) {
      return;
    }
    const next = pointerAngle(event);
    const delta = Math.atan2(Math.sin(next - grab.angle), Math.cos(next - grab.angle));
    angle += delta;
    speed = Math.max(-14, Math.min(14, delta / Math.max(0.004, (event.timeStamp - grab.time) / 1000)));
    grab = { angle: next, time: event.timeStamp };
    render(angle);
  });
  const release = () => { grab = null; };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  if (!reducedMotion) {
    new IntersectionObserver(([entry]) => {
      const was = visible;
      visible = entry.isIntersecting;
      if (visible && !was) {
        last = performance.now();
        requestAnimationFrame(frame);
      }
    }).observe(canvas);
  }

  root.querySelector("[data-pressing-save]").addEventListener("click", async () => {
    const blob = await makePicture();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "meine-plaat.png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    status.textContent = "Gepresst. Das Bild liegt in deinen Downloads.";
  });

  const probe = new File([new Blob(["x"], { type: "image/png" })], "meine-plaat.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [probe] })) {
    share.hidden = false;
    share.addEventListener("click", async () => {
      const file = new File([await makePicture()], "meine-plaat.png", { type: "image/png" });
      try {
        await navigator.share({ files: [file], text: "Extra für dich gepresst. Bei De Plaat in Esens." });
      } catch (error) {
        if (error.name !== "AbortError") {
          status.textContent = "Das hat nicht geklappt. Sichere das Bild und verschick es von Hand.";
        }
      }
    });
  }

  root.querySelector("[data-pressing-voucher]").addEventListener("click", () => {
    const { name, titel } = values();
    onVoucher({ name, titel });
  });
}
