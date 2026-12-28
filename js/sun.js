// Sonnenauf- und -untergang in Esens, vollständig im Browser gerechnet.
// Es wird kein Wetterdienst und kein Standort abgefragt.

const LATITUDE = 53.6464;
const LONGITUDE = 7.6124;
const RAD = Math.PI / 180;
const DAY = 86400000;
const J1970 = 2440587.5;
const J2000 = 2451545;

export function sunTimes(date, latitude = LATITUDE, longitude = LONGITUDE) {
  const julian = date.getTime() / DAY + J1970;
  const n = Math.round(julian - J2000 - 0.0009 + longitude / 360);
  const noon = n + 0.0009 - longitude / 360;
  const M = (357.5291 + 0.98560028 * noon) % 360;
  const C = 1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD);
  const lambda = (M + C + 180 + 102.9372) % 360;
  const transit = J2000 + noon + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * lambda * RAD);
  const declination = Math.asin(Math.sin(lambda * RAD) * Math.sin(23.44 * RAD));
  const cosHour = (Math.sin(-0.833 * RAD) - Math.sin(latitude * RAD) * Math.sin(declination)) /
    (Math.cos(latitude * RAD) * Math.cos(declination));
  const hour = Math.acos(Math.min(1, Math.max(-1, cosHour))) / RAD / 360;
  const toDate = (value) => new Date((value - J1970) * DAY);
  return { sunrise: toDate(transit - hour), sunset: toDate(transit + hour) };
}

export function clock(date) {
  return new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(date);
}

export function describeSun(now = new Date()) {
  const { sunrise, sunset } = sunTimes(now);
  if (now < sunrise) {
    return { evening: true, text: `Moin. In Esens geht um ${clock(sunrise)} Uhr die Sonne auf.` };
  }
  if (now < sunset) {
    const minutes = Math.round((sunset - now) / 60000);
    if (minutes <= 60) {
      return { evening: false, text: `Moin. In ${minutes} Minuten geht in Esens die Sonne unter. Gutes Licht gerade.` };
    }
    return { evening: false, text: `Moin. Die Sonne geht in Esens heute um ${clock(sunset)} Uhr unter.` };
  }
  return { evening: true, text: `Moin. In Esens ist es seit ${clock(sunset)} Uhr dunkel. Gute Zeit für eine Platte.` };
}
