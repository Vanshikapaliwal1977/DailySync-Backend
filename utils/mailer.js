const nodemailer = require('nodemailer');

let cachedTransporter = null;

/**
 * Checks whether required SMTP environment variables are configured.
 */
const isSmtpConfigured = () =>
  Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

const getTransporter = () => {
  if (cachedTransporter) {
    return cachedTransporter;
  }

  if (!isSmtpConfigured()) {
    throw new Error('SMTP email service is not configured.');
  }

  const host = String(process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = String(process.env.SMTP_USER || '').trim();
  const rawPass = String(process.env.SMTP_PASS || '').trim();
  const pass = host.includes('gmail.com') ? rawPass.replace(/\s+/g, '') : rawPass;

  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  return cachedTransporter;
};

/**
 * Sends a 6-digit password reset OTP email to the user.
 */
const sendPasswordResetOtp = async ({ to, name, otp }) => {
  const transporter = getTransporter();
  const from = process.env.EMAIL_FROM || `DailySync <${process.env.SMTP_USER}>`;
  const greetingName = name ? name.split(' ')[0] : 'there';

  await transporter.sendMail({
    from,
    to,
    subject: 'Your DailySync password reset code',
    text: `Hi ${greetingName},\n\nYour DailySync password reset code is: ${otp}\n\nThis code expires in 10 minutes. If you did not request a password reset, you can safely ignore this email.\n`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #fbf3ee; padding: 32px 16px; color: #3a2c29;">
        <div style="max-width: 440px; margin: 0 auto; background: #ffffff; border: 1px solid #eee2dc; border-radius: 24px; padding: 28px;">
          <p style="margin: 0 0 12px; font-size: 14px; font-weight: 700; color: #c8582e;">dailysync</p>
          <h1 style="margin: 0 0 10px; font-size: 20px; font-weight: 800; color: #3a2c29;">Reset your password</h1>
          <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.5; color: #5f504c;">
            Hi ${greetingName}, use the 6-digit verification code below to reset your DailySync password:
          </p>
          <div style="background: #fbf3ee; border: 1px solid #eee2dc; border-radius: 16px; padding: 16px; text-align: center; margin-bottom: 20px;">
            <span style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #3a2c29;">
              ${otp}
            </span>
          </div>
          <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #8c7a74;">
            This code expires in <strong>10 minutes</strong>. If you didn&apos;t request this, you can safely ignore this email.
          </p>
        </div>
      </div>
    `,
  });
};

module.exports = {
  isSmtpConfigured,
  sendPasswordResetOtp,
};

