import { env } from './config/env';
import { connectDatabase, disconnectDatabase } from './config/database';
import { connectRedis, redis } from './config/redis';
import { logger } from './config/logger';
import app from './app';

async function bootstrap(): Promise<void> {
  try {
    // Connect to services
    await connectDatabase();
    await connectRedis();

    // Start HTTP server
    const server = app.listen(env.port, () => {
      logger.info(`🚀 ${env.appName} API running on port ${env.port}`);
      logger.info(`📡 Environment: ${env.nodeEnv}`);
      logger.info(`🔗 Base URL: http://localhost:${env.port}/api/${env.apiVersion}`);
    });

    // Graceful shutdown
    const shutdown = async (signal: string) => {
      logger.info(`${signal} received – shutting down gracefully`);
      server.close(async () => {
        await disconnectDatabase();
        await redis.quit();
        logger.info('Server closed. Goodbye 👋');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT',  () => shutdown('SIGINT'));

  } catch (err) {
    logger.error('Failed to start server', err);
    process.exit(1);
  }
}

bootstrap();
