// The admin Settings page. For now: the email account the portal sends
// from (password-reset links and anything else that mails people).

const { AppSetting } = require('../models');
const { MAIL_KEY, encrypt, decrypt, storedMail, sendMail, renderEmail } = require('../utils/mailer');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Never sends the password back — only whether one is saved.
const publicMail = (s) => ({
  host: s?.host || '',
  port: s?.port || 465,
  secure: s ? s.secure !== false : true,
  user: s?.user || '',
  fromName: s?.fromName || 'GESoM Portal',
  fromEmail: s?.fromEmail || '',
  passwordSet: !!(s && s.passwordSealed && decrypt(s.passwordSealed)),
  configured: !!(s && s.host),
});

function readMailBody(body, existing) {
  const host = String(body.host || '').trim().toLowerCase().slice(0, 255);
  const port = parseInt(body.port, 10);
  const user = String(body.user || '').trim().slice(0, 255);
  const fromEmail = String(body.fromEmail || user).trim().slice(0, 255);
  const fromName = String(body.fromName || '').trim().replace(/["<>\r\n]/g, '').slice(0, 120);
  const password = typeof body.password === 'string' ? body.password : '';

  if (!/^[a-z0-9.-]+$/.test(host)) return { error: 'Enter the mail server, e.g. smtp.hostinger.com' };
  if (!Number.isInteger(port) || port < 1 || port > 65535) return { error: 'Enter a port number, e.g. 465' };
  if (!EMAIL.test(user)) return { error: 'The username is the full email address' };
  if (!EMAIL.test(fromEmail)) return { error: 'The "from" address must be an email address' };
  if (!password && !(existing && existing.passwordSealed)) return { error: 'Enter the email password' };

  return {
    value: {
      host,
      port,
      secure: body.secure !== false,
      user,
      fromName,
      fromEmail,
      // Left blank on the page means "keep the saved one".
      passwordSealed: password ? encrypt(password) : existing.passwordSealed,
    },
  };
}

module.exports = {
  // GET /api/settings/mail
  getMail: async (req, res) => {
    try {
      res.json({ mail: publicMail(await storedMail()) });
    } catch (err) {
      console.error('settings.getMail error:', err);
      res.status(500).json({ message: 'Failed to load the email settings' });
    }
  },

  // PUT /api/settings/mail
  saveMail: async (req, res) => {
    try {
      const existing = await storedMail();
      const { value, error } = readMailBody(req.body || {}, existing);
      if (error) return res.status(400).json({ message: error });
      const [row] = await AppSetting.findOrCreate({
        where: { key: MAIL_KEY },
        defaults: { key: MAIL_KEY, value, updatedBy: req.user.id },
      });
      await row.update({ value, updatedBy: req.user.id });
      res.json({ message: 'Email settings saved', mail: publicMail(value) });
    } catch (err) {
      console.error('settings.saveMail error:', err);
      res.status(500).json({ message: 'Failed to save the email settings' });
    }
  },

  // POST /api/settings/mail/test — sends one email with what is on the
  // page (saved or not), so a wrong password shows up before it is saved.
  testMail: async (req, res) => {
    const to = String(req.body?.to || req.user.email || '').trim();
    if (!EMAIL.test(to)) return res.status(400).json({ message: 'Enter an address to send the test to' });
    try {
      const existing = await storedMail();
      const { value, error } = readMailBody(req.body || {}, existing);
      if (error) return res.status(400).json({ message: error });
      await sendMail({
        to,
        subject: 'Test email from the GESoM portal',
        text: 'This is a test. If you can read it, the portal can send email — password-reset links included.',
        html: renderEmail({
          preheader: 'Your GESoM portal can send email.',
          eyebrow: 'Email settings',
          heading: 'It works',
          paragraphs: [
            `This test was sent from ${value.fromEmail} using the settings on the portal's Settings page.`,
            'Password-reset links and other portal emails will now arrive looking like this.',
          ],
          note: `Sent by ${req.user.email || 'an admin'} from Admin → Settings.`,
        }),
      }, {
        host: value.host, port: value.port, secure: value.secure,
        user: value.user, pass: decrypt(value.passwordSealed),
        fromName: value.fromName, fromEmail: value.fromEmail,
      });
      res.json({ message: `Test email sent to ${to}` });
    } catch (err) {
      console.error('settings.testMail error:', err.message);
      const reason = /auth|535|credentials/i.test(err.message)
        ? 'the mail server refused the username or password'
        : /ENOTFOUND|EAI_AGAIN/.test(err.message)
          ? 'that mail server could not be found'
          : /timeout|ETIMEDOUT|ECONNREFUSED/i.test(err.message)
            ? 'the mail server did not answer — check the port and security setting'
            : err.message;
      res.status(400).json({ message: `Could not send: ${reason}` });
    }
  },
};
