import nodemailer from "nodemailer";

import { getSiteUrl } from "@/lib/env";

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
};

export type SendEmailResult = {
  ok: boolean;
  mode: "sent" | "dry_run" | "skipped";
  messageId?: string;
  error?: string;
};

export type EmailTransportMode = "gmail" | "dry_run";

/** Resolve transport: dry-run unless Gmail creds exist and EMAIL_DRY_RUN is not set. */
export function getEmailTransportMode(): EmailTransportMode {
  const dry =
    process.env.EMAIL_DRY_RUN === "1" ||
    process.env.EMAIL_DRY_RUN?.toLowerCase() === "true";
  if (dry) return "dry_run";

  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.trim();
  if (!user || !pass) return "dry_run";
  return "gmail";
}

/**
 * League email sender. Wrapped so we can swap to Resend later.
 * Without Gmail env (or with EMAIL_DRY_RUN=true), logs the message and returns dry_run.
 */
export async function sendEmail(
  input: SendEmailInput,
): Promise<SendEmailResult> {
  const recipients = Array.isArray(input.to) ? input.to : [input.to];
  const cleaned = recipients
    .map((r) => r.trim().toLowerCase())
    .filter((r) => r.length > 0);

  if (!cleaned.length) {
    return { ok: false, mode: "skipped", error: "No recipients." };
  }

  const mode = getEmailTransportMode();
  const from =
    process.env.GMAIL_USER?.trim() ||
    `Kon Su Ming Dynasty <noreply@${new URL(getSiteUrl()).hostname}>`;

  if (mode === "dry_run") {
    console.info("[email:dry-run]", {
      from,
      to: cleaned,
      subject: input.subject,
      text: input.text,
    });
    return {
      ok: true,
      mode: "dry_run",
      messageId: `dry-run-${Date.now()}`,
    };
  }

  const user = process.env.GMAIL_USER!.trim();
  const pass = process.env.GMAIL_APP_PASSWORD!.trim();

  try {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user, pass },
    });

    const info = await transporter.sendMail({
      from: `Kon Su Ming Dynasty <${user}>`,
      to: cleaned.join(", "),
      subject: input.subject,
      text: input.text,
      html: input.html ?? undefined,
    });

    return {
      ok: true,
      mode: "sent",
      messageId: info.messageId,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Email send failed.";
    console.error("[email:error]", message);
    return { ok: false, mode: "sent", error: message };
  }
}

export function absoluteSiteLink(href: string | null | undefined): string {
  const base = getSiteUrl();
  if (!href) return base;
  if (href.startsWith("http://") || href.startsWith("https://")) return href;
  return `${base}${href.startsWith("/") ? href : `/${href}`}`;
}
