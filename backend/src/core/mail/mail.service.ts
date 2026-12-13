import { Injectable } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { throwHttpError } from '../../common';
import { parsePositiveIntEnv, readEnv } from '../../config';

const DEFAULT_SMTP_HOST = 'smtp.163.com';
const DEFAULT_SMTP_PORT = 465;
const SMTP_CONNECTION_TIMEOUT_MS = 8000;
const SMTP_SOCKET_TIMEOUT_MS = 10000;

/**
 * Sends login OTP emails via configured SMTP credentials.
 */
@Injectable()
export class MailService {
  async send(email: string, code: string): Promise<void> {
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;
    if (!smtpUser || !smtpPass) {
      throwHttpError(503, '邮箱服务未配置');
    }
    const transporter = nodemailer.createTransport({
      host: readEnv('SMTP_HOST', DEFAULT_SMTP_HOST),
      port: parsePositiveIntEnv('SMTP_PORT', DEFAULT_SMTP_PORT),
      secure: process.env.SMTP_SECURE !== 'false',
      auth: { user: smtpUser, pass: smtpPass },
      connectionTimeout: SMTP_CONNECTION_TIMEOUT_MS,
      socketTimeout: SMTP_SOCKET_TIMEOUT_MS,
    });
    try {
      await transporter.sendMail({
        from: readEnv('SMTP_FROM', smtpUser),
        to: email,
        subject: '简序登录验证码',
        text: `验证码为 ${code}，10 分钟内有效。请勿转发。`,
      });
    } catch {
      throwHttpError(503, '验证码发送失败，请稍后重试');
    }
  }
}
