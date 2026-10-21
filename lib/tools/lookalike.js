/**
 * lib/tools/lookalike.js
 *
 * Deterministic domain lookalike and spoofing detection.
 *
 * Checks:
 * - Edit distance (Levenshtein distance <= 2) against known target domains.
 * - Homoglyph and visual skeleton substitution:
 *     rn <-> m
 *     0 <-> o
 *     1 <-> l <-> i
 *     vv <-> w
 *     cl <-> d
 * - Punycode (IDN) representation check.
 * - Brand or institution name prepended/appended with gov/official tokens:
 *     e.g. "iitb-gov.in", "ugc-portal.com", "scholarships-online.net"
 * - Same brand label under a different, suspicious TLD (e.g. "infosys.xyz" instead of "infosys.com").
 *
 * Non-match rules:
 * - Exact match of known domain is NOT a lookalike match.
 * - Legitimate subdomains of known domain (e.g. "internship.aicte-india.org" of "aicte-india.org") are NOT lookalike matches.
 *
 * Pure function: no I/O, no network, no LLM.
 */

import { domainToASCII } from "node:url";
import { normalizeDomain } from "../contracts/normalize.js";
import knownDomainsData from "../data/known-domains.json" with { type: "json" };

/**
 * Common homoglyph and character-confusion map.
 */
const SKELETON_REPLACEMENTS = [
  [/rn/g, "m"],
  [/vv/g, "w"],
  [/cl/g, "d"],
  [/0/g, "o"],
  [/1/g, "l"],
  [/i/g, "l"],
  [/5/g, "s"],
  [/8/g, "b"],
  [/-/g, ""],
  [/_/g, ""],
];

/**
 * Tokens commonly used in student / opportunity impersonation schemes.
 */
const SUSPICIOUS_AFFIX_TOKENS = [
  "gov",
  "nic",
  "portal",
  "online",
  "apply",
  "scholarship",
  "edu",
  "verify",
  "official",
  "india",
  "national",
  "dept",
];

/**
 * Computes standard Levenshtein distance between two strings.
 *
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function levenshteinDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const row = Array.from({ length: b.length + 1 }, (_, i) => i);

  for (let i = 1; i <= a.length; i++) {
    let prev = i;
    for (let j = 1; j <= b.length; j++) {
      let val;
      if (a[i - 1] === b[j - 1]) {
        val = row[j - 1];
      } else {
        val = Math.min(row[j - 1] + 1, prev + 1, row[j] + 1);
      }
      row[j - 1] = prev;
      prev = val;
    }
    row[b.length] = prev;
  }

  return row[b.length];
}

/**
 * Computes a visual skeleton string for homoglyph detection.
 *
 * @param {string} str
 * @returns {string}
 */
export function visualSkeleton(str) {
  let s = str.toLowerCase();
  for (const [pattern, replacement] of SKELETON_REPLACEMENTS) {
    s = s.replace(pattern, replacement);
  }
  return s;
}

/**
 * Extracts the primary second-level domain (SLD) or brand label from a domain.
 * e.g. "scholarships.gov.in" -> "scholarships"
 * e.g. "internshala.com" -> "internshala"
 *
 * @param {string} domain
 * @returns {string}
 */
function extractBrandLabel(domain) {
  const parts = domain.split(".");
  if (parts.length >= 3 && (parts[parts.length - 2] === "gov" || parts[parts.length - 2] === "ac" || parts[parts.length - 2] === "co")) {
    return parts[parts.length - 3] || parts[0];
  }
  return parts[parts.length - 2] || parts[0];
}

/**
 * Detects whether a candidate domain is a lookalike or impersonator of known legitimate opportunity domains.
 *
 * @param {string} candidateDomain
 * @param {Array<{ domain: string, name: string, category?: string }>} [customKnownList]
 * @returns {{
 *   isMatch: boolean,
 *   targetDomain: string | null,
 *   targetName: string | null,
 *   reason: string | null,
 *   confidence: "high" | "medium" | "low" | null,
 *   method: "edit_distance" | "homoglyph_skeleton" | "punycode_idn" | "brand_token_affix" | "tld_spoofing" | null
 * }}
 */
export function checkDomainLookalike(candidateDomain, customKnownList) {
  const normalizedCandidate = normalizeDomain(candidateDomain);
  if (!normalizedCandidate) {
    return {
      isMatch: false,
      targetDomain: null,
      targetName: null,
      reason: null,
      confidence: null,
      method: null,
    };
  }

  const knownList = customKnownList || knownDomainsData;

  // 1. Check exact match or legitimate subdomain
  for (const target of knownList) {
    const targetNorm = normalizeDomain(target.domain);
    if (!targetNorm) continue;

    // Exact match: genuine, NOT a lookalike
    if (normalizedCandidate === targetNorm) {
      return { isMatch: false, targetDomain: null, targetName: null, reason: null, confidence: null, method: null };
    }

    // Legitimate subdomain: e.g. "portal.ugc.ac.in" of "ugc.ac.in"
    if (normalizedCandidate.endsWith(`.${targetNorm}`)) {
      return { isMatch: false, targetDomain: null, targetName: null, reason: null, confidence: null, method: null };
    }
  }

  // Check Punycode / IDN
  const candidateAscii = domainToASCII(normalizedCandidate);
  const isIdn = candidateAscii.startsWith("xn--") || normalizedCandidate.includes("xn--");

  const candidateLabel = extractBrandLabel(normalizedCandidate);
  const candidateSkeleton = visualSkeleton(candidateLabel);

  for (const target of knownList) {
    const targetNorm = normalizeDomain(target.domain);
    if (!targetNorm) continue;

    const targetLabel = extractBrandLabel(targetNorm);
    const targetSkeleton = visualSkeleton(targetLabel);

    // 2. Homoglyph / Skeleton matching
    if (candidateLabel !== targetLabel && candidateSkeleton === targetSkeleton && candidateSkeleton.length >= 4) {
      return {
        isMatch: true,
        targetDomain: targetNorm,
        targetName: target.name,
        reason: `Homoglyph / visual skeleton substitution detected matching brand '${targetLabel}'`,
        confidence: "high",
        method: "homoglyph_skeleton",
      };
    }

    // 3. IDN Punycode homoglyph
    if (isIdn && candidateAscii !== targetNorm) {
      const decodedSkeleton = visualSkeleton(candidateAscii);
      if (decodedSkeleton.includes(targetSkeleton) || decodedSkeleton.includes(targetLabel)) {
        return {
          isMatch: true,
          targetDomain: targetNorm,
          targetName: target.name,
          reason: `Punycode / IDN spoofing targeting brand '${target.name}'`,
          confidence: "high",
          method: "punycode_idn",
        };
      }
    }

    // 4. Same brand label under a different TLD (TLD spoofing)
    // Only if target is an official portal or major company
    if (candidateLabel === targetLabel && !normalizedCandidate.endsWith(targetNorm)) {
      return {
        isMatch: true,
        targetDomain: targetNorm,
        targetName: target.name,
        reason: `Target brand '${targetLabel}' used with alternative TLD/domain structure`,
        confidence: "high",
        method: "tld_spoofing",
      };
    }

    // 5. Brand token affixing with suspicious keywords (e.g. iitb-gov.in, ugc-scholarship.com)
    for (const affix of SUSPICIOUS_AFFIX_TOKENS) {
      const affixPattern1 = `${targetLabel}-${affix}`;
      const affixPattern2 = `${affix}-${targetLabel}`;
      const affixPattern3 = `${targetLabel}${affix}`;
      const affixPattern4 = `${affix}${targetLabel}`;

      if (
        candidateLabel === affixPattern1 ||
        candidateLabel === affixPattern2 ||
        candidateLabel === affixPattern3 ||
        candidateLabel === affixPattern4
      ) {
        return {
          isMatch: true,
          targetDomain: targetNorm,
          targetName: target.name,
          reason: `Brand '${targetLabel}' combined with authority/opportunity keyword '${affix}'`,
          confidence: "high",
          method: "brand_token_affix",
        };
      }
    }

    // 6. Levenshtein edit distance on brand labels
    // Distance 1 or 2 for labels with length >= 6
    if (targetLabel.length >= 6 && candidateLabel.length >= 5) {
      const dist = levenshteinDistance(candidateLabel, targetLabel);
      if (dist === 1) {
        return {
          isMatch: true,
          targetDomain: targetNorm,
          targetName: target.name,
          reason: `Single-character edit distance typo matching brand '${targetLabel}'`,
          confidence: "high",
          method: "edit_distance",
        };
      }
      if (dist === 2 && candidateLabel.length >= 7) {
        return {
          isMatch: true,
          targetDomain: targetNorm,
          targetName: target.name,
          reason: `Two-character edit distance typo matching brand '${targetLabel}'`,
          confidence: "medium",
          method: "edit_distance",
        };
      }
    }
  }

  return {
    isMatch: false,
    targetDomain: null,
    targetName: null,
    reason: null,
    confidence: null,
    method: null,
  };
}
