# URWA — Urwatul Wuthqaa

**The Firmest Handhold**

URWA is an Islamic learning and community platform for students, educators (Ablas), administrators and the wider community.

## Production architecture

- **Source:** GitHub repository `Meedraar/Urwa`, branch `main`
- **Frontend:** static HTML, CSS and JavaScript
- **Hosting:** Vercel
- **Production website:** https://urwatul-wuthqa.vercel.app/
- **Backend:** Supabase project `qtiffwoqimtuchjrnjaa` (region `eu-west-2`)
- **Supabase URL:** https://qtiffwoqimtuchjrnjaa.supabase.co

The browser client is configured in `js/supabase.js` with a Supabase publishable key. Publishable keys are designed for browser use. Never put a Supabase secret or service-role key in frontend code or GitHub.

Pushes to `main` trigger the connected Vercel production deployment. The current frontend is a static site; Supabase remains the backend for authentication, database and storage.

## Main website

- Home
- About URWA / Our Story
- Mission & Vision
- Programmes and Classes
- Educators
- Events & Gatherings
- Community
- Departments
- Enrolment
- Become an Educator
- Contact

## Portal areas

- Student: registration, sign-in, password recovery, classes, timetable, assignments, learning records and messages.
- Educator: sign-in, assigned halaqas, students, attendance, assignments, submissions, progress and timetable.
- Administration: admissions, users, halaqas, educators and additional operations pages.
- Departments: department applications, workspaces, projects, collaboration and approvals.

A page existing in the repository does not mean its controls are fully connected to Supabase. See **Launch readiness** below before enabling real operations.

## Live backend snapshot — 9 December 2026

The Supabase project is active and healthy. The live database currently reports:

- 32 halaqas.
- 3 authenticated accounts: one approved administrator, one approved educator and one approved student.
- 1 educator-to-halaqa assignment and 1 student programme enrolment.
- 0 timetable records, attendance records and assignments.
- 0 active department memberships.
- 16 objects in the public `urwa-events` storage bucket.

These are live database counts, not a recommended launch dataset. Confirm the accounts are the intended initial accounts, then complete the real class allocations, schedules and operational records before opening registration.

## Launch readiness — outstanding work

1. **Finish the Admin workspace.** Attendance, Assignments, Fees, Timetable, Communication, Reports, Library, Programmes and Homework pages still need their database workflows, validation and permission checks. Several currently load only the shared navigation shell.
2. **Complete mobile QA.** The public pages and all four portal areas need real-device checks. Stylesheet versions are inconsistent across pages; do not assume the whole site is mobile-ready.
3. **Run role-based end-to-end tests.** Test student, educator, department member, administrator and super-administrator flows using separate accounts, including pending, approved and declined states.
4. **Finish Supabase security review.** Anonymous execution has been revoked from the nine flagged security-definer functions; authenticated app access is preserved for the eight application functions, and the internal RLS helper is not executable by browser roles. Admin assignment creation and timetable management policies have also been corrected. The remaining Security Advisor anonymous-policy warnings need per-policy validation (many inspected policies are already restricted to `authenticated`, while public enquiry submission and active department directory reads are intentional). Enable leaked-password protection in the Supabase Auth dashboard before launch.
5. **Finish Auth configuration.** Verify the production Site URL, redirect allowlist, email confirmation, password-reset redirects and a reliable email delivery provider.
6. **Make database setup reproducible.** The live database has 40 recorded migrations; the repository now includes the source for the security/admin policy migration applied on 9 December 2026, but historical migration sources are still incomplete. `supabase-schema.sql` is an initial schema, not a complete rebuild of the live database. Recover and commit the missing migration sources before relying on a fresh-project restore.
7. **Confirm operational content.** Approve educator profiles and portraits, assign educators to halaqas, publish class timetables, confirm programme descriptions and fees, and verify contact and event information.
8. **Publish legal and support information.** Add approved Privacy Policy, Terms of Use, safeguarding / student-data handling guidance and a monitored contact channel.
9. **Complete release checks.** Test every public form, sign-in, sign-out, password reset, protected route, storage upload/view, error state, keyboard navigation and mobile menu on production.

## Supabase security

- Keep Row Level Security enabled on every exposed table.
- Public registration must not allow users to assign privileged roles.
- Keep student, educator, department and administrator permissions enforced by database policies and trusted server-side functions.
- Never commit service-role keys, database passwords or private credentials.
- Review the Supabase Security Advisor after each security change.

## Repository notes

- `supabase/migrations/` contains the migration SQL currently committed to source control, including `20261209090000_security_and_admin_policy_fixes.sql`.
- `supabase-schema.sql` is retained as the initial schema reference only.
- `supabase-live-hardening.sql` is a historical hardening script. Do not rerun it blindly against the live database.
- The event media upload utility and its dependency manifest are isolated in `assets/URWA_Events_Supabase_Upload_Pack/`. Its local `.env` must remain untracked and private.

