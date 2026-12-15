/**
 * POST /api/send-invite — emails an invitation through Resend. The invite itself
 * (the Users row) is written by the app; this only sends the email.
 */
import type { CampFunction } from '../lib/env';
import { requireMember } from '../lib/caller';
import { esc, json } from '../lib/http';

const APP_URL = 'https://camp.themichaelwarren.com';

export const onRequestPost: CampFunction = async ({ request, env }) => {
  const caller = await requireMember(request, env);
  if ('response' in caller) return caller.response;

  const body = await request.json() as { email: string; name?: string; role: 'camper' | 'visitor' };
  if (!body.email?.trim()) return json({ error: 'Email is required' }, { status: 400 });

  // Email not configured: succeed quietly so the invite still works
  if (!env.RESEND_API_KEY) return json({ message: 'Email skipped (no RESEND_API_KEY configured)' });

  const isVisitor = body.role === 'visitor';
  const roleLabel = isVisitor ? 'Visitor Pass' : 'Full Camper';
  const greeting = body.name ? `Hi ${esc(body.name)}` : 'Hi there';
  const html = `
<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <div style="max-width:520px;margin:40px auto;background:#fff;border-radius:24px;border:1px solid #e2e8f0;overflow:hidden;">
    <div style="background:linear-gradient(135deg,#4f46e5,#6366f1);padding:32px;text-align:center;">
      <h1 style="margin:0;font-size:28px;color:#fff;font-weight:800;">Camp</h1>
      <p style="margin:8px 0 0;font-size:14px;color:rgba(255,255,255,0.8);">Songwriter Toolkit</p>
    </div>
    <div style="padding:32px;">
      <p style="color:#475569;font-size:16px;line-height:1.6;margin:0 0 16px;">${greeting},</p>
      <p style="color:#475569;font-size:16px;line-height:1.6;margin:0 0 24px;">
        You've been invited to join <strong>Camp</strong> as a <strong>${esc(roleLabel)}</strong>.
        ${isVisitor
          ? 'As a visitor, you can browse all songs, assignments, and camper profiles, and leave comments and reactions.'
          : 'As a full camper, you have full access to submit songs, create prompts, give BOCAs, and more.'}
      </p>
      <div style="text-align:center;margin:32px 0;">
        <a href="${APP_URL}" style="display:inline-block;background:#4f46e5;color:#fff;padding:14px 32px;border-radius:12px;text-decoration:none;font-weight:700;font-size:16px;">
          Sign in to Camp
        </a>
      </div>
      <p style="color:#94a3b8;font-size:13px;line-height:1.5;margin:0;">
        Sign in with your Google account (<strong>${esc(body.email)}</strong>) to get started.
      </p>
    </div>
  </div>
</body>
</html>`;

  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'Camp <camp@themichaelwarren.com>',
      // A reply reaches whoever sent the invite (their address is verified from their sign-in)
      reply_to: caller.email,
      to: [body.email],
      subject: isVisitor ? `You've got a Visitor Pass for Camp` : `You're invited to join Camp`,
      html,
    }),
  });
  if (!resp.ok) return json({ error: 'Failed to send email', details: await resp.text() }, { status: 502 });

  return json(await resp.json());
};
