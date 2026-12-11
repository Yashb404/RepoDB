import { spawn, type ChildProcess } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import type { TestProject } from 'vitest/node';

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close(() => reject(new Error('Could not allocate free port')));
        return;
      }
      const { port } = addr;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

let proc: ChildProcess | null = null;

export async function setup(project: TestProject) {
  const apiPort = await freePort();
  const githubPort = await freePort();
  const rootDir = path.resolve(import.meta.dirname, '../..');

  // node directly (not npx tsx): SIGTERM on teardown then reaches e2e-server's stop(), which deletes its mongod data dir.
  proc = spawn(process.execPath, ['--import', 'tsx', 'server/test/e2e-server.ts'], {
    cwd: rootDir,
    env: {
      ...process.env,
      E2E_API_PORT: String(apiPort),
      E2E_GITHUB_PORT: String(githubPort),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for e2e-server')), 60_000);
    let stderr = '';
    proc?.stdout?.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes('e2e API on')) {
        clearTimeout(timer);
        resolve();
      }
    });
    proc?.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    proc?.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`e2e-server exited early (${code}): ${stderr}`));
    });
  });

  project.provide('apiUrl', `http://127.0.0.1:${apiPort}`);

  return async () => {
    if (proc && !proc.killed) {
      proc.kill('SIGTERM');
    }
  };
}

declare module 'vitest' {
  export interface ProvidedContext {
    apiUrl: string;
  }
}
