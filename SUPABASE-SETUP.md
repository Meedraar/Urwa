# URWA — Supabase setup

## Active project

- **Project reference:** `qtiffwoqimtuchjrnjaa`
- **Project URL:** `https://qtiffwoqimtuchjrnjaa.supabase.co`
- **Client configuration:** `js/supabase.js`

The frontend uses the Supabase publishable key in `js/supabase.js`. This key is intended for browser use. Never place a secret or service-role key in the repository.

## Before launch

1. Confirm the new project contains the URWA schema required by the application: profiles, halaqas, student enrollments, teacher assignments, attendance, assignments, submissions, announcements, Hifdh/Muraja'ah records and department-management tables.
2. Confirm RLS is enabled and policies correctly scope records by authenticated user and role.
3. Configure Authentication → URL Configuration with the Vercel production URL and the local development URL used by VS Code.
4. Configure email confirmation and password recovery redirects for the production domain.
5. Create and approve administrator and teacher accounts using a secure admin-controlled process.
6. Test student registration, email verification, approval, student/teacher/admin sign-in, dashboard data, logout and password recovery.

## Verified project status — 9 December 2026

The live project is active and healthy. The public schema contains the URWA tables and RLS is enabled on the public tables checked during the launch audit. The live database records 40 migrations, while this repository currently contains only 10 migration SQL source files. The checked-in `supabase-schema.sql` is an initial schema reference, not a complete reconstruction of the current live database. Recover and commit the missing migration sources before relying on a fresh-project restore.

The Supabase Security Advisor currently reports warnings for anonymous execution grants on security-definer functions, anonymous-access policy scope, and disabled leaked-password protection. These require review before real student records are handled. The production Auth URL allowlist, email confirmation behaviour, password recovery redirect and email delivery provider still need an owner-side verification.

## Important

This repository's frontend now points to the new Supabase project. That does not automatically copy tables, policies, Auth users or records from the old project. Verify and migrate the required schema and data separately before relying on the new backend in production. Keep the old project available until migration and testing are complete.
