import { rotatePushSubscriptionEndpoint } from '@taomenu/db';
import { z } from 'zod';
import { badRequest, unauthorized } from '@/lib/api-error';
import { getDb } from '@/lib/db';
import { requireUserId } from '@/lib/session';
import { getTerminalSession } from '@/lib/terminal-session';

const bodySchema = z.object({
  oldEndpoint: z.string().url().nullable().optional(),
  subscription: z.object({
    endpoint: z.string().url(),
    keys: z.object({
      p256dh: z.string().min(1),
      auth: z.string().min(1),
    }),
  }),
});

export async function POST(request: Request) {
  const userId = await requireUserId();
  if (!userId) {
    return unauthorized();
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest('Invalid JSON');
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message ?? 'Invalid body');
  }

  const terminal = await getTerminalSession(userId);
  const result = await rotatePushSubscriptionEndpoint(getDb(), {
    userId,
    terminalId: terminal?.device.id ?? null,
    oldEndpoint: parsed.data.oldEndpoint ?? null,
    endpoint: parsed.data.subscription.endpoint,
    p256dhKey: parsed.data.subscription.keys.p256dh,
    authKey: parsed.data.subscription.keys.auth,
  });

  return Response.json(result);
}
