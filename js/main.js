import { HouseBand } from "/js/audio/deck.js";
import { setupDwell, setupHead, setupReveal, setupSceneFade, setupSun, setupWorlds } from "/js/chrome.js";
import { setupGrooves } from "/js/groove.js";
import { setupCrate } from "/js/widgets/crate.js";
import { setupMeter, setupMixer } from "/js/widgets/mixer.js";
import { setupPressing } from "/js/widgets/pressing.js";
import { setupGuestbook, setupSlip } from "/js/widgets/slip.js";
import { setupWall } from "/js/widgets/wall.js";
import { isWinter, setupEggcup } from "/js/widgets/winter.js";

const root = document.documentElement;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const parameters = new URLSearchParams(window.location.search);

let stage = null;
let evening = setupSun();
if (parameters.has("abend")) {
  evening = parameters.get("abend") !== "0";
}
const winter = parameters.has("winter") ? parameters.get("winter") !== "0" : isWinter();
root.classList.toggle("evening", evening && root.classList.contains("gl"));

// Ein Teil der Seite darf ausfallen, ohne dass der Rest leidet
function guard(name, task) {
  try {
    const result = task();
    result?.catch?.((error) => console.error(name, error));
    return result;
  } catch (error) {
    console.error(name, error);
    return null;
  }
}

guard("Rillenschrift", () => setupGrooves(reducedMotion));
const head = setupHead();

/* ---------- Musik ---------- */

const band = new HouseBand({
  onState({ playing, loading, failed }) {
    stage?.setPlaying(playing && !loading);
    for (const button of document.querySelectorAll("[data-sound]")) {
      button.setAttribute("aria-pressed", String(playing));
      button.querySelector("[data-sound-label]").textContent = playing ? "Musik aus" : "Musik an";
    }
    const needle = document.querySelector("[data-needle]");
    needle.setAttribute("aria-pressed", String(playing));
    needle.querySelector("[data-needle-label]").textContent = failed ? "Heute leider stumm" : playing ? "Nadel abheben" : "Nadel auflegen";
    const scratchable = playing && !loading && Boolean(stage);
    document.querySelector("[data-scratch-hint]").hidden = !scratchable;
    document.querySelector("[data-sunline]").hidden = scratchable;
  }
});

if (band.supported) {
  for (const button of document.querySelectorAll("[data-sound], [data-needle]")) {
    button.addEventListener("click", () => guard("Musik", () => band.toggle()));
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && band.playing) {
      band.stop();
    }
  });
} else {
  document.querySelectorAll("[data-sound], [data-needle]").forEach((button) => { button.hidden = true; });
}
setupWorlds((world) => band.setWorld(world));

/* ---------- Mitmachen ---------- */

const slip = guard("Bestellzettel", setupSlip);
guard("Gästebuch", setupGuestbook);
guard("Wand", setupWall);
guard("Presswerk", () => setupPressing(reducedMotion, ({ name, titel }) => slip?.open("gutschein", { empfaenger: name, widmung: titel })));
const eggcup = guard("Eierlikör", () => setupEggcup(winter, (act) => stage?.eggcup(act)));
guard("Pegel", () => setupMeter(() => band.meter()));

const records = await fetch("/data/recommendations.json", { cache: "no-store" })
  .then((response) => response.json())
  .then((data) => data.items || [])
  .catch(() => []);

if (records.length) {
  guard("Plattenkiste", () => setupCrate(records, (index) => stage?.setRecord(index)));
  guard("Mischpult", () => setupMixer(records, (sound) => band.setCustom(sound), winter));
}

/* ---------- Bühne ---------- */

// Die 3D-Bühne kommt nur, wenn Gerät und Fenster sie gut tragen. Sonst bleiben die Fotos.
function canStage() {
  if (!root.classList.contains("gl") || !records.length) {
    return false;
  }
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch (_error) {
    return false;
  }
}

if (canStage()) {
  try {
    for (const file of ["three.module.js", "three.core.js"]) {
      const hint = document.createElement("link");
      hint.rel = "modulepreload";
      hint.href = `/vendor/three-0.188.0/${file}`;
      document.head.append(hint);
    }
    const { createStage } = await import("/js/stage/stage.js");
    stage = await createStage({
      canvas: document.querySelector("#buehne"),
      sections: [...document.querySelectorAll("[data-scene]")],
      reducedMotion,
      evening,
      winter,
      records,
      onTone: (tone) => head.setTone(tone),
      onScratch: (move) => band.scratch(move),
      onEggcup: (news) => eggcup?.(news)
    });
    stage.setPlaying(band.playing);
    root.classList.add("gl", "gl-ready");
    // Handy quer gehalten: zu niedrig für die Bühne, dann übernehmen die Fotos
    const roomy = window.matchMedia("(min-height: 480px)");
    const fit = () => {
      root.classList.toggle("gl", roomy.matches);
      root.classList.toggle("evening", evening && roomy.matches);
      stage.setActive(roomy.matches);
      head.setTone(roomy.matches ? stage.state.tone : "");
    };
    roomy.addEventListener("change", fit);
    if (!roomy.matches) {
      fit();
    }
  } catch (error) {
    console.error(error);
    root.classList.remove("gl", "evening");
  }
} else {
  root.classList.remove("gl", "evening");
}

// Sprungziele stimmen erst, wenn die Bühne steht
if (window.location.hash) {
  document.querySelector(window.location.hash)?.scrollIntoView({ behavior: "instant" });
}
head.update();
setupSceneFade(root.classList.contains("gl"));
setupReveal(reducedMotion);
setupDwell();

if (parameters.has("pruefen")) {
  window.plaat = { stage, band };
}
