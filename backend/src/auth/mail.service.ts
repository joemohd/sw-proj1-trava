import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';
import authConfig from './auth.config.js';
import type { MailMessage } from './auth.types.js';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter?: Promise<Transporter>;

  constructor(@Inject(authConfig.KEY) private readonly config: ConfigType<typeof authConfig>) {}

  async send(message: MailMessage): Promise<boolean> {
    try {
      const transporter = await this.getTransporter();
      const info = await transporter.sendMail({ from: this.config.smtp.from, ...message });

      const previewUrl = nodemailer.getTestMessageUrl(info);
      if (previewUrl) {
        this.logger.log(`Test email "${message.subject}" - preview: ${previewUrl}`);
      }
      return true;
    } catch (error) {
      this.logger.error(`Email "${message.subject}" could not be sent: ${(error as Error).message}`);
      return false;
    }
  }

  private getTransporter(): Promise<Transporter> {
    this.transporter ??= this.createTransporter().catch((error: unknown) => {
      this.transporter = undefined;
      throw error;
    });
    return this.transporter;
  }

  private async createTransporter(): Promise<Transporter> {
    const { host, port, secure, user, pass } = this.config.smtp;

    if (host) {
      if (user) {
        return nodemailer.createTransport({ host, port, secure, auth: { user, pass } });
      }
      return nodemailer.createTransport({ host, port, secure, auth: undefined });
    }
    if (this.config.isProduction) {
      throw new Error('SMTP_HOST is not set');
    }

    const account = await nodemailer.createTestAccount();
    this.logger.warn(`SMTP_HOST is not set: using Ethereal test inbox ${account.user} (development only)`);
    return nodemailer.createTransport({
      host: account.smtp.host,
      port: account.smtp.port,
      secure: account.smtp.secure,
      auth: { user: account.user, pass: account.pass },
    });
  }
}
