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

module.exports = { MAIL_KEY, encrypt, decrypt, storedMail, mailConfig, sendMail };
