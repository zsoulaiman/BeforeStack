import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.hostinger.com',
  port: Number.parseInt(process.env.SMTP_PORT || '465', 10),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASSWORD,
  },
});

interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export async function sendEmail(options: SendEmailOptions): Promise<boolean> {
  try {
    const fromName = process.env.SMTP_FROM_NAME || 'PiSales';
    const fromEmail = process.env.SMTP_FROM || process.env.SMTP_USER;

    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text || options.html.replace(/<[^>]*>/g, ''),
    });

    console.log(`Email sent successfully to ${options.to}`);
    return true;
  } catch (error) {
    console.error('Failed to send email:', error);
    return false;
  }
}

export async function sendVerificationEmail(
  email: string,
  name: string,
  verificationCode: string
): Promise<boolean> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://psales.ismena.me';
  const verifyUrl = `${appUrl}/verify-email?token=${encodeURIComponent(verificationCode)}&email=${encodeURIComponent(email)}`;

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Verify Your Email - PiSales</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0a0a0a; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="max-width: 600px; width: 100%; border-collapse: collapse;">
          <!-- Header -->
          <tr>
            <td style="text-align: center; padding-bottom: 30px;">
              <h1 style="color: #F97316; font-size: 32px; margin: 0;">PiSales</h1>
              <p style="color: #6b7280; font-size: 14px; margin: 10px 0 0 0;">AI-Powered Cloud Architecture Platform</p>
            </td>
          </tr>
          
          <!-- Main Content -->
          <tr>
            <td style="background-color: #141414; border-radius: 12px; padding: 40px; border: 1px solid #333;">
              <h2 style="color: #ffffff; font-size: 24px; margin: 0 0 20px 0;">Welcome, ${name}!</h2>
              
              <p style="color: #9ca3af; font-size: 16px; line-height: 1.6; margin: 0 0 25px 0;">
                Thank you for signing up for PiSales. To complete your registration and start designing cloud architectures with Diana AI, please verify your email address.
              </p>
              
              <p style="color: #9ca3af; font-size: 16px; line-height: 1.6; margin: 0 0 10px 0;">
                Your verification code is:
              </p>
              
              <!-- Verification Code Box -->
              <div style="background-color: #1a1a1a; border: 2px solid #F97316; border-radius: 8px; padding: 20px; text-align: center; margin: 20px 0;">
                <span style="color: #F97316; font-size: 32px; font-weight: bold; letter-spacing: 4px; font-family: monospace;">${verificationCode}</span>
              </div>
              
              <p style="color: #6b7280; font-size: 14px; margin: 20px 0;">
                Or click the button below to verify automatically:
              </p>
              
              <!-- CTA Button -->
              <table role="presentation" style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td align="center" style="padding: 20px 0;">
                    <a href="${verifyUrl}" style="display: inline-block; background-color: #F97316; color: #ffffff; font-size: 16px; font-weight: 600; text-decoration: none; padding: 14px 32px; border-radius: 8px;">
                      Verify Email Address
                    </a>
                  </td>
                </tr>
              </table>
              
              <p style="color: #6b7280; font-size: 14px; line-height: 1.6; margin: 25px 0 0 0;">
                This verification code will expire in <strong style="color: #ffffff;">24 hours</strong>.
              </p>
              
              <p style="color: #6b7280; font-size: 14px; line-height: 1.6; margin: 15px 0 0 0;">
                If you didn't create an account with PiSales, you can safely ignore this email.
              </p>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td style="text-align: center; padding: 30px 20px;">
              <p style="color: #6b7280; font-size: 12px; margin: 0;">
                &copy; ${new Date().getFullYear()} PiSales. All rights reserved.
              </p>
              <p style="color: #4b5563; font-size: 11px; margin: 10px 0 0 0;">
                This is an automated message from PiSales. Please do not reply to this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;

  const text = `
Welcome to PiSales, ${name}!

Thank you for signing up. To complete your registration, please verify your email address.

Your verification code is: ${verificationCode}

Or visit this link to verify: ${verifyUrl}

This code will expire in 24 hours.

If you didn't create an account with PiSales, you can safely ignore this email.

- The PiSales Team
  `;

  return sendEmail({
    to: email,
    subject: 'Verify Your Email - PiSales',
    html,
    text,
  });
}

export async function sendPasswordResetEmail(
  email: string,
  name: string,
  resetToken: string
): Promise<boolean> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://psales.ismena.me';
  const resetUrl = `${appUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reset Your Password - PiSales</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0a0a0a; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="max-width: 600px; width: 100%; border-collapse: collapse;">
          <tr>
            <td style="text-align: center; padding-bottom: 30px;">
              <h1 style="color: #F97316; font-size: 32px; margin: 0;">PiSales</h1>
            </td>
          </tr>
          <tr>
            <td style="background-color: #141414; border-radius: 12px; padding: 40px; border: 1px solid #333;">
              <h2 style="color: #ffffff; font-size: 24px; margin: 0 0 20px 0;">Password Reset Request</h2>
              
              <p style="color: #9ca3af; font-size: 16px; line-height: 1.6; margin: 0 0 25px 0;">
                Hi ${name}, we received a request to reset your password. Click the button below to create a new password.
              </p>
              
              <table role="presentation" style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td align="center" style="padding: 20px 0;">
                    <a href="${resetUrl}" style="display: inline-block; background-color: #F97316; color: #ffffff; font-size: 16px; font-weight: 600; text-decoration: none; padding: 14px 32px; border-radius: 8px;">
                      Reset Password
                    </a>
                  </td>
                </tr>
              </table>
              
              <p style="color: #6b7280; font-size: 14px; line-height: 1.6; margin: 25px 0 0 0;">
                This link will expire in <strong style="color: #ffffff;">1 hour</strong>.
              </p>
              
              <p style="color: #6b7280; font-size: 14px; line-height: 1.6; margin: 15px 0 0 0;">
                If you didn't request a password reset, you can safely ignore this email.
              </p>
            </td>
          </tr>
          <tr>
            <td style="text-align: center; padding: 30px 20px;">
              <p style="color: #6b7280; font-size: 12px; margin: 0;">
                &copy; ${new Date().getFullYear()} PiSales. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;

  return sendEmail({
    to: email,
    subject: 'Reset Your Password - PiSales',
    html,
  });
}
