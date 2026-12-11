import { registerAs } from '@nestjs/config';

export default registerAs('auth', () => ({
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresInSeconds: Number(process.env.JWT_EXPIRES_IN_SECONDS ?? 900),
  refreshTokenIdleSeconds: Number(process.env.REFRESH_TOKEN_IDLE_SECONDS ?? 1800),
  cookieSecure: process.env.COOKIE_SECURE !== 'false',
  frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:3001',
  isProduction: process.env.NODE_ENV === 'production',
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.MAIL_FROM ?? 'Travel Planner <no-reply@travel-planner.local>',
  },
}));
