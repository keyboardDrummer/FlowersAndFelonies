import { execSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';

function git(args: string) {
  try {
    return execSync(`git ${args}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  } catch {
    return '';
  }
}

/**
 * Which build of the game this is. Players only meet players on the same build: it is part of the public
 * session names, so after an update everyone who loads the page plays the new version together, while
 * games on the old version play on until their players leave.
 */
function buildId(command: string) {
  if (command === 'serve') return 'dev';
  return git('rev-parse HEAD').trim().slice(0, 12) || 'dev';
}

/**
 * What players see as the version: the commit, its date, the GitHub repository (owner/name only, never the
 * clone URL, which in CI holds a token) and the latest changes on the first-parent line, where a merged pull
 * request shows as its title.
 */
function buildInfo() {
  const [sha = '', date = ''] = git('log -1 --format=%H%x1f%cI').trim().split('\x1f');
  const repo = /github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(git('remote get-url origin').trim())?.[1] ?? '';
  const notes = git('log --first-parent -n 20 --format=%H%x1f%cI%x1f%s%x1f%b%x1e')
    .split('\x1e')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [hash, when, subject, body = ''] = entry.split('\x1f');
      const pr = /^Merge pull request #(\d+)/.exec(subject);
      const title = (pr && body.split('\n')[0].trim()) || subject;
      return { sha: hash, date: when, title, pr: pr ? Number(pr[1]) : undefined };
    });
  return { sha, date, repo, notes };
}

export default defineConfig(({ command }) => ({
  // Relative base so the build works from any folder or GitHub Pages path.
  base: './',
  build: { chunkSizeWarningLimit: 1000 },
  define: {
    'import.meta.env.VITE_BUILD_ID': JSON.stringify(buildId(command)),
    'import.meta.env.VITE_BUILD_INFO': JSON.stringify(buildInfo()),
  },
  // Many tests play whole headless games with AI players: a few seconds each, more on slow CI machines.
  test: { testTimeout: 30000 },
}));
