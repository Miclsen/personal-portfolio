import { useCallback, useEffect, useState } from 'react';
import { BUCKET, supabase } from './supabase';

export interface VideoItem { id: string; title: string; youtube_id: string }
export interface PhotoItem { id: string; title: string; before_path: string; after_path: string }
export interface ProjectItem {
  id: string; title: string; repo_url: string; description: string; tags: string[]; screenshots: string[];
}
export interface Content { videos: VideoItem[]; photos: PhotoItem[]; projects: ProjectItem[] }
type Table = 'videos' | 'photo_edits' | 'projects';

export const MAX_FILES = 6;
const MAX_MB = 5;
const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

const db = () => {
  if (!supabase) throw new Error('Supabase is not configured. Add your keys to .env (see README).');
  return supabase;
};
const fail = (message: string): never => { throw new Error(message); };

/** Accepts a YouTube link, a bare video id, or a pasted <iframe> embed code. */
export function parseYouTubeId(input: string): string | null {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^"'\s]*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
  return m ? m[1] : null;
}

export function parseRepo(input: string): { owner: string; repo: string; url: string } | null {
  const m = input.trim().match(/^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/);
  return m ? { owner: m[1], repo: m[2], url: `https://github.com/${m[1]}/${m[2]}` } : null;
}

function checkImage(f: File): void {
  if (!EXT[f.type]) fail(`"${f.name}" is not a PNG, JPG, WEBP or GIF image.`);
  if (f.size > MAX_MB * 1024 * 1024) fail(`"${f.name}" is larger than ${MAX_MB} MB.`);
}

async function upload(folder: string, f: File): Promise<string> {
  checkImage(f);
  const path = `${folder}/${crypto.randomUUID()}.${EXT[f.type]}`;
  const { error } = await db().storage.from(BUCKET).upload(path, f, { contentType: f.type, cacheControl: '31536000' });
  if (error) fail(error.message);
  return path;
}
const discard = async (paths: string[]) => { if (paths.length) await db().storage.from(BUCKET).remove(paths); };

export async function loadContent(): Promise<Content> {
  const c = db();
  const [v, p, j] = await Promise.all([
    c.from('videos').select('*').order('created_at', { ascending: false }),
    c.from('photo_edits').select('*').order('created_at', { ascending: false }),
    c.from('projects').select('*').order('created_at', { ascending: false }),
  ]);
  const err = v.error ?? p.error ?? j.error;
  if (err) fail(err.message);
  return { videos: (v.data ?? []) as VideoItem[], photos: (p.data ?? []) as PhotoItem[], projects: (j.data ?? []) as ProjectItem[] };
}

export async function addVideo(title: string, input: string): Promise<void> {
  const id = parseYouTubeId(input);
  if (!id) fail('Could not find a YouTube video in that link or embed code.');
  const { error } = await db().from('videos').insert({ title, youtube_id: id });
  if (error) fail(error.message);
}

export async function addPhoto(title: string, before: File, after: File): Promise<void> {
  checkImage(before); checkImage(after);
  const paths: string[] = [];
  try {
    paths.push(await upload('photos', before), await upload('photos', after));
    const { error } = await db().from('photo_edits').insert({ title, before_path: paths[0], after_path: paths[1] });
    if (error) fail(error.message);
  } catch (e) { await discard(paths); throw e; }
}

export interface NewProject { title: string; repoUrl: string; description: string; tags: string[]; files: File[] }
export async function addProject(p: NewProject): Promise<void> {
  if (p.files.length > MAX_FILES) fail(`Upload at most ${MAX_FILES} screenshots.`);
  p.files.forEach(checkImage);
  const paths: string[] = [];
  try {
    for (const f of p.files) paths.push(await upload('projects', f));
    const { error } = await db().from('projects').insert({
      title: p.title, repo_url: p.repoUrl, description: p.description, tags: p.tags, screenshots: paths,
    });
    if (error) fail(error.message);
  } catch (e) { await discard(paths); throw e; }
}

export async function removeRow(table: Table, id: string, files: string[] = []): Promise<void> {
  const { error } = await db().from(table).delete().eq('id', id);
  if (error) fail(error.message);
  await discard(files);
}

export async function fetchRepoInfo(owner: string, repo: string) {
  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}`);
  if (!res.ok) fail('Could not read that repository (is it public?).');
  const j = (await res.json()) as { name?: string; description?: string | null; language?: string | null; topics?: string[] };
  return {
    title: j.name ?? repo,
    description: (j.description ?? '').slice(0, 400),
    tags: [j.language, ...(j.topics ?? [])].filter((t): t is string => Boolean(t)).slice(0, 6),
  };
}

export function useContent() {
  const [content, setContent] = useState<Content>({ videos: [], photos: [], projects: [] });
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    if (!supabase) return;
    try { setContent(await loadContent()); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load content.'); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  return { content, error, reload };
}
