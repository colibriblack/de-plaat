// Kleinigkeiten rund um die Seite: Kopfzeile, Einblendungen, Sonnenstand, Verweildauer.
import { describeSun } from "/js/sun.js";

export function setupHead() {
  const head = document.querySelector("[data-head]");
  const zones = [...document.querySelectorAll(".scene, .shop [data-tone], .runout")];
  const links = [...head.querySelectorAll('.head-nav a[href^="#"]')];
  const targets = links.map((link) => document.querySelector(link.getAttribute("href")));
  let ticking = false;
  let stageTone = "";

  const update = () => {
    ticking = false;
    const line = head.offsetHeight / 2;
    let zone = zones[0];
    for (const candidate of zones) {
      if (candidate.getBoundingClientRect().top <= line) {
        zone = candidate;
      }
    }
    const onStage = zone.classList.contains("scene");
    head.dataset.tone = (onStage && stageTone) || zone.dataset.tone || "light";
    head.toggleAttribute("data-solid", !onStage);

    const middle = window.innerHeight * 0.45;
    let current = -1;
    targets.forEach((target, index) => {
      const rect = target?.getBoundingClientRect();
      if (rect && rect.top <= middle && rect.bottom > middle) {
        current = index;
      }
    });
    links.forEach((link, index) => {
      if (index === current) {
        link.setAttribute("aria-current", "true");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  };
  const request = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  };
  window.addEventListener("scroll", request, { passive: true });
  window.addEventListener("resize", request);
  update();
  return {
    update,
    // Auf der 3D-Bühne richtet sich die Schriftfarbe nach dem echten Hintergrund
    setTone(tone) {
      stageTone = tone;
      update();
    }
  };
}

// Texte gehen, bevor sie die Kopfzeile erreichen, und kommen, wenn die Szene steht
export function setupSceneFade(active) {
  if (!active) {
    return;
  }
  const items = [...document.querySelectorAll(".scene-pin")].flatMap((pin) =>
    [...pin.querySelectorAll(".scene-copy, .sticker")].map((element) => ({ pin, element, last: -1 })));
  let ticking = false;
  const update = () => {
    ticking = false;
    const height = window.innerHeight;
    for (const item of items) {
      const top = item.pin.getBoundingClientRect().top / height;
      const value = Math.min(1, Math.max(0, top > 0 ? (0.58 - top) / 0.38 : 1 + (top + 0.02) / 0.17));
      if (value !== item.last) {
        item.last = value;
        item.element.style.opacity = value === 1 ? "" : value.toFixed(3);
        item.element.style.pointerEvents = value < 0.4 ? "none" : "";
      }
    }
  };
  window.addEventListener("scroll", () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }, { passive: true });
  window.addEventListener("resize", update);
  // Mit der Tastatur angesprungene Knöpfe sind immer sichtbar
  document.querySelector(".journey").addEventListener("focusin", (event) => {
    const copy = event.target.closest(".scene-copy, .sticker");
    if (copy) {
      copy.style.opacity = "";
    }
  });
  update();
}

// Meldet, in welchem Teil der Seite man gerade ist. Die Musik klingt überall etwas anders.
export function setupWorlds(onWorld) {
  const places = [
    ...[...document.querySelectorAll("[data-scene]")].map((element) => [element, element.dataset.scene]),
    [document.querySelector(".shop"), "laden"],
    [document.querySelector(".mixer-band"), "mischpult"],
    [document.querySelector(".mixer-band").nextElementSibling, "laden"]
  ];
  let ticking = false;
  const update = () => {
    ticking = false;
    let world = "hero";
    for (const [element, name] of places) {
      if (element.getBoundingClientRect().top <= window.innerHeight * 0.5) {
        world = name;
      }
    }
    onWorld(world);
  };
  window.addEventListener("scroll", () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }, { passive: true });
  update();
}

export function setupReveal(reducedMotion) {
  const elements = document.querySelectorAll(".shop .band-head, .wall-room, .betty-portrait, .betty-quote, .mixer, .pressing-view, .guestbook-list article, .press-list, .post, .slip");
  if (reducedMotion || !("IntersectionObserver" in window)) {
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-in");
        observer.unobserve(entry.target);
      }
    }
  }, { rootMargin: "0px 0px -8% 0px" });
  for (const element of elements) {
    if (element.getBoundingClientRect().top > window.innerHeight) {
      element.setAttribute("data-reveal", "");
      observer.observe(element);
    }
  }
}

export function setupSun() {
  const line = document.querySelector("[data-sunline]");
  const { evening, text } = describeSun();
  if (line) {
    line.textContent = text;
    line.hidden = false;
  }
  return evening;
}

const NUMBERS = ["null", "einer", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf"];

export function dwellText(minutes) {
  if (minutes < 1) {
    return "Du wolltest nur kurz gucken. Passiert hier allen.";
  }
  const amount = minutes === 1 ? "einer Minute" : `${NUMBERS[minutes] || minutes} Minuten`;
  if (minutes < 20) {
    return `Du wolltest nur kurz gucken. Das war vor ${amount}.`;
  }
  return `Du wolltest nur kurz gucken. Das war vor ${amount}. Im Laden hättest du jetzt schon Kuchen.`;
}

export function setupDwell() {
  const line = document.querySelector("[data-dwell]");
  const start = Date.now();
  const update = () => {
    line.textContent = dwellText(Math.floor((Date.now() - start) / 60000));
  };
  new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && update()).observe(line);
}
