# Rainbow Exchange Gift

One shared draw for seven friends. Run Node 22.12+ with pnpm 11, then `pnpm install` and `pnpm dev`. With both environment values absent, the labeled demo uses one browser and local storage only. Use localhost or HTTPS.

## Shared party setup

1. In a fresh Supabase project enable anonymous sign-ins. Keep the private schema outside the exposed Data API schemas. Enable private Realtime channels and disable public channel access for this project.
2. In SQL Editor run [setup.sql](supabase/setup.sql) once. In a new query run `select * from private.create_party();`. Keep the returned token private. Only its hash is stored. Generate a separate party for testing.
3. Put VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local using the values from Connect. Restart Vite. Never use a secret key. The Supabase GitHub integration is optional.
4. For Vercel select Vite, keep the repository root, set both variables for Preview and Production, build with `pnpm build` and publish `dist`. Test `feat/party-wheel` on a preview before merging to `main`. Rebuild after any environment changes.
5. Open your site with `/#invite=TOKEN` appended, substituting the full party token. Share that original link privately. The app removes the fragment once joined. Anyone with the link can join and use handoff, so only share it with the group.

## Rehearsal

Open the test link in two independent browser sessions. Spin together, confirm distinct holds, refresh, then submit. Check both names appear across devices. Leave a hold for two minutes and verify it becomes free. Pass the phone after saving to play the next turn. Fill seven slots, confirm the final board and share it. Use a fresh token for the event.

See [the design and protocol](PLAN.md). The wheel uses React, SVG, CSS transitions, Lucide and locally packaged fonts. The private broadcast sends only revision changes. Focus, expiry and a 20-second poll also reconcile the board.
