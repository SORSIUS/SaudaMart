import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

export async function confirmSignup(mailUrl, supabaseUrl, email) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const inbox = await fetch(new URL('/api/v1/messages', mailUrl), { signal: AbortSignal.timeout(5000) });
    assert.ok(inbox.ok, `Mailpit returned HTTP ${inbox.status}`);
    const { messages } = await inbox.json();
    const confirmation = messages.find(message =>
      message.Subject.toLowerCase().includes('confirm') &&
      message.To.some(recipient => recipient.Address === email)
    );
    if (!confirmation) {
      await delay(500);
      continue;
    }

    const response = await fetch(new URL(`/api/v1/message/${confirmation.ID}`, mailUrl),
      { signal: AbortSignal.timeout(5000) });
    assert.ok(response.ok, `Mailpit returned HTTP ${response.status}`);
    const message = await response.json();
    const link = message.HTML.match(/href="([^"]+)"/)?.[1]?.replaceAll('&amp;', '&');
    assert.ok(link, 'Confirmation email did not contain a link');
    const url = new URL(link);
    assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname), 'Expected a local confirmation link');
    assert.equal(url.port, supabaseUrl.port);
    assert.equal(url.pathname, '/auth/v1/verify');
    const verification = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
    assert.ok(verification.status >= 300 && verification.status < 400, 'Confirmation did not redirect');
    return;
  }
  assert.fail('Confirmation email did not arrive within 15 seconds');
}
