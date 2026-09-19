/**
 * lib/email/brevo.ts
 *
 * Transactional email via Nodemailer + Gmail SMTP (port 587 / STARTTLS).
 * Sends OTP verification emails and welcome emails.
 *
 * Required env vars:
 *   EMAIL_USER   Gmail / Google Workspace address
 *   EMAIL_PASS   Google App Password (16-char, spaces stripped automatically)
 *   EMAIL_NAME   Optional sender display name (falls back to EMAIL_USER)
 */

import nodemailer from "nodemailer";

//  Transporter 

function createTransporter() {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS?.replace(/\s/g, "");

  if (!user) throw new Error("EMAIL_USER is not configured");
  if (!pass) throw new Error("EMAIL_PASS is not configured");

  return nodemailer.createTransport({
    host:   "smtp.gmail.com",
    port:   587,
    secure: false,
    auth:   { user, pass },
  });
}

//  Public API 

export interface SendOtpEmailParams {
  to: string;
  otp: string;
}

export interface SendWelcomeEmailParams {
  to: string;
  name: string;
}

export async function sendOtpEmail({ to, otp }: SendOtpEmailParams): Promise<void> {
  const fromEmail = process.env.EMAIL_USER!;
  const fromName  = process.env.EMAIL_NAME ?? fromEmail;

  await createTransporter().sendMail({
    from:    `"${fromName}" <${fromEmail}>`,
    to,
    subject: "Your Verification Code  LabTrack",
    html:    buildOtpEmailHtml(otp),
  });
}

export async function sendWelcomeEmail({ to, name }: SendWelcomeEmailParams): Promise<void> {
  const fromEmail = process.env.EMAIL_USER!;
  const fromName  = process.env.EMAIL_NAME ?? fromEmail;

  await createTransporter().sendMail({
    from:    `"${fromName}" <${fromEmail}>`,
    to,
    subject: "Welcome to LabTrack  You're all set!",
    html:    buildWelcomeEmailHtml(name),
  });
}

export interface SendInstructorWelcomeParams {
  to: string;
  name: string;
  tempPassword: string;
}

/**
 * Sends a new lab instructor their sign-in details.
 *
 * The temporary password is derived from their own address, so it is guessable
 * by anyone who knows it — the e-mail says so plainly and the account is forced
 * to change it at first sign-in.
 */
export async function sendInstructorWelcomeEmail({
  to,
  name,
  tempPassword,
}: SendInstructorWelcomeParams): Promise<void> {
  const fromEmail = process.env.EMAIL_USER!;
  const fromName  = process.env.EMAIL_NAME ?? fromEmail;

  await createTransporter().sendMail({
    from:    `"${fromName}" <${fromEmail}>`,
    to,
    subject: "Your LabTrack instructor account",
    html:    buildInstructorWelcomeHtml(name, to, tempPassword),
  });
}

export interface SendPasswordResetOtpParams {
  to: string;
  otp: string;
}

export async function sendPasswordResetOtpEmail({ to, otp }: SendPasswordResetOtpParams): Promise<void> {
  const fromEmail = process.env.EMAIL_USER!;
  const fromName  = process.env.EMAIL_NAME ?? fromEmail;

  await createTransporter().sendMail({
    from:    `"${fromName}" <${fromEmail}>`,
    to,
    subject: "Reset Your LabTrack Password",
    html:    buildPasswordResetEmailHtml(otp),
  });
}

export interface SendChatNotificationParams {
  to: string;
  /** Who will RECEIVE this email — controls the wording. */
  recipientKind: "admin" | "student";
  /** Display name of the message sender. */
  senderName: string;
  /** Roll number of the sender (shown to admins for student messages). */
  rollNumber?: string | null;
  /** Short plain-text preview of the message body. */
  preview: string;
}

/**
 * Notifies an offline recipient that they have a new chat message.
 * Student → admin emails include the sender's name + roll number.
 */
export async function sendChatNotificationEmail({
  to,
  recipientKind,
  senderName,
  rollNumber,
  preview,
}: SendChatNotificationParams): Promise<void> {
  const fromEmail = process.env.EMAIL_USER!;
  const fromName  = process.env.EMAIL_NAME ?? fromEmail;

  const subject =
    recipientKind === "admin"
      ? `New message from ${senderName}${rollNumber ? ` (${rollNumber})` : ""}  LabTrack`
      : "New reply from the LabTrack admin";

  await createTransporter().sendMail({
    from: `"${fromName}" <${fromEmail}>`,
    to,
    subject,
    html: buildChatEmailHtml({ recipientKind, senderName, rollNumber, preview }),
  });
}

//  Shared header / footer

function emailHeader(subtitle: string): string {
  return `
    <tr>
      <td style="padding: 0; border-radius: 10px 10px 0 0; overflow: hidden;">
        <table width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td align="center"
                style="background: linear-gradient(135deg, #4c1d95 0%, #7c3aed 50%, #0e7490 100%);
                       padding: 36px 24px 28px;">
              <div style="display: inline-block; background: rgba(255,255,255,0.15);
                          border: 1.5px solid rgba(255,255,255,0.4);
                          border-radius: 6px; padding: 4px 16px; margin-bottom: 14px;">
                <span style="font-size: 11px; font-weight: 700; letter-spacing: 2px;
                             color: #e9d5ff; text-transform: uppercase;">
                  UOG CS LAB PORTAL
                </span>
              </div>
              <h1 style="margin: 0 0 6px; font-size: 28px; font-weight: 800;
                         color: #ffffff; letter-spacing: -0.5px;">
                LabTrack
              </h1>
              <span style="display: inline-block; background: rgba(255,255,255,0.2);
                           border-radius: 20px; padding: 4px 14px;
                           font-size: 12px; color: #e0f2fe; font-weight: 500;">
                ${subtitle}
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>`;
}

function emailFooter(): string {
  return `
    <tr>
      <td align="center" style="padding: 24px 36px 32px; border-top: 1px solid #e5e7eb;">
        <p style="margin: 0; color: #9ca3af; font-size: 12px; line-height: 1.6;">
          This email was sent by LabTrack System.<br/>
          If you did not request this, please ignore this email.
        </p>
        <p style="margin: 8px 0 0; color: #d1d5db; font-size: 11px;">
          &copy; ${new Date().getFullYear()} University of Gujrat &mdash; LabTrack
        </p>
      </td>
    </tr>`;
}

//  OTP email 

function buildOtpEmailHtml(otp: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Verification Code</title>
</head>
<body style="font-family: Arial, sans-serif; background: #f3f4f6; margin: 0; padding: 32px 16px;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center">
        <table width="500" cellpadding="0" cellspacing="0"
               style="background: #ffffff; border-radius: 12px;
                      box-shadow: 0 4px 20px rgba(0,0,0,0.10); max-width: 500px; overflow: hidden;">
          ${emailHeader("Email Verification")}
          <tr>
            <td align="center" style="padding: 36px 36px 28px;">
              <p style="margin: 0 0 24px; color: #374151; font-size: 15px; line-height: 1.7;">
                Use the code below to verify your email address.<br/>
                It expires in <strong>10 minutes</strong>.
              </p>
              <table cellpadding="0" cellspacing="0" style="margin: 0 auto;">
                <tr>
                  <td align="center"
                      style="background: linear-gradient(135deg, #ede9fe 0%, #e0f2fe 100%);
                             border: 2px solid #7c3aed; border-radius: 12px;
                             padding: 20px 44px;">
                    <span style="font-size: 42px; font-weight: 800; letter-spacing: 14px;
                                 color: #4c1d95; font-family: 'Courier New', monospace;">
                      ${otp}
                    </span>
                  </td>
                </tr>
              </table>
              <p style="margin: 22px 0 0;">
                <span style="display: inline-block; background: #fee2e2; color: #b91c1c;
                             border: 1px solid #fca5a5; border-radius: 4px;
                             padding: 4px 12px; font-size: 12px; font-weight: 700;
                             letter-spacing: 0.3px;">
                  Do not share this code with anyone.
                </span>
              </p>
            </td>
          </tr>
          ${emailFooter()}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

//  Welcome email 

function buildWelcomeEmailHtml(name: string): string {
  const firstName = name.split(" ")[0];

  const features: { bg: string; color: string; symbol: string; text: string }[] = [
    { bg: "#d1fae5", color: "#065f46", symbol: "&#10003;", text: "View and submit lab tasks"     },
    { bg: "#dbeafe", color: "#1e40af", symbol: "&#9642;",  text: "Track your attendance records" },
    { bg: "#ede9fe", color: "#5b21b6", symbol: "&#9643;",  text: "Check your task reports"       },
    { bg: "#fef3c7", color: "#92400e", symbol: "&#9632;",  text: "Manage your student profile"   },
  ];

  const featureRows = features.map(f => `
    <tr>
      <td style="padding: 7px 0; color: #374151; font-size: 14px;">
        <span style="display: inline-block; width: 20px; height: 20px;
                     background: ${f.bg}; color: ${f.color}; border-radius: 4px;
                     text-align: center; line-height: 20px; font-size: 11px; font-weight: 700;
                     margin-right: 10px; vertical-align: middle;">${f.symbol}</span>${f.text}
      </td>
    </tr>`).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Welcome to LabTrack</title>
</head>
<body style="font-family: Arial, sans-serif; background: #f3f4f6; margin: 0; padding: 32px 16px;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center">
        <table width="500" cellpadding="0" cellspacing="0"
               style="background: #ffffff; border-radius: 12px;
                      box-shadow: 0 4px 20px rgba(0,0,0,0.10); max-width: 500px; overflow: hidden;">
          ${emailHeader("Welcome to LabTrack!")}
          <tr>
            <td style="padding: 32px 36px 8px;">
              <p style="margin: 0 0 14px; color: #111827; font-size: 16px; font-weight: 700;">
                Hi ${firstName}, you are all set!
              </p>
              <p style="margin: 0 0 14px; color: #374151; font-size: 14px; line-height: 1.7;">
                Your email has been successfully verified. You now have full access to
                <strong>LabTrack</strong> &mdash; the University of Gujrat CS Lab Portal.
              </p>
              <p style="margin: 0 0 16px; color: #374151; font-size: 14px;">
                Here is what you can do:
              </p>
              <table width="100%" cellpadding="0" cellspacing="0"
                     style="background: #f9fafb; border-radius: 8px; padding: 14px 18px;
                            margin-bottom: 24px; border: 1px solid #e5e7eb;">
                ${featureRows}
              </table>
              <p style="margin: 0 0 32px; color: #6b7280; font-size: 13px; line-height: 1.6;">
                If you have any issues, please contact your lab instructor.
              </p>
            </td>
          </tr>
          ${emailFooter()}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

//  Password reset email 

function buildPasswordResetEmailHtml(otp: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Password Reset</title>
</head>
<body style="font-family: Arial, sans-serif; background: #f3f4f6; margin: 0; padding: 32px 16px;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center">
        <table width="500" cellpadding="0" cellspacing="0"
               style="background: #ffffff; border-radius: 12px;
                      box-shadow: 0 4px 20px rgba(0,0,0,0.10); max-width: 500px; overflow: hidden;">
          ${emailHeader("Password Reset")}
          <tr>
            <td align="center" style="padding: 36px 36px 28px;">
              <p style="margin: 0 0 8px; color: #111827; font-size: 16px; font-weight: 700;">
                Reset your password
              </p>
              <p style="margin: 0 0 24px; color: #374151; font-size: 14px; line-height: 1.7;">
                Use the code below to reset your LabTrack password.<br/>
                It expires in <strong>10 minutes</strong>. If you did not request this, ignore this email.
              </p>
              <table cellpadding="0" cellspacing="0" style="margin: 0 auto;">
                <tr>
                  <td align="center"
                      style="background: linear-gradient(135deg, #fce7f3 0%, #ede9fe 100%);
                             border: 2px solid #db2777; border-radius: 12px;
                             padding: 20px 44px;">
                    <span style="font-size: 42px; font-weight: 800; letter-spacing: 14px;
                                 color: #831843; font-family: 'Courier New', monospace;">
                      ${otp}
                    </span>
                  </td>
                </tr>
              </table>
              <p style="margin: 22px 0 0;">
                <span style="display: inline-block; background: #fee2e2; color: #b91c1c;
                             border: 1px solid #fca5a5; border-radius: 4px;
                             padding: 4px 12px; font-size: 12px; font-weight: 700;
                             letter-spacing: 0.3px;">
                  Never share this code with anyone.
                </span>
              </p>
            </td>
          </tr>
          ${emailFooter()}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

//  Chat notification email

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildChatEmailHtml({
  recipientKind,
  senderName,
  rollNumber,
  preview,
}: {
  recipientKind: "admin" | "student";
  senderName: string;
  rollNumber?: string | null;
  preview: string;
}): string {
  const heading =
    recipientKind === "admin"
      ? "You have a new message"
      : "New reply from the admin";

  const senderLine =
    recipientKind === "admin"
      ? `<strong>${escapeHtml(senderName)}</strong>${rollNumber ? ` &middot; <span style="color:#6b7280;">${escapeHtml(rollNumber)}</span>` : ""}`
      : `<strong>LabTrack Admin</strong>`;

  const ctaLabel = recipientKind === "admin" ? "Open admin chat" : "Open your chat";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>New Message</title>
</head>
<body style="font-family: Arial, sans-serif; background: #f3f4f6; margin: 0; padding: 32px 16px;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center">
        <table width="500" cellpadding="0" cellspacing="0"
               style="background: #ffffff; border-radius: 12px;
                      box-shadow: 0 4px 20px rgba(0,0,0,0.10); max-width: 500px; overflow: hidden;">
          ${emailHeader("New Message")}
          <tr>
            <td style="padding: 32px 36px 8px;">
              <p style="margin: 0 0 14px; color: #111827; font-size: 16px; font-weight: 700;">
                ${heading}
              </p>
              <p style="margin: 0 0 14px; color: #374151; font-size: 14px; line-height: 1.7;">
                From: ${senderLine}
              </p>
              <table width="100%" cellpadding="0" cellspacing="0"
                     style="background: #f9fafb; border-left: 3px solid #7c3aed;
                            border-radius: 6px; padding: 14px 18px; margin-bottom: 24px;">
                <tr>
                  <td style="color: #374151; font-size: 14px; line-height: 1.6;">
                    ${escapeHtml(preview)}
                  </td>
                </tr>
              </table>
              <p style="margin: 0 0 28px; color: #6b7280; font-size: 13px; line-height: 1.6;">
                Log in to LabTrack to read and reply. <strong>${ctaLabel}</strong> from your dashboard.
              </p>
            </td>
          </tr>
          ${emailFooter()}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}


//  Instructor welcome email 

function buildInstructorWelcomeHtml(
  name: string,
  email: string,
  tempPassword: string,
): string {
  const firstName = name.split(" ")[0];
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://labtrack025.vercel.app";

  const duties: { bg: string; color: string; symbol: string; text: string }[] = [
    { bg: "#d1fae5", color: "#065f46", symbol: "&#10003;", text: "Create and grade lab tasks for your classes" },
    { bg: "#dbeafe", color: "#1e40af", symbol: "&#9642;",  text: "Mark attendance and review corrections"     },
    { bg: "#ede9fe", color: "#5b21b6", symbol: "&#9643;",  text: "Manage the students in your own classes"    },
    { bg: "#fef3c7", color: "#92400e", symbol: "&#9632;",  text: "Answer student messages"                    },
  ];

  const dutyRows = duties.map(d => `
    <tr>
      <td style="padding: 7px 0; color: #374151; font-size: 14px;">
        <span style="display: inline-block; width: 20px; height: 20px;
                     background: ${d.bg}; color: ${d.color}; border-radius: 4px;
                     text-align: center; line-height: 20px; font-size: 11px; font-weight: 700;
                     margin-right: 10px; vertical-align: middle;">${d.symbol}</span>${d.text}
      </td>
    </tr>`).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your LabTrack instructor account</title>
</head>
<body style="font-family: Arial, sans-serif; background: #f3f4f6; margin: 0; padding: 32px 16px;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center">
        <table width="500" cellpadding="0" cellspacing="0"
               style="background: #ffffff; border-radius: 12px;
                      box-shadow: 0 4px 20px rgba(0,0,0,0.10); max-width: 500px; overflow: hidden;">
          ${emailHeader("Your instructor account is ready")}
          <tr>
            <td style="padding: 32px 36px 8px;">
              <p style="margin: 0 0 14px; color: #111827; font-size: 16px; font-weight: 700;">
                Hi ${firstName}, welcome to LabTrack.
              </p>
              <p style="margin: 0 0 20px; color: #374151; font-size: 14px; line-height: 1.7;">
                An account has been created for you as a <strong>lab instructor</strong> on
                LabTrack &mdash; the University of Gujrat CS Lab Portal.
              </p>

              <table width="100%" cellpadding="0" cellspacing="0"
                     style="background: #f9fafb; border-radius: 8px;
                            margin-bottom: 20px; border: 1px solid #e5e7eb;">
                <tr>
                  <td style="padding: 16px 18px;">
                    <p style="margin: 0 0 4px; color: #6b7280; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px;">Email</p>
                    <p style="margin: 0 0 14px; color: #111827; font-size: 15px; font-family: monospace;">${email}</p>
                    <p style="margin: 0 0 4px; color: #6b7280; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px;">Temporary password</p>
                    <p style="margin: 0; color: #111827; font-size: 18px; font-family: monospace; font-weight: 700; letter-spacing: 1px;">${tempPassword}</p>
                  </td>
                </tr>
              </table>

              <table width="100%" cellpadding="0" cellspacing="0"
                     style="background: #fef3c7; border-radius: 8px;
                            margin-bottom: 24px; border: 1px solid #fde68a;">
                <tr>
                  <td style="padding: 14px 18px; color: #92400e; font-size: 13px; line-height: 1.6;">
                    This password is based on your own email address, so anyone who knows it could
                    guess it. You will be asked to choose a new one the first time you sign in.
                  </td>
                </tr>
              </table>

              <p style="margin: 0 0 12px; color: #374151; font-size: 14px;">
                Once you are in, you can:
              </p>
              <table width="100%" cellpadding="0" cellspacing="0"
                     style="background: #f9fafb; border-radius: 8px; padding: 14px 18px;
                            margin-bottom: 24px; border: 1px solid #e5e7eb;">
                ${dutyRows}
              </table>

              <table cellpadding="0" cellspacing="0" style="margin: 0 0 24px;">
                <tr>
                  <td style="background: #4f46e5; border-radius: 8px;">
                    <a href="${appUrl}/login"
                       style="display: inline-block; padding: 12px 28px; color: #ffffff;
                              font-size: 14px; font-weight: 700; text-decoration: none;">
                      Sign in to LabTrack
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin: 0 0 32px; color: #6b7280; font-size: 13px; line-height: 1.6;">
                You will only ever see the classes assigned to you. If something looks wrong,
                contact the lab administrator.
              </p>
            </td>
          </tr>
          ${emailFooter()}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}
