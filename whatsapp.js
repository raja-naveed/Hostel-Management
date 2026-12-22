// WhatsApp Business Platform (Meta Cloud API) integration.
// Docs: https://developers.facebook.com/docs/whatsapp/cloud-api

/** Pakistani numbers: 0300-1234567 -> 923001234567 */
export function normalizePhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = '92' + d.slice(1);
  else if (d.length === 10 && d.startsWith('3')) d = '92' + d;
  return d;
}

export const waConfigured = () => !!(process.env.WA_TOKEN && process.env.WA_PHONE_NUMBER_ID);

/** Click-to-chat link: opens WhatsApp with the message pre-filled (free, no API needed). */
export const waLink = (phone, body) =>
  `https://wa.me/${normalizePhone(phone)}?text=${encodeURIComponent(body)}`;

/**
 * Sends a message through the Cloud API and returns Meta's message id.
 * If WA_TEMPLATE_NAME is set, the text goes into the template's single {{1}} body variable,
 * so it can be delivered outside the 24-hour customer-service window.
 * Otherwise a plain text message is sent (only delivered inside the 24-hour window).
 */
export async function sendWhatsApp(phone, body) {
  const version = process.env.WA_API_VERSION || 'v21.0';
  const to = normalizePhone(phone);
  const tpl = process.env.WA_TEMPLATE_NAME;

  const payload = tpl
    ? {
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: {
          name: tpl,
          language: { code: process.env.WA_TEMPLATE_LANG || 'en' },
          components: [
            {
              type: 'body',
              // Template variables may not contain new lines or 4+ consecutive spaces.
              parameters: [{ type: 'text', text: body.replace(/\s*\n+\s*/g, ' • ').replace(/ {4,}/g, ' ') }],
            },
          ],
        },
      }
    : { messaging_product: 'whatsapp', to, type: 'text', text: { body, preview_url: true } };

  const res = await fetch(`https://graph.facebook.com/${version}/${process.env.WA_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WA_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `WhatsApp API error ${res.status}`);
  return data.messages?.[0]?.id || null;
}
