export const runtime = "nodejs";

type Body = {
  to?: string;
  subject?: string;
  text?: string;
  html?: string;
};

function clampText(input: string, maxLen: number) {
  const s = (input ?? "").trim();
  if (s.length <= maxLen) return s;
  return s.slice(0, Math.max(0, maxLen - 1)).trimEnd() + "…";
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Body;
  const to = String(body.to ?? "").trim();
  const subject = clampText(String(body.subject ?? ""), 160);
  const text = String(body.text ?? "");
  const html = String(body.html ?? "").trim();

  if (!to) return Response.json({ error: "Destinataire manquant." }, { status: 400 });
  if (!subject) return Response.json({ error: "Sujet manquant." }, { status: 400 });
  if (!text.trim() && !html) {
    return Response.json({ error: "Corps du message manquant." }, { status: 400 });
  }

  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || "587");
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user;

  if (!host || !from) {
    return Response.json(
      {
        error:
          "Envoi e‑mail non configuré. Renseigne SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS/SMTP_FROM dans .env.local.",
      },
      { status: 501 }
    );
  }

  const nodemailer = await import("nodemailer");
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: false,
    ...(user && pass ? { auth: { user, pass } } : {}),
  });

  try {
    await transporter.sendMail({
      from,
      to,
      subject,
      ...(text.trim() ? { text } : {}),
      ...(html ? { html } : {}),
    });
    return Response.json({ ok: true }, { status: 200 });
  } catch {
    return Response.json({ error: "Erreur SMTP lors de l’envoi." }, { status: 502 });
  }
}

