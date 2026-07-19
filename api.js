// A deliberately thin wrapper: every function maps to exactly one GitHub
// REST endpoint, returns plain JS objects, and throws a readable Error on
// failure. Nothing else in the app should call fetch() against api.github.com
// directly — this is the single seam.

const BASE = 'https://api.github.com';

function authHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

async function request(path, token, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { ...authHeaders(token), ...(options.headers || {}) },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub API ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.status === 204 ? null : res.json();
}

// Repos the authenticated user owns or collaborates on, most recently pushed first.
export async function listRepos(token) {
  const repos = await request('/user/repos?sort=pushed&per_page=50', token);
  return repos.map((r) => ({
    fullName: r.full_name,
    owner: r.owner.login,
    name: r.name,
    defaultBranch: r.default_branch,
    private: r.private,
  }));
}

// Files and folders at a given path (root if path is '').
export async function listContents(token, owner, repo, path = '') {
  const items = await request(
    `/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}`,
    token
  );
  const list = Array.isArray(items) ? items : [items];
  return list
    .map((i) => ({
      name: i.name,
      path: i.path,
      type: i.type, // 'file' | 'dir'
      sha: i.sha,
    }))
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

// Fetches a single file's decoded text content plus the sha needed to save it later.
export async function getFileContent(token, owner, repo, path) {
  const data = await request(
    `/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}`,
    token
  );
  const content = decodeBase64Utf8(data.content);
  return { content, sha: data.sha };
}

// Creates or updates a file. `sha` must be the sha you last read the file
// with (omit it only when creating a brand-new file).
export async function commitFile(token, owner, repo, path, content, sha, message) {
  const body = {
    message: message || `تحديث ${path}`,
    content: encodeBase64Utf8(content),
    ...(sha ? { sha } : {}),
  };
  const data = await request(
    `/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}`,
    token,
    { method: 'PUT', body: JSON.stringify(body) }
  );
  return { sha: data.content.sha };
}

// GitHub returns/expects base64 of the raw UTF-8 bytes, not of the JS string directly.
function decodeBase64Utf8(b64) {
  const binary = atob(b64.replace(/\n/g, ''));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}

function encodeBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}
