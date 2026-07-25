import dotenv from 'dotenv';
dotenv.config();

const required = (key: string): string => {
  const val = process.env[key];
  if (!val) throw new Error(`Missing required environment variable: ${key}`);
  return val;
};

export const env = {
  nodeEnv:   process.env.NODE_ENV || 'development',
  port:      parseInt(process.env.PORT || '3000', 10),
  appName:   process.env.APP_NAME || 'NestGate',
  apiVersion:process.env.API_VERSION || 'v1',

  databaseUrl: required('DATABASE_URL'),
  redisUrl:    process.env.REDIS_URL || 'redis://localhost:6379',

  jwt: {
    secret:          required('JWT_SECRET'),
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN  || '15m',
    refreshExpiresIn:process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  },

  otp: {
    length:      parseInt(process.env.OTP_LENGTH       || '6', 10),
    ttlSeconds:  parseInt(process.env.OTP_TTL_SECONDS  || '300', 10),
    maxAttempts: parseInt(process.env.OTP_MAX_ATTEMPTS || '3', 10),
  },

  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID  || '',
    authToken:  process.env.TWILIO_AUTH_TOKEN   || '',
    phone:      process.env.TWILIO_PHONE_NUMBER || '',
  },

  sendgrid: {
    apiKey:    process.env.SENDGRID_API_KEY   || '',
    fromEmail: process.env.SENDGRID_FROM_EMAIL || 'noreply@nestgate.app',
    fromName:  process.env.SENDGRID_FROM_NAME  || 'NestGate',
  },

  firebase: {
    projectId:   process.env.FIREBASE_PROJECT_ID    || '',
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL  || '',
    privateKey: (process.env.FIREBASE_PRIVATE_KEY   || '').replace(/\\n/g, '\n'),
  },

  aws: {
    region:          process.env.AWS_REGION            || 'ap-south-1',
    accessKeyId:     process.env.AWS_ACCESS_KEY_ID     || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    s3Bucket:        process.env.AWS_S3_BUCKET         || 'nestgate-uploads',
  },

  rateLimit: {
    windowMs:    parseInt(process.env.RATE_LIMIT_WINDOW_MS      || '60000', 10),
    max:         parseInt(process.env.RATE_LIMIT_MAX_REQUESTS    || '100',   10),
    authWindowMs:parseInt(process.env.AUTH_RATE_LIMIT_WINDOW_MS || '600000',10),
    authMax:     parseInt(process.env.AUTH_RATE_LIMIT_MAX_REQUESTS || '5',   10),
  },

  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:3001').split(','),
  logLevel:    process.env.LOG_LEVEL || 'debug',
  isDev:       process.env.NODE_ENV !== 'production',
};
