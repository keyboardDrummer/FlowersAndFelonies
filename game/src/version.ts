/**
 * Which version of the game this page is: the commit it was built from and the latest changes, baked in at
 * build time (see vite.config.ts), so players can tell which version they are playing.
 */
export interface ReleaseNote {
  sha: string;
  date: string;
  title: string;
  pr?: number;
}

interface BuildInfo {
  sha: string;
  date: string;
  repo: string;
  notes: ReleaseNote[];
}

/** The build info; in tests Vitest hands import.meta.env values over as JSON strings. */
const info: BuildInfo = (() => {
  const empty: BuildInfo = { sha: '', date: '', repo: '', notes: [] };
  const raw: unknown = import.meta.env.VITE_BUILD_INFO;
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return parsed && typeof parsed === 'object' ? { ...empty, ...parsed } : empty;
  } catch {
    return empty;
  }
})();

/** The commit's short hash, or "dev" when it is unknown. */
export const VERSION_SHA = info.sha ? info.sha.slice(0, 7) : 'dev';

/** The pull request this page previews, from its address (pr/<number>/ on the site), if any. */
export const PREVIEW_PR: number | undefined = (() => {
  const m = typeof location === 'undefined' ? null : /\/pr\/(\d+)\//.exec(location.pathname);
  return m ? Number(m[1]) : undefined;
})();

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const day = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

const commitLink = (sha: string, text: string) =>
  info.repo && sha
    ? `<a href="https://github.com/${esc(info.repo)}/commit/${esc(sha)}" target="_blank" rel="noopener"><code>${esc(text)}</code></a>`
    : `<code>${esc(text)}</code>`;

const prLink = (n: number) =>
  info.repo ? `<a href="https://github.com/${esc(info.repo)}/pull/${n}" target="_blank" rel="noopener">#${n}</a>` : `#${n}`;

/** One line naming this version, e.g. "Version 59b4355 · 16 Dec 2026 · preview of #33". */
export function versionLine() {
  const parts = [`Version ${commitLink(info.sha, VERSION_SHA)}`];
  if (info.date) parts.push(day(info.date));
  if (PREVIEW_PR !== undefined) parts.push(`preview of pull request ${prLink(PREVIEW_PR)}`);
  return parts.join(' · ');
}

/** The release notes page: this version, then the latest changes, newest first. */
export function releaseNotesHtml() {
  const items = info.notes.map(
    (n) =>
      `<li><span class="note-date">${day(n.date)}</span> ${esc(n.title)} ` +
      `<span class="note-ref">${n.pr !== undefined ? prLink(n.pr) : commitLink(n.sha, n.sha.slice(0, 7))}</span></li>`,
  );
  return (
    `<p>You are playing <b>${versionLine()}</b>.</p>` +
    (items.length ? `<h4>Latest changes</h4><ul class="release-notes">${items.join('')}</ul>` : '<p>No release notes in this build.</p>')
  );
}
