import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { configured, fileUrl, supabase } from './supabase';
import {
  MAX_FILES, addPhoto, addProject, addVideo, fetchRepoInfo, parseRepo, removeRow, useContent,
  type PhotoItem, type ProjectItem, type VideoItem,
} from './data';

type Run = (job: () => Promise<void>) => Promise<boolean>;
const IMG = 'image/png,image/jpeg,image/webp,image/gif';
const field = (d: FormData, k: string) => String(d.get(k) ?? '').trim();
const confirmDelete = (what: string) => window.confirm(`Remove ${what}? This cannot be undone.`);

const Shell = ({ children }: { children: ReactNode }) => (
  <div className="admin"><div className="in">{children}</div></div>
);

export default function Admin() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const uid = session?.user.id;
  useEffect(() => {
    setIsAdmin(null);
    if (!supabase || !uid) return;
    void supabase.rpc('is_admin').then(({ data, error }) => setIsAdmin(!error && data === true));
  }, [uid]);

  const signIn = () => {
    sessionStorage.setItem('afterLogin', '1');
    void supabase?.auth.signInWithOAuth({ provider: 'github', options: { redirectTo: window.location.origin + window.location.pathname } });
  };
  const signOut = () => { void supabase?.auth.signOut(); };

  if (!configured) {
    return <Shell><div className="box"><h1>Admin not set up</h1><p>Add <b>VITE_SUPABASE_URL</b> and <b>VITE_SUPABASE_ANON_KEY</b> to your .env file (see README), then restart the dev server.</p><a className="px" href="#/">Back to site</a></div></Shell>;
  }
  if (session === undefined || (session && isAdmin === null)) return <Shell><p>Loading…</p></Shell>;
  if (!session) {
    return (
      <Shell>
        <div className="box" style={{ maxWidth: 420, margin: '12vh auto 0', textAlign: 'center' }}>
          <h1>Admin login</h1>
          <p>Only the portfolio owner’s GitHub account can sign in here.</p>
          <button className="px" onClick={signIn}>Sign in with GitHub</button>
          <p><a href="#/">← Back to site</a></p>
        </div>
      </Shell>
    );
  }
  if (!isAdmin) {
    return (
      <Shell>
        <div className="box" style={{ maxWidth: 480, margin: '12vh auto 0' }}>
          <h1>Not authorized</h1>
          <p>This GitHub account does not have access to the admin panel.</p>
          <button className="px" onClick={signOut}>Sign out</button>
        </div>
      </Shell>
    );
  }
  return <Dashboard session={session} onSignOut={signOut} />;
}

function Dashboard({ session, onSignOut }: { session: Session; onSignOut: () => void }) {
  const { content, error, reload } = useContent();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const run: Run = async (job) => {
    setBusy(true); setMsg('');
    try { await job(); await reload(); setMsg('Saved.'); return true; }
    catch (e) { setMsg(e instanceof Error ? e.message : 'Something went wrong.'); return false; }
    finally { setBusy(false); }
  };
  const who = String(session.user.user_metadata?.user_name ?? 'admin');
  return (
    <Shell>
      <div className="bar">
        <h1>Admin panel</h1>
        <div><span>@{who} </span><a className="px" href="#/">View site</a> <button className="px" onClick={onSignOut}>Sign out</button></div>
      </div>
      {(msg || error) && <p className="msg" role="status">{msg || error}</p>}
      <VideosPanel items={content.videos} run={run} busy={busy} />
      <PhotosPanel items={content.photos} run={run} busy={busy} />
      <ProjectsPanel items={content.projects} run={run} busy={busy} />
    </Shell>
  );
}

interface PanelProps<T> { items: T[]; run: Run; busy: boolean }

function VideosPanel({ items, run, busy }: PanelProps<VideoItem>) {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget, d = new FormData(form);
    void run(() => addVideo(field(d, 'title'), field(d, 'link'))).then((ok) => { if (ok) form.reset(); });
  };
  return (
    <div className="box">
      <h2>YouTube videos</h2>
      <form onSubmit={submit}>
        <label>Title<input name="title" type="text" required maxLength={120} /></label>
        <label>YouTube link or embed code<textarea name="link" rows={2} required placeholder="https://youtu.be/… or paste the iframe embed code" /></label>
        <button className="px" disabled={busy}>Add video</button>
      </form>
      {items.map((v) => (
        <div className="row" key={v.id}>
          <img src={`https://i.ytimg.com/vi/${v.youtube_id}/mqdefault.jpg`} alt="" />
          <span className="grow">{v.title}</span>
          <button className="px danger" disabled={busy} onClick={() => confirmDelete(`“${v.title}”`) && void run(() => removeRow('videos', v.id))}>Remove</button>
        </div>
      ))}
    </div>
  );
}

function PhotosPanel({ items, run, busy }: PanelProps<PhotoItem>) {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget, d = new FormData(form);
    const before = d.get('before'), after = d.get('after');
    if (!(before instanceof File) || !(after instanceof File)) return;
    void run(() => addPhoto(field(d, 'title'), before, after)).then((ok) => { if (ok) form.reset(); });
  };
  return (
    <div className="box">
      <h2>Photo edits (before / after)</h2>
      <form onSubmit={submit}>
        <label>Title<input name="title" type="text" required maxLength={120} /></label>
        <label>Before image<input name="before" type="file" accept={IMG} required /></label>
        <label>After image<input name="after" type="file" accept={IMG} required /></label>
        <button className="px" disabled={busy}>Upload pair</button>
      </form>
      {items.map((p) => (
        <div className="row" key={p.id}>
          <img src={fileUrl(p.before_path)} alt="Before" /><img src={fileUrl(p.after_path)} alt="After" />
          <span className="grow">{p.title}</span>
          <button className="px danger" disabled={busy} onClick={() => confirmDelete(`“${p.title}”`) && void run(() => removeRow('photo_edits', p.id, [p.before_path, p.after_path]))}>Remove</button>
        </div>
      ))}
    </div>
  );
}

function ProjectsPanel({ items, run, busy }: PanelProps<ProjectItem>) {
  const [repo, setRepo] = useState('');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [tags, setTags] = useState('');
  const [note, setNote] = useState('');

  const prefill = async () => {
    const r = parseRepo(repo);
    if (!r) { setNote('Paste a repository link like https://github.com/you/project'); return; }
    try {
      const info = await fetchRepoInfo(r.owner, r.repo);
      setTitle(info.title); setDesc(info.description); setTags(info.tags.join(', ')); setNote('Filled from GitHub. Edit as you like.');
    } catch (e) { setNote(e instanceof Error ? e.message : 'Could not reach GitHub.'); }
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const r = parseRepo(repo);
    if (!r) { setNote('Paste a repository link like https://github.com/you/project'); return; }
    const form = e.currentTarget;
    const files = new FormData(form).getAll('shots').filter((f): f is File => f instanceof File && f.size > 0);
    const list = tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8);
    void run(() => addProject({ title: title.trim(), repoUrl: r.url, description: desc.trim(), tags: list, files })).then((ok) => {
      if (ok) { form.reset(); setRepo(''); setTitle(''); setDesc(''); setTags(''); setNote(''); }
    });
  };
  return (
    <div className="box">
      <h2>GitHub projects</h2>
      <form onSubmit={submit}>
        <label>GitHub repository link
          <input type="url" required value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="https://github.com/you/project" />
        </label>
        <button type="button" className="px" onClick={() => void prefill()}>Fetch name &amp; description from GitHub</button>
        {note && <p className="note">{note}</p>}
        <label>Title<input type="text" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label>Short description<textarea rows={3} maxLength={400} value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
        <label>Tags (comma separated)<input type="text" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="React, TypeScript" /></label>
        <label>Demo screenshots (up to {MAX_FILES}, 5 MB each)<input name="shots" type="file" accept={IMG} multiple /></label>
        <button className="px" disabled={busy}>Add project</button>
      </form>
      {items.map((p) => (
        <div className="row" key={p.id}>
          {p.screenshots[0] && <img src={fileUrl(p.screenshots[0])} alt="" />}
          <span className="grow"><b>{p.title}</b><br />{p.repo_url.replace('https://github.com/', '')} · {p.screenshots.length} screenshot(s)</span>
          <button className="px danger" disabled={busy} onClick={() => confirmDelete(`“${p.title}”`) && void run(() => removeRow('projects', p.id, p.screenshots))}>Remove</button>
        </div>
      ))}
    </div>
  );
}
