// Outgoing email. The account it is sent from is set by an admin on the
// Settings page and kept in app_settings under "mail"; the password is
// encrypted there with a key derived from JWT_SECRET, so a copy of the
// database alone does not give the mailbox away. SMTP_* variables in .env
// are used only while nothing has been saved on the page.

const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { AppSetting } = require('../models');

const MAIL_KEY = 'mail';

const keyBytes = () => crypto
  .createHash('sha256')
  .update(`${process.env.JWT_SECRET || 'doms'}:mail-settings`)
  .digest();

function encrypt(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBytes(), iv);
  const body = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), body.toString('base64')].join(':');
}

function decrypt(sealed) {
  if (!sealed) return '';
  const [v, iv, tag, body] = String(sealed).split(':');
  if (v !== 'v1') return '';
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', keyBytes(), Buffer.from(iv, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(body, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    return '';  // JWT_SECRET changed since it was saved: the password must be entered again
  }
}

const parse = (value) => {
  if (typeof value === 'string') { try { return JSON.parse(value); } catch { return {}; } }
  return value && typeof value === 'object' ? value : {};
};

// What is saved, with the password still sealed.
async function storedMail() {
  const row = await AppSetting.findByPk(MAIL_KEY);
  return row ? parse(row.value) : null;
}

// The settings to send with: saved ones, else the .env fallback.
async function mailConfig() {
  const s = await storedMail();
  if (s && s.host) {
    return {
      host: s.host,
      port: Number(s.port) || 465,
      secure: s.secure !== false,
      user: s.user || '',
      pass: decrypt(s.passwordSealed),
      fromName: s.fromName || 'GESoM Portal',
      fromEmail: s.fromEmail || s.user || '',
      source: 'settings',
    };
  }
  if (process.env.SMTP_HOST) {
    return {
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 465,
      secure: String(process.env.SMTP_SECURE || 'true') !== 'false',
      user: process.env.SMTP_USER || '',
      pass: process.env.SMTP_PASSWORD || '',
      fromName: process.env.SMTP_FROM_NAME || 'GESoM Portal',
      fromEmail: process.env.SMTP_FROM || process.env.SMTP_USER || '',
      source: 'env',
    };
  }
  return null;
}


const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// One look for every email the portal sends. Built from tables with inline
// styles, because that is what Gmail, Outlook and phone mail apps all
// render the same way. Light card on a soft background, one clear button.
function renderEmail({ preheader = '', eyebrow = '', heading, paragraphs = [], button, note = '', linkFallback = true }) {
  const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const para = paragraphs
    .map((p) => `<p style="margin:0 0 16px;font-family:${font};font-size:15px;line-height:24px;color:#3f3f46;">${esc(p)}</p>`)
    .join('');
  const cta = button ? `
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 28px;">
                <tr>
                  <td align="center" bgcolor="#2563eb" style="border-radius:12px;background:#2563eb;background-image:linear-gradient(135deg,#2563eb,#4f46e5);">
                    <a href="${esc(button.href)}" target="_blank" style="display:inline-block;padding:14px 30px;font-family:${font};font-size:15px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:12px;">${esc(button.label)} &rarr;</a>
                  </td>
                </tr>
              </table>` : '';
  const fallback = button && linkFallback ? `
              <p style="margin:0 0 6px;font-family:${font};font-size:12px;line-height:18px;color:#71717a;">Button not working? Copy this link into your browser:</p>
              <p style="margin:0 0 24px;font-family:${font};font-size:12px;line-height:18px;word-break:break-all;"><a href="${esc(button.href)}" style="color:#2563eb;text-decoration:none;">${esc(button.href)}</a></p>` : '';
  const noteBlock = note ? `
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr><td style="padding:14px 16px;background:#f4f4f5;border-radius:12px;font-family:${font};font-size:13px;line-height:20px;color:#52525b;">${esc(note)}</td></tr>
              </table>` : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(heading)}</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;-webkit-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f1f5f9;">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
          <tr>
            <td style="padding:0 8px 20px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="40" height="40" align="center" valign="middle" bgcolor="#2563eb" style="width:40px;height:40px;border-radius:12px;background:#2563eb;background-image:linear-gradient(135deg,#2563eb,#4f46e5);font-family:${font};font-size:18px;font-weight:700;color:#ffffff;">G</td>
                  <td style="padding-left:12px;font-family:${font};">
                    <div style="font-size:15px;font-weight:700;line-height:20px;color:#18181b;">GESoM</div>
                    <div style="font-size:12px;line-height:16px;color:#71717a;">Graphic Era School of Management</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background:#ffffff;border-radius:20px;border:1px solid #e4e4e7;overflow:hidden;">
              <div style="height:4px;line-height:4px;font-size:0;background:#2563eb;background-image:linear-gradient(90deg,#2563eb,#4f46e5,#9333ea);border-radius:20px 20px 0 0;">&nbsp;</div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="padding:36px 36px 32px;">
              ${eyebrow ? `<p style="margin:0 0 10px;font-family:${font};font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#4f46e5;">${esc(eyebrow)}</p>` : ''}
              <h1 style="margin:0 0 18px;font-family:${font};font-size:24px;line-height:32px;font-weight:700;color:#18181b;letter-spacing:-0.3px;">${esc(heading)}</h1>
              ${para}${cta}${fallback}${noteBlock}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:24px 16px 0;font-family:${font};font-size:12px;line-height:18px;color:#a1a1aa;">
              Graphic Era School of Management &middot; Dehradun<br>
              You received this because of an action on the GESoM student portal.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendMail({ to, subject, text, html }, override) {
  const cfg = override || await mailConfig();
  if (!cfg) throw new Error('No email account is set up. An admin can add one under Settings.');
  if (!cfg.pass && cfg.user) throw new Error('The email password is missing. Enter it again under Settings.');
  const transport = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });
  const from = cfg.fromName ? `"${cfg.fromName.replace(/"/g, '')}" <${cfg.fromEmail}>` : cfg.fromEmail;
  return transport.sendMail({ from, to, subject, text, html });
}

module.exports = { MAIL_KEY, encrypt, decrypt, storedMail, mailConfig, sendMail, renderEmail };
