/* Restore is a read operation. Only the normal reviewed publish can write.
   Keep uploaded files and newly created portfolios, even after unlisting. */
import { recentChanges, changeDetails, readFile } from './github.js';
import { jsonKey } from './publish.js';

const action = /^(Studio update|Site edit|Photo added to [a-z0-9-]+) by (.+)$/;
const hash = /^[0-9a-f]{40}$/;
const unsupported = {status: 422, error: 'This update needs a developer to restore it. Nothing has changed.'};

function describe(item) {
  const match = action.exec(item.commit.message);
  if (!match || !hash.test(item.sha) || item.parents.length !== 1) return null;
  return {
    id: item.sha, date: item.commit.committer.date,
    title: match[1].startsWith('Photo') ? 'Photo upload' : match[1],
    by: match[2].includes('@') ? 'Studio staff' : match[2].slice(0, 80)
  };
}

export async function history(env, user, id) {
  if (user?.role !== 'owner') return {status: 403, error: 'Owner access required.'};
  const list = (await recentChanges(env)).map(describe).filter(Boolean);
  if (!id) return {list};
  if (!list.some(item => item.id === id)) {
    return {status: 404, error: 'This update is no longer in recent history. Refresh the list.'};
  }
  const change = await changeDetails(env, id);
  const {files, parents} = change;
  // Reject partial file lists, merges, deletions and mixed code changes.
  if (change.sha !== id || parents.length !== 1 || !hash.test(parents[0].sha) ||
      !files?.length || files.length >= 100) return unsupported;
  const docs = [];
  for (const {filename, status} of files) {
    if (status === 'added' && /^images\/.+\.(jpe?g|png|webp)$/i.test(filename)) continue;
    if (!jsonKey.test(filename)) return unsupported;
    if (status !== 'modified' && !(status === 'added' && filename.startsWith('data/galleries/'))) return unsupported;
    docs.push({filename, status});
  }
  if (docs.length > 20 || !docs.some(doc => doc.status === 'modified')) return unsupported;

  // Both sides of each edit are pinned. No binary images, Git patches,
  // account records or author email addresses are sent to the editor.
  const changes = await Promise.all(docs.map(async ({filename: path, status}) => {
    const added = status === 'added';
    const [before, after] = await Promise.all([
      added ? null : readFile(env, path, parents[0].sha), readFile(env, path, id)
    ]);
    if (!after || (!added && !before)) return null;
    try {
      return {path, before: added ? null : JSON.parse(before), after: JSON.parse(after)};
    } catch { return null; }
  }));
  return changes.every(Boolean) ? {changes} : unsupported;
}
