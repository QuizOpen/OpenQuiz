import nodemailer from 'nodemailer';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
  from: string;
}

/** SMTP-Zugang aus Umgebungsvariablen (SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, SMTP_FROM). */
export function smtpConfigFromEnv(env: Record<string, string | undefined>): SmtpConfig {
  const host = env.SMTP_HOST;
  const from = env.SMTP_FROM;
  if (!host || !from) throw new Error('SMTP_HOST und SMTP_FROM müssen gesetzt sein');
  const port = Number(env.SMTP_PORT ?? 587);
  return {
    host,
    port,
    secure: env.SMTP_SECURE ? env.SMTP_SECURE === 'true' : port === 465,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from,
  };
}

export function createSmtpMailer(config: SmtpConfig): Mailer {
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.user ? { user: config.user, pass: config.pass ?? '' } : undefined,
  });
  return {
    async send(message) {
      await transport.sendMail({ from: config.from, ...message });
    },
  };
}

/** Sammelt Nachrichten im Speicher: für Tests und lokale Entwicklung ohne Mailserver. */
export function createMemoryMailer(): Mailer & { outbox: MailMessage[] } {
  const outbox: MailMessage[] = [];
  return {
    outbox,
    async send(message) {
      outbox.push(message);
    },
  };
}

export function buildLoginEmail(input: { link: string; code: string; ttlMinutes: number }): Pick<MailMessage, 'subject' | 'text'> {
  return {
    subject: `Dein OpenQuiz-Login: ${input.code}`,
    text: [
      'Hallo!',
      '',
      'Klicke auf den Link, um dich bei OpenQuiz anzumelden:',
      input.link,
      '',
      'In der App gibst du stattdessen diesen Code ein:',
      input.code,
      '',
      `Link und Code gelten ${input.ttlMinutes} Minuten und nur ein Mal.`,
      'Du hast das nicht angefordert? Dann ignoriere diese E-Mail einfach.',
    ].join('\n'),
  };
}
