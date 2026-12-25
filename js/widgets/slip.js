// Bestellzettel: baut aus wenigen Angaben eine fertige Nachricht an den Laden.
import { mailto, whatsapp } from "/js/widgets/message.js";

const KINDS = {
  platte: {
    subject: "Plattenwunsch",
    fields: [
      { name: "kuenstler", label: "Wer spielt?", placeholder: "Künstler oder Band" },
      { name: "titel", label: "Welche Platte?", placeholder: "Titel, falls du ihn weißt" },
      { name: "notiz", label: "Oder beschreib die Stimmung", placeholder: "Etwas für lange Autofahrten am Deich", wide: true, area: true },
      { name: "name", label: "Dein Name", autocomplete: "name", wide: true }
    ],
    text: ({ kuenstler, titel, notiz }) => {
      const what = [kuenstler, titel && `„${titel}“`].filter(Boolean).join(", ");
      return [what ? `ich suche eine Platte: ${what}.` : "ich suche eine Platte.", notiz && `Zur Stimmung: ${notiz}`];
    }
  },
  platz: {
    subject: "Plätze reservieren",
    fields: [
      { name: "anlass", label: "Wofür?", placeholder: "Kaffee, Hörabend, Termin …", wide: true },
      { name: "tag", label: "Welcher Tag?", type: "date" },
      { name: "uhrzeit", label: "Um wie viel Uhr?", type: "time" },
      { name: "personen", label: "Wie viele?", type: "number", min: 1, max: 40, placeholder: "2" },
      { name: "name", label: "Auf welchen Namen?", autocomplete: "name" }
    ],
    text: ({ anlass, tag, uhrzeit, personen }) => {
      const count = Number(personen);
      const seats = count === 1 ? "einen Platz" : count > 1 ? `${count} Plätze` : "Plätze";
      const date = tag ? ` am ${new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${tag}T12:00:00`))}` : "";
      const time = uhrzeit ? ` um ${uhrzeit} Uhr` : "";
      return [`ich möchte${date}${time} ${seats} reservieren.`, anlass && `Anlass: ${anlass}`];
    }
  },
  gutschein: {
    subject: "Gutschein",
    fields: [
      { name: "empfaenger", label: "Für wen?", placeholder: "Name auf dem Gutschein" },
      { name: "betrag", label: "Über welchen Betrag?", placeholder: "30 €", inputmode: "decimal" },
      { name: "widmung", label: "Was soll draufstehen?", placeholder: "Musik an. Welt aus.", wide: true },
      { name: "name", label: "Dein Name", autocomplete: "name", wide: true }
    ],
    text: ({ empfaenger, betrag, widmung }) => {
      const amount = betrag ? ` über ${/^\d+([.,]\d+)?$/.test(betrag) ? `${betrag} €` : betrag}` : "";
      return [`ich möchte einen Gutschein${amount} verschenken${empfaenger ? `, für ${empfaenger}` : ""}.`, widmung && `Draufstehen soll: „${widmung}“`];
    }
  },
  frage: {
    subject: "Frage",
    fields: [
      { name: "frage", label: "Was möchtest du wissen?", placeholder: "Frag einfach", wide: true, area: true },
      { name: "name", label: "Dein Name", autocomplete: "name", wide: true }
    ],
    text: ({ frage }) => [frage || "ich habe eine Frage."]
  }
};

export function composeSlip(kind, values) {
  const clean = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value || "").trim()]));
  const [first, ...rest] = KINDS[kind].text(clean).filter(Boolean);
  const lines = [`Moin De Plaat, ${first}`, ...rest];
  if (clean.name) {
    lines.push(`Viele Grüße, ${clean.name}`);
  }
  return lines.join("\n");
}

export function setupSlip() {
  const form = document.querySelector("[data-slip]");
  const holder = form.querySelector("[data-slip-fields]");
  const preview = form.querySelector("[data-slip-text]");
  const memory = {};
  let kind = "";

  const update = () => {
    const text = composeSlip(kind, memory);
    preview.textContent = text;
    form.querySelector("[data-slip-whatsapp]").href = whatsapp(text);
    form.querySelector("[data-slip-mail]").href = mailto(`${KINDS[kind].subject} bei De Plaat`, text);
  };

  const build = (next) => {
    kind = next;
    holder.replaceChildren(...KINDS[kind].fields.map((field) => {
      const label = document.createElement("label");
      label.className = field.wide ? "field field-wide" : "field";
      const caption = document.createElement("span");
      caption.textContent = field.label;
      const input = document.createElement(field.area ? "textarea" : "input");
      input.name = field.name;
      if (field.area) {
        input.rows = 2;
      } else {
        input.type = field.type || "text";
      }
      input.maxLength = field.area ? 400 : 80;
      input.placeholder = field.placeholder || "";
      input.autocomplete = field.autocomplete || "off";
      for (const key of ["min", "max"]) {
        if (field[key]) {
          input[key] = field[key];
        }
      }
      if (field.inputmode) {
        input.inputMode = field.inputmode;
      }
      if (field.type === "date") {
        input.min = new Date().toISOString().slice(0, 10);
      }
      input.value = memory[field.name] || "";
      label.append(caption, input);
      return label;
    }));
    update();
  };

  form.addEventListener("input", (event) => {
    if (event.target.name === "art") {
      build(event.target.value);
    } else {
      memory[event.target.name] = event.target.value;
      update();
    }
  });
  form.addEventListener("submit", (event) => event.preventDefault());

  const open = (next, values = {}) => {
    Object.assign(memory, values);
    form.querySelector(`input[name="art"][value="${next}"]`).checked = true;
    build(next);
  };
  build("platte");
  return { open };
}

export function setupGuestbook() {
  const form = document.querySelector("[data-guestbook-form]");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const field = form.elements.satz;
    const text = field.value.trim();
    if (!text) {
      field.focus();
      return;
    }
    window.location.href = mailto("Mein Satz fürs Gästebuch", `Moin Betty,\n\n„${text}“\n\nDer Satz darf mit auf die Website: ja / nein\nMein Name: `);
  });
}
