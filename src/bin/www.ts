#!/usr/bin/env node

import app from '../app';
import http from 'http';
import debugModule from 'debug';
import { config } from '../config/env';
import { closeDb } from '../config/db';

const debug = debugModule('gave_backend:server');

const port = normalizePort(config.port);
app.set('port', port);

const server = http.createServer(app);

server.listen(port);
server.on('error', onError);
server.on('listening', onListening);

function normalizePort(val: number | string): number | string | boolean {
  const parsedPort = typeof val === 'string' ? parseInt(val, 10) : val;

  if (isNaN(parsedPort)) {
    return val;
  }

  if (parsedPort >= 0) {
    return parsedPort;
  }

  return false;
}

function onError(error: NodeJS.ErrnoException): void {
  if (error.syscall !== 'listen') {
    throw error;
  }

  const bind = typeof port === 'string'
    ? 'Pipe ' + port
    : 'Port ' + port;

  switch (error.code) {
    case 'EACCES':
      console.error(bind + ' requires elevated privileges');
      process.exit(1);
      break;
    case 'EADDRINUSE':
      console.error(bind + ' is already in use');
      process.exit(1);
      break;
    default:
      throw error;
  }
}

function onListening(): void {
  const addr = server.address();
  const bind = typeof addr === 'string'
    ? 'pipe ' + addr
    : 'port ' + (addr ? addr.port : port);
  debug('Listening on ' + bind);
}

async function gracefulShutdown(signal: string): Promise<void> {
  debug(`Received ${signal}, shutting down gracefully`);
  server.close(async () => {
    try {
      await closeDb();
      process.exit(0);
    } catch (err) {
      console.error('Error closing database connection', err);
      process.exit(1);
    }
  });
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
