// Mischpult: Wetter, Uhrzeit und Runde ergeben eine Platte von Bettys Liste.
import { nameOf } from "/js/widgets/crate.js";
import { whatsapp } from "/js/widgets/message.js";

const SWEEP = 270; // Drehwinkel des Reglers von links nach rechts
const GROUPS = ["", "allein", "zu zweit", "zu dritt", "zu viert", "zu fünft", "zu sechst", "zu siebt", "zu acht"];

export const describeMix = ({ wind, stunde, runde }) =>
  `${wind === 0 ? "Windstille" : `Windstärke ${wind}`}, ${stunde === 24 ? "Mitternacht" : `${stunde} Uhr`}, ${GROUPS[runde]}.`;

export function pickRecord(records, mix) {
  const distance = (record) =>
    Math.abs(record.mix.wind - mix.wind) / 12 * 1.3 +
    Math.abs(record.mix.stunde - mix.stunde) / 16 +
    Math.abs(record.mix.runde - mix.runde) / 7 * 0.9;
  return records.filter((record) => record.mix).reduce((best, record) => (distance(record) < distance(best) ? record : best));
}

export function pickDrink({ wind, stunde, runde }, winter = false) {
  if (stunde < 11) {
    return "Dazu ein Cappuccino. Kuchen gilt um die Zeit als Frühstück.";
  }
  if (stunde < 18) {
    if (wind >= 7) {
      return "Bei dem Wetter Ostfriesentee. Drei Tassen sind Ostfriesenrecht.";
    }
    if (winter && stunde >= 14 && runde <= 3) {
      return "Dazu Oma Lottes Käsekuchen mit Eierlikör. Ist ja Winter.";
    }
    return runde > 3 ? "Dazu Kaffee für alle und Oma Lottes Käsekuchen." : "Dazu ein Cappuccino und ein Stück Käsekuchen.";
  }
  if (runde === 1) {
    return "Dazu ein Glas Wein und eine Platte in voller Länge.";
  }
  return wind >= 9 ? "Dazu Rotwein. Rausgehen könnt ihr später noch." : "Dazu Wein und kleine Teller.";
}

// Wind, Uhrzeit und Runde verändern auch die Hausmusik
export function mixToSound({ wind, stunde, runde }) {
  const evening = Math.min(1, Math.max(0, (stunde - 16) / 6));
  const energy = Math.min(1, wind / 12 * 0.6 + (runde - 1) / 7 * 0.6);
  return {
    wind: wind / 12,
    tone: 9000 - evening * 5600 + energy * 2500,
    room: 0.1 + evening * 0.3,
    mix: {
      tasten: 1,
      bass: 0.7 + energy * 0.5,
      schlagzeug: energy > 0.25 ? energy * 1.2 : 0,
      besen: energy > 0.25 ? 0 : 0.9,
      vibraphon: 1 - energy * 0.7
    }
  };
}

export function setupMixer(records, onChange, winter = false) {
  const root = document.querySelector("[data-mixer]");
  const find = (name) => root.querySelector(`[data-mixer-${name}]`);
  const mix = {};

  const show = () => {
    const record = pickRecord(records, mix);
    const line = describeMix(mix);
    const drink = pickDrink(mix, winter);
    find("line").textContent = line;
    find("title").textContent = nameOf(record);
    find("text").textContent = record.text;
    find("drink").textContent = drink;
    find("ask").href = whatsapp(`Moin Betty, ${line} Legst du ${mix.runde === 1 ? "mir" : "uns"} ${nameOf(record)} auf?`);
    onChange(mixToSound(mix));
  };

  for (const knob of root.querySelectorAll("[data-knob]")) {
    const key = knob.dataset.knob;
    const dial = knob.querySelector(".knob-dial");
    const label = knob.querySelector("[data-knob-value]");
    const min = Number(dial.getAttribute("aria-valuemin"));
    const max = Number(dial.getAttribute("aria-valuemax"));
    let exact = Number(dial.getAttribute("aria-valuenow"));

    const texts = {
      wind: (value) => String(value),
      stunde: (value) => (value === 24 ? "Mitternacht" : `${value} Uhr`),
      runde: (value) => GROUPS[value]
    };
    const set = (value, silent = false) => {
      exact = Math.min(max, Math.max(min, value));
      const rounded = Math.round(exact);
      dial.style.setProperty("--turn", String(((exact - min) / (max - min) - 0.5) * SWEEP));
      if (mix[key] === rounded) {
        return;
      }
      mix[key] = rounded;
      dial.setAttribute("aria-valuenow", String(rounded));
      dial.setAttribute("aria-valuetext", texts[key](rounded));
      label.textContent = texts[key](rounded);
      if (!silent) {
        show();
      }
    };
    set(exact, true);

    // Drehen wie am echten Knopf: dem Finger im Kreis folgen
    let last = null;
    const angleOf = (event) => {
      const rect = dial.getBoundingClientRect();
      return Math.atan2(event.clientY - rect.top - rect.height / 2, event.clientX - rect.left - rect.width / 2) * 180 / Math.PI;
    };
    dial.addEventListener("pointerdown", (event) => {
      dial.setPointerCapture(event.pointerId);
      last = { angle: angleOf(event), y: event.clientY, x: event.clientX };
    });
    dial.addEventListener("pointermove", (event) => {
      if (!last) {
        return;
      }
      const angle = angleOf(event);
      const turn = ((angle - last.angle + 540) % 360) - 180;
      set(exact + (turn / SWEEP) * (max - min));
      last = { angle, y: event.clientY, x: event.clientX };
    });
    const release = () => {
      last = null;
      set(Math.round(exact));
    };
    dial.addEventListener("pointerup", release);
    dial.addEventListener("pointercancel", release);
    dial.addEventListener("keydown", (event) => {
      const steps = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 3, PageDown: -3 };
      let next = null;
      if (event.key in steps) {
        next = Math.round(exact) + steps[event.key];
      } else if (event.key === "Home") {
        next = min;
      } else if (event.key === "End") {
        next = max;
      }
      if (next !== null) {
        event.preventDefault();
        set(next);
      }
    });
  }
  show();
}

export function setupMeter(readLevel) {
  const meter = document.querySelector("[data-meter]");
  const count = 24;
  const lights = Array.from({ length: count }, (_, index) => {
    const light = document.createElement("i");
    if (index >= count - 5) {
      light.className = "hot";
    }
    return light;
  });
  meter.append(...lights);
  let visible = false;
  let smooth = 0;
  const step = () => {
    if (!visible) {
      return;
    }
    const level = readLevel();
    smooth = Math.max(level * 1.7, smooth * 0.9);
    lights.forEach((light, index) => light.classList.toggle("on", smooth > (index + 0.5) / count));
    requestAnimationFrame(step);
  };
  new IntersectionObserver(([entry]) => {
    const was = visible;
    visible = entry.isIntersecting;
    if (visible && !was) {
      step();
    }
  }).observe(meter);
}
