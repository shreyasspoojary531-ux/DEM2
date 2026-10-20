/**
 * Flag Registry: 29 fixed flags.
 * Strictly mirrors docs/contracts.md section 4.
 */

const RAW_FLAG_REGISTRY = {
  scholarship_fee_demand: {
    id: "scholarship_fee_demand",
    severity: "high",
    emitters: ["message_analyst"],
    description: "Upfront fee demanded for a scholarship offer (Hard rule)",
  },
  fee_before_selection: {
    id: "fee_before_selection",
    severity: "high",
    emitters: ["message_analyst"],
    description: "Registration, training, or security fee requested before offer or interview",
  },
  mule_account_request: {
    id: "mule_account_request",
    severity: "high",
    emitters: ["message_analyst"],
    description: "Soliciting bank account rental, SIM card handover, or ATM card forwarding (Hard rule)",
  },
  bank_details_request: {
    id: "bank_details_request",
    severity: "high",
    emitters: ["message_analyst"],
    description: "Requesting bank password, net banking credentials, ATM PIN, or card details",
  },
  otp_or_id_request: {
    id: "otp_or_id_request",
    severity: "high",
    emitters: ["message_analyst"],
    description: "Soliciting OTP, Aadhaar, PAN, or personal credentials for verification",
  },
  authority_impersonation: {
    id: "authority_impersonation",
    severity: "high",
    emitters: ["message_analyst", "official_verifier"],
    description: "Posing as an official ministry, government authority, or reputable institution",
  },
  task_deposit_script: {
    id: "task_deposit_script",
    severity: "high",
    emitters: ["message_analyst"],
    description: "Small payout followed by mandatory deposit for VIP/premium tasks",
  },
  apk_download_prompt: {
    id: "apk_download_prompt",
    severity: "high",
    emitters: ["message_analyst"],
    description: "Prompting user to download or install an out-of-store Android APK",
  },
  url_in_threat_feed: {
    id: "url_in_threat_feed",
    severity: "high",
    emitters: ["website_forensics", "reputation_osint"],
    description: "URL or host confirmed in a threat feed (URLhaus, urlscan). A miss is not a flag",
  },
  qr_code_payment_request: {
    id: "qr_code_payment_request",
    severity: "high",
    emitters: ["message_analyst"],
    description: "Sending a QR code to receive funds (reverse UPI collection fraud)",
  },
  lookalike_domain: {
    id: "lookalike_domain",
    severity: "high",
    emitters: ["website_forensics"],
    description: "Domain visually or phonetically impersonating a legitimate institution",
  },
  non_gov_domain_claiming_gov: {
    id: "non_gov_domain_claiming_gov",
    severity: "high",
    emitters: ["official_verifier", "website_forensics"],
    description: "Claiming to be an official Indian government scheme on a non-.gov.in domain",
  },
  personal_payment_id: {
    id: "personal_payment_id",
    severity: "high",
    emitters: ["payment_entity"],
    description: "Payment requested to a personal UPI handle or individual bank account",
  },
  official_warning_found: {
    id: "official_warning_found",
    severity: "high",
    emitters: ["official_verifier", "reputation_osint"],
    description: "PIB Fact Check or institution advisory warning against this specific offer",
  },
  scam_reports_found: {
    id: "scam_reports_found",
    severity: "high",
    emitters: ["reputation_osint"],
    description: "Multiple corroborated public scam complaints on forums, Reddit, or consumer sites",
  },
  graph_match: {
    id: "graph_match",
    severity: "high",
    emitters: ["payment_entity"],
    description: "Identifier matches known scam entity in the scam intelligence graph (Hard rule)",
  },
  no_interview_selection: {
    id: "no_interview_selection",
    severity: "medium",
    emitters: ["message_analyst"],
    description: "Direct selection or job offer letter issued without interview or application",
  },
  guaranteed_income: {
    id: "guaranteed_income",
    severity: "medium",
    emitters: ["message_analyst"],
    description: "Unrealistic promises of guaranteed daily/weekly earnings for minimal effort",
  },
  free_email_recruiter: {
    id: "free_email_recruiter",
    severity: "medium",
    emitters: ["payment_entity"],
    description: "Recruiter contacting from free webmail claiming enterprise identity",
  },
  domain_new: {
    id: "domain_new",
    severity: "medium",
    emitters: ["website_forensics"],
    description: "Website domain registered fewer than 30 days ago",
  },
  not_on_official_portal: {
    id: "not_on_official_portal",
    severity: "medium",
    emitters: ["official_verifier"],
    description: "Claimed scholarship or program absent from official portal",
  },
  review_burst: {
    id: "review_burst",
    severity: "medium",
    emitters: ["reputation_osint"],
    description: "Suspicious temporal cluster of identical 5-star reviews on Trustpilot/YouTube",
  },
  copied_content: {
    id: "copied_content",
    severity: "medium",
    emitters: ["website_forensics", "reputation_osint"],
    description: "Verbatim about-us or policy text copied from another established organization",
  },
  classifier_high: {
    id: "classifier_high",
    severity: "medium",
    emitters: ["classifier_client"],
    description: "ML classifier scam probability > 0.80 (Weight is 0 in scoring; informational)",
  },
  urgency_pressure: {
    id: "urgency_pressure",
    severity: "low",
    emitters: ["message_analyst"],
    description: "Artificial countdown or deadline pressure to act before verifying",
  },
  off_platform_contact: {
    id: "off_platform_contact",
    severity: "low",
    emitters: ["message_analyst"],
    description: "Pressure to move communication to personal Telegram or WhatsApp channels",
  },
  domain_no_history: {
    id: "domain_no_history",
    severity: "low",
    emitters: ["website_forensics"],
    description: "Domain has no prior archived snapshot records in the Wayback Machine",
  },
  ssl_anomaly: {
    id: "ssl_anomaly",
    severity: "low",
    emitters: ["website_forensics"],
    description: "Missing, self-signed, invalid, or mismatched SSL/TLS certificate",
  },
  foreign_or_voip_number: {
    id: "foreign_or_voip_number",
    severity: "low",
    emitters: ["payment_entity"],
    description: "Non-Indian country code or a number type reported as VoIP or unknown",
  },
};

// Deep freeze FLAG_REGISTRY
for (const entry of Object.values(RAW_FLAG_REGISTRY)) {
  Object.freeze(entry.emitters);
  Object.freeze(entry);
}
export const FLAG_REGISTRY = Object.freeze(RAW_FLAG_REGISTRY);

/**
 * Checks whether an ID is registered in the fixed flag registry.
 * @param {string} id
 * @returns {boolean}
 */
export function isFlagId(id) {
  return Object.prototype.hasOwnProperty.call(FLAG_REGISTRY, id);
}

/**
 * Returns the default severity for a valid flag id, or null if unknown.
 * @param {string} id
 * @returns {"low" | "medium" | "high" | null}
 */
export function defaultSeverity(id) {
  return FLAG_REGISTRY[id]?.severity ?? null;
}

/**
 * Checks whether a given agent is permitted to emit the specified flag.
 * @param {string} flagId
 * @param {string} agent
 * @returns {boolean}
 */
export function canEmit(flagId, agent) {
  const meta = FLAG_REGISTRY[flagId];
  if (!meta) return false;
  return meta.emitters.includes(agent);
}
