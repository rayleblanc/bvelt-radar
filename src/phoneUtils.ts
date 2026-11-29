/**
 * Phone helpers for Bvelt Radar.
 * IMPORTANT: syntactic validity is not proof that a line is active or has WhatsApp.
 * National numbers are never assigned a country code without explicit country evidence; an explicit 1-prefixed NANP number remains recognizable.
 */
export type DefaultPhoneCountry = string;

const PHONE_COUNTRY_CODES: Record<string, string> = {
  US: "1", USA: "1", UNITEDSTATES: "1", UNITEDSTATESOFAMERICA: "1", ESTADOSUNIDOS: "1",
  CA: "1", CAN: "1", CANADA: "1",
  GB: "44", GBR: "44", UK: "44", UNITEDKINGDOM: "44", GREATBRITAIN: "44", REINOUNIDO: "44",
  AU: "61", AUS: "61", AUSTRALIA: "61", NZ: "64", NZL: "64", NEWZEALAND: "64", NUEVAZELANDA: "64",
  IE: "353", IRL: "353", IRELAND: "353", IRLANDA: "353",
  DE: "49", DEU: "49", GERMANY: "49", ALEMANIA: "49", FR: "33", FRA: "33", FRANCE: "33", FRANCIA: "33",
  ES: "34", ESP: "34", SPAIN: "34", ESPANA: "34", IT: "39", ITA: "39", ITALY: "39", ITALIA: "39",
  PT: "351", PRT: "351", PORTUGAL: "351", NL: "31", NLD: "31", NETHERLANDS: "31", PAISESBAJOS: "31",
  BE: "32", BEL: "32", BELGIUM: "32", BELGICA: "32", CH: "41", CHE: "41", SWITZERLAND: "41", SUIZA: "41",
  AT: "43", AUT: "43", AUSTRIA: "43", SE: "46", SWE: "46", SWEDEN: "46", SUECIA: "46",
  NO: "47", NOR: "47", NORWAY: "47", NORUEGA: "47", DK: "45", DNK: "45", DENMARK: "45", DINAMARCA: "45",
  FI: "358", FIN: "358", FINLAND: "358", FINLANDIA: "358", PL: "48", POL: "48", POLAND: "48", POLONIA: "48",
  CZ: "420", CZE: "420", CZECHIA: "420", CHEQUIA: "420", GR: "30", GRC: "30", GREECE: "30", GRECIA: "30",
  RO: "40", ROU: "40", ROMANIA: "40", RUMANIA: "40", HU: "36", HUN: "36", HUNGARY: "36", HUNGRIA: "36",
  ZA: "27", ZAF: "27", SOUTHAFRICA: "27", SUDAFRICA: "27", CU: "53", CUB: "53", CUBA: "53"
};
const PHONE_INTERNATIONAL_PREFIXES = [...new Set(Object.values(PHONE_COUNTRY_CODES))]
  .sort((a, b) => b.length - a.length);

function resolvePhoneCountryCode(countryHint: string): string | null {
  const raw = String(countryHint || "").trim().toUpperCase();
  const key = raw.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").replace(/[^A-Z]/g, "");
  if (key && PHONE_COUNTRY_CODES[key]) return PHONE_COUNTRY_CODES[key];
  const aliases = Object.keys(PHONE_COUNTRY_CODES).sort((a, b) => b.length - a.length);
  const embedded = aliases.find(alias => key.includes(alias));
  if (embedded) return PHONE_COUNTRY_CODES[embedded];
  const tokens = raw.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toUpperCase().split(/[^A-Z]+/).filter(Boolean);
  for (const token of tokens) {
    if (PHONE_COUNTRY_CODES[token]) return PHONE_COUNTRY_CODES[token];
  }
  return null;
}

/**
 * Canonicalizes stored phone values to E.164.
 * National numbers require explicit country evidence; recognized international
 * prefixes are retained even when the business default country differs.
 */
export function normalizePhoneE164(raw: unknown, defaultCountry: string = ""): string | null {
  if (raw == null) return null;
  let value = String(raw).trim();
  if (!value) return null;
  value = value.replace(/(?:ext\\.?|extension|x|#)\\s*\\d+\\s*$/i, "").trim();
  const hasPlus = value.startsWith("+");
  const has00Prefix = value.startsWith("00");
  let digits = value.replace(/\\D/g, "");
  if (has00Prefix) digits = digits.slice(2);
  if (!digits) return null;

  const valid = (number: string) => /^[1-9]\\d{7,14}$/.test(number);
  if (hasPlus || has00Prefix) return valid(digits) ? `+${digits}` : null;

  const countryCode = resolvePhoneCountryCode(defaultCountry);
  if (countryCode === "1" && digits.startsWith("011")) {
    digits = digits.slice(3);
    return valid(digits) ? `+${digits}` : null;
  }

  const storedInternationalPrefix = PHONE_INTERNATIONAL_PREFIXES.find(prefix => {
    const minLength = prefix === "1" ? 11 : prefix.length + 9;
    return prefix !== countryCode && digits.startsWith(prefix) && digits.length >= minLength && valid(digits);
  });
  if (storedInternationalPrefix) return `+${digits}`;

  if (countryCode) {
    const minInternationalLength = countryCode === "1" ? 11 : countryCode.length + 9;
    if (digits.startsWith(countryCode) && digits.length >= minInternationalLength) {
      return valid(digits) ? `+${digits}` : null;
    }
    if (countryCode === "1") {
      if (digits.length === 11 && digits.startsWith("1")) return valid(digits) ? `+${digits}` : null;
      if (digits.length !== 10 || !/^[2-9]\\d{2}[2-9]\\d{6}$/.test(digits)) return null;
      return `+1${digits}`;
    }
    if (countryCode !== "39" && digits.startsWith("0")) digits = digits.slice(1);
    const normalized = countryCode + digits;
    return valid(normalized) ? `+${normalized}` : null;
  }

  for (const prefix of PHONE_INTERNATIONAL_PREFIXES) {
    const minLength = prefix === "1" ? 11 : prefix.length + 9;
    if (digits.startsWith(prefix) && digits.length >= minLength && valid(digits)) return `+${digits}`;
  }
  return null;
}

export function toWhatsAppUrl(
  raw: unknown,
  message = "",
  defaultCountry: string = ""
): string | null {
  if (raw == null) return null;
  const value = String(raw).trim();
  const e164 = normalizePhoneE164(value, defaultCountry);
  if (!e164) return null;
  const digits = e164.slice(1);
  const query = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${digits}${query}`;
}

/** Opens the user's native SMS composer; it does not send a message or need a provider. */
export function toSmsUrl(
  raw: unknown,
  message = "",
  defaultCountry: DefaultPhoneCountry = ""
): string | null {
  const e164 = normalizePhoneE164(raw, defaultCountry);
  if (!e164) return null;
  const query = message ? `?body=${encodeURIComponent(message)}` : "";
  return `sms:${e164}${query}`;
}

/** Opens the native dialler. */
export function toTelUrl(
  raw: unknown,
  defaultCountry: DefaultPhoneCountry = "US"
): string | null {
  const e164 = normalizePhoneE164(raw, defaultCountry);
  return e164 ? `tel:${e164}` : null;
}


/**
 * Prefer the installed WhatsApp app on mobile. Android's intent URL targets the
 * WhatsApp package and carries a browser fallback; iOS uses the registered
 * whatsapp:// scheme. Desktop keeps the universal wa.me URL.
 */
export function toWhatsAppLaunchUrl(
  raw: unknown,
  message = "",
  userAgent = "",
  defaultCountry: string = ""
): string | null {
  const webUrl = toWhatsAppUrl(raw, message, defaultCountry);
  if (!webUrl) return null;
  const value = String(raw).trim();
  const e164 = normalizePhoneE164(value, defaultCountry);
  if (!e164) return null;
  const phone = e164.slice(1);
  const text = message ? `&text=${encodeURIComponent(message)}` : "";
  const ua = String(userAgent).toLowerCase();
  if (/android/.test(ua)) {
    return `intent://send?phone=${phone}${text}#Intent;scheme=whatsapp;package=com.whatsapp;S.browser_fallback_url=${encodeURIComponent(webUrl)};end`;
  }
  if (/iphone|ipad|ipod/.test(ua)) {
    return `whatsapp://send?phone=${phone}${text}`;
  }
  return webUrl;
}
