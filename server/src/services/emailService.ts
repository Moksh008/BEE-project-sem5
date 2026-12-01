import nodemailer from 'nodemailer';

type EmailProvider = 'brevo' | 'resend' | 'smtp';

interface MailPayload {
  fromName: string;
  to: string;
  toName?: string;
  subject: string;
  text: string;
  html: string;
}

function getResendApiKey(): string {
  const key = (process.env.RESEND_API_KEY || '').trim();
  return key && !key.includes('your_') ? key : '';
}

function getBrevoApiKey(): string {
  const key = (process.env.BREVO_API_KEY || '').trim();
  return key && !key.includes('your_') ? key : '';
}

function hasSmtpCredentials(): boolean {
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  return Boolean(user && pass && !user.includes('your_') && !pass.includes('your_'));
}

/** Returns the active email provider in priority order: Brevo -> Resend -> SMTP. */
export function getActiveEmailProvider(): EmailProvider | null {
  if (getBrevoApiKey()) return 'brevo';
  if (getResendApiKey()) return 'resend';
  if (hasSmtpCredentials()) return 'smtp';
  return null;
}

/** Checks whether any email provider (Brevo, Resend, or SMTP) is configured. */
export function isEmailConfigured(): boolean {
  return getActiveEmailProvider() !== null;
}

function senderAddress(provider: EmailProvider): string {
  if (provider === 'resend') {
    const resendFrom = (process.env.RESEND_FROM || '').trim();
    return resendFrom && !resendFrom.includes('your_') ? resendFrom : 'onboarding@resend.dev';
  }
  const configured = (process.env.EMAIL_FROM || process.env.SMTP_FROM || process.env.SMTP_USER || '').trim();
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
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

async function sendViaBrevo(payload: MailPayload): Promise<void> {
  const apiKey = getBrevoApiKey();
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: payload.fromName, email: senderAddress('brevo') },
      to: [{ email: payload.to, name: payload.toName || payload.to }],
      subject: payload.subject,
      textContent: payload.text,
      htmlContent: payload.html,
    }),
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Brevo API ${response.status}: ${details}`);
  }
}

async function sendViaResend(payload: MailPayload): Promise<void> {
  const apiKey = getResendApiKey();
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: `${payload.fromName} <${senderAddress('resend')}>`,
      to: [payload.to],
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    }),
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Resend API ${response.status}: ${details}`);
  }
}

async function sendViaSmtp(payload: MailPayload): Promise<void> {
  const transporter = createTransporter();
  await transporter.sendMail({
    from: `"${payload.fromName}" <${senderAddress('smtp')}>`,
    to: payload.to,
    subject: payload.subject,
    text: payload.text,
    html: payload.html,
  });
}

async function dispatchEmail(
  payload: MailPayload,
  label: string
): Promise<{ sent: boolean; reason?: string }> {
  const provider = getActiveEmailProvider();
  if (!provider) {
    return {
      sent: false,
      reason: 'No email provider configured. Set BREVO_API_KEY, RESEND_API_KEY, or SMTP credentials in server/.env.',
    };
  }

  try {
    if (provider === 'brevo') {
      await sendViaBrevo(payload);
    } else if (provider === 'resend') {
      await sendViaResend(payload);
    } else {
      await sendViaSmtp(payload);
    }
    return { sent: true };
  } catch (error) {
    const message = (error as Error).message;
    console.warn(`${label} send failed (${provider}):`, message);
    return { sent: false, reason: message };
  }
}

/** Sends a welcome email immediately after a user registers. */
export async function sendWelcomeEmail(
  to: string,
  name: string
): Promise<{ sent: boolean; reason?: string }> {
  return dispatchEmail(
    {
      fromName: 'QuizMaster Platform',
      to,
      toName: name,
      subject: 'Welcome to QuizMaster Platform!',
      text: `Hi ${name},\n\nWelcome to QuizMaster! Your account has been created successfully.\nYou can now sign in with your email OTP or password, take timed subject quizzes, generate AI quizzes from your notes, and track your rank on the live leaderboard.\n\nBest regards,\nQuizMaster Team`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 3px solid #000; border-radius: 12px; background: #fdfbf7;">
          <h2 style="margin-top: 0; color: #111;">Welcome to QuizMaster, ${name}!</h2>
          <p style="font-size: 15px; line-height: 1.6; color: #222;">
            Your student account has been registered successfully.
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
  return dispatchEmail(
    {
      fromName: 'QuizMaster Security',
      to,
      toName: name,
      subject: `${otp} is your QuizMaster Login OTP`,
      text: `Hi ${name},\n\nYour one-time login passcode (OTP) is: ${otp}\nThis code expires in 10 minutes. Do not share it with anyone.\n\nQuizMaster Platform`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 3px solid #000; border-radius: 12px; background: #fdfbf7;">
          <h2 style="margin-top: 0; color: #111;">Your QuizMaster Login OTP</h2>
          <p style="font-size: 15px; color: #222;">Hi ${name}, use the one-time passcode below to complete your sign-in:</p>
          <div style="margin: 20px 0; padding: 16px; text-align: center; background: #fde047; border: 3px solid #000; border-radius: 8px; font-size: 30px; font-weight: 900; letter-spacing: 6px;">
            ${otp}
          </div>
          <p style="font-size: 13px; color: #555;">This OTP expires in 10 minutes. If you did not request this, you can safely ignore this email.</p>
        </div>
      `,
    },
    'OTP email'
  );
}
