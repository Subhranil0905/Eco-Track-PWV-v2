// Server-only push sender. Uses @block65/webcrypto-web-push (Workers compatible).
import { buildPushPayload, type PushMessage } from "@block65/webcrypto-web-push";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

type PushPayload = { title: string; body: string; url?: string; tag?: string };

export async function sendPushToUser(
  userId: string,
  payload: PushPayload,
): Promise<{ sent: number; failed: number }> {
  const subject = process.env.VAPID_SUBJECT || "mailto:hello@ecotrack.app";
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    console.warn("[push] VAPID keys not configured; skipping send");
    return { sent: 0, failed: 0 };
  }

  const { data: subs } = await supabaseAdmin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId);

  if (!subs || subs.length === 0) return { sent: 0, failed: 0 };

  const message: PushMessage = {
    data: JSON.stringify(payload),
    options: { ttl: 60 * 60 * 24, urgency: "normal" },
  };

  let sent = 0;
  let failed = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        const req = await buildPushPayload(
          message,
          { endpoint: s.endpoint, expirationTime: null, keys: { p256dh: s.p256dh, auth: s.auth } },
          { subject, publicKey, privateKey },
        );
        const res = await fetch(s.endpoint, {
          method: req.method,
          headers: req.headers,
          body: req.body as BodyInit,
        });
        if (res.ok || res.status === 201) {
          sent++;
        } else if (res.status === 404 || res.status === 410) {
          // Stale endpoint — clean it up
          await supabaseAdmin.from("push_subscriptions").delete().eq("id", s.id);
          failed++;
        } else {
          failed++;
          console.warn("[push] send failed", res.status, await res.text().catch(() => ""));
        }
      } catch (e) {
        failed++;
        console.warn("[push] error", (e as Error).message);
      }
    }),
  );
  return { sent, failed };
}
