import type { Env } from "../types";

export type EmailProvider = "resend" | "brevo" | "fake";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailResult {
  ok: boolean;
  disabled?: boolean;
  provider?: EmailProvider | null;
  id?: string;
  error?: string;
}

interface OutboxItem extends EmailMessage {
  id: string;
  created_at: string;
}

// Local test seam only. The fake provider is selected only when
// EMAIL_PROVIDER=fake, so production never uses this in-memory outbox.
const fakeOutbox: OutboxItem[] = [];

function configuredProvider(env: Env): { provider: EmailProvider | null; apiKey: string; from: string } {
  const raw = (env.EMAIL_PROVIDER ?? "").trim().toLowerCase();
  const provider: EmailProvider | null = raw === "resend" || raw === "brevo" || raw === "fake" ? raw : null;
  const apiKey = (env.EMAIL_API_KEY ?? "").trim();
  const from = (env.EMAIL_FROM ?? "").trim();
  return { provider, apiKey, from };
}

export function emailEnabled(env: Env): boolean {
  const { provider, apiKey, from } = configuredProvider(env);
  if (!provider) return false;
  if (provider === "fake") return true;
  return Boolean(apiKey && from);
}

export function emailProvider(env: Env): EmailProvider | null {
  return configuredProvider(env).provider;
}

export function fakeEmailOutbox(to?: string): Array<EmailMessage & { id: string; created_at: string }> {
  const all = to ? fakeOutbox.filter((item) => item.to.toLowerCase() === to.toLowerCase()) : fakeOutbox;
  return all.slice(-50);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function withFrom(from: string): string {
  return from || "no-reply@sal-gate.local";
}

async function postJson(url: string, headers: Record<string, string>, body: unknown): Promise<Response> {
  return fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body)
  });
}

export async function sendEmail(env: Env, message: EmailMessage): Promise<EmailResult> {
  const { provider, apiKey, from } = configuredProvider(env);
  if (!provider) return { ok: false, disabled: true, provider: null, error: "email_not_configured" };
  if (provider !== "fake" && (!apiKey || !from)) {
    return { ok: false, disabled: true, provider, error: "email_not_configured" };
  }

  if (provider === "fake") {
    const item: OutboxItem = {
      ...message,
      id: `fake_${Date.now()}_${fakeOutbox.length + 1}`,
      created_at: new Date().toISOString()
    };
    fakeOutbox.push(item);
    if (fakeOutbox.length > 200) fakeOutbox.splice(0, fakeOutbox.length - 200);
    return { ok: true, provider, id: item.id };
  }

  try {
    if (provider === "resend") {
      const response = await postJson(
        "https://api.resend.com/emails",
        { authorization: `Bearer ${apiKey}` },
        { from: withFrom(from), to: [message.to], subject: message.subject, html: message.html, text: message.text }
      );
      const data = (await response.json().catch(() => null)) as { id?: string } | null;
      if (!response.ok) return { ok: false, provider, error: `resend_${response.status}` };
      return { ok: true, provider, id: data?.id };
    }

    const response = await postJson(
      "https://api.brevo.com/v3/smtp/email",
      { "api-key": apiKey },
      {
        sender: { name: "SAL Gate", email: withFrom(from) },
        to: [{ email: message.to }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text
      }
    );
    const data = (await response.json().catch(() => null)) as { messageId?: string } | null;
    if (!response.ok) return { ok: false, provider, error: `brevo_${response.status}` };
    return { ok: true, provider, id: data?.messageId };
  } catch (error) {
    return { ok: false, provider, error: error instanceof Error ? error.message : "network_error" };
  }
}

type MailLang = "ar" | "en" | "fr";

function mailText(lang: MailLang, kind: "verify" | "reset") {
  if (kind === "verify") {
    if (lang === "en") {
      return {
        subject: "Confirm your email at SAL Gate",
        title: "Confirm your email",
        body: "Press the button below to confirm your email address for your SAL Gate account. The link works for one hour and only once.",
        button: "Confirm email",
        ignore: "If you did not create a SAL Gate account, you can ignore this message."
      };
    }
    if (lang === "fr") {
      return {
        subject: "Confirmez votre e-mail sur SAL Gate",
        title: "Confirmer votre e-mail",
        body: "Cliquez sur le bouton ci-dessous pour confirmer l’adresse e-mail de votre compte SAL Gate. Le lien est valable une heure et ne fonctionne qu’une seule fois.",
        button: "Confirmer l’e-mail",
        ignore: "Si vous n’avez pas créé de compte SAL Gate, ignorez ce message."
      };
    }
    return {
      subject: "أكّد بريدك الإلكتروني في SAL Gate",
      title: "أكّد بريدك الإلكتروني",
      body: "اضغط الزر أدناه لتأكيد عنوان بريدك الإلكتروني في حسابك على SAL Gate. الرابط صالح لمدة ساعة واحدة ويعمل مرة واحدة فقط.",
      button: "تأكيد البريد الإلكتروني",
      ignore: "إذا لم تنشئ حسابًا على SAL Gate، يمكنك تجاهل هذه الرسالة."
    };
  }
  if (lang === "en") {
    return {
      subject: "Reset your SAL Gate password",
      title: "Reset your password",
      body: "Press the button below to choose a new password for your SAL Gate account. The link works for one hour and only once.",
      button: "Choose a new password",
      ignore: "If you did not ask for a password reset, you can ignore this message. Your password did not change."
    };
  }
  if (lang === "fr") {
    return {
      subject: "Réinitialiser votre mot de passe SAL Gate",
      title: "Réinitialiser votre mot de passe",
      body: "Cliquez sur le bouton ci-dessous pour choisir un nouveau mot de passe pour votre compte SAL Gate. Le lien est valable une heure et ne fonctionne qu’une seule fois.",
      button: "Choisir un nouveau mot de passe",
      ignore: "Si vous n’avez pas demandé cette réinitialisation, ignorez ce message. Votre mot de passe n’a pas changé."
    };
  }
  return {
    subject: "إعادة تعيين كلمة المرور في SAL Gate",
    title: "إعادة تعيين كلمة المرور",
    body: "اضغط الزر أدناه لاختيار كلمة مرور جديدة لحسابك على SAL Gate. الرابط صالح لمدة ساعة واحدة ويعمل مرة واحدة فقط.",
    button: "اختيار كلمة مرور جديدة",
    ignore: "إذا لم تطلب إعادة تعيين كلمة المرور، يمكنك تجاهل هذه الرسالة. لم تتغير كلمة المرور."
  };
}

export function buildAccountEmail(
  lang: MailLang,
  kind: "verify" | "reset",
  link: string,
  to: string
): EmailMessage {
  const copy = mailText(lang, kind);
  const safeLink = escapeHtml(link);
  const html = `<!doctype html>
<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">
<body style="margin:0;background:#141311;color:#f4efe4;font-family:Georgia,'Times New Roman',serif;padding:32px 16px;">
  <div style="max-width:560px;margin:0 auto;background:#1d1b18;border:1px solid #3a352d;border-radius:14px;padding:32px;">
    <p style="margin:0 0 20px;font-size:13px;letter-spacing:.08em;color:#d8b566;">SAL GATE</p>
    <h1 style="margin:0 0 16px;font-size:26px;font-weight:500;">${escapeHtml(copy.title)}</h1>
    <p style="margin:0 0 24px;line-height:1.8;color:#ded7c8;">${escapeHtml(copy.body)}</p>
    <p style="margin:0 0 24px;"><a href="${safeLink}" style="display:inline-block;background:#d8b566;color:#1b1813;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:700;">${escapeHtml(copy.button)}</a></p>
    <p style="margin:0 0 12px;font-size:12px;line-height:1.7;color:#a69e8e;word-break:break-all;">${safeLink}</p>
    <p style="margin:0;font-size:12px;line-height:1.7;color:#a69e8e;">${escapeHtml(copy.ignore)}</p>
  </div>
</body>
</html>`;
  const text = `${copy.title}\n\n${copy.body}\n\n${copy.button}: ${link}\n\n${copy.ignore}\n`;
  return { to, subject: copy.subject, html, text };
}
