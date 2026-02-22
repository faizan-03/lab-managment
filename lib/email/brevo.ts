/**
 * lib/email/brevo.ts
 *
 * Thin wrapper around the Brevo Transactional Email REST API.
 * Used exclusively for OTP delivery — no third-party SDK dependency needed.
 *
 * Required env vars:
 *   BREVO_API_KEY        — Brevo API key (v3)
 *   BREVO_SENDER_EMAIL   — Verified sender email address
 *   BREVO_SENDER_NAME    — Sender display name
 */

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

// ── Types ─────────────────────────────────────────────────────────────────────

interface BrevoEmailPayload {
  sender: { name: string; email: string };
  to: Array<{ email: string }>;
  subject: string;
  htmlContent: string;
}

// ── Internal sender ───────────────────────────────────────────────────────────

async function sendEmail(payload: BrevoEmailPayload): Promise<void> {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) throw new Error("BREVO_API_KEY is not configured");

  const response = await fetch(BREVO_API_URL, {
    signal: AbortSignal.timeout(10_000), // 10s timeout for the API request
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-key": apiKey,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    // Parse the error body for structured logging — never rethrow raw API secrets
    const body = await response.json().catch(() => ({})) as Record<string, unknown>;
    throw new Error(
      `Brevo API error ${response.status}: ${body["message"] ?? "unknown error"}`,
    );
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

export interface SendOtpEmailParams {
  /** Recipient email address (e.g. roll_number@uog.edu.pk) */
  to: string;
  /** The plaintext 6-digit OTP code to embed in the email */
  otp: string;
}

/**
 * Sends an OTP verification email to the specified address via Brevo.
 *
 * The OTP is embedded directly in the HTML body. It is NOT logged or stored
 * here — only the hashed version is persisted in the database.
 *
 * Throws if the Brevo API request fails, so callers must handle errors.
 */
export async function sendOtpEmail({ to, otp }: SendOtpEmailParams): Promise<void> {
  const fromEmail = process.env.BREVO_SENDER_EMAIL ?? process.env.BREVO_FROM_EMAIL;
  const fromName  = process.env.BREVO_SENDER_NAME  ?? process.env.BREVO_FROM_NAME ?? "Lab Management System";

  if (!fromEmail) throw new Error("BREVO_SENDER_EMAIL is not configured");

  await sendEmail({
    sender: { name: fromName, email: fromEmail },
    to: [{ email: to }],
    subject: "Your Verification Code — Lab Management System",
    htmlContent: buildOtpEmailHtml(otp),
  });
}

// ── Email template ────────────────────────────────────────────────────────────

function buildOtpEmailHtml(otp: string): string {
  return `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Verification Code</title>
      </head>
      <body style="font-family: Arial, sans-serif; background: #f4f4f4; margin: 0; padding: 24px;">
        <table width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td align="center">
              <table
                width="480"
                cellpadding="0"
                cellspacing="0"
                style="background: #ffffff; border-radius: 8px; padding: 40px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);"
              >
                <tr>
                  <td align="center" style="padding-bottom: 24px;">
                    <h2 style="margin: 0; font-size: 20px; color: #111827;">
                      Lab Management System
                    </h2>
                    <p style="margin: 8px 0 0; color: #6b7280; font-size: 14px;">
                      Email Verification
                    </p>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding: 24px 0;">
                    <p style="margin: 0 0 12px; color: #374151; font-size: 15px;">
                      Your one-time verification code is:
                    </p>
                    <div
                      style="
                        display: inline-block;
                        background: #f3f4f6;
                        border-radius: 8px;
                        padding: 16px 32px;
                        font-size: 36px;
                        font-weight: bold;
                        letter-spacing: 10px;
                        color: #111827;
                        font-family: monospace;
                      "
                    >
                      ${otp}
                    </div>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding-top: 16px;">
                    <p style="margin: 0; color: #9ca3af; font-size: 13px;">
                      This code expires in <strong>10 minutes</strong>.<br />
                      Do not share this code with anyone.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `.trim();
}
