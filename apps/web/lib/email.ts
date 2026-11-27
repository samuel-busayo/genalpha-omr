import { Resend } from "resend";

const DEFAULT_FROM = "GenAlpha OMR <noreply@omrtech.app>";
const FALLBACK_ONBOARDING_FROM = "GenAlpha OMR <onboarding@resend.dev>";
const DEFAULT_REPLY_TO = "genalphaedtechltd@gmail.com";
const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "omrtech.app";

export interface EmailDispatchResult {
    success: boolean;
    id?: string;
    error?: string;
}

// Lazy-loaded so the Resend client is never instantiated at build time
function getResend() {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey) {
        console.warn("[Email] RESEND_API_KEY is not set — emails will be skipped.");
        return null;
    }
    return new Resend(apiKey);
}

function sanitizeSenderAddress(raw: string | undefined): string {
    const clean = String(raw || "").trim();
    if (!clean) return DEFAULT_FROM;
    // Repair unclosed display-name brackets like "OMR TECH <noreply@omrtech.app"
    if (clean.includes("<") && !clean.includes(">")) {
        const emailMatch = clean.match(/<([^>\s]+@[^>\s]+)/);
        if (emailMatch?.[1]) {
            const prefix = clean.slice(0, clean.indexOf("<")).trim();
            return prefix ? `${prefix} <${emailMatch[1]}>` : emailMatch[1];
        }
        return DEFAULT_FROM;
    }
    return clean;
}

function getSenderAddress(): string {
    return sanitizeSenderAddress(process.env.EMAIL_FROM);
}

function getReplyToAddress(): string {
    return process.env.EMAIL_REPLY_TO?.trim() || DEFAULT_REPLY_TO;
}

async function dispatchEmail({
    to,
    subject,
    html,
    context,
}: {
    to: string | string[];
    subject: string;
    html: string;
    context: string;
}): Promise<EmailDispatchResult> {
    const resend = getResend();
    if (!resend) {
        return { success: false, error: "RESEND_API_KEY is not configured." };
    }

    const recipients = (Array.isArray(to) ? to : [to])
        .map((addr) => String(addr || "").trim())
        .filter(Boolean);
    if (recipients.length === 0) {
        return { success: false, error: "No valid recipient email address provided." };
    }

    const from = getSenderAddress();
    const replyTo = getReplyToAddress();

    try {
        const { data, error } = await resend.emails.send({
            from,
            to: recipients,
            replyTo,
            subject,
            html,
        });

        if (error) {
            const errMsg = error.message || JSON.stringify(error);
            console.error(`[Email] ${context} rejected by Resend (from=${from}):`, error);

            const isUnverifiedDomain =
                /domain.*not verified|not a verified|verify your domain/i.test(errMsg) &&
                !from.toLowerCase().includes("onboarding@resend.dev");

            if (isUnverifiedDomain) {
                console.warn(
                    `[Email] ${context}: Sender domain in "${from}" is not yet verified in Resend DNS. Retrying via ${FALLBACK_ONBOARDING_FROM}...`
                );
                const retry = await resend.emails.send({
                    from: FALLBACK_ONBOARDING_FROM,
                    to: recipients,
                    replyTo,
                    subject,
                    html,
                });
                if (!retry.error && retry.data?.id) {
                    return { success: true, id: retry.data.id };
                }
                console.error(`[Email] ${context} fallback via onboarding@resend.dev also failed:`, retry.error);
            }

            return { success: false, error: errMsg };
        }

        return { success: true, id: data?.id };
    } catch (err: any) {
        console.error(`[Email] ${context} exception:`, err);
        return { success: false, error: err?.message || "Unexpected email dispatch error" };
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Welcome email for a newly registered School Admin (self-service signup)
// ─────────────────────────────────────────────────────────────────────────────
export async function sendSchoolWelcomeEmail({
    adminName,
    adminEmail,
    schoolEmail,
    schoolName,
    subdomain,
    loginUrl,
}: {
    adminName: string;
    adminEmail: string;
    schoolEmail?: string;
    schoolName: string;
    subdomain: string;
    loginUrl: string;
}): Promise<EmailDispatchResult> {
    const recipients = Array.from(
        new Set(
            [adminEmail, schoolEmail]
                .map((addr) => String(addr || "").trim().toLowerCase())
                .filter(Boolean)
        )
    );
    return dispatchEmail({
        to: recipients,
        subject: `🎉 Your ${schoolName} Portal is Ready!`,
        html: buildSchoolWelcomeHtml({ adminName, schoolName, subdomain, loginUrl }),
        context: "sendSchoolWelcomeEmail",
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// Welcome email for a newly registered School Director (multi-campus signup)
// ─────────────────────────────────────────────────────────────────────────────
export async function sendDirectorWelcomeEmail({
    directorName,
    directorEmail,
    schoolEmail,
    institutionName,
    subdomain,
    loginUrl,
}: {
    directorName: string;
    directorEmail: string;
    schoolEmail?: string;
    institutionName: string;
    subdomain: string;
    loginUrl: string;
}): Promise<EmailDispatchResult> {
    const recipients = Array.from(
        new Set(
            [directorEmail, schoolEmail]
                .map((addr) => String(addr || "").trim().toLowerCase())
                .filter(Boolean)
        )
    );
    return dispatchEmail({
        to: recipients,
        subject: `🏛️ Welcome Director — ${institutionName} Multi-Campus Portal is Ready!`,
        html: buildDirectorWelcomeHtml({ directorName, institutionName, subdomain, loginUrl }),
        context: "sendDirectorWelcomeEmail",
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// Password reset email (applies to Admins, Directors & Examiners)
// ─────────────────────────────────────────────────────────────────────────────
export async function sendPasswordResetEmail({
    recipientEmail,
    recipientName,
    resetLink,
}: {
    recipientEmail: string;
    recipientName: string;
    resetLink: string;
}): Promise<EmailDispatchResult> {
    return dispatchEmail({
        to: [recipientEmail],
        subject: "Reset Your GenAlpha OMR Password",
        html: buildPasswordResetHtml({ recipientName, resetLink }),
        context: "sendPasswordResetEmail",
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// School Suspension Notification
// ─────────────────────────────────────────────────────────────────────────────
export async function sendSchoolSuspensionEmail({
    adminName,
    adminEmail,
    schoolName,
    reason,
}: {
    adminName: string;
    adminEmail: string;
    schoolName: string;
    reason: string;
}): Promise<EmailDispatchResult> {
    return dispatchEmail({
        to: [adminEmail],
        subject: `Action Required: ${schoolName} Portal Suspended`,
        html: buildSchoolSuspensionHtml({ adminName, schoolName, reason }),
        context: "sendSchoolSuspensionEmail",
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// School Un-Suspension (Reactivation) Notice
// ─────────────────────────────────────────────────────────────────────────────
export async function sendSchoolUnsuspendEmail({
    adminName,
    adminEmail,
    schoolName,
    loginUrl,
}: {
    adminName: string;
    adminEmail: string;
    schoolName: string;
    loginUrl: string;
}): Promise<EmailDispatchResult> {
    return dispatchEmail({
        to: [adminEmail],
        subject: `Good News: ${schoolName} Portal Reactivated`,
        html: buildSchoolUnsuspendHtml({ adminName, schoolName, loginUrl }),
        context: "sendSchoolUnsuspendEmail",
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// Profile Update Notice
// ─────────────────────────────────────────────────────────────────────────────
export async function sendProfileUpdateEmail({
    userName,
    userEmail,
    emailChanged,
    passwordChanged,
}: {
    userName: string;
    userEmail: string;
    emailChanged: boolean;
    passwordChanged: boolean;
}): Promise<EmailDispatchResult> {
    let updateSubject = "Security Alert: Your Profile was Updated";
    if (emailChanged && passwordChanged) {
        updateSubject = "Security Alert: Your Email & Password were Updated";
    } else if (emailChanged) {
        updateSubject = "Security Alert: Your Email was Updated";
    } else if (passwordChanged) {
        updateSubject = "Security Alert: Your Password was Updated";
    }

    return dispatchEmail({
        to: [userEmail],
        subject: updateSubject,
        html: buildProfileUpdateHtml({ userName, emailChanged, passwordChanged }),
        context: "sendProfileUpdateEmail",
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// School Deletion Notice
// ─────────────────────────────────────────────────────────────────────────────
export async function sendSchoolDeletionEmail({
    adminName,
    adminEmail,
    schoolName,
}: {
    adminName: string;
    adminEmail: string;
    schoolName: string;
}): Promise<EmailDispatchResult> {
    return dispatchEmail({
        to: [adminEmail],
        subject: `Notice: ${schoolName} Portal Deleted`,
        html: buildSchoolDeletionHtml({ adminName, schoolName }),
        context: "sendSchoolDeletionEmail",
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// Bulk Newsletter / Announcement
// ─────────────────────────────────────────────────────────────────────────────
export async function sendNewsletterEmail({
    recipientEmail,
    recipientName,
    subject,
    htmlContent,
}: {
    recipientEmail: string;
    recipientName: string;
    subject: string;
    htmlContent: string;
}): Promise<EmailDispatchResult> {
    return dispatchEmail({
        to: [recipientEmail],
        subject,
        html: buildNewsletterHtml({ recipientName, htmlContent }),
        context: "sendNewsletterEmail",
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// HTML templates
// ─────────────────────────────────────────────────────────────────────────────

function buildSchoolWelcomeHtml({
    adminName,
    schoolName,
    subdomain,
    loginUrl,
}: {
    adminName: string;
    schoolName: string;
    subdomain: string;
    loginUrl: string;
}) {
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Welcome to ${schoolName} Portal</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
        <!-- Header -->
        <tr><td style="background:linear-gradient(135deg,#6d28d9,#4f46e5);padding:40px 48px;text-align:center;">
          <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:800;letter-spacing:-0.5px;">GenAlpha OMR</h1>
          <p style="color:#c4b5fd;margin:6px 0 0;font-size:13px;letter-spacing:0.1em;text-transform:uppercase;">Optical Mark Recognition Portal</p>
        </td></tr>
        <!-- Body -->
        <tr><td style="padding:48px;">
          <h2 style="color:#1e293b;font-size:22px;font-weight:700;margin:0 0 8px;">🎉 Your portal is live!</h2>
          <p style="color:#475569;font-size:15px;line-height:1.7;margin:0 0 24px;">Hi <strong>${adminName}</strong>, congratulations! <strong>${schoolName}</strong>'s GenAlpha OMR portal has been successfully provisioned and is ready to use.</p>
          
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:24px;margin:0 0 28px;">
            <p style="color:#64748b;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;margin:0 0 12px;">Your Portal Details</p>
            <table width="100%" cellpadding="0" cellspacing="0">
              <tr><td style="padding:6px 0;color:#94a3b8;font-size:13px;width:120px;">School Name</td><td style="padding:6px 0;color:#1e293b;font-size:13px;font-weight:600;">${schoolName}</td></tr>
              <tr><td style="padding:6px 0;color:#94a3b8;font-size:13px;">Subdomain</td><td style="padding:6px 0;color:#6d28d9;font-size:13px;font-weight:600;">${subdomain}.${ROOT_DOMAIN}</td></tr>
            </table>
          </div>

          <div style="text-align:center;margin:0 0 28px;">
            <a href="${loginUrl}" style="display:inline-block;background:linear-gradient(135deg,#6d28d9,#4f46e5);color:#ffffff;text-decoration:none;padding:14px 36px;border-radius:10px;font-size:14px;font-weight:700;letter-spacing:0.05em;">Access Your Portal →</a>
          </div>

          <p style="color:#94a3b8;font-size:12px;line-height:1.6;margin:0;">If you did not create this account, please disregard this email. For support, contact us at support@${ROOT_DOMAIN}</p>
        </td></tr>
        <!-- Footer -->
        <tr><td style="background:#f8fafc;padding:24px 48px;border-top:1px solid #e2e8f0;text-align:center;">
          <p style="color:#94a3b8;font-size:11px;margin:0;">© ${new Date().getFullYear()} GenAlpha OMR · All rights reserved</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function buildDirectorWelcomeHtml({
    directorName,
    institutionName,
    subdomain,
    loginUrl,
}: {
    directorName: string;
    institutionName: string;
    subdomain: string;
    loginUrl: string;
}): string {
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>Welcome to GenAlpha OMR</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
        <!-- Header -->
        <tr><td style="background:linear-gradient(135deg,#0f172a,#1e3a8a);padding:40px 48px;text-align:center;">
          <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:800;letter-spacing:-0.5px;">GenAlpha OMR Executive</h1>
          <p style="color:#93c5fd;margin:6px 0 0;font-size:13px;letter-spacing:0.1em;text-transform:uppercase;">Multi-Campus Institution Management</p>
        </td></tr>
        <!-- Body -->
        <tr><td style="padding:48px;">
          <h2 style="color:#0f172a;font-size:22px;font-weight:700;margin:0 0 8px;">🏛️ Welcome, School Director!</h2>
          <p style="color:#475569;font-size:15px;line-height:1.7;margin:0 0 24px;">Hi <strong>${directorName}</strong>, congratulations on setting up <strong>${institutionName}</strong>'s institutional multi-campus network on GenAlpha OMR.</p>
          
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:24px;margin:0 0 28px;">
            <p style="color:#64748b;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;margin:0 0 12px;">Executive Gateway Details</p>
            <table width="100%" cellpadding="0" cellspacing="0">
              <tr><td style="padding:6px 0;color:#94a3b8;font-size:13px;width:140px;">Institution Name</td><td style="padding:6px 0;color:#0f172a;font-size:13px;font-weight:600;">${institutionName}</td></tr>
              <tr><td style="padding:6px 0;color:#94a3b8;font-size:13px;">Executive Subdomain</td><td style="padding:6px 0;color:#2563eb;font-size:13px;font-weight:600;">${subdomain}.${ROOT_DOMAIN}</td></tr>
              <tr><td style="padding:6px 0;color:#94a3b8;font-size:13px;">Your Role</td><td style="padding:6px 0;color:#0f172a;font-size:13px;font-weight:600;">School Director (Cross-Campus Oversight)</td></tr>
            </table>
          </div>

          <div style="background:#eff6ff;border-left:4px solid #3b82f6;padding:16px;border-radius:8px;margin:0 0 28px;">
            <p style="color:#1e40af;font-size:13px;font-weight:600;margin:0 0 6px;">Next Recommended Step:</p>
            <p style="color:#1e3a8a;font-size:13px;line-height:1.6;margin:0;">Sign in to your Executive Portal to create your campuses (e.g. <strong>Primary School</strong> and <strong>Secondary School</strong>, or geographic branches) and invite each Campus Administrator.</p>
          </div>

          <div style="text-align:center;margin:0 0 28px;">
            <a href="${loginUrl}" style="display:inline-block;background:linear-gradient(135deg,#0f172a,#2563eb);color:#ffffff;text-decoration:none;padding:14px 36px;border-radius:10px;font-size:14px;font-weight:700;letter-spacing:0.05em;">Access Director Portal →</a>
          </div>

          <p style="color:#94a3b8;font-size:12px;line-height:1.6;margin:0;">If you did not initiate this registration, please disregard this email or contact support@${ROOT_DOMAIN}.</p>
        </td></tr>
        <!-- Footer -->
        <tr><td style="background:#f8fafc;padding:24px 48px;border-top:1px solid #e2e8f0;text-align:center;">
          <p style="color:#94a3b8;font-size:11px;margin:0;">© ${new Date().getFullYear()} GenAlpha OMR · All rights reserved</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function buildPasswordResetHtml({
    recipientName,
    resetLink,
}: {
    recipientName: string;
    resetLink: string;
}) {
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Reset Your Password</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
        <!-- Header -->
        <tr><td style="background:linear-gradient(135deg,#6d28d9,#4f46e5);padding:40px 48px;text-align:center;">
          <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:800;letter-spacing:-0.5px;">GenAlpha OMR</h1>
          <p style="color:#c4b5fd;margin:6px 0 0;font-size:13px;letter-spacing:0.1em;text-transform:uppercase;">Password Reset Request</p>
        </td></tr>
        <!-- Body -->
        <tr><td style="padding:48px;">
          <h2 style="color:#1e293b;font-size:22px;font-weight:700;margin:0 0 8px;">Reset your password 🔐</h2>
          <p style="color:#475569;font-size:15px;line-height:1.7;margin:0 0 24px;">Hi <strong>${recipientName}</strong>, we received a request to reset the password for your GenAlpha OMR account. Click the button below to choose a new password.</p>

          <div style="text-align:center;margin:0 0 28px;">
            <a href="${resetLink}" style="display:inline-block;background:linear-gradient(135deg,#6d28d9,#4f46e5);color:#ffffff;text-decoration:none;padding:14px 36px;border-radius:10px;font-size:14px;font-weight:700;letter-spacing:0.05em;">Reset My Password →</a>
          </div>

          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px 20px;margin:0 0 24px;">
            <p style="color:#64748b;font-size:13px;margin:0;">⏱️ This link is valid for <strong>1 hour</strong>. After that, you'll need to request a new one.</p>
          </div>

          <p style="color:#94a3b8;font-size:12px;line-height:1.6;margin:0;">If you didn't request a password reset, you can safely ignore this email. Your password will not be changed.</p>
        </td></tr>
        <!-- Footer -->
        <tr><td style="background:#f8fafc;padding:24px 48px;border-top:1px solid #e2e8f0;text-align:center;">
          <p style="color:#94a3b8;font-size:11px;margin:0;">© ${new Date().getFullYear()} GenAlpha OMR · All rights reserved</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function buildSchoolSuspensionHtml({
    adminName,
    schoolName,
    reason,
}: {
    adminName: string;
    schoolName: string;
    reason: string;
}) {
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Portal Suspended</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
        <tr><td style="background:linear-gradient(135deg,#b91c1c,#991b1b);padding:40px 48px;text-align:center;">
          <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:800;letter-spacing:-0.5px;">Action Required</h1>
          <p style="color:#fca5a5;margin:6px 0 0;font-size:13px;letter-spacing:0.1em;text-transform:uppercase;">Service Suspension</p>
        </td></tr>
        <tr><td style="padding:48px;">
          <h2 style="color:#1e293b;font-size:22px;font-weight:700;margin:0 0 8px;">Your portal has been suspended ⚠️</h2>
          <p style="color:#475569;font-size:15px;line-height:1.7;margin:0 0 24px;">Hi <strong>${adminName}</strong>, this is an automated notice that the GenAlpha OMR portal for <strong>${schoolName}</strong> has been temporarily suspended.</p>

          <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:24px;margin:0 0 28px;">
            <p style="color:#991b1b;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;margin:0 0 12px;">Reason for Suspension</p>
            <p style="color:#7f1d1d;font-size:14px;margin:0;font-style:italic;">"${reason}"</p>
          </div>

          <p style="color:#475569;font-size:14px;line-height:1.7;margin:0 0 24px;">During this time, you, your staff, and your students will not be able to log in. Please contact our support team immediately to resolve this issue and restore access to your portal.</p>

          <p style="color:#94a3b8;font-size:12px;line-height:1.6;margin:0;">Contact Support: genalphaedtechltd@gmail.com</p>
        </td></tr>
        <tr><td style="background:#f8fafc;padding:24px 48px;border-top:1px solid #e2e8f0;text-align:center;">
          <p style="color:#94a3b8;font-size:11px;margin:0;">© ${new Date().getFullYear()} GenAlpha OMR</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function buildSchoolUnsuspendHtml({
    adminName,
    schoolName,
    loginUrl,
}: {
    adminName: string;
    schoolName: string;
    loginUrl: string;
}) {
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Portal Reactivated</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
        <tr><td style="background:linear-gradient(135deg,#059669,#047857);padding:40px 48px;text-align:center;">
          <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:800;letter-spacing:-0.5px;">Portal Reactivated</h1>
          <p style="color:#a7f3d0;margin:6px 0 0;font-size:13px;letter-spacing:0.1em;text-transform:uppercase;">Service Restored</p>
        </td></tr>
        <tr><td style="padding:48px;">
          <h2 style="color:#1e293b;font-size:22px;font-weight:700;margin:0 0 8px;">Your access has been restored 🎉</h2>
          <p style="color:#475569;font-size:15px;line-height:1.7;margin:0 0 24px;">Hi <strong>${adminName}</strong>, the suspension on the GenAlpha OMR portal for <strong>${schoolName}</strong> has been officially lifted.</p>

          <p style="color:#475569;font-size:14px;line-height:1.7;margin:0 0 24px;">You and your staff can now log in and resume using the portal normally. All of your data has been safely preserved during the suspension period.</p>

          <div style="text-align:center;margin:0 0 28px;">
            <a href="${loginUrl}" style="display:inline-block;background:linear-gradient(135deg,#059669,#047857);color:#ffffff;text-decoration:none;padding:14px 36px;border-radius:10px;font-size:14px;font-weight:700;letter-spacing:0.05em;">Log In Now →</a>
          </div>

          <p style="color:#94a3b8;font-size:12px;line-height:1.6;margin:0;">If you have any questions, please contact our support team at genalphaedtechltd@gmail.com</p>
        </td></tr>
        <tr><td style="background:#f8fafc;padding:24px 48px;border-top:1px solid #e2e8f0;text-align:center;">
          <p style="color:#94a3b8;font-size:11px;margin:0;">© ${new Date().getFullYear()} GenAlpha OMR</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function buildSchoolDeletionHtml({
    adminName,
    schoolName,
}: {
    adminName: string;
    schoolName: string;
}) {
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Portal Deleted</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
        <tr><td style="background:#0f172a;padding:40px 48px;text-align:center;">
          <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:800;letter-spacing:-0.5px;">Service Terminated</h1>
        </td></tr>
        <tr><td style="padding:48px;">
          <h2 style="color:#1e293b;font-size:22px;font-weight:700;margin:0 0 8px;">Portal permanently deleted</h2>
          <p style="color:#475569;font-size:15px;line-height:1.7;margin:0 0 24px;">Hi <strong>${adminName}</strong>, this is an automated notice that the GenAlpha OMR portal for <strong>${schoolName}</strong> has been permanently purged from our systems.</p>

          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px 20px;margin:0 0 24px;">
            <p style="color:#64748b;font-size:13px;margin:0;">All data including student records, exams, and staff profiles have been securely erased and cannot be recovered.</p>
          </div>

          <p style="color:#475569;font-size:14px;line-height:1.7;margin:0 0 24px;">If you believe this action was taken in error or if you wish to register a new school in the future, please reach out to our team.</p>
          <p style="color:#94a3b8;font-size:12px;line-height:1.6;margin:0;">Contact: genalphaedtechltd@gmail.com</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function buildNewsletterHtml({
    recipientName,
    htmlContent,
}: {
    recipientName: string;
    htmlContent: string;
}) {
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>GenAlpha OMR Update</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
        <tr><td style="background:linear-gradient(135deg,#6d28d9,#4f46e5);padding:30px 48px;text-align:left;">
          <h1 style="color:#ffffff;margin:0;font-size:20px;font-weight:800;letter-spacing:-0.5px;">GenAlpha OMR Update</h1>
        </td></tr>
        <tr><td style="padding:40px 48px;">
          <p style="color:#1e293b;font-size:15px;line-height:1.7;margin:0 0 24px;font-weight:600;">Hi ${recipientName},</p>
          
          <div style="color:#475569;font-size:15px;line-height:1.7;margin:0 0 24px;">
            ${htmlContent.replace(/\n/g, '<br/>')}
          </div>

          <hr style="border:0;border-top:1px solid #e2e8f0;margin:32px 0;" />
          <p style="color:#94a3b8;font-size:12px;line-height:1.6;margin:0;">This email was sent to you because you are an administrator of a registered school on GenAlpha OMR.</p>
        </td></tr>
        <tr><td style="background:#f8fafc;padding:24px 48px;border-top:1px solid #e2e8f0;text-align:center;">
          <p style="color:#94a3b8;font-size:11px;margin:0;">© ${new Date().getFullYear()} GenAlpha OMR · All rights reserved</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function buildProfileUpdateHtml({
    userName,
    emailChanged,
    passwordChanged,
}: {
    userName: string;
    emailChanged: boolean;
    passwordChanged: boolean;
}) {
    const changes: string[] = [];
    if (emailChanged) changes.push("Email Address");
    if (passwordChanged) changes.push("Password");
    
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Profile Updated</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
        <tr><td style="background:linear-gradient(135deg,#3b82f6,#2563eb);padding:40px 48px;text-align:center;">
          <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:800;letter-spacing:-0.5px;">Security Notice</h1>
          <p style="color:#bfdbfe;margin:6px 0 0;font-size:13px;letter-spacing:0.1em;text-transform:uppercase;">Account Update</p>
        </td></tr>
        <tr><td style="padding:48px;">
          <h2 style="color:#1e293b;font-size:22px;font-weight:700;margin:0 0 8px;">Your profile was recently updated</h2>
          <p style="color:#475569;font-size:15px;line-height:1.7;margin:0 0 24px;">Hi <strong>${userName}</strong>, this is an automated security notice to let you know that changes were recently made to your GenAlpha OMR account.</p>

          <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:24px;margin:0 0 28px;">
            <p style="color:#1e3a8a;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;margin:0 0 12px;">What was changed:</p>
            <ul style="color:#1e40af;font-size:14px;margin:0;padding-left:20px;">
              ${changes.map(change => `<li><strong>${change}</strong></li>`).join('')}
            </ul>
          </div>

          <p style="color:#475569;font-size:14px;line-height:1.7;margin:0 0 24px;">If you made these changes, you can safely ignore this email. If you did <strong>not</strong> authorize these changes, please reset your password and contact your school administrator or our support team immediately.</p>

          <p style="color:#94a3b8;font-size:12px;line-height:1.6;margin:0;">Contact Support: genalphaedtechltd@gmail.com</p>
        </td></tr>
        <tr><td style="background:#f8fafc;padding:24px 48px;border-top:1px solid #e2e8f0;text-align:center;">
          <p style="color:#94a3b8;font-size:11px;margin:0;">© ${new Date().getFullYear()} GenAlpha OMR</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Welcome email for a new Admin added by another admin
// ─────────────────────────────────────────────────────────────────────────────
export async function sendAdminWelcomeEmail({
    adminName,
    adminEmail,
    schoolName,
    subdomain,
    onboarderName,
    onboarderRole,
    tempPassword,
}: {
    adminName: string;
    adminEmail: string;
    schoolName: string;
    subdomain: string;
    onboarderName: string;
    onboarderRole: string;
    tempPassword: string;
}): Promise<EmailDispatchResult> {
    const loginUrl = `https://${subdomain}.${ROOT_DOMAIN}/login`;
    return dispatchEmail({
        to: [adminEmail],
        subject: `🛡️ Welcome to ${schoolName} Admin Portal!`,
        html: buildAdminWelcomeHtml({ adminName, schoolName, loginUrl, onboarderName, onboarderRole, tempPassword }),
        context: "sendAdminWelcomeEmail",
    });
}

function buildAdminWelcomeHtml({
    adminName,
    schoolName,
    loginUrl,
    onboarderName,
    onboarderRole,
    tempPassword,
}: {
    adminName: string;
    schoolName: string;
    loginUrl: string;
    onboarderName: string;
    onboarderRole: string;
    tempPassword: string;
}) {
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Welcome to ${schoolName} Admin Portal</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
        <!-- Header -->
        <tr><td style="background:linear-gradient(135deg,#1e3a8a,#3b82f6);padding:40px 48px;text-align:center;">
          <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:800;letter-spacing:-0.5px;">${schoolName}</h1>
          <p style="color:#93c5fd;margin:6px 0 0;font-size:13px;letter-spacing:0.1em;text-transform:uppercase;">Administrative Portal Onboarding</p>
        </td></tr>
        <!-- Body -->
        <tr><td style="padding:48px;">
          <h2 style="color:#1e293b;font-size:22px;font-weight:700;margin:0 0 8px;">Welcome, Administrator! 🛡️</h2>
          <p style="color:#475569;font-size:15px;line-height:1.7;margin:0 0 24px;">Hi <strong>${adminName}</strong>,</p>
          <p style="color:#475569;font-size:15px;line-height:1.7;margin:0 0 24px;">You have been onboarded as an administrator for <strong>${schoolName}</strong> by <strong>${onboarderName} (${onboarderRole})</strong>.</p>
          
          <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:24px;margin:0 0 28px;">
            <p style="color:#1e3a8a;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;margin:0 0 12px;">🔑 Your Portal Login Details</p>
            <p style="color:#475569;font-size:14px;margin:0 0 8px;"><strong>Login URL:</strong> <a href="${loginUrl}" style="color:#3b82f6;text-decoration:none;font-weight:600;">${loginUrl}</a></p>
            <p style="color:#475569;font-size:14px;margin:0 0 8px;"><strong>Temporary Password:</strong> <code style="font-family:monospace;font-size:15px;font-weight:700;background:#e0f2fe;padding:2px 6px;border-radius:4px;color:#0369a1;">${tempPassword}</code></p>
          </div>

          <div style="background:#fff7ed;border:1px solid #ffedd5;border-radius:12px;padding:24px;margin:0 0 28px;">
            <p style="color:#c2410c;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;margin:0 0 6px;">⚠️ Mandatory Security Step</p>
            <p style="color:#ea580c;font-size:13px;line-height:1.6;margin:0;font-weight:600;">For security purposes, you are required to change this temporary password immediately after your first login.</p>
          </div>

          <div style="text-align:center;margin:0 0 28px;">
            <a href="${loginUrl}" style="display:inline-block;background:linear-gradient(135deg,#1e3a8a,#3b82f6);color:#ffffff;text-decoration:none;padding:14px 36px;border-radius:10px;font-size:14px;font-weight:700;letter-spacing:0.05em;">Access Admin Portal →</a>
          </div>
  
          <p style="color:#94a3b8;font-size:12px;line-height:1.6;margin:0;">If you did not expect this administrative account setup, please contact the school management or GenAlpha OMR support immediately.</p>
        </td></tr>
        <!-- Footer -->
        <tr><td style="background:#f8fafc;padding:24px 48px;border-top:1px solid #e2e8f0;text-align:center;">
          <p style="color:#94a3b8;font-size:11px;margin:0;">© ${new Date().getFullYear()} GenAlpha OMR · Powered by GenAlpha OMR Engine</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}


// ─────────────────────────────────────────────────────────────────────────────
// Welcome email for a newly created OMR Examiner
// ─────────────────────────────────────────────────────────────────────────────
export async function sendExaminerWelcomeEmail({
    examinerName,
    examinerEmail,
    examinerCode,
    schoolName,
    subdomain,
    tempPassword,
}: {
    examinerName: string;
    examinerEmail: string;
    examinerCode: string;
    schoolName: string;
    subdomain: string;
    tempPassword: string;
}): Promise<EmailDispatchResult> {
    const loginUrl = `https://${subdomain}.${ROOT_DOMAIN}/login`;
    return dispatchEmail({
        to: [examinerEmail],
        subject: `📱 Your ${schoolName} OMR Examiner Account is Ready (${examinerCode})`,
        html: buildExaminerWelcomeHtml({
            examinerName,
            examinerCode,
            schoolName,
            subdomain,
            loginUrl,
            tempPassword,
        }),
        context: "sendExaminerWelcomeEmail",
    });
}

function buildExaminerWelcomeHtml({
    examinerName,
    examinerCode,
    schoolName,
    subdomain,
    loginUrl,
    tempPassword,
}: {
    examinerName: string;
    examinerCode: string;
    schoolName: string;
    subdomain: string;
    loginUrl: string;
    tempPassword: string;
}) {
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Welcome OMR Examiner</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
        <tr><td style="background:linear-gradient(135deg,#0f172a,#1d4ed8);padding:40px 48px;text-align:center;">
          <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:800;letter-spacing:-0.5px;">${schoolName}</h1>
          <p style="color:#93c5fd;margin:6px 0 0;font-size:13px;letter-spacing:0.1em;text-transform:uppercase;">GenAlpha OMR Examiner Onboarding</p>
        </td></tr>
        <tr><td style="padding:48px;">
          <h2 style="color:#1e293b;font-size:22px;font-weight:700;margin:0 0 8px;">Your Examiner Account is Active 📱</h2>
          <p style="color:#475569;font-size:15px;line-height:1.7;margin:0 0 24px;">Hi <strong>${examinerName}</strong>, you have been registered as an Authorized OMR Examiner for <strong>${schoolName}</strong>.</p>
          
          <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:24px;margin:0 0 28px;">
            <p style="color:#1e3a8a;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;margin:0 0 12px;">🔑 Mobile & Web Examiner Credentials</p>
            <p style="color:#475569;font-size:14px;margin:0 0 8px;"><strong>School Subdomain:</strong> <code style="font-family:monospace;font-weight:700;color:#1d4ed8;">${subdomain}</code> (${subdomain}.${ROOT_DOMAIN})</p>
            <p style="color:#475569;font-size:14px;margin:0 0 8px;"><strong>Examiner Code:</strong> <code style="font-family:monospace;font-size:15px;font-weight:700;background:#e0f2fe;padding:2px 6px;border-radius:4px;color:#0369a1;">${examinerCode}</code></p>
            <p style="color:#475569;font-size:14px;margin:0 0 8px;"><strong>Temporary Password:</strong> <code style="font-family:monospace;font-size:15px;font-weight:700;background:#e0f2fe;padding:2px 6px;border-radius:4px;color:#0369a1;">${tempPassword}</code></p>
            <p style="color:#475569;font-size:14px;margin:0;"><strong>Portal URL:</strong> <a href="${loginUrl}" style="color:#2563eb;text-decoration:none;font-weight:600;">${loginUrl}</a></p>
          </div>

          <div style="text-align:center;margin:0 0 28px;">
            <a href="${loginUrl}" style="display:inline-block;background:linear-gradient(135deg,#0f172a,#1d4ed8);color:#ffffff;text-decoration:none;padding:14px 36px;border-radius:10px;font-size:14px;font-weight:700;letter-spacing:0.05em;">Open Examiner Portal →</a>
          </div>
  
          <p style="color:#94a3b8;font-size:12px;line-height:1.6;margin:0;">Use these same credentials to sign in on the GenAlpha OMR Mobile Scanner app.</p>
        </td></tr>
        <tr><td style="background:#f8fafc;padding:24px 48px;border-top:1px solid #e2e8f0;text-align:center;">
          <p style="color:#94a3b8;font-size:11px;margin:0;">© ${new Date().getFullYear()} GenAlpha OMR · GenAlpha EdTech Solution LTD.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Notification email when an Admin rejects a graded OMR script for re-grading
// ─────────────────────────────────────────────────────────────────────────────
export async function sendOmrScriptRejectedEmail({
    examinerName,
    examinerEmail,
    schoolName,
    subdomain,
    examTitle,
    examCode,
    studentName,
    studentIdentifier,
    reason,
    rejectedByName,
}: {
    examinerName: string;
    examinerEmail: string;
    schoolName: string;
    subdomain: string;
    examTitle: string;
    examCode: string;
    studentName: string;
    studentIdentifier: string;
    reason: string;
    rejectedByName: string;
}): Promise<EmailDispatchResult> {
    const portalSyncUrl = `https://${subdomain}.${ROOT_DOMAIN}/examiner/sync`;
    return dispatchEmail({
        to: [examinerEmail],
        subject: `🔄 Action Required: OMR Script Rejected for Re-Grading (${examCode})`,
        html: buildOmrScriptRejectedHtml({
            examinerName,
            schoolName,
            examTitle,
            examCode,
            studentName,
            studentIdentifier,
            reason,
            rejectedByName,
            portalSyncUrl,
        }),
        context: "sendOmrScriptRejectedEmail",
    });
}

function buildOmrScriptRejectedHtml({
    examinerName,
    schoolName,
    examTitle,
    examCode,
    studentName,
    studentIdentifier,
    reason,
    rejectedByName,
    portalSyncUrl,
}: {
    examinerName: string;
    schoolName: string;
    examTitle: string;
    examCode: string;
    studentName: string;
    studentIdentifier: string;
    reason: string;
    rejectedByName: string;
    portalSyncUrl: string;
}) {
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>OMR Script Rejected for Re-Grading</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
        <tr><td style="background:linear-gradient(135deg,#b45309,#d97706);padding:36px 48px;text-align:center;">
          <h1 style="color:#ffffff;margin:0;font-size:22px;font-weight:800;letter-spacing:-0.5px;">Script Returned for Re-Grading</h1>
          <p style="color:#fde68a;margin:6px 0 0;font-size:13px;letter-spacing:0.1em;text-transform:uppercase;">${schoolName}</p>
        </td></tr>
        <tr><td style="padding:44px 48px;">
          <p style="color:#475569;font-size:15px;line-height:1.7;margin:0 0 20px;">Hi <strong>${examinerName}</strong>, an administrator (<strong>${rejectedByName}</strong>) rejected a graded OMR script and requested that you re-scan/re-grade it.</p>
          
          <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:22px;margin:0 0 24px;">
            <p style="color:#92400e;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;margin:0 0 10px;">Script Details</p>
            <p style="color:#451a03;font-size:14px;margin:0 0 6px;"><strong>Exam:</strong> ${examTitle} (<code style="font-family:monospace;">${examCode}</code>)</p>
            <p style="color:#451a03;font-size:14px;margin:0 0 6px;"><strong>Candidate:</strong> ${studentName} (<code style="font-family:monospace;">${studentIdentifier}</code>)</p>
            <p style="color:#991b1b;font-size:14px;margin:10px 0 0;"><strong>Reason:</strong> "${reason}"</p>
          </div>

          <div style="text-align:center;margin:0 0 24px;">
            <a href="${portalSyncUrl}" style="display:inline-block;background:linear-gradient(135deg,#b45309,#d97706);color:#ffffff;text-decoration:none;padding:14px 32px;border-radius:10px;font-size:14px;font-weight:700;">View Rejected Scripts Queue →</a>
          </div>
          <p style="color:#94a3b8;font-size:12px;line-height:1.6;margin:0;">Open the GenAlpha OMR Mobile App or Examiner Sync Portal, navigate to the Rejected Scripts section, and tap <strong>Re-Grade Now</strong>.</p>
        </td></tr>
        <tr><td style="background:#f8fafc;padding:20px 48px;border-top:1px solid #e2e8f0;text-align:center;">
          <p style="color:#94a3b8;font-size:11px;margin:0;">© ${new Date().getFullYear()} GenAlpha OMR · GenAlpha EdTech Solution LTD.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
