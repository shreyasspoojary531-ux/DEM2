import crypto from "node:crypto";
import { CheckSubmissionSchema } from "../../../lib/contracts/submission.js";
import { createCheck, saveInputs } from "../../../lib/db/index.js";
import { logger } from "../../../lib/logger.js";

/**
 * POST /api/checks
 * Validates request body using CheckSubmissionSchema.
 * On success, creates check and saves initial inputs, returning 201 with { checkId, status }.
 * On error, returns standardized ApiError schema.
 */
export async function POST(request) {
  try {
    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        {
          error: "Invalid JSON body",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const validation = CheckSubmissionSchema.safeParse(body);
    if (!validation.success) {
      // Map issues without echoing user content
      const details = validation.error.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      }));

      return Response.json(
        {
          error: "Validation failed: " + validation.error.issues[0]?.message,
          code: "VALIDATION_ERROR",
          details,
        },
        { status: 400 }
      );
    }

    const submission = validation.data;
    const checkId = crypto.randomUUID();

    createCheck({
      id: checkId,
      language: submission.language,
      status: "created",
    });

    // Save submission fields as initial inputs
    const inputRows = [];
    if (submission.text) {
      inputRows.push({ type: "text", value: submission.text });
    }
    if (submission.url) {
      inputRows.push({ type: "url", value: submission.url });
    }
    if (submission.upiId) {
      inputRows.push({ type: "upi", value: submission.upiId });
    }
    if (submission.company) {
      inputRows.push({ type: "company", value: submission.company });
    }
    if (submission.handle) {
      inputRows.push({ type: "handle", value: submission.handle });
    }
    if (submission.phone) {
      inputRows.push({ type: "phone", value: submission.phone });
    }
    if (submission.youtubeUrl) {
      inputRows.push({ type: "youtube_url", value: submission.youtubeUrl });
    }
    if (Array.isArray(submission.images)) {
      for (const img of submission.images) {
        inputRows.push({
          type: "image",
          mimeType: img.mimeType,
          sizeBytes: img.sizeBytes,
          filePath: img.filename,
        });
      }
    }

    if (inputRows.length > 0) {
      saveInputs(checkId, inputRows);
    }

    logger.info({ checkId, stage: "creation", status: "created" });

    return Response.json({ checkId, status: "created" }, { status: 201 });
  } catch (err) {
    logger.error({ error: err.message, stack: err.stack });
    return Response.json(
      {
        error: "Internal server error",
        code: "INTERNAL",
      },
      { status: 500 }
    );
  }
}
