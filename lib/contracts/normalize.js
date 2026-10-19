import { domainToASCII } from "node:url";

/**
 * Normalizes a domain name:
 * - strips protocol (http://, https://) if present
 * - strips userinfo (user:pass@) if present
 * - strips port (:8080) if present
 * - strips path, query, and fragment (/path?query#hash)
 * - strips leading 'www.'
 * - strips trailing dot '.'
 * - converts to ASCII punycode via domainToASCII
 * - lowercases
 * @param {string} input
 * @returns {string}
 */
export function normalizeDomain(input) {
  if (typeof input !== "string") return "";
  let s = input.trim();
  // Strip protocol
  s = s.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, "");
  // Strip userinfo
  if (s.includes("@")) {
    const atIdx = s.indexOf("@");
    s = s.slice(atIdx + 1);
  }
  // Strip path, query, fragment
  const slashIdx = s.search(/[/?#]/);
  if (slashIdx !== -1) {
    s = s.slice(0, slashIdx);
  }
  // Strip port (e.g. host:8080)
  const colonIdx = s.indexOf(":");
  if (colonIdx !== -1) {
    s = s.slice(0, colonIdx);
  }
  // Lowercase
  s = s.toLowerCase();
  // Strip leading www.
  s = s.replace(/^www\./, "");
  // Strip trailing dot
  s = s.replace(/\.+$/, "");
  // Convert IDN / internationalized domains to ASCII punycode
  if (s) {
    s = domainToASCII(s);
  }
  return s.toLowerCase();
}

/**
 * Normalizes a UPI ID:
 * - trimmed, lowercase
 * - format: user@bankhandle
 * @param {string} input
 * @returns {string}
 */
export function normalizeUpi(input) {
  if (typeof input !== "string") return "";
  return input.trim().toLowerCase();
}

/**
 * Normalizes an email address:
 * - trimmed, lowercase
 * @param {string} input
 * @returns {string}
 */
export function normalizeEmail(input) {
  if (typeof input !== "string") return "";
  return input.trim().toLowerCase();
}

/**
 * Normalizes a social / messaging handle:
 * - trimmed, lowercase, strips leading '@'
 * @param {string} input
 * @returns {string}
 */
export function normalizeHandle(input) {
  if (typeof input !== "string") return "";
  return input.trim().replace(/^@+/, "").toLowerCase();
}

/**
 * Normalizes a company / organization name:
 * - trimmed, consecutive whitespace collapsed to single space
 * - maximum 200 characters
 * @param {string} input
 * @returns {string}
 */
export function normalizeCompany(input) {
  if (typeof input !== "string") return "";
  return input.trim().replace(/\s+/g, " ").slice(0, 200);
}

/**
 * Normalizes a parsed monetary amount:
 * - trimmed string, numeric or integer
 * @param {string | number} input
 * @returns {string}
 */
export function normalizeAmount(input) {
  if (input === null || input === undefined) return "";
  return String(input).trim();
}

/**
 * Classifies a string containing '@' as either 'email' or 'upi':
 * Rule from docs/contracts.md:
 * If the part after '@' contains a dot (e.g. 'gmail.com', 'ac.in'), it is an email;
 * otherwise it is a UPI handle (e.g. 'okaxis', 'okhdfcbank', 'paytm').
 * @param {string} input
 * @returns {"email" | "upi" | null}
 */
export function classifyAtString(input) {
  if (typeof input !== "string") return null;
  const s = input.trim();
  const atIdx = s.indexOf("@");
  if (atIdx <= 0 || atIdx !== s.lastIndexOf("@")) {
    return null; // missing '@' or multiple '@'
  }
  const afterAt = s.slice(atIdx + 1);
  if (!afterAt) return null;
  return afterAt.includes(".") ? "email" : "upi";
}

/**
 * E.164 phone number format regex from docs/contracts.md:
 * ^\+[1-9]\d{7,14}$
 * Validates leading +, 1-9 country code, total 8 to 15 digits.
 * @param {string} input
 * @returns {boolean}
 */
export function isValidE164(input) {
  if (typeof input !== "string") return false;
  return /^\+[1-9]\d{7,14}$/.test(input.trim());
}
