// Fertige Nachrichten an den Laden. Es wird nichts gespeichert, nur ein Link gebaut.
const PHONE = "4949716999222";
const MAIL = "moin@deplaat.de";

export const whatsapp = (text) => `https://wa.me/${PHONE}?text=${encodeURIComponent(text)}`;

export const mailto = (subject, body) =>
  `mailto:${MAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\r?\n/g, "\r\n"))}`;
