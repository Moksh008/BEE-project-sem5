import nodemailer from 'nodemailer';

type EmailProvider = 'smtp';

interface MailPayload {
  fromName: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

function hasSmtpCredentials(): boolean {
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  return Boolean(user && pass && !user.includes('your_') && !pass.includes('your_'));
}

/** Returns the active email provider ('smtp' when configured, otherwise null). */
export function getActiveEmailProvider(): EmailProvider | null {
  return hasSmtpCredentials() ? 'smtp' : null;
}

/** Checks whether Nodemailer SMTP credentials are configured. */
export function isEmailConfigured(): boolean {
  return hasSmtpCredentials();
}

function senderAddress(): string {
  const configured = (
    process.env.SMTP_FROM ||
    process.env.EMAIL_FROM ||
    process.env.SMTP_USER ||
    ''
  ).trim();
  return configured && !configured.includes('your_') ? configured : 'no-reply@quizmaster.edu';
}

function createTransporter() {
  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user: (process.env.SMTP_USER || '').trim(),
      pass: (process.env.SMTP_PASS || '').trim(),
    },
  });
}

async function dispatchEmail(
  payload: MailPayload,
  label: string
): Promise<{ sent: boolean; reason?: string }> {
  if (!isEmailConfigured()) {
    return {
      sent: false,
      reason: 'SMTP email service is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS in server/.env.',
    };
  }

  try {
    const transporter = createTransporter();
    await transporter.sendMail({
      from: `"${payload.fromName}" <${senderAddress()}>`,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
    return { sent: true };
  } catch (error) {
    const message = (error as Error).message || 'SMTP delivery error';
    console.warn(`${label} send failed (smtp):`, message);
    return { sent: false, reason: 'Unable to send email via SMTP right now. Please try again later.' };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Sends a 6-digit email verification OTP to complete new account registration. */
export async function sendRegistrationOtpEmail(
  to: string,
  name: string,
  otp: string
): Promise<{ sent: boolean; reason?: string }> {
  const safeName = escapeHtml(name);
  return dispatchEmail(
    {
      fromName: 'QuizMaster Verification',
      to,
      subject: `${otp} is your QuizMaster Registration OTP`,
      text: `Hi ${name},\n\nUse this 6-digit verification code to complete your QuizMaster registration: ${otp}\nThis code expires in 10 minutes. Do not share it with anyone.\n\nQuizMaster Platform`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 3px solid #000; border-radius: 12px; background: #fdfbf7;">
          <h2 style="margin-top: 0; color: #111;">Verify Your Email Address</h2>
          <p style="font-size: 15px; color: #222;">Hi ${safeName}, enter the 6-digit verification code below to finish creating your QuizMaster account:</p>
          <div style="margin: 20px 0; padding: 16px; text-align: center; background: #86efac; border: 3px solid #000; border-radius: 8px; font-size: 30px; font-weight: 900; letter-spacing: 6px;">
            ${otp}
          </div>
          <p style="font-size: 13px; color: #555;">This OTP expires in 10 minutes. If you did not sign up for QuizMaster, you can safely ignore this email.</p>
        </div>
      `,
    },
    'Registration OTP email'
  );
}

/** Sends a welcome email after a user completes registration verification. */
export async function sendWelcomeEmail(
  to: string,
  name: string
): Promise<{ sent: boolean; reason?: string }> {
  const safeName = escapeHtml(name);
  return dispatchEmail(
    {
      fromName: 'QuizMaster Platform',
      to,
      subject: 'Welcome to QuizMaster Platform!',
      text: `Hi ${name},\n\nWelcome to QuizMaster! Your email is verified and your account is active.\nYou can sign in with your password or email OTP, take timed subject quizzes, generate AI quizzes from your notes, and track your rank on the live leaderboard.\n\nBest regards,\nQuizMaster Team`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 3px solid #000; border-radius: 12px; background: #fdfbf7;">
          <h2 style="margin-top: 0; color: #111;">Welcome to QuizMaster, ${safeName}!</h2>
          <p style="font-size: 15px; line-height: 1.6; color: #222;">
            Your email has been verified and your account is ready.
          </p>
          <p style="font-size: 15px; line-height: 1.6; color: #222;">
            You can now sign in using <strong>Email OTP</strong> or your password, attempt timed quizzes, generate custom AI quizzes from lecture notes, and track your performance live.
          </p>
          <p style="margin-top: 24px; font-size: 13px; color: #555;">QuizMaster Platform • BEE Semester 5 Project</p>
        </div>
      `,
    },
    'Welcome email'
  );
}

/** Sends a 6-digit one-time login passcode to the user's email address. */
export async function sendLoginOtpEmail(
  to: string,
  name: string,
  otp: string
): Promise<{ sent: boolean; reason?: string }> {
  const safeName = escapeHtml(name);
  return dispatchEmail(
    {
      fromName: 'QuizMaster Security',
      to,
      subject: `${otp} is your QuizMaster Login OTP`,
      text: `Hi ${name},\n\nYour one-time login passcode (OTP) is: ${otp}\nThis code expires in 10 minutes. Do not share it with anyone.\n\nQuizMaster Platform`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 3px solid #000; border-radius: 12px; background: #fdfbf7;">
          <h2 style="margin-top: 0; color: #111;">Your QuizMaster Login OTP</h2>
          <p style="font-size: 15px; color: #222;">Hi ${safeName}, use the one-time passcode below to complete your sign-in:</p>
          <div style="margin: 20px 0; padding: 16px; text-align: center; background: #fde047; border: 3px solid #000; border-radius: 8px; font-size: 30px; font-weight: 900; letter-spacing: 6px;">
            ${otp}
          </div>
          <p style="font-size: 13px; color: #555;">This OTP expires in 10 minutes. If you did not request this, you can safely ignore this email.</p>
        </div>
      `,
    },
    'Login OTP email'
  );
}

/** Sends a 6-digit password reset / setup OTP to the user's email address. */
export async function sendPasswordResetOtpEmail(
  to: string,
  name: string,
  otp: string
): Promise<{ sent: boolean; reason?: string }> {
  const safeName = escapeHtml(name);
  return dispatchEmail(
    {
      fromName: 'QuizMaster Security',
      to,
      subject: `${otp} is your QuizMaster Password Reset OTP`,
      text: `Hi ${name},\n\nUse this 6-digit passcode to set or reset your QuizMaster password: ${otp}\nThis code expires in 10 minutes. Do not share it with anyone.\n\nQuizMaster Platform`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 3px solid #000; border-radius: 12px; background: #fdfbf7;">
          <h2 style="margin-top: 0; color: #111;">Reset Your QuizMaster Password</h2>
          <p style="font-size: 15px; color: #222;">Hi ${safeName}, enter the 6-digit code below to set or reset your password:</p>
          <div style="margin: 20px 0; padding: 16px; text-align: center; background: #fca5a5; border: 3px solid #000; border-radius: 8px; font-size: 30px; font-weight: 900; letter-spacing: 6px;">
            ${otp}
          </div>
          <p style="font-size: 13px; color: #555;">This OTP expires in 10 minutes. If you did not request a password reset, you can safely ignore this email.</p>
        </div>
      `,
    },
    'Password reset OTP email'
  );
}
