# URWA Roles, Admissions and Collaboration

## Agreed access model
- Roles: `student`, `teacher` (existing Abla role), `department_member`, `admin`.
- Department members have one primary department membership.
- Department heads are department members holding the `department_head` position.
- Department members see their own department's private records.
- Cross-department collaboration is project-scoped and requires approval by the receiving department head.
- Admins retain platform-wide oversight.

## Canonical departments
Admissions; Academic; Finance; Student Affairs; Communications; HR / Abla Affairs; IT / Technical; Events; Welfare; Marketing.

Existing department records were renamed in place where the mapping was clear so existing IDs and references remain stable. New departments were added without deleting legacy records.

## Supabase changes applied
1. `urwa_roles_departments_approvals_projects`
   - Added the `department_member` role.
   - Aligned the department directory to the ten agreed departments.
   - Added standard Department Head and Department Member positions where missing.
   - Added separate department recommendation and final administrator decision fields to student, Abla and department applications.
   - Added staff invitation, project, project membership, project request, project message and project task tables with RLS.
2. `urwa_approval_workflows_and_project_membership`
   - Added controlled Admissions and HR/Academic review RPCs.
   - Added an administrator-only final decision RPC.
   - Added review event history and automatic project membership after an approved cross-department request.
3. `urwa_department_role_sync_and_review_audit_security`
   - Synchronises a profile to `department_member` when it has an active department membership and back to `student` when its last active membership ends (admins and teachers are not overwritten).
   - Prevents client-authored review history entries.
4. `urwa_trusted_department_staff_invitation_signup`
   - Only a valid approved invitation can create a department-member account through the auth signup trigger.
5. `urwa_lock_down_new_helper_permissions`
   - Restricts direct execution of new helper/trigger functions.

## Edge Function
`send-department-staff-invitation` is deployed with JWT verification. It only sends an invitation when the caller is an approved admin and the invitation has already been approved.

## Frontend status
- The department sign-in, workspace and operations pages are now present in the repository's `main` branch.
- Department sign-in expects the `department_member` role and routes to the department workspace.
- The workspace rejects student and teacher roles; administrator access remains available.
- Department operations UI is present, but separate-account end-to-end permission tests are still outstanding.

## Remaining integration work
- Add department-head invitation form and admin invitation review/send controls to the department workspace.
- Wire Admissions review and final admin decision controls into the student admissions queue.
- Wire HR and Academic review stages plus final admin decision into the Abla application queue.
- Add project creation, receiving-head approval, project messaging and project task controls to the department workspace.
- Run authenticated end-to-end tests for all four roles and all account statuses before merging or deploying.

## Deployment note
The Supabase schema and Edge Function changes are live. The public website and department pages are deployed through the Vercel project linked to `Meedraar/Urwa` on `main`. The older feature-branch status in earlier project notes is superseded by the current deployment.

## Operations workflow UI

The feature branch now includes `portal/departments/operations.html` and `js/urwa-operations.js`, linked from the department workspace and administrator navigation.

Implemented screens and actions:
- Department Heads submit staff invitations; Administration approves or declines; approved invitations invoke the secured `send-department-staff-invitation` Edge Function.
- Department Heads create projects and request a named member from another department. The receiving Department Head approves or declines; the database trigger grants project membership on approval.
- Project members can post project messages, create tasks, save meeting notes, and upload/open private project files. Storage is restricted to project members; project leads can delete files.
- Admissions members submit student recommendations; Administration records final student decisions through `finalize_urwa_application`.
- HR / Abla Affairs and Academic members submit their respective Abla recommendations; Administration records the final Abla decision.
- Admin-created projects require selecting a lead department. Department members without leadership roles cannot create projects or send cross-department invitations.

Additional live migration:
- `20261121120000_add_project_meeting_notes_and_private_files` creates `department_project_meeting_notes`, its RLS policies, and the private `urwa-project-files` Storage bucket.
- Source is tracked at `supabase/migrations/20261121120000_add_project_meeting_notes_and_private_files.sql`.

## Verification boundary

JavaScript syntax parsing passed for `js/urwa-operations.js`. The new workflow screens have not been browser-tested with separate authenticated role accounts, and the new RLS flows have not been exercised end-to-end. Email delivery depends on the configured Supabase Auth email provider. This branch is not merged and no website deployment was performed. Review the existing Supabase Security Advisor findings before production use.

- `20261121123000_fix_staff_invitation_department_scope_policy` tightens the staff-invitation insert policy so the selected position must belong to the same department as the invitation.
