import { supabase } from './supabase.js';
import './halaqa-messaging.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));
const date = (value) => value ? new Date(value).toLocaleDateString() : '—';
const status = (id, title, message, bad = false) => {
  const node = document.getElementById(id);
  if (!node) return;
  node.replaceChildren();
  const heading = document.createElement('strong');
  heading.textContent = title;
  const detail = document.createElement('p');
  detail.textContent = message;
  node.append(heading, detail);
  node.classList.toggle('is-error', bad);
};
const fail = (error) => { throw new Error(error?.message || 'The request could not be completed.'); };

async function currentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error) fail(error);
  if (!data.user) throw new Error('Please sign in again.');
  return data.user;
}

async function adminLoad(user) {
  try {
    const [peopleQ, enrollQ, programmeEnrollQ, halaqaQ, assignmentQ, attendanceQ, teacherAppsQ, departmentAppsQ] = await Promise.all([
      supabase.from('profiles').select('id,full_name,email,role,status,admin_level,created_at'),
      supabase.from('student_enrollments').select('*'),
      supabase.from('student_programme_enrollments').select('*'),
      supabase.from('halaqas').select('*').order('name'),
      supabase.from('teacher_assignments').select('*'),
      supabase.from('attendance').select('id,status'),
      supabase.from('teacher_applications').select('id,area_of_interest,teaching_background,availability,status,admin_decision'),
      supabase.from('department_applications').select('id,applicant_id,department_id,position_id,status,admin_decision,created_at,departments(name),department_positions(title)')
    ]);
    [peopleQ, enrollQ, programmeEnrollQ, halaqaQ, assignmentQ, attendanceQ, teacherAppsQ, departmentAppsQ].forEach(q => { if (q.error) fail(q.error); });
    const people = peopleQ.data || [], enroll = enrollQ.data || [], programmeEnrollments = programmeEnrollQ.data || [], halaqas = halaqaQ.data || [];
    const assignments = assignmentQ.data || [], attendance = attendanceQ.data || [], teacherApps = teacherAppsQ.data || [], departmentApps = departmentAppsQ.data || [];
    const students = people.filter(p => p.role === 'student');
    const teachers = people.filter(p => p.role === 'teacher');
    const byStudent = new Map(enroll.map(e => [e.student_id, e]));
    const byId = new Map(people.map(p => [p.id, p]));
    const byHalaqa = new Map(halaqas.map(h => [h.id, h]));
    const announcementTarget = $('#announcement-halaqa');
    if (announcementTarget) announcementTarget.innerHTML = '<option value="">All selected audiences</option>' + halaqas.filter(h => h.is_active).map(h => '<option value="' + h.id + '">' + esc(h.name) + '</option>').join('');
    const options = (selected) => '<option value="">Choose halaqa</option>' +
      halaqas.filter(h => h.is_active).map(h => '<option value="' + h.id + '" ' +
      (h.id === selected ? 'selected' : '') + '>' + esc(h.name) + '</option>').join('');
    
    const put = (selector, html, empty) => { const node = $(selector); if (node) node.innerHTML = html || empty; };

    const accountRows = people.map(p => {
      const enrollment = byStudent.get(p.id);
      const accountStatus = enrollment?.status || p.status || 'pending';
      const roleLabel = p.role === 'teacher' ? 'Educator' : p.role === 'admin' ? 'Administrator' : p.role === 'department_member' ? 'Department Applicant / Member' : 'Student';
      return '<tr><td><b>' + esc(p.full_name || '—') + '</b></td><td>' + esc(p.email || '—') +
        '</td><td>' + roleLabel + '</td><td>' + esc(accountStatus.charAt(0).toUpperCase() + accountStatus.slice(1)) +
        '</td><td>' + date(p.created_at) + '</td></tr>';
    }).join('');
    put('#admin-account-status-body', accountRows, '<tr><td colspan="5">No accounts found.</td></tr>');

    const pending = students.filter(p => (byStudent.get(p.id)?.status || p.status) === 'pending');

    // One central approval queue. Departmental reviewers cannot activate accounts.
    let centralApprovalPanel = $('#admin-central-approvals');
    if (!centralApprovalPanel && $('#admin-admissions-body')) {
      centralApprovalPanel = document.createElement('section');
      centralApprovalPanel.id = 'admin-central-approvals';
      centralApprovalPanel.className = 'panel';
      $('#admin-admissions-body').closest('section')?.before(centralApprovalPanel);
    }
    const pendingMembers = people.filter(p =>
      ['student','teacher','department_member'].includes(p.role) && p.status === 'pending'
    );
    if (centralApprovalPanel) {
      const centralRows = pendingMembers.map(p => {
        const enrollment = byStudent.get(p.id) || {};
        const teacherApplication = teacherApps.find(a => a.id === p.id) || {};
        const departmentApplication = departmentApps.find(a => a.applicant_id === p.id);
        const kind = p.role === 'student' ? 'Student' : p.role === 'teacher' ? 'Educator' : 'Departmental member';
        const details = p.role === 'student'
          ? (enrollment.programme || 'Student admission')
          : p.role === 'teacher'
            ? (teacherApplication.area_of_interest || 'Educator application')
            : (departmentApplication?.departments?.name || 'Department application') +
              (departmentApplication?.department_positions?.title ? ' · ' + departmentApplication.department_positions.title : '');
        const programmeChoices = [
          { key: 'Quran Halaqa', label: 'Qur’an Halaqa', schedule: 'Morning or Evening', sessions: ['Morning','Evening'] },
          { key: 'Tajweed', label: 'Tajweed', schedule: 'Saturday & Sunday', sessions: ['Saturday & Sunday'] },
          { key: 'Tafseer', label: 'Tafseer', schedule: 'Sunday', sessions: ['Sunday'] }
        ];
        const placement = p.role === 'student'
          ? '<div class="urwa-admin-placement">' +
            programmeChoices.map(programme => {
              const selected = (enrollment.programme || 'Quran Halaqa') === programme.key;
              return '<fieldset class="urwa-programme-placement"><label><input type="checkbox" data-student-programme="' + p.id + '" value="' + programme.key + '" ' + (selected ? 'checked' : '') + '> ' + programme.label + '</label>' +
                '<small>' + programme.schedule + '</small>' +
                (programme.key === 'Quran Halaqa' ? '<select aria-label="Qur’an Halaqa session" data-student-session="' + p.id + '" data-programme-key="' + programme.key + '"><option value="Morning">Morning</option><option value="Evening">Evening</option></select>' : '') +
                '<select aria-label="' + programme.label + ' Halaqa" data-student-halaqa="' + p.id + '" data-programme-key="' + programme.key + '">' +
                '<option value="">Choose Halaqa</option>' + halaqas.filter(h => h.is_active).map(h => '<option value="' + h.id + '">' + esc(h.name) + '</option>').join('') + '</select>' +
                '<select aria-label="' + programme.label + ' Abla" data-student-abla="' + p.id + '" data-programme-key="' + programme.key + '">' +
                '<option value="">Choose Abla</option>' + teachers.filter(t => t.status === 'approved').map(t => '<option value="' + t.id + '">' + esc(t.full_name || 'Educator') + '</option>').join('') + '</select></fieldset>';
            }).join('') +
            '<select aria-label="Assign learning level for ' + esc(p.full_name || 'student') + '" data-student-level="' + p.id + '">' +
            ['Qaida','Level 1 – Foundation','Level 2 – Growth','Level 3 – Mastery'].map(level => '<option value="' + esc(level) + '" ' + ((enrollment.level || 'Qaida') === level ? 'selected' : '') + '>' + esc(level) + '</option>').join('') +
            '</select></div>'
          : '';
        return '<tr><td><b>' + esc(p.full_name || '—') + '</b><small>' + esc(p.email || '') +
          '</small></td><td>' + kind + '</td><td>' + esc(details) + '</td><td>Pending</td><td>' +
          placement +
          '<button class="urwa-btn urwa-btn-primary urwa-btn-small" type="button" data-central-review="' + p.id + '" data-applicant-role="' + p.role + '" data-decision="approve">Approve</button> ' +
          '<button class="urwa-btn urwa-btn-outline urwa-btn-small" type="button" data-central-review="' + p.id + '" data-applicant-role="' + p.role + '" data-decision="reject">Reject</button></td></tr>';
      }).join('');
      centralApprovalPanel.innerHTML = '<div class="panel-header"><h2>Central Membership Approvals</h2></div>' +
        '<p>All student, educator and departmental membership applications are approved by URWA Admin. Departmental roles and educators cannot activate accounts or approve applicants.</p>' +
        '<div class="table-wrapper"><table><thead><tr><th>Applicant</th><th>Application type</th><th>Details</th><th>Status</th><th>Admin decision &amp; placement</th></tr></thead><tbody>' +
        (centralRows || '<tr><td colspan="5">No pending membership applications.</td></tr>') +
        '</tbody></table></div>';
      // Halaqa names are the 32 named URWA groups; choose an approved Abla account separately.
    }

    // Learning level cycle and assessment recommendation review (admin only).
    let learningPanel = $('#learning-level-management');
    if (!learningPanel && $('#admin-students-body')) {
      learningPanel = document.createElement('section');
      learningPanel.id = 'learning-level-management';
      learningPanel.className = 'panel';
      $('#admin-students-body').closest('section')?.before(learningPanel);
    }
    if (learningPanel) {
      const [cycleQ, assessmentQ, educatorLevelsQ] = await Promise.all([
        supabase.from('learning_level_cycles').select('*').order('starts_on', { ascending: false }),
        supabase.from('learning_assessments').select('id,student_id,educator_id,assessed_level,score,assessment_date,recommendation,recommended_level,review_status,notes,created_at').in('review_status', ['pending','review_required']).order('created_at', { ascending: false }),
        supabase.from('educator_level_assignments').select('educator_id,cycle_id,level')
      ]);
      [cycleQ, assessmentQ].forEach(q => { if (q.error) fail(q.error); });
      const activeCycle = (cycleQ.data || []).find(x => x.status === 'active');
      if (educatorLevelsQ.error) fail(educatorLevelsQ.error);
      const educatorLevels = educatorLevelsQ.data || [];
      const assessmentPeople = new Map(people.map(p => [p.id, p]));
      learningPanel.innerHTML = '<div class="panel-header"><h2>Learning Levels &amp; Assessments</h2></div>' +
        (activeCycle
          ? '<p>Active cycle: <b>' + esc(activeCycle.cycle_name) + '</b> · ' + date(activeCycle.starts_on) + ' – ' + date(activeCycle.ends_on) + ' <button class="primary-btn" type="button" data-complete-learning-cycle="' + activeCycle.id + '">Complete cycle</button></p>'
          : '<p>No active four-month cycle. Create one before educators can submit assessments.</p>') +
        (!activeCycle ? '<div class="table-controls"><input id="learning-cycle-name" placeholder="Cycle name (e.g. Jan–Apr 2027)"><input id="learning-cycle-start" type="date" aria-label="Cycle start date"><input id="learning-cycle-end" type="date" aria-label="Cycle end date"><button class="primary-btn" type="button" data-create-learning-cycle>Create active cycle</button></div>' : '') +
        (activeCycle ? '<h3>Educator level assignments · current cycle</h3><div class="table-wrapper"><table><thead><tr><th>Educator</th><th>Assigned level</th><th>Save</th></tr></thead><tbody>' +
          teachers.filter(t => t.status === 'approved').map(t => {
            const current = educatorLevels.find(x => x.educator_id === t.id && x.cycle_id === activeCycle.id);
            return '<tr><td>' + esc(t.full_name) + '</td><td><select data-educator-level="' + t.id + '">' +
              ['Qaida','Level 1 – Foundation','Level 2 – Growth','Level 3 – Mastery'].map(level => '<option value="' + esc(level) + '" ' + (current?.level === level ? 'selected' : '') + '>' + esc(level) + '</option>').join('') +
              '</select></td><td><button class="primary-btn" type="button" data-save-educator-level="' + t.id + '">Save level</button></td></tr>';
          }).join('') + '</tbody></table></div>' : '') +
        '<h3>Recommendations awaiting review</h3>' +
        ((assessmentQ.data || []).length ? '<div class="table-wrapper"><table><thead><tr><th>Student</th><th>Educator</th><th>Current level</th><th>Score</th><th>Recommendation</th><th>Decision</th></tr></thead><tbody>' +
          assessmentQ.data.map(a => {
            const student = assessmentPeople.get(a.student_id), educator = assessmentPeople.get(a.educator_id);
            const detail = a.recommendation === 'promote' ? 'Move to ' + a.recommended_level : a.recommendation === 'demote' ? 'Move to ' + a.recommended_level : a.recommendation === 'educator_review' ? 'Review educator assignment (top level)' : a.recommendation === 'admin_review' ? 'Admin placement review required' : 'Remain at current level';
            const canApprove = !!a.recommended_level && !['admin_review','educator_review'].includes(a.recommendation);
            return '<tr><td>' + esc(student?.full_name || 'Student') + '</td><td>' + esc(educator?.full_name || 'Educator') + '</td><td>' + esc(a.assessed_level) + '</td><td>' + Number(a.score).toFixed(2) + '%</td><td>' + esc(detail) + (a.review_status === 'review_required' ? ' · Requires review' : '') + '</td><td>' +
              (canApprove ? '<button class="primary-btn" type="button" data-learning-review="' + a.id + '" data-decision="approve">Approve</button> ' : '') +
              '<button class="primary-btn" type="button" data-learning-review="' + a.id + '" data-decision="reject">Reject</button></td></tr>';
          }).join('') + '</tbody></table></div>' : '<p>No assessment recommendations are awaiting review.</p>') +
        '<p>Only approval changes a student’s level. Qaida/Level 1 results below 80% and Level 3 results above 85% require an administrator decision.</p>';
    }

    put('#admin-admissions-body', pending.map(p => {
      const e = byStudent.get(p.id) || {};
      return '<tr><td><b>' + esc(p.full_name) + '</b><small>' + esc(p.email) +
        '</small></td><td>' + esc(e.programme || '—') + '</td><td>' + date(e.created_at) +
        '</td><td>Pending</td><td class="urwa-admin-actions"><select data-admission-halaqa="' +
        p.id + '">' + options(e.halaqa_id) + '</select><button class="urwa-btn urwa-btn-primary urwa-btn-small" data-accept="' +
        p.id + '">Accept</button><button class="urwa-btn urwa-btn-outline urwa-btn-small" data-decline="' +
        p.id + '">Decline</button></td></tr>';
    }).join(''), '<tr><td colspan="5">No pending student applications.</td></tr>');

    const pendingTeachers = teachers.filter(p => p.status === 'pending');
    const pendingDepartmentApplicants = people.filter(p => p.role === 'department_member' && p.status === 'pending');
    const studentCountNode = $('#admin-total-students');
    if (studentCountNode) studentCountNode.textContent = String(students.filter(p => (byStudent.get(p.id)?.status || p.status) === 'approved').length);
    const ablaCountNode = $('#admin-total-ablas');
    if (ablaCountNode) ablaCountNode.textContent = String(teachers.filter(p => p.status === 'approved').length);
    const departmentCountNode = $('#admin-total-department');
    if (departmentCountNode) departmentCountNode.textContent = String(people.filter(p => p.role === 'department_member' && p.status === 'approved').length);
    const applicationCountNode = $('#admin-new-applications');
    if (applicationCountNode) applicationCountNode.textContent = String(pending.length + pendingTeachers.length + pendingDepartmentApplicants.length);
    const studentPendingLabel = $('#admin-student-pending-label');
    if (studentPendingLabel) studentPendingLabel.textContent = pending.length + ' pending';
    const ablaPendingLabel = $('#admin-abla-pending-label');
    if (ablaPendingLabel) ablaPendingLabel.textContent = pendingTeachers.length + ' pending';
    put('#admin-students-body', students.map(p => {
      const e = byStudent.get(p.id) || {};
      const programmes = programmeEnrollments.filter(x => x.student_id === p.id);
      const programmeNames = programmes.map(x => {
        const h = byHalaqa.get(x.halaqa_id);
        const teacher = x.teacher_id ? byId.get(x.teacher_id) : null;
        return (x.programme || 'Programme') + ' · ' + (h?.name || 'Halaqa not assigned') +
          ' · ' + (teacher?.full_name || 'Abla not assigned') + ' · ' + x.schedule;
      });
      return '<tr><td><b>' + esc(p.full_name) + '</b><small>' + esc(p.email) +
        '</small></td><td>' + esc(programmeNames.join('; ') || e.programme || '—') + '</td><td>' +
        esc(programmes.length ? programmes.map(x => byHalaqa.get(x.halaqa_id)?.name || 'Not assigned').join(', ') : 'Not assigned') +
        '</td><td>' + esc(programmes.length ? programmes.map(x => byId.get(x.teacher_id)?.full_name || 'Not assigned').join(', ') : 'Not assigned') +
        '</td><td>' + esc(e.status || p.status) + '</td></tr>';
    }).join(''), '<tr><td colspan="5">No student accounts yet.</td></tr>');

    put('#admin-teachers-body', teachers.map(p => {
      const application = teacherApps.find(a => a.id === p.id) || {};
      const assigned = assignments.filter(a => a.teacher_id === p.id);
      const names = assigned.map(a => byHalaqa.get(a.halaqa_id)?.name).filter(Boolean);
      const learnerCount = programmeEnrollments.filter(e => e.status === 'approved' &&
        assigned.some(a => a.halaqa_id === e.halaqa_id)).length;
      return '<tr><td><b>' + esc(p.full_name) + '</b><small>' + esc(p.email) +
        '</small></td><td>' + esc(application.area_of_interest || 'Not specified') +
        (application.teaching_background ? '<small>' + esc(application.teaching_background) + '</small>' : '') +
        '</td><td>' + esc(names.join(', ') || 'Not assigned') +
        '</td><td>' + learnerCount + '</td><td>' + esc(p.status) +
        (p.status === 'pending' ? ' <button class="urwa-btn urwa-btn-primary urwa-btn-small" data-approve-teacher="' + p.id + '">Approve</button><button class="urwa-btn urwa-btn-outline urwa-btn-small" data-cancel-teacher="' + p.id + '">Cancel</button>' : '') +
        '<div class="urwa-admin-actions"><select data-teacher-halaqa="' + p.id + '">' +
        options('') + '</select><button class="urwa-btn urwa-btn-outline urwa-btn-small" data-assign="' +
        p.id + '">Assign</button></div></td></tr>';
    }).join(''), '<tr><td colspan="5">No educator accounts. Educator accounts must be created through a trusted administrator workflow.</td></tr>');

    const stats = $('.admin-kpi .urwa-stat-value');
    if (stats[0]) stats[0].textContent = students.filter(p => (byStudent.get(p.id)?.status || p.status) === 'approved').length;
    if (stats[1]) stats[1].textContent = teachers.filter(p => p.status === 'approved').length;
    if (stats[2]) stats[2].textContent = pending.length;
    if (stats[3]) stats[3].textContent = halaqas.filter(h => h.is_active).length;
    if (stats[4]) stats[4].textContent = attendance.length
      ? Math.round(attendance.filter(a => ['present', 'late'].includes(a.status)).length / attendance.length * 100) + '%' : '—';
    // Populate the detailed admin dashboard from the same live Supabase records.
    const approvedEnrollments = programmeEnrollments.filter(e => e.status === 'approved');
    const programmeCounts = new Map();
    approvedEnrollments.forEach(e => {
      const name = (e.programme || 'Programme not specified').trim();
      programmeCounts.set(name, (programmeCounts.get(name) || 0) + 1);
    });
    const programmeEntries = [...programmeCounts.entries()].sort((a,b) => b[1]-a[1]).slice(0,6);
    put('#admin-programme-management-body', [...programmeCounts.entries()].sort((a,b) => a[0].localeCompare(b[0])).map(([name,count]) =>
      '<tr><td>' + esc(name) + '</td><td>—</td><td>—</td><td>' + count + '</td><td><span class="status">Active</span></td></tr>'
    ).join(''), '<tr><td colspan="5">No programme enrolments have been recorded yet.</td></tr>');
    const maxProgramme = Math.max(1, ...programmeEntries.map(x => x[1]));
    put('#admin-programme-chart', programmeEntries.length ? programmeEntries.map(([name,count]) =>
      '<div class="admin-bar-item"><strong>' + count + '</strong><div class="admin-bar-track"><i class="admin-bar-fill" style="height:' +
      Math.max(5, Math.round(count/maxProgramme*100)) + '%"></i></div><small title="' + esc(name) + '">' + esc(name) + '</small></div>'
    ).join('') : '<p class="admin-empty">No approved programme enrolments to chart yet.</p>');
    const renderHalaqaRow = (h, includeAction = false) => {
      const assigned = assignments.filter(a => a.halaqa_id === h.id);
      const studentCount = approvedEnrollments.filter(e => e.halaqa_id === h.id).length;
      const teacherNames = assigned.map(a => byId.get(a.teacher_id)?.full_name).filter(Boolean);
      const statusLabel = h.is_active ? 'Active' : 'Inactive';
      return '<tr><td><b>' + esc(h.name) + '</b></td><td>' + esc(teacherNames.join(', ') || 'Not assigned') +
        '</td><td>' + studentCount + '</td><td><span class="admin-mini-status">' + statusLabel + '</span></td>' +
        (includeAction ? '<td><a class="urwa-btn urwa-btn-outline urwa-btn-small" href="../departments/index.html">Manage</a></td>' : '') + '</tr>';
    };
    const halaqaRows = halaqas.map(h => renderHalaqaRow(h)).join('');
    put('#admin-halaqa-overview', halaqaRows, '<tr><td colspan="4">No halaqas configured yet.</td></tr>');
    put('#admin-halaqa-management-body', halaqas.map(h => renderHalaqaRow(h, true)).join(''),
      '<tr><td colspan="5">No halaqas configured yet.</td></tr>');
    const activeHalaqaCount = halaqas.filter(h => h.is_active).length;
    const totalHalaqaNode = $('#admin-halaqa-total'); if (totalHalaqaNode) totalHalaqaNode.textContent = String(halaqas.length);
    const activeHalaqaNode = $('#admin-halaqa-active'); if (activeHalaqaNode) activeHalaqaNode.textContent = String(activeHalaqaCount);
    const upcomingHalaqaNode = $('#admin-halaqa-upcoming'); if (upcomingHalaqaNode) upcomingHalaqaNode.textContent = String(halaqas.filter(h => String(h.status || '').toLowerCase() === 'upcoming').length);
    const completedHalaqaNode = $('#admin-halaqa-completed'); if (completedHalaqaNode) completedHalaqaNode.textContent = String(halaqas.filter(h => String(h.status || '').toLowerCase() === 'completed').length);
    const halaqaSummary = $('#admin-halaqa-summary');
    if (halaqaSummary) halaqaSummary.textContent = 'Manage all ' + activeHalaqaCount + ' active halaqas, their assigned educators and enrolled students.';
    const halaqaBadge = $('#admin-halaqa-badge');
    if (halaqaBadge) halaqaBadge.textContent = activeHalaqaCount + ' active halaqas';
    const recentPeople = [...people].sort((a,b) => new Date(b.created_at || 0)-new Date(a.created_at || 0)).slice(0,5);
    put('#admin-recent-activity', recentPeople.map(p => {
      const role = p.role === 'teacher' ? 'Educator' : p.role === 'admin' ? 'Administrator' : p.role === 'department_member' ? 'Department Applicant / Member' : 'Student';
      const initials = (p.full_name || 'U').split(/\s+/).slice(0,2).map(x => x[0]).join('').toUpperCase();
      return '<div class="admin-activity-row"><span class="admin-activity-avatar">' + esc(initials) +
        '</span><div><b>' + esc(p.full_name || 'New account') + '</b><small>' + role + ' · ' +
        (p.created_at ? date(p.created_at) : 'Registration date unavailable') + '</small></div></div>';
    }).join(''), '<p class="admin-empty">No registrations to show yet.</p>');
    const presentCount = attendance.filter(a => ['present','late'].includes(a.status)).length;
    const absentCount = attendance.filter(a => a.status === 'absent').length;
    const otherCount = attendance.length - presentCount - absentCount;
    const attendanceRate = attendance.length ? Math.round(presentCount / attendance.length * 100) : 0;
    const donut = $('#admin-attendance-donut');
    if (donut) donut.style.background = 'conic-gradient(#2676dd 0 ' + attendanceRate + '%,#e16a72 ' +
      attendanceRate + '% ' + (attendance.length ? Math.round((presentCount+absentCount)/attendance.length*100) : 0) + '%,#edf1f6 0 100%)';
    const textValue = (selector,value) => { const node = $(selector); if (node) node.textContent = value; };
    textValue('#admin-attendance-percent', attendance.length ? attendanceRate + '%' : '—');
    textValue('#admin-admission-received', enroll.length);
    textValue('#admin-admission-approved', approvedEnrollments.length);
    textValue('#admin-admission-rate', enroll.length ? Math.round(approvedEnrollments.length / enroll.length * 100) + '%' : '—');
    textValue('#admin-attendance-present', presentCount);
    textValue('#admin-attendance-absent', absentCount);
    textValue('#admin-attendance-other', otherCount);
    textValue('#admin-attendance-present-module', presentCount);
    textValue('#admin-attendance-absent-module', absentCount);
    textValue('#admin-attendance-other-module', otherCount);
    textValue('#admin-attendance-rate-module', attendance.length ? attendanceRate + '%' : '—');
    textValue('#admin-report-students', students.filter(p => (byStudent.get(p.id)?.status || p.status) === 'approved').length);
    textValue('#admin-report-ablas', teachers.filter(p => p.status === 'approved').length);
    textValue('#admin-report-pending', pending.length + pendingTeachers.length + pendingDepartmentApplicants.length);
    textValue('#admin-report-halaqas', halaqas.length);
    put('#admin-programmes-module-body', [...programmeCounts.entries()].sort((a,b) => a[0].localeCompare(b[0])).map(([name,count]) =>
      '<tr><td>' + esc(name) + '</td><td>' + count + '</td></tr>'
    ).join(''), '<tr><td colspan="2">No approved programme enrolments recorded.</td></tr>');
    textValue('#admin-pending-count', pending.length);
    textValue('#admin-teacher-pending', teachers.filter(p => p.status === 'pending').length);
    textValue('#admin-unassigned-count', approvedEnrollments.filter(e => !e.halaqa_id).length);

    const adminAccounts = people.filter(p => p.role === 'admin');
    const currentProfile = people.find(p => p.id === user.id);
    const isSuperAdmin = currentProfile?.admin_level === 'super_admin';
    const adminPanel = $('#super-admin-management');
    if (adminPanel) adminPanel.hidden = !isSuperAdmin;
    const adminRows = adminAccounts.map(p => {
      const level = p.admin_level || 'standard';
      const action = p.id === user.id
        ? '<span class="urwa-badge info">Current account</span>'
        : '<button class="urwa-btn urwa-btn-outline urwa-btn-small" data-admin-level="' + p.id +
          '" data-next-level="' + (level === 'super_admin' ? 'standard' : 'super_admin') + '">' +
          (level === 'super_admin' ? 'Make Standard Admin' : 'Grant Super Admin') + '</button>';
      return '<tr><td><b>' + esc(p.full_name || '—') + '</b></td><td>' + esc(p.email || '—') +
        '</td><td>' + (level === 'super_admin' ? 'Super Admin' : 'Standard Admin') +
        '</td><td>' + esc(p.status) + '</td><td>' + action + '</td></tr>';
    }).join('');
    put('#super-admin-list', adminRows, '<tr><td colspan="5">No administrator accounts found.</td></tr>');
    document.querySelectorAll('[data-admin-level]').forEach(button => {
      button.hidden = !isSuperAdmin;
    });
    status('admin-live-status', 'Supabase connection active',
      (isSuperAdmin ? 'Super Admin access · ' : 'Standard Admin access · ') +
      students.length + ' students · ' + pending.length + ' pending applications · ' +
      teachers.length + ' educators · ' + halaqas.length + ' halaqas.');
  } catch (error) {
    status('admin-live-status', 'Unable to load URWA records', error.message, true);
  }
}

async function initAdmin(user) {
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id,role,status,admin_level')
    .eq('id', user.id)
    .maybeSingle();
  if (profileError) fail(profileError);
  if (!profile || profile.role !== 'admin' || profile.status !== 'approved') {
    await supabase.auth.signOut();
    window.location.replace('/portal/admin/login.html');
    return;
  }
  await adminLoad(user);
  document.addEventListener('click', async (event) => {
    try {
      const accept = event.target.closest('[data-accept]');
      const decline = event.target.closest('[data-decline]');
      const approve = event.target.closest('[data-approve-teacher]');
      const cancelTeacher = event.target.closest('[data-cancel-teacher]');
      const assign = event.target.closest('[data-assign]');
      const adminLevel = event.target.closest('[data-admin-level]');
      const learningReview = event.target.closest('[data-learning-review]');
      const createLearningCycle = event.target.closest('[data-create-learning-cycle]');
      const completeLearningCycle = event.target.closest('[data-complete-learning-cycle]');
      const saveEducatorLevel = event.target.closest('[data-save-educator-level]');
      if (saveEducatorLevel) {
        const cycle = await supabase.from('learning_level_cycles').select('id').eq('status', 'active').maybeSingle();
        if (cycle.error) fail(cycle.error);
        if (!cycle.data) throw new Error('Create an active learning cycle first.');
        const level = $('[data-educator-level="' + saveEducatorLevel.dataset.saveEducatorLevel + '"]')?.value;
        const { error } = await supabase.from('educator_level_assignments').upsert({
          educator_id: saveEducatorLevel.dataset.saveEducatorLevel,
          cycle_id: cycle.data.id, level, assigned_by: user.id
        }, { onConflict: 'educator_id,cycle_id' });
        if (error) fail(error);
        await adminLoad(user);
      }
      if (learningReview) {
        const approve = learningReview.dataset.decision === 'approve';
        const { error } = await supabase.rpc('review_learning_assessment', {
          target_assessment_id: learningReview.dataset.learningReview,
          approve_recommendation: approve,
          decision_notes: null
        });
        if (error) fail(error);
        await adminLoad(user);
      }
      if (completeLearningCycle) {
        if (!window.confirm('Complete this learning cycle? A new cycle can then be created for the next four months.')) return;
        const { error } = await supabase.from('learning_level_cycles').update({ status: 'completed' })
          .eq('id', completeLearningCycle.dataset.completeLearningCycle).eq('status', 'active');
        if (error) fail(error);
        await adminLoad(user);
      }
      if (createLearningCycle) {
        const name = $('#learning-cycle-name')?.value.trim();
        const starts = $('#learning-cycle-start')?.value;
        const ends = $('#learning-cycle-end')?.value;
        if (!name || !starts || !ends || ends <= starts) throw new Error('Enter a cycle name and a valid four-month date range.');
        const { error } = await supabase.from('learning_level_cycles').insert({
          cycle_name: name, starts_on: starts, ends_on: ends, status: 'active', created_by: user.id
        });
        if (error) fail(error);
        await adminLoad(user);
      }
      const centralReview = event.target.closest('[data-central-review]');
      if (centralReview) {
        const targetId = centralReview.dataset.centralReview;
        const decision = centralReview.dataset.decision;
        const applicantRole = centralReview.dataset.applicantRole;
        const approvalPanel = $('#admin-central-approvals');
        if (applicantRole === 'student' && decision === 'approve') {
          const level = approvalPanel?.querySelector('[data-student-level="' + targetId + '"]')?.value;
          const selectedProgrammes = [...(approvalPanel?.querySelectorAll('[data-student-programme="' + targetId + '"]:checked') || [])];
          if (!level || !selectedProgrammes.length) throw new Error('Choose at least one programme and a learning level before approving.');
          const placements = selectedProgrammes.map(input => {
            const key = input.value;
            const halaqaId = approvalPanel.querySelector('[data-student-halaqa="' + targetId + '"][data-programme-key="' + key + '"]')?.value;
            const teacherId = approvalPanel.querySelector('[data-student-abla="' + targetId + '"][data-programme-key="' + key + '"]')?.value;
            const schedule = key === 'Quran Halaqa'
              ? (approvalPanel.querySelector('[data-student-session="' + targetId + '"][data-programme-key="' + key + '"]')?.value || 'Morning')
              : key === 'Tajweed' ? 'Saturday & Sunday' : 'Sunday';
            if (!halaqaId || !teacherId) throw new Error('Choose a Halaqa and an assigned Abla for ' + key + '.');
            return { student_id: targetId, programme: key, halaqa_id: halaqaId, teacher_id: teacherId, schedule, status: 'pending' };
          });
          const teacherLinks = [...new Map(placements.map(x => [x.teacher_id + ':' + x.halaqa_id, {
            teacher_id: x.teacher_id, halaqa_id: x.halaqa_id
          }])).values()];
          const { error: teacherAssignmentError } = await supabase.from('teacher_assignments')
            .upsert(teacherLinks, { onConflict: 'teacher_id,halaqa_id', ignoreDuplicates: true });
          if (teacherAssignmentError) fail(teacherAssignmentError);
          const { error: programmeError } = await supabase.from('student_programme_enrollments')
            .upsert(placements, { onConflict: 'student_id,programme' });
          if (programmeError) fail(programmeError);
          const { error: placementError } = await supabase.from('student_enrollments')
            .update({ level, halaqa_id: placements[0].halaqa_id, programme: placements[0].programme, preferred_session: placements[0].schedule })
            .eq('student_id', targetId).eq('status', 'pending');
          if (placementError) fail(placementError);
        }
        const { error } = await supabase.rpc('admin_review_membership_application', {
          target_user_id: targetId,
          decision,
          decision_notes: null
        });
        if (error) fail(error);
        if (applicantRole === 'student' && decision === 'approve') {
          const { error: programmeApprovalError } = await supabase.from('student_programme_enrollments')
            .update({ status: 'approved', reviewed_by: user.id, reviewed_at: new Date().toISOString() })
            .eq('student_id', targetId).eq('status', 'pending');
          if (programmeApprovalError) fail(programmeApprovalError);
        }
        await adminLoad(user);
      }
      if (accept || decline) {
        const id = (accept || decline).dataset[accept ? 'accept' : 'decline'];
        const { error } = await supabase.rpc('admin_review_membership_application', {
          target_user_id: id,
          decision: accept ? 'approve' : 'reject',
          decision_notes: null
        });
        if (error) fail(error);
        await adminLoad(user);
      }
      if (approve || cancelTeacher) {
        const teacherId = approve ? approve.dataset.approveTeacher : cancelTeacher.dataset.cancelTeacher;
        const { error } = await supabase.rpc('admin_review_membership_application', {
          target_user_id: teacherId,
          decision: approve ? 'approve' : 'reject',
          decision_notes: null
        });
        if (error) fail(error);
        await adminLoad(user);
      }
      if (adminLevel) {
        const targetId = adminLevel.dataset.adminLevel;
        const nextLevel = adminLevel.dataset.nextLevel;
        const confirmed = window.confirm('Change this administrator to ' +
          (nextLevel === 'super_admin' ? 'Super Admin' : 'Standard Admin') + '?');
        if (!confirmed) return;
        const { error } = await supabase.rpc('admin_set_admin_level', {
          target_user_id: targetId,
          new_level: nextLevel
        });
        if (error) fail(error);
        await adminLoad(user);
      }
      if (assign) {
        const teacherId = assign.dataset.assign;
        const halaqaId = $('[data-teacher-halaqa="' + teacherId + '"]')?.value;
        if (!halaqaId) throw new Error('Choose a halaqa.');
        const { error } = await supabase.from('teacher_assignments').upsert({ teacher_id: teacherId, halaqa_id: halaqaId }, { onConflict: 'teacher_id,halaqa_id', ignoreDuplicates: true });
        if (error) fail(error);
        await adminLoad(user);
      }
    } catch (error) { status('admin-live-status', 'Could not save change', error.message, true); }
  });

  const form = $('#admin-announcement-form');
  if (form) form.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const { error } = await supabase.from('announcements').insert({
        title: $('#announcement-title').value.trim(),
        message: $('#announcement-message').value.trim(),
        audience: $('#announcement-audience').value,
        halaqa_id: $('#announcement-halaqa')?.value || null,
        published_by: user.id
      });
      if (error) fail(error);
      form.reset();
      status('admin-live-status', 'Announcement published', 'Your announcement has been saved to Supabase.');
    } catch (error) { status('admin-live-status', 'Announcement failed', error.message, true); }
  });
}

async function studentLoad(user) {
  // Confirm the signed-in account is an approved student before showing portal data.
  const profileQ = await supabase.from('profiles')
    .select('id,full_name,email,role,status')
    .eq('id', user.id).maybeSingle();
  if (profileQ.error) fail(profileQ.error);
  const profile = profileQ.data;
  if (!profile || profile.role !== 'student' || profile.status !== 'approved') {
    await supabase.auth.signOut();
    window.location.replace('/portal/student/student-login.html');
    return;
  }

  const [enrollmentQ, programmeQ, attendanceQ, hifdhQ, murajaahQ, announcementsQ] = await Promise.all([
    supabase.from('student_enrollments').select('*').eq('student_id', user.id).maybeSingle(),
    supabase.from('student_programme_enrollments')
      .select('id,programme,halaqa_id,teacher_id,schedule,status')
      .eq('student_id', user.id).eq('status', 'approved'),
    supabase.from('attendance').select('status,class_date').eq('student_id', user.id),
    supabase.from('hifdh_records').select('id,surah,juz,recorded_on').eq('student_id', user.id),
    supabase.from('murajaah_records').select('id,surah,juz,completed_on').eq('student_id', user.id),
    supabase.from('announcements')
      .select('id,title,message,audience,halaqa_id,published_at')
      .or('audience.eq.all,audience.eq.students')
      .order('published_at', { ascending: false }).limit(12)
  ]);
  [enrollmentQ, programmeQ, attendanceQ, hifdhQ, murajaahQ, announcementsQ]
    .forEach(q => { if (q.error) fail(q.error); });

  const enrollment = enrollmentQ.data || {};
  const programmeEnrollments = programmeQ.data || [];
  const legacyApproved = enrollment.status === 'approved' && enrollment.halaqa_id
    ? [enrollment.halaqa_id] : [];
  const halaqaIds = [...new Set([
    ...programmeEnrollments.map(e => e.halaqa_id).filter(Boolean),
    ...legacyApproved
  ])];

  const [halaqaQ, timetableQ, assignmentQ] = await Promise.all([
    halaqaIds.length
      ? supabase.from('halaqas').select('id,name').in('id', halaqaIds)
      : Promise.resolve({ data: [], error: null }),
    halaqaIds.length
      ? supabase.from('halaqa_timetable')
          .select('id,halaqa_id,title,day_of_week,start_time,end_time,location,meeting_link,notes')
          .in('halaqa_id', halaqaIds).eq('is_active', true)
          .order('day_of_week').order('start_time')
      : Promise.resolve({ data: [], error: null }),
    halaqaIds.length
      ? supabase.from('assignments').select('id,halaqa_id,title,assignment_type,instructions,due_date,created_at')
          .in('halaqa_id', halaqaIds).order('created_at', { ascending: false })
      : Promise.resolve({ data: [], error: null })
  ]);
  [halaqaQ, timetableQ, assignmentQ].forEach(q => { if (q.error) fail(q.error); });

  const halaqas = halaqaQ.data || [];
  const timetable = timetableQ.data || [];
  const assignments = assignmentQ.data || [];
  const attendance = attendanceQ.data || [];
  const hifdh = hifdhQ.data || [];
  const murajaah = murajaahQ.data || [];
  const announcements = (announcementsQ.data || []).filter(a =>
    !a.halaqa_id || halaqaIds.includes(a.halaqa_id)
  );

  const halaqaName = id => halaqas.find(h => h.id === id)?.name || 'Halaqa';
  const programmes = programmeEnrollments.map(e => ({
    name: e.programme, halaqa: halaqaName(e.halaqa_id), schedule: e.schedule
  }));
  if (!programmes.length && enrollment.programme && enrollment.status === 'approved') {
    programmes.push({
      name: enrollment.programme,
      halaqa: enrollment.halaqa_id ? halaqaName(enrollment.halaqa_id) : 'Halaqa not assigned',
      schedule: enrollment.preferred_session || 'Schedule to be confirmed'
    });
  }

  const setText = (id, value) => {
    const node = document.getElementById(id);
    if (node) node.textContent = String(value);
  };
  const setHTML = (id, value) => {
    const node = document.getElementById(id);
    if (node) node.innerHTML = value;
  };

  const fullName = profile.full_name || user.email?.split('@')[0] || 'Student';
  const firstName = fullName.trim().split(/\\s+/)[0];
  setText('student-name', firstName);
  setText('student-profile-name', fullName);
  setText('topbar-student-name', fullName);
  setText('student-avatar', firstName.charAt(0).toUpperCase() || 'S');
  setText('student-profile-avatar', firstName.charAt(0).toUpperCase() || 'S');

  // Programme cards are based only on approved enrolments for this student.
  setText('stat-classes', programmes.length);
  setText('stat-assignments', assignments.length);
  const attendanceRate = attendance.length
    ? Math.round(attendance.filter(a => ['present', 'late'].includes(a.status)).length / attendance.length * 100)
    : null;
  setText('stat-progress', attendanceRate === null ? '—' : attendanceRate + '%');
  const progressLabel = document.querySelector('#stat-progress')?.parentElement?.querySelector('span');
  if (progressLabel) progressLabel.textContent = 'Attendance Rate';
  setText('stat-certificates', '—');

  const courseHTML = programmes.length ? programmes.map(p =>
    '<article class="course-row"><div class="course-thumb">📖</div><div>' +
    '<div class="course-name">' + esc(p.name) + '</div>' +
    '<div class="course-meta"><span>' + esc(p.halaqa) + '</span><span class="status-pill">' + esc(p.schedule) + '</span></div>' +
    '</div></article>'
  ).join('') : '<div class="empty-state"><strong>No approved classes yet.</strong>Your approved URWA programmes will appear here.</div>';
  setHTML('student-course-list', courseHTML);

  // Attendance is a real recorded metric; do not fabricate a course-completion percentage.
  const donut = document.getElementById('progress-donut');
  if (donut) donut.style.background = 'conic-gradient(#0d684e 0 ' +
    (attendanceRate ?? 0) + '%,#e8e1d4 ' + (attendanceRate ?? 0) + '% 100%)';
  setText('progress-number', attendanceRate === null ? '—' : attendanceRate + '%');
  setText('progress-completed', hifdh.length + ' Hifdh records');
  setText('progress-current', murajaah.length + ' Muraja’ah records');
  setText('progress-not-started', attendance.length + ' attendance records');

  const renderAnnouncements = announcements.length ? announcements.slice(0, 5).map(a =>
    '<article class="announcement"><div class="announcement-icon">⚑</div><div><strong>' +
    esc(a.title) + '</strong><small>' + esc(a.message) + '</small></div><time>' +
    date(a.published_at) + '</time></article>'
  ).join('') : '<div class="empty-state"><strong>No announcements yet.</strong>Updates from URWA will appear here.</div>';
  setHTML('student-announcements', renderAnnouncements);

  // Submission state is scoped to the signed-in student.
  const submissionsQ = assignments.length
    ? await supabase.from('submissions').select('assignment_id,submitted_at').eq('student_id', user.id)
    : { data: [], error: null };
  if (submissionsQ.error) fail(submissionsQ.error);
  const submittedIds = new Set((submissionsQ.data || []).map(s => s.assignment_id));
  const pendingAssignments = assignments.filter(a => !submittedIds.has(a.id));
  setText('stat-assignments', pendingAssignments.length);

  setHTML('student-assignment-list', assignments.length ? assignments.slice(0, 5).map(a =>
    '<article class="announcement"><div class="announcement-icon">▤</div><div><strong>' +
    esc(a.title) + '</strong><small>' + esc(a.assignment_type || 'Learning task') +
    ' · Due ' + date(a.due_date) + '</small></div><span class="status-pill">' +
    (submittedIds.has(a.id) ? 'Submitted' : 'Pending') + '</span></article>'
  ).join('') : '<div class="empty-state"><strong>No assignments yet.</strong>Your Abla’s assignments will appear here.</div>');

  const timetableHTML = timetable.length
    ? '<div class="table-wrap"><table><thead><tr><th>Day</th><th>Time</th><th>Class</th><th>Halaqa</th><th>Details</th></tr></thead><tbody>' +
      timetable.map(x => {
        let join = '';
        if (x.meeting_link) {
          try {
            const u = new URL(x.meeting_link);
            if (['https:', 'http:'].includes(u.protocol)) join = ' · <a href="' + esc(u.href) + '" target="_blank" rel="noopener noreferrer">Join class</a>';
          } catch (_) {}
        }
        return '<tr><td>' + esc(x.day_of_week) + '</td><td>' +
          esc(String(x.start_time).slice(0,5)) + '–' + esc(String(x.end_time).slice(0,5)) +
          '</td><td>' + esc(x.title) + '</td><td>' + esc(halaqaName(x.halaqa_id)) +
          '</td><td>' + esc(x.location || '') + join +
          (x.notes ? '<small>' + esc(x.notes) + '</small>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>'
    : '<p class="empty-state">Your Abla has not published a timetable yet.</p>';
  setHTML('student-timetable-list', timetableHTML);

  const weekday = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][new Date().getDay()];
  const now = new Date().toTimeString().slice(0,5);
  const todays = timetable.filter(x => x.day_of_week === weekday)
    .sort((a,b) => String(a.start_time).localeCompare(String(b.start_time)));
  const next = todays.find(x => String(x.start_time).slice(0,5) >= now) ||
    timetable.find(x => ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].indexOf(x.day_of_week) >
      new Date().getDay());
  if (next) {
    const join = (() => {
      try { const u = new URL(next.meeting_link); return ['https:','http:'].includes(u.protocol) ? '<a href="' + esc(u.href) + '" target="_blank" rel="noopener noreferrer">Join class →</a>' : ''; }
      catch (_) { return ''; }
    })();
    setHTML('next-class-content',
      '<div class="next-icon">▷</div><div><strong>' + esc(next.title) + '</strong><small>' +
      esc(next.day_of_week) + ' · ' + esc(String(next.start_time).slice(0,5)) +
      '–' + esc(String(next.end_time).slice(0,5)) + ' · ' + esc(halaqaName(next.halaqa_id)) +
      (join ? '<br>' + join : '') + '</small></div>');
  }

  setHTML('student-upcoming-lessons', timetable.length
    ? timetable.slice(0, 4).map(x => '<div class="announcement"><div class="announcement-icon">◷</div><div><strong>' +
      esc(x.title) + '</strong><small>' + esc(x.day_of_week) + ' · ' +
      esc(String(x.start_time).slice(0,5)) + '–' + esc(String(x.end_time).slice(0,5)) +
      ' · ' + esc(halaqaName(x.halaqa_id)) + '</small></div></div>').join('')
    : '<div class="empty-state"><strong>No upcoming lessons listed yet.</strong>Your Abla’s published timetable will appear here.</div>');

  status('student-live-overview', 'Your dashboard is up to date',
    programmes.length + ' approved programme(s) · ' + attendance.length +
    ' attendance record(s) · ' + pendingAssignments.length + ' pending assignment(s) · ' +
    hifdh.length + ' Hifdh record(s) · ' + murajaah.length + ' Muraja’ah record(s).');
}

async function teacherLoad(user) {
  const [assignmentLinksQ, assignmentsQ] = await Promise.all([
    supabase.from('teacher_assignments').select('*').eq('teacher_id', user.id),
    supabase.from('assignments').select('*').eq('teacher_id', user.id)
  ]);
  [assignmentLinksQ, assignmentsQ].forEach(q => { if (q.error) fail(q.error); });
  const links = assignmentLinksQ.data || [], halaqaIds = links.map(a => a.halaqa_id);
  let halaqas = [], enrollments = [], attendance = [];
  if (halaqaIds.length) {
    const [h, e, a] = await Promise.all([
      supabase.from('halaqas').select('*').in('id', halaqaIds),
      supabase.from('student_programme_enrollments').select('*').in('halaqa_id', halaqaIds).eq('status', 'approved'),
      supabase.from('attendance').select('*').in('halaqa_id', halaqaIds)
    ]);
    [h, e, a].forEach(q => { if (q.error) fail(q.error); });
    halaqas = h.data || []; enrollments = e.data || []; attendance = a.data || [];
  }
  let studentProfiles = [];
  if (enrollments.length) {
    const { data, error } = await supabase.from('profiles').select('id,full_name,email')
      .in('id', enrollments.map(e => e.student_id));
    if (error) fail(error);
    studentProfiles = data || [];
  }
  const byStudent = new Map(studentProfiles.map(p => [p.id, p]));
  const roster = $('#teacher-attendance-roster');
  if (roster) roster.innerHTML = enrollments.length
    ? '<div class="urwa-table-wrap"><table class="urwa-table"><thead><tr><th>Student</th><th>Halaqa</th><th>Attendance</th></tr></thead><tbody>' +
      enrollments.map(e => {
        const p = byStudent.get(e.student_id) || {};
        return '<tr data-attendance-row="' + e.student_id + '" data-halaqa-id="' + e.halaqa_id +
          '"><td>' + esc(p.full_name || 'Student') + '<small>' + esc(p.email || '') +
          '</small></td><td>' + esc(halaqas.find(h => h.id === e.halaqa_id)?.name || '') +
          '</td><td><select data-attendance-status><option value="present">Present</option><option value="late">Late</option><option value="absent">Absent</option><option value="excused">Excused</option></select></td></tr>';
      }).join('') + '</tbody></table></div><button class="urwa-btn urwa-btn-primary urwa-btn-small" type="button" data-save-attendance>Save attendance</button><p id="teacher-attendance-message" role="status"></p>'
    : '<b>No approved students assigned yet.</b>';

  const select = $('#assignment-students');
  if (select) select.innerHTML = '<option value="">Choose your halaqa</option>' +
    halaqas.map(h => '<option value="' + h.id + '">' + esc(h.name) + '</option>').join('');
  const teacherAnnouncementsQ = await supabase.from('announcements').select('id,title,message,audience,halaqa_id,published_at').or('audience.eq.all,audience.eq.teachers').order('published_at', { ascending: false });
  if (teacherAnnouncementsQ.error) fail(teacherAnnouncementsQ.error);
  const teacherFeedItems = (teacherAnnouncementsQ.data || []).filter(x => !x.halaqa_id || halaqaIds.includes(x.halaqa_id));
  const renderTeacherFeed = items => items.length ? items.map(x => '<article class="urwa-announcement-item"><div class="urwa-announcement-meta">' + date(x.published_at) + (x.halaqa_id ? ' · Assigned halaqa' : ' · URWA') + '</div><h4>' + esc(x.title) + '</h4><p>' + esc(x.message) + '</p></article>').join('') : '<div class="urwa-empty"><strong>No updates yet</strong>New messages from URWA will appear here.</div>';
  const communityFeed = $('#teacher-community-feed'); if (communityFeed) communityFeed.innerHTML = renderTeacherFeed(teacherFeedItems.filter(x => x.halaqa_id));
  const announcementFeed = $('#teacher-announcements-feed'); if (announcementFeed) announcementFeed.innerHTML = renderTeacherFeed(teacherFeedItems);
  status('teacher-live-overview', 'Your teaching workspace is connected',
    halaqas.length + ' halaqas · ' + enrollments.length + ' approved students · ' +
    attendance.length + ' attendance records · ' + assignmentsQ.data.length + ' assignments.');

  const form = $('#teacher-assignment-form');
  if (form) form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('[type=submit]');
    if (button) button.disabled = true;
    try {
      const halaqaId = select?.value;
      if (!halaqaId) throw new Error('Choose your halaqa first.');
      const { error } = await supabase.from('assignments').insert({
        halaqa_id: halaqaId, teacher_id: user.id,
        title: $('#assignment-title').value.trim(),
        assignment_type: $('#assignment-type').value,
        instructions: $('#assignment-instructions').value.trim(),
        due_date: $('#assignment-due').value || null
      });
      if (error) fail(error);
      $('#teacher-assignment-message').textContent = 'Assignment published.';
      form.reset();
    } catch (error) { $('#teacher-assignment-message').textContent = error.message; }
    finally { if (button) button.disabled = false; }
  });

  document.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-save-attendance]');
    if (!button) return;
    button.disabled = true;
    try {
      const classDate = $('#teacher-attendance-date')?.value || new Date().toISOString().slice(0, 10);
      const records = $$('[data-attendance-row]').map(row => ({
        halaqa_id: row.dataset.halaqaId,
        student_id: row.dataset.attendanceRow,
        class_date: classDate,
        status: $('[data-attendance-status]', row).value,
        recorded_by: user.id
      }));
      if (records.length) {
        const { error } = await supabase.from('attendance').insert(records);
        if (error) fail(error);
      }
      $('#teacher-attendance-message').textContent = 'Attendance saved.';
    } catch (error) { $('#teacher-attendance-message').textContent = error.message; }
    finally { button.disabled = false; }
  });
}

(async () => {
  try {
    const user = await currentUser();
    const role = document.body.dataset.urwaRole;
    if (role === 'admin') await initAdmin(user);
    if (role === 'student') await studentLoad(user);
    if (role === 'teacher') await teacherLoad(user);
  } catch (error) {
    const role = document.body.dataset.urwaRole;
    if (role === 'admin' && /sign in again|not approved|profile is not ready/i.test(error.message || '')) {
      window.location.replace('/portal/admin/login.html');
      return;
    }
    status(role === 'student' ? 'student-live-overview' : role === 'teacher' ? 'teacher-live-overview' : 'admin-live-status',
      'Could not load records', error.message, true);
  }
})();
