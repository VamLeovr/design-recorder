import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function createLogger(logFilePath) {
  mkdirSync(dirname(logFilePath), { recursive: true });

  function write(level, message, extra = {}) {
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      level,
      message,
      ...extra
    });
    appendFileSync(logFilePath, `${line}\n`);
  }

  return {
    info(message, extra) {
      write('info', message, extra);
    },
    error(message, extra) {
      write('error', message, extra);
    }
  };
}
