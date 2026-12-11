import { spawn, type ChildProcess } from 'node:child_process';

// Runs the API server (restarting on changes) and the Vite dev server for the
// editor side by side. Open http://localhost:5173 while developing.

const children: ChildProcess[] = [
  spawn(process.execPath, ['--watch', '--env-file-if-exists=.env', 'src/server/main.ts'], { stdio: 'inherit' }),
  // Vite reads PORT from .env too, so its proxy finds the server on the same port.
  spawn(process.execPath, ['--env-file-if-exists=.env', 'node_modules/vite/bin/vite.js'], { stdio: 'inherit' }),
];

function stop(code = 0) {
  for (const child of children) child.kill('SIGTERM');
  process.exit(code);
}

for (const child of children) child.on('exit', (code) => stop(code ?? 0));
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
