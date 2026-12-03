# Security-First Engineering Rules

Every change in this project must follow these rules:

1. **Secrets & Environment Variables**: All API keys, tokens, database URLs, and credentials live in `.env` only (never committed; `.env.example` documents required keys). Never expose server secrets in client components or `NEXT_PUBLIC_*` vars.
2. **Rate Limiting**: Enforce `enforceRateLimit` on all public, auth, upload, and search endpoints; return `429` on excess.
3. **Input Validation & Sanitization**: Validate all inputs server-side with `zod` before database writes or business logic.
4. **Authentication & Authorization**: Hash passwords with `scrypt`/`argon2`/`bcrypt`, use httpOnly cookies for sessions, and verify both identity (`getActor`) and permissions (`assertCan`/`requireApiPermission`) on every protected route.
5. **SQL & Database Security**: Use Drizzle ORM / parameterized queries only; never concatenate user input into SQL; never leak raw DB errors to clients.
6. **CORS & Origin Checks**: Never use wildcard `*` CORS in production; validate `Origin` on state-changing multipart routes.
7. **HTTP Security Headers**: Keep `poweredByHeader: false`, `CSP`, `X-Frame-Options`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and production `HSTS` in `next.config.ts`.
8. **File Upload Safety**: Validate MIME/magic bytes, file extensions, dimensions, and byte limits server-side; store with UUID filenames outside public web root.
9. **Error Handling & Logging**: Use `AppError` for safe user-facing messages and `logError` for structured server logs; never expose stack traces to clients.
10. **Dependency Security**: Keep `package-lock.json` pinned and run `npm audit` before shipping.
11. **XSS Prevention**: Never use `dangerouslySetInnerHTML`, `eval()`, `new Function()`, or raw `innerHTML` with untrusted content.
12. **Deploy Checklist**: Verify `.env` is untracked, production secrets (`DATABASE_URL`, `APP_ENCRYPTION_KEY`, `SETUP_TOKEN`, `CRON_SECRET`) are set, HTTPS is enforced, and `npm run verify` passes before every deploy.
