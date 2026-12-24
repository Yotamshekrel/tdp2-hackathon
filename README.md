# TDP² Hackathon 2027: judging app

Phones rate each team as it goes on stage. Admins run the event and are the only ones who see results.

## Run locally

Start the local database (in memory, demo data, cleared on restart) and the app in two terminals:

```bash
npm run dev:db
```

```bash
npm run dev
```

Open http://localhost:5199. Tests: `npm test`.

Demo admin: `aa111a` with the password in `dev/demo-seed.sql`. If `db/seed.local.sql` exists it runs after the demo data. That file holds the real admins and password, and git ignores it.

## How it fits together

| Part | Where |
|---|---|
| Screens (React, static files) | `src/`, hosted on GitHub Pages |
| Rules, scoring and permissions | `db/*.sql`, functions inside Postgres |
| Tests of the rules | `tests/` |

The browser can only call the `hack_*` functions. The tables are private, and only an admin session gets ratings of other people or results.

**Score:** each judge is worth a fixed percentage (10% by default) and the crowd average gets the rest, shown out of 100. A judge who skipped a team gives that share to the other judges. A judge who is cancelled or removed gives it to the crowd.

**Joining:** the link people get ends with `#k=<code>`. New people can only register with that code. Admins copy the full link from Settings.

## Set up the hosted database

The live app uses a Neon project (`tdp2-hackathon`, Frankfurt, database `judging`) with the Data API on.

1. Turn on the Data API with external authentication: JWKS URL `<site>/jwks.json`, audience `tdp2-judging`, schema `public`, no default grants. This creates the `anonymous` role. Then run `db/001` to `db/005` in order and refresh the schema cache.
2. Run `db/seed.local.sql` by hand: the admins, `judging.set_admin_password(...)` and `judging.set_join_code(...)`. Never commit it.
3. In the GitHub repository, set the Actions variable `VITE_API_URL` and `VITE_API_TOKEN`, and run the Deploy workflow again.

The token is public and only lets the browser call the `hack_*` functions. It expires on 1 April 2027. Its private key was thrown away, so a new token also needs a new `public/jwks.json`.
