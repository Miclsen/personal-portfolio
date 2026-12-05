# Jed Miclsen R. Cada | Portfolio (React + TypeScript + Vite)

    npm install
    npm run dev        # local dev server (http://localhost:5173)
    npm run typecheck  # TypeScript check
    npm run build      # production build in dist/

## Files
- `src/App.tsx`: scene state (room / Headspace / Whitespace), fade transitions
- `src/components.tsx`: public UI (resume modal, tabs, project cards, video embeds, before/after sliders)
- `src/Admin.tsx`: admin panel (GitHub login, upload / remove content)
- `src/data.ts`, `src/supabase.ts`: database + storage access, input validation
- `src/engine.ts`: pixel-art canvas scenes and animations
- `supabase/schema.sql`: tables, storage bucket and security rules
- `.github/workflows/deploy.yml`: GitHub Pages deploy

Without Supabase keys the site still works and shows placeholder content.

## Admin panel setup (Supabase + GitHub login)

The admin page is at `/#/admin` (for example `https://YOU.github.io/REPO/#/admin`). Only your GitHub account can change content.

1. Create a free project at supabase.com.
2. Find your GitHub numeric id at `https://api.github.com/users/YOUR-USERNAME` (the `"id"` field). Put it in `supabase/schema.sql` where it says `REPLACE_WITH_YOUR_GITHUB_NUMERIC_ID`, then run the whole file in Supabase > SQL Editor.
3. GitHub > Settings > Developer settings > OAuth Apps > New OAuth App. Homepage URL: your site URL. Authorization callback URL: `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`. Copy the Client ID and generate a Client Secret.
4. Supabase > Authentication > Providers > GitHub: enable it and paste the Client ID and Secret.
5. Supabase > Authentication > URL Configuration: set Site URL to your published site URL, and add Redirect URLs for it and for `http://localhost:5173/`.
6. Copy `.env.example` to `.env` and fill in the project URL and anon key (Supabase > Project Settings > API).
7. For GitHub Pages: repo Settings > Secrets and variables > Actions > add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The included workflow passes them to the build.
8. Sign in once at `/#/admin`, then in Supabase > Authentication > Sign In / Providers turn off "Allow new users to sign up" for an extra lock.

Security: the database and the image bucket only accept writes from your GitHub identity (`public.is_admin()` in the SQL). Everyone else can only read. The anon key in the site is public by design.
