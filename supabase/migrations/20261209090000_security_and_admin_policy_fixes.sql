-- Restrict anonymous execution of security-definer routines and allow administrators
-- to create assignments and manage timetable entries on behalf of assigned teachers.
begin;

revoke execute on function public.current_role() from public, anon;
revoke execute on function public.finalize_urwa_student_admission(uuid,text,uuid,text) from public, anon;
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.is_approved_teacher_of(uuid) from public, anon;
revoke execute on function public.record_learning_assessment(uuid,numeric,text,date) from public, anon;
revoke execute on function public.review_admin_application(uuid,text) from public, anon;
revoke execute on function public.review_department_application(uuid,text,text) from public, anon;
revoke execute on function public.review_learning_assessment(uuid,boolean,text) from public, anon;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

grant execute on function public.current_role() to authenticated;
grant execute on function public.finalize_urwa_student_admission(uuid,text,uuid,text) to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_approved_teacher_of(uuid) to authenticated;
grant execute on function public.record_learning_assessment(uuid,numeric,text,date) to authenticated;
grant execute on function public.review_admin_application(uuid,text) to authenticated;
grant execute on function public.review_department_application(uuid,text,text) to authenticated;
grant execute on function public.review_learning_assessment(uuid,boolean,text) to authenticated;

drop policy if exists "admin creates assignments" on public.assignments;
create policy "admin creates assignments"
on public.assignments for insert to authenticated
with check (is_admin());

drop policy if exists "assigned teachers manage their timetable" on public.halaqa_timetable;
create policy "assigned teachers manage their timetable"
on public.halaqa_timetable for all to authenticated
using (
  is_admin()
  or exists (
    select 1 from public.teacher_assignments ta
    where ta.teacher_id = (select auth.uid())
      and ta.halaqa_id = halaqa_timetable.halaqa_id
  )
)
with check (
  is_admin()
  or (
    teacher_id = (select auth.uid())
    and exists (
      select 1 from public.teacher_assignments ta
      where ta.teacher_id = (select auth.uid())
        and ta.halaqa_id = halaqa_timetable.halaqa_id
    )
  )
);

commit;
