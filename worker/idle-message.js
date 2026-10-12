import { DEFAULT_IDLE_MESSAGE, MAX_IDLE_MESSAGE_LENGTH } from '../shared/idle-message.js';

const json = value => Response.json(value, { headers: { 'cache-control': 'private, no-store' } });
const invalid = () => Object.assign(new Error('Enter an idle message of 1–80 characters.'), { status: 400 });

export async function idleMessageRoute(request, env, user) {
  if (request.method === 'GET') {
    const row = await env.DB.prepare('SELECT idle_message FROM display_settings WHERE user_id = ?').bind(user).first();
    return json({ message: row?.idle_message ?? DEFAULT_IDLE_MESSAGE });
  }
  if (request.method !== 'PUT') return new Response('Not found.', { status: 404 });
  const raw = await request.text();
  if (raw.length > 2000) throw invalid();
  let input;
  try { input = JSON.parse(raw); } catch { throw invalid(); }
  if (typeof input?.message !== 'string' || !input.message.trim() || input.message.length > MAX_IDLE_MESSAGE_LENGTH) throw invalid();
  const message = input.message.trim();
  await env.DB.prepare('INSERT INTO display_settings(user_id,idle_message) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET idle_message = excluded.idle_message').bind(user, message).run();
  return json({ message });
}
