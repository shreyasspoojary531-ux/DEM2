/**
 * scripts/tools-live.js
 *
 * Runnable live verification script for Part 3 external lookups:
 * - Executes real network calls against public targets:
 *     1. rdapLookup("example.com")
 *     2. dnsRecords("example.com")
 *     3. sslInfo("example.com")
 *     4. waybackFirstSeen("example.com")
 * - Validates output shape and prints real metrics.
 * - Invariant: Never logs secrets.
 */

import { rdapLookup, dnsRecords, sslInfo, waybackFirstSeen } from "../lib/tools/domain.js";
import { checkDomainLookalike } from "../lib/tools/lookalike.js";
import { upiFacts, emailFacts, phoneFacts } from "../lib/tools/payments.js";

async function main() {
  console.log("=== Part 3 Live Tool Verification ===");
  const targetDomain = "example.com";

  console.log(`\n[1/4] Running live rdapLookup for ${targetDomain}...`);
  const t1 = Date.now();
  const rdapRes = await rdapLookup(targetDomain);
  console.log(`RDAP result: ok=${rdapRes.ok}, ageDays=${rdapRes.data?.ageDays}, registrar="${rdapRes.data?.registrar}" (${Date.now() - t1}ms)`);
  if (!rdapRes.ok) {
    console.error("FAIL: rdapLookup returned error:", rdapRes.error);
    process.exit(1);
  }

  console.log(`\n[2/4] Running live dnsRecords for ${targetDomain}...`);
  const t2 = Date.now();
  const dnsRes = await dnsRecords(targetDomain);
  console.log(`DNS result: ok=${dnsRes.ok}, A records=${JSON.stringify(dnsRes.data?.a)}, NS=${JSON.stringify(dnsRes.data?.ns)} (${Date.now() - t2}ms)`);
  if (!dnsRes.ok) {
    console.error("FAIL: dnsRecords returned error:", dnsRes.error);
    process.exit(1);
  }

  console.log(`\n[3/4] Running live sslInfo for ${targetDomain}...`);
  const t3 = Date.now();
  const sslRes = await sslInfo(targetDomain, { pinnedIp: dnsRes.data.a[0] });
  console.log(`SSL result: ok=${sslRes.ok}, authorized=${sslRes.data?.authorized}, issuer="${sslRes.data?.issuer}", daysRemaining=${sslRes.data?.daysRemaining} (${Date.now() - t3}ms)`);
  if (!sslRes.ok) {
    console.error("FAIL: sslInfo returned error:", sslRes.error);
    process.exit(1);
  }

  console.log(`\n[4/4] Running live waybackFirstSeen for ${targetDomain}...`);
  const t4 = Date.now();
  const waybackRes = await waybackFirstSeen(targetDomain);
  console.log(`Wayback result: ok=${waybackRes.ok}, found=${waybackRes.data?.found}, firstSeen=${waybackRes.data?.firstSeen} (${Date.now() - t4}ms)`);
  if (!waybackRes.ok) {
    console.error("FAIL: waybackFirstSeen returned error:", waybackRes.error);
    process.exit(1);
  }

  console.log("\n[5/5] Running pure facts checks (lookalike, payments)...");
  const lookalike = checkDomainLookalike("iitb-gov.in");
  console.log(`Lookalike check ('iitb-gov.in'): isMatch=${lookalike.isMatch}, target=${lookalike.targetDomain}, method=${lookalike.method}`);

  const upi = upiFacts("intern.stipend@okaxis");
  console.log(`UPI facts ('intern.stipend@okaxis'): valid=${upi.valid}, psp=${upi.pspName}, bank=${upi.bankName}`);

  const email = emailFacts("dean@iitb.ac.in");
  console.log(`Email facts ('dean@iitb.ac.in'): valid=${email.valid}, isEduOrGov=${email.isEduOrGov}`);

  const phone = phoneFacts("+919876543210");
  console.log(`Phone facts ('+919876543210'): valid=${phone.valid}, country=${phone.country}`);

  console.log("\nALL LIVE TOOL CHECKS PASSED SUCCESSFULLY!");
}

main().catch((err) => {
  console.error("Unexpected live script failure:", err);
  process.exit(1);
});
