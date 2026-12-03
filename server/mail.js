// Envío de correos con la API de Zoho ZeptoMail.
// https://www.zoho.com/zeptomail/help/api/email-sending.html
const API = (process.env.ZEPTOMAIL_API_URL || 'https://api.zeptomail.com/v1.1/email').trim();

function tokenHeader() {
  const t = (process.env.ZEPTOMAIL_TOKEN || '').trim();
  if (!t) return '';
  // Acepta el token con o sin el prefijo que muestra la consola de ZeptoMail.
  return /^Zoho-enczapikey\s/i.test(t) ? t : 'Zoho-enczapikey ' + t;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function enviarEnlace(email, enlace) {
  const auth = tokenHeader();
  if (!auth || !process.env.MAIL_FROM) {
    console.warn('[mail] ZeptoMail no configurado. Enlace de acceso para', email, '→', enlace);
    return { ok: false, motivo: 'no-configurado' };
  }
  const app = 'Constructor Express de Micro-Innovación';
  const html = `<!doctype html><html><body style="margin:0;background:#f6f6f6;font-family:Arial,Helvetica,sans-serif;color:#141414">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border-radius:18px;overflow:hidden" cellpadding="0" cellspacing="0">
    <tr><td style="background:#077040;color:#ffffff;padding:22px 26px;font-size:22px;font-weight:bold">${esc(app)}</td></tr>
    <tr><td style="padding:24px 26px;font-size:16px;line-height:1.5">
      <p style="margin:0 0 16px">Hola. Usa este botón para entrar y seguir armando tu ficha de micro-innovación.</p>
      <p style="margin:0 0 22px"><a href="${esc(enlace)}" style="display:inline-block;background:#E8522A;color:#141414;text-decoration:none;font-weight:bold;padding:14px 24px;border-radius:30px">Entrar al constructor</a></p>
      <p style="margin:0 0 8px;font-size:14px;color:#55605A">El enlace sirve una sola vez y vence en ${Number(process.env.LOGIN_TTL_MIN || 30)} minutos.</p>
      <p style="margin:0;font-size:13px;color:#55605A;word-break:break-all">Si el botón no funciona, copia esta dirección: ${esc(enlace)}</p>
      <p style="margin:18px 0 0;font-size:13px;color:#55605A">Si no pediste este correo, ignóralo.</p>
    </td></tr>
  </table></td></tr></table></body></html>`;
  const body = {
    from: { address: process.env.MAIL_FROM, name: process.env.MAIL_FROM_NAME || 'Futuro Rural' },
    to: [{ email_address: { address: email } }],
    subject: 'Tu enlace de acceso al Constructor de Micro-Innovación',
    htmlbody: html,
    textbody: 'Entra al Constructor de Micro-Innovación con este enlace (vence pronto y sirve una sola vez): ' + enlace
  };
  const r = await fetch(API, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: auth },
    body: JSON.stringify(body)
  });
  if (!r.ok) {
    const txt = await r.text().catch(() => '');
    console.error('[mail] ZeptoMail respondió', r.status, txt.slice(0, 500));
    return { ok: false, motivo: 'error-api' };
  }
  return { ok: true };
}
