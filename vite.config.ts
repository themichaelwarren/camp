import path from 'path';
import { execSync } from 'child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function getChangelog() {
  try {
    const log = execSync(
      'git log --pretty=format:"%H|%ad|%s" --date=short -30',
      { encoding: 'utf-8' }
    );
    return log.trim().split('\n').filter(Boolean).map(line => {
      const [hash, date, ...rest] = line.split('|');
      return { hash: hash.slice(0, 7), date, message: rest.join('|') };
    });
  } catch {
    return [];
  }
}

export default defineConfig(() => {
    const changelog = getChangelog();
    return {
      base: '/',
      server: {
        port: 4444,
        host: '0.0.0.0',
      },
      plugins: [react(), tailwindcss()],
      define: {
        '__CHANGELOG__': JSON.stringify(changelog)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
