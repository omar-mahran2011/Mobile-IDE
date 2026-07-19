// Uses the public Piston API (https://github.com/engineer-man/piston) to run
// code server-side. This is the only sane option on-device: a phone can't
// safely host arbitrary compilers/interpreters for a dozen languages.
//
// IMPORTANT LIMITATION: Piston takes stdin as one fixed string submitted
// with the run request — it is not a live, character-by-character terminal.
// A program that reads input in a loop and reacts to it mid-run (a REPL,
// a game) will not work interactively. Programs that read N lines up front
// (the overwhelming majority of learning/testing scripts) work fine: type
// each expected input on its own line in the stdin box before running.

const PISTON_URL = 'https://emkc.org/api/v2/piston/execute';

// filename extension -> { language, version }. "*" means "use latest",
// which Piston accepts.
const LANGUAGE_MAP = {
  js: { language: 'javascript', version: '18.15.0' },
  jsx: { language: 'javascript', version: '18.15.0' },
  ts: { language: 'typescript', version: '5.0.3' },
  py: { language: 'python', version: '3.10.0' },
  html: { language: null, version: null }, // handled separately, no interpreter needed
  json: { language: null, version: null },
};

export function runnerFor(filename = '') {
  const ext = filename.split('.').pop().toLowerCase();
  return LANGUAGE_MAP[ext] || { language: 'javascript', version: '18.15.0' };
}

export function isPreviewable(filename = '') {
  return filename.toLowerCase().endsWith('.html');
}

export async function runCode(filename, content, stdin = '') {
  const { language, version } = runnerFor(filename);
  if (!language) {
    throw new Error('اللغة دي مش مدعومة للتشغيل لسه.');
  }

  const res = await fetch(PISTON_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      language,
      version,
      files: [{ content }],
      stdin,
    }),
  });

  if (!res.ok) {
    throw new Error(`فشل التشغيل (${res.status})`);
  }

  const data = await res.json();
  const run = data.run || {};
  return {
    stdout: run.stdout || '',
    stderr: run.stderr || '',
    exitCode: run.code,
  };
}
