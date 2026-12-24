import { createServer } from 'node:http';
import { env } from './config/env.js';
import app from './app.js';
import { prisma } from './database/prisma.js';
import { initialiseChatGateway } from './realtime/chat.gateway.js';

async function startServer() {
  try {
    await prisma.$connect();

    const httpServer = createServer(app);
    const chatIo = initialiseChatGateway(httpServer);

    httpServer.listen(env.API_PORT, () => {
      const prefix = env.API_PREFIX.replace(/^\/+|\/+$/g, '');
https://obest-studio.vercel.app/
      console.log(
        `Obest Photo Studio API: http://localhost:${env.API_PORT}/${prefix}`,
      );

      console.log(
        `Health check: http://localhost:${env.API_PORT}/${prefix}/health`,
      );

      console.log(
        `Chat socket: http://localhost:${env.API_PORT}/${prefix}/socket.io`,
      );
    });

    const shutdown = (signal: string) => {
      console.log(
        `${signal} received. Closing API and chat connections...`,
      );

      chatIo.close(() => {
        void prisma.$disconnect().finally(() => process.exit(0));
      });
    };

    process.once('SIGINT', () => shutdown('SIGINT'));
    process.once('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error(
      'Unable to start Obest Photo Studio API:',
      error,
    );

    await prisma.$disconnect();
    process.exit(1);
  }
}

void startServer();