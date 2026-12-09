import { supabase } from './supabase.js';
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let me, profile, departments=[], memberships=[], people=[], tasks=[], meetings=[], documents=[], goals=[], reports=[], admin=false;
const departmentFilters={tasks:'all',meetings:'all',documents:'all'};
const filtered=(rows,view)=>departmentFilters[view]==='all'?rows:rows.filter(row=>row.department_id===departmentFilters[view]);
function renderDepartmentTabs(){
 return; // Department filter bars are intentionally removed from this interface.
 const views=[['tasks','taskDepartmentFilters'],['meetings','meetingDepartmentFilters'],['documents','documentDepartmentFilters']];
 for(const [view,id] of views){
  const el=$(id);if(!el)continue;
  const current=departmentFilters[view];
  el.innerHTML='<button type="button" data-department-filter="'+view+'" data-department-id="all" aria-pressed="'+(current==='all')+'">All departments</button>'+available().map(d=>'<button type="button" data-department-filter="'+view+'" data-department-id="'+d.id+'" aria-pressed="'+(current===d.id)+'">'+esc(d.name)+'</button>').join('');
  el.querySelectorAll('button').forEach(btn=>btn.addEventListener('click',()=>{
   departmentFilters[view]=btn.dataset.departmentId;
   renderDepartmentTabs();
   if(view==='tasks')renderTasks();
   if(view==='meetings')renderMeetings();
   if(view==='documents')renderDocuments();
  }));
 }
}
const active = m => ['active','renewal_pending','under_review','renewed'].includes(m.membership_status);
const access = id => admin || memberships.some(m=>m.department_id===id&&active(m));
const lead = id => admin || memberships.some(m=>m.department_id===id&&active(m)&&m.department_positions?.is_leadership);
const available = () => admin ? departments : departments.filter(d=>access(d.id));
function notice(text,error=false){const el=$('pageMessage');if(el)el.innerHTML='<div class="dt-message'+(error?' error':'')+'">'+esc(text)+'</div>';}
function fill(id,list){const el=$(id);if(el)el.innerHTML=list.map(d=>'<option value="'+d.id+'">'+esc(d.name)+'</option>').join('');}
function renderDepartments(){
 $('departmentDirectory').innerHTML=available().map(d=>'<article class="dt-dept-card"><h3>'+esc(d.name)+'</h3><p>'+esc(d.description||d.purpose||'Department workspace and accountability.')+'</p><div class="dt-meta" style="margin-top:10px"><span class="dt-pill">'+(lead(d.id)?'Head access':'Member access')+'</span></div></article>').join('')||'<div class="dt-empty">No department access has been assigned.</div>';
}
function renderTasks(){
 if(!$('taskList')) return;
 $('taskList').innerHTML=filtered(tasks,'tasks').map(t=>{const a=t.department_task_assignees?.[0];const who=people.find(p=>p.id===a?.profile_id)?.full_name||'Unassigned';const canEdit=admin||lead(t.department_id)||a?.profile_id===me.id;return '<article class="dt-task-row"><div class="dt-inline"><span class="dt-pill">'+esc(t.status.replace('_',' '))+'</span><span class="dt-meta">'+esc(t.priority)+' priority · '+esc(departments.find(d=>d.id===t.department_id)?.name||'Department')+'</span></div><h3>'+esc(t.title)+'</h3><p class="dt-muted">'+esc(t.description||'No additional instructions')+'</p><div class="dt-meta">Assigned: '+esc(who)+' · Due: '+esc(t.due_at?new Date(t.due_at).toLocaleDateString():'Not set')+'</div>'+(canEdit?'<div style="margin-top:9px"><label class="dt-muted">Update status <select data-task-status="'+t.id+'"><option value="todo">To do</option><option value="in_progress">In progress</option><option value="blocked">Blocked</option><option value="completed">Completed</option></select></label></div>':'')+'</article>';}).join('')||'<div class="dt-empty">No tasks yet. Create the first task for this department.</div>';
 document.querySelectorAll('[data-task-status]').forEach(el=>{const t=tasks.find(x=>x.id===el.dataset.taskStatus);el.value=t.status;el.addEventListener('change',async()=>{const old=t.status;try{const {error}=await supabase.from('department_tasks').update({status:el.value,updated_at:new Date().toISOString()}).eq('id',t.id);if(error)throw error;t.status=el.value;notice('Task status updated.');renderSummary();}catch(e){el.value=old;notice(e.message,true);}});});
}
function renderMeetings(){
 if(!$('meetingList')) return;
 $('meetingList').innerHTML=filtered(meetings,'meetings').map(m=>'<article class="dt-task-row"><div class="dt-meta">'+esc(departments.find(d=>d.id===m.department_id)?.name||'Department')+' · '+esc(new Date(m.meeting_date).toLocaleString())+'</div><h3>'+esc(m.title)+'</h3>'+(m.attendees?'<p><strong>Attendees:</strong> '+esc(m.attendees)+'</p>':'')+(m.minutes?'<p><strong>Minutes:</strong> '+esc(m.minutes)+'</p>':'')+(m.decisions?'<p><strong>Decisions:</strong> '+esc(m.decisions)+'</p>':'')+(m.action_points?'<p><strong>Action points:</strong> '+esc(m.action_points)+'</p>':'')+'</article>').join('')||'<div class="dt-empty">No meeting records have been added.</div>';
}
function renderDocuments(){
 if(!$('documentList')) return;
 $('documentList').innerHTML=filtered(documents,'documents').map(d=>{const url=/^https?:\/\//i.test(d.document_url)?d.document_url:'#';return '<article class="dt-task-row"><div class="dt-meta">'+esc(d.category)+' · '+esc(departments.find(x=>x.id===d.department_id)?.name||'Department')+'</div><h3>'+esc(d.title)+'</h3>'+(d.notes?'<p>'+esc(d.notes)+'</p>':'')+'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Open resource ↗</a></article>';}).join('')||'<div class="dt-empty">No resources have been added yet.</div>';
}
function renderSummary(){
 // Overview dashboard summaries use the same live data as the department workspace.
 const total=tasks.length,done=tasks.filter(t=>t.status==='completed').length,open=tasks.filter(t=>t.status!=='completed').length;
 const pct=total?Math.round(done/total*100):0;
 $('dashCompletion').innerHTML=pct+'%<small>Completed</small>';
 $('dashActivityNote').textContent=total?done+' of '+total+' tasks completed across '+available().length+' departments.':'Add department tasks to start tracking activity.';
 $('dashTaskTotal').textContent=total;$('dashTaskOpen').textContent=open;
 $('dashGoalTotal').textContent=goals.filter(g=>g.status!=='completed').length;
 $('dashReportTotal').textContent=reports.length;
 const trend=$('dashTrend');
 if(trend){const vals=available().map(d=>{const list=tasks.filter(t=>t.department_id===d.id);return list.length?Math.round(list.filter(t=>t.status==='completed').length/list.length*100):0;}).slice(0,8);trend.innerHTML=(vals.length?vals:[0,0,0,0,0,0]).map(v=>'<i title="'+v+'% complete" style="height:'+Math.max(8,v)+'%"></i>').join('');}
 $('dashProgressNote').textContent=total?pct+'% of recorded tasks are complete. Keep goals and task owners up to date.':'Department progress will appear once tasks have been assigned.';
 const recent=$('dashRecentReports');
 if(recent)recent.innerHTML=reports.slice(0,5).map(r=>'<div class="dt-inline" style="padding:9px 2px;border-bottom:1px solid #f0f1ee"><div><strong style="font-size:.78rem">'+esc(r.title)+'</strong><div class="dt-dash-sub">'+esc(departments.find(d=>d.id===r.department_id)?.name||'Department')+' · '+esc(r.created_at?new Date(r.created_at).toLocaleDateString():'Recently')+'</div></div><span class="dt-status '+(r.status==='submitted'?'pending':'')+'">'+esc(r.status||'submitted')+'</span></div>').join('')||'<div class="dt-empty">No reports submitted yet.</div>';
 const performance=$('dashDepartmentPerformance');
 if(performance)performance.innerHTML=available().slice(0,6).map(d=>{const list=tasks.filter(t=>t.department_id===d.id),rate=list.length?Math.round(list.filter(t=>t.status==='completed').length/list.length*100):0;return '<div><div class="dt-inline"><strong style="font-size:.78rem">'+esc(d.name)+'</strong><span class="dt-dash-sub">'+rate+'%</span></div><div class="dt-progress"><span style="width:'+rate+'%"></span></div></div>';}).join('')||'<div class="dt-dash-sub">No departments available.</div>';

 const activeGoals=goals;
 $('statDepartments').textContent=admin?departments.length:available().length;
 $('statGoals').textContent=activeGoals.filter(g=>g.status!=='completed').length;
 $('statReports').textContent=reports.length;
 $('statPending').textContent=reports.filter(r=>r.status==='submitted').length;
 const perf=$('departmentPerformance');
 if(perf)perf.innerHTML=available().map(d=>{const ds=tasks.filter(t=>t.department_id===d.id);const pct=ds.length?Math.round(ds.filter(t=>t.status==='completed').length/ds.length*100):0;return '<div style="margin:10px 0"><div class="dt-inline"><strong>'+esc(d.name)+'</strong><span class="dt-muted">'+pct+'% tasks completed · '+ds.length+' tasks</span></div><div class="dt-progress"><span style="width:'+pct+'%"></span></div></div>';}).join('')||'<div class="dt-empty">Performance will appear when departments have tasks.</div>';
}
async function loadExtended(){
 const ids=available().map(d=>d.id);
 if(!ids.length){renderDepartments();renderDepartmentTabs();renderTasks();renderMeetings();renderDocuments();renderSummary();return;}
 const [t,a,m,docs,memberRows,g,r]=await Promise.all([
  supabase.from('department_tasks').select('*').in('department_id',ids).order('created_at',{ascending:false}),
  supabase.from('department_task_assignees').select('*'),
  supabase.from('department_meetings').select('*').in('department_id',ids).order('meeting_date',{ascending:false}),
  supabase.from('department_documents').select('*').in('department_id',ids).order('created_at',{ascending:false}),
  supabase.from('department_memberships').select('profile_id').in('department_id',ids),
  supabase.from('department_goals').select('*').in('department_id',ids),
  supabase.from('department_reports').select('*').in('department_id',ids)
 ]);
 for(const x of [t,a,m,docs,memberRows,g,r])if(x.error)throw x.error;
 const taskIds=(t.data||[]).map(x=>x.id), assignees=(a.data||[]).filter(x=>taskIds.includes(x.task_id));
 tasks=(t.data||[]).map(x=>({...x,department_task_assignees:assignees.filter(y=>y.task_id===x.id)}));
 meetings=m.data||[];documents=docs.data||[];goals=g.data||[];reports=r.data||[];
 const peopleIds=[...new Set([...(memberRows.data||[]).map(x=>x.profile_id),me.id])];
 const p=await supabase.from('profiles').select('id,full_name').in('id',peopleIds);
 people=p.error?[]:(p.data||[]);
 renderDepartments();renderDepartmentTabs();renderTasks();renderMeetings();renderDocuments();renderSummary();
}
async function submit(form,work,success){
 const btn=form.querySelector('[type=submit]'),old=btn.textContent;btn.disabled=true;btn.textContent='Saving…';
 try{await work();form.reset();notice(success);await loadExtended();}
 catch(e){notice(e.message||'Could not save this item.',true);}
 finally{btn.disabled=false;btn.textContent=old;}
}
async function init(){
 const auth=await supabase.auth.getUser();if(!auth.data.user){location.replace('/portal/admin/login.html');return;}me=auth.data.user;
 const pr=await supabase.from('profiles').select('id,role,status,full_name').eq('id',me.id).maybeSingle();
 if(pr.error)throw pr.error;if(!pr.data||pr.data.status!=='approved'){notice('Your account is not approved.',true);return;}profile=pr.data;admin=profile.role==='admin';
 const [d,mm]=await Promise.all([supabase.from('departments').select('id,slug,name,description,purpose,is_active').eq('is_active',true).order('name'),supabase.from('department_memberships').select('id,profile_id,department_id,membership_status,department_positions(title,is_leadership)').eq('profile_id',me.id)]);
 if(d.error)throw d.error;if(mm.error)throw mm.error;departments=d.data||[];memberships=mm.data||[];
 const av=available();['taskDepartment','meetingDepartment','documentDepartment'].forEach(id=>fill(id,av));
 const canManage=admin||av.some(d=>lead(d.id));['taskForm','meetingForm','documentForm'].forEach(id=>$(id).classList.toggle('dt-hidden',!canManage));
 let assignedPeople=[];
 if(admin){const p=await supabase.from('profiles').select('id,full_name,email').eq('status','approved').order('full_name');if(!p.error)assignedPeople=p.data||[];}
 else {const ids=[...new Set(memberships.filter(active).map(m=>m.profile_id))];const p=await supabase.from('profiles').select('id,full_name').in('id',[...ids,me.id]);if(!p.error)assignedPeople=p.data||[];}
 $('taskAssignee').innerHTML='<option value="">Unassigned</option>'+assignedPeople.map(p=>'<option value="'+p.id+'">'+esc(p.full_name||'URWA member')+'</option>').join('');
 $('taskForm').addEventListener('submit',e=>{e.preventDefault();submit(e.currentTarget,async()=>{const dep=$('taskDepartment').value;if(!lead(dep))throw new Error('Only department heads or administrators can create tasks.');const {data,error}=await supabase.from('department_tasks').insert({department_id:dep,title:$('taskTitle').value.trim(),description:$('taskDescription').value.trim()||null,priority:$('taskPriority').value,status:'todo',due_at:$('taskDue').value?new Date($('taskDue').value+'T23:59:00').toISOString():null,created_by:me.id}).select('id').single();if(error)throw error;const assigned=$('taskAssignee').value;if(assigned){const x=await supabase.from('department_task_assignees').insert({task_id:data.id,profile_id:assigned,assigned_by:me.id});if(x.error)throw new Error('Task created, but assignment failed: '+x.error.message);}},'Task created successfully.');});
 $('meetingForm').addEventListener('submit',e=>{e.preventDefault();submit(e.currentTarget,async()=>{const dep=$('meetingDepartment').value;if(!lead(dep))throw new Error('Only department heads or administrators can record meetings.');const {error}=await supabase.from('department_meetings').insert({department_id:dep,title:$('meetingTitle').value.trim(),meeting_date:new Date($('meetingDate').value).toISOString(),attendees:$('meetingAttendees').value.trim()||null,minutes:$('meetingMinutes').value.trim()||null,decisions:$('meetingDecisions').value.trim()||null,action_points:$('meetingActions').value.trim()||null,created_by:me.id});if(error)throw error;},'Meeting record saved.');});
 $('documentForm').addEventListener('submit',e=>{e.preventDefault();submit(e.currentTarget,async()=>{const dep=$('documentDepartment').value;if(!lead(dep))throw new Error('Only department heads or administrators can add resources.');const url=$('documentUrl').value.trim();if(!/^https?:\/\//i.test(url))throw new Error('Use a valid http:// or https:// document link.');const {error}=await supabase.from('department_documents').insert({department_id:dep,title:$('documentTitle').value.trim(),document_url:url,category:$('documentCategory').value,notes:$('documentNotes').value.trim()||null,uploaded_by:me.id});if(error)throw error;},'Document link saved.');});
 await loadExtended();
}
init().catch(e=>notice(e.message||'Department workspace could not load.',true));
