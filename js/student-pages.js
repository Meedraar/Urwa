import { supabase } from './supabase.js';
const $=s=>document.querySelector(s), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v?new Date(v+'T00:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'—';
const time=v=>String(v||'').slice(0,5);
const page=document.body.dataset.studentPage;
const empty=t=>'<div class="sp-empty">'+t+'</div>';
function table(headers,rows){return rows.length?'<div class="sp-scroll"><table class="sp-table"><thead><tr>'+headers.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>':empty('Nothing to show yet. Your Abla’s published information will appear here.');}
function row(cells){return '<tr>'+cells.map(x=>'<td>'+x+'</td>').join('')+'</tr>'}
async function boot(){
 const {data:{user},error:ae}=await supabase.auth.getUser();if(ae||!user){location.replace('student-login.html');return}
 const {data:p,error:pe}=await supabase.from('profiles').select('id,full_name,email,phone,role,status,created_at').eq('id',user.id).maybeSingle();
 if(pe)throw pe;if(!p||p.role!=='student'||p.status!=='approved'){await supabase.auth.signOut();location.replace('student-login.html');return}
 const name=p.full_name||user.email||'Student';$('#sp-user').textContent=name;
 const [legacyQ,programmeQ]=await Promise.all([
  supabase.from('student_enrollments').select('*').eq('student_id',user.id).maybeSingle(),
  supabase.from('student_programme_enrollments').select('*').eq('student_id',user.id).eq('status','approved')
 ]);
 if(legacyQ.error)throw legacyQ.error;if(programmeQ.error)throw programmeQ.error;
 const legacy=legacyQ.data||{}, programmes=programmeQ.data||[];
 const halaqaIds=[...new Set([...programmes.map(x=>x.halaqa_id),...(legacy.status==='approved'&&legacy.halaqa_id?[legacy.halaqa_id]:[])].filter(Boolean))];
 const [hQ,tQ,aQ,attQ,hdQ,mrQ,annQ]=await Promise.all([
  halaqaIds.length?supabase.from('halaqas').select('id,name').in('id',halaqaIds):Promise.resolve({data:[],error:null}),
  halaqaIds.length?supabase.from('halaqa_timetable').select('*').in('halaqa_id',halaqaIds).eq('is_active',true).order('day_of_week').order('start_time'):Promise.resolve({data:[],error:null}),
  halaqaIds.length?supabase.from('assignments').select('*').in('halaqa_id',halaqaIds).order('created_at',{ascending:false}):Promise.resolve({data:[],error:null}),
  supabase.from('attendance').select('*').eq('student_id',user.id).order('class_date',{ascending:false}).limit(100),
  supabase.from('hifdh_records').select('*').eq('student_id',user.id).order('recorded_on',{ascending:false}).limit(100),
  supabase.from('murajaah_records').select('*').eq('student_id',user.id).order('completed_on',{ascending:false}).limit(100),
  supabase.from('announcements').select('*').or('audience.eq.all,audience.eq.students').order('published_at',{ascending:false}).limit(50)
 ]);
 [hQ,tQ,aQ,attQ,hdQ,mrQ,annQ].forEach(q=>{if(q.error)throw q.error});
 const halaqas=hQ.data||[], timetable=tQ.data||[], assignments=aQ.data||[], attendance=attQ.data||[], hifdh=hdQ.data||[], murajaah=mrQ.data||[];
 const hname=id=>halaqas.find(h=>h.id===id)?.name||'Halaqa';
 const visibleAnnouncements=(annQ.data||[]).filter(x=>!x.halaqa_id||halaqaIds.includes(x.halaqa_id));
 const main=$('#sp-content');
 const set=(title,desc,body)=>{main.innerHTML='<header class="sp-heading"><div><h1>'+title+'</h1><p>'+desc+'</p></div></header>'+body};
 if(page==='classes'){
  const list=programmes.map(x=>({programme:x.programme,halaqa:hname(x.halaqa_id),schedule:x.schedule,status:'Approved'}));
  if(!list.length&&legacy.status==='approved'&&legacy.programme)list.push({programme:legacy.programme,halaqa:hname(legacy.halaqa_id),schedule:legacy.preferred_session||'To be confirmed',status:'Approved'});
  set('My Classes','Your approved URWA learning programmes.','<section class="sp-card">'+table(['Programme','Halaqa','Schedule','Status'],list.map(x=>row([esc(x.programme),esc(x.halaqa),esc(x.schedule),'<span class="sp-pill">'+x.status+'</span>'])))+'</section>');
 }else if(page==='timetable'){
  set('My Timetable','Your Abla’s published class days, times and joining details.','<section class="sp-card">'+table(['Day','Time','Class','Halaqa','Details'],timetable.map(x=>{let link='';try{const u=new URL(x.meeting_link);if(['https:','http:'].includes(u.protocol))link=' <a target="_blank" rel="noopener" href="'+esc(u.href)+'">Join class ↗</a>'}catch{}return row([esc(x.day_of_week),time(x.start_time)+'–'+time(x.end_time),esc(x.title),esc(hname(x.halaqa_id)),esc(x.location||'')+link+(x.notes?'<br>'+esc(x.notes):'')])}))+'</section>');
 }else if(page==='assignments'){
  const subsQ=assignments.length?await supabase.from('submissions').select('*').eq('student_id',user.id).in('assignment_id',assignments.map(x=>x.id)):{data:[],error:null};if(subsQ.error)throw subsQ.error;
  const subs=subsQ.data||[];
  set('Assignments','Review tasks from your Abla and submit your work.','<section class="sp-card"><div id="sp-assignment-list">'+(assignments.length?assignments.map(x=>{const s=subs.find(z=>z.assignment_id===x.id);return '<article class="sp-card"><div class="sp-row"><b>'+esc(x.title)+'</b><span class="sp-pill">'+(s?'Submitted':'To do')+'</span></div><p class="sp-note">'+esc(x.assignment_type||'Learning task')+' · Due '+date(x.due_date)+' · '+esc(hname(x.halaqa_id))+'</p><p>'+esc(x.instructions||'Follow your Abla’s instructions.')+'</p>'+(s?'<p class="sp-alert">Submitted '+new Date(s.submitted_at).toLocaleString()+(s.feedback?' · Feedback: '+esc(s.feedback):'')+'</p>':'<form class="sp-form" data-submit-assignment="'+x.id+'"><label>Your response<textarea name="content" rows="3" maxlength="10000" required placeholder="Write your answer here…"></textarea></label><button class="sp-btn" type="submit">Submit assignment</button><p class="sp-note" role="status"></p></form>')+'</article>'}).join(''):empty('No assignments have been published for your classes yet.'))+'</div></section>');
  main.querySelectorAll('[data-submit-assignment]').forEach(form=>form.addEventListener('submit',async e=>{e.preventDefault();const button=form.querySelector('button');button.disabled=true;const content=new FormData(form).get('content').trim();try{const {error}=await supabase.from('submissions').upsert({assignment_id:form.dataset.submitAssignment,student_id:user.id,content},{onConflict:'assignment_id,student_id'});if(error)throw error;form.innerHTML='<p class="sp-alert">Your work has been submitted successfully.</p>'}catch(err){form.querySelector('[role=status]').textContent=err.message;button.disabled=false}}));
 }else if(page==='journey'){
  const rate=attendance.length?Math.round(attendance.filter(x=>['present','late'].includes(x.status)).length/attendance.length*100):null;
  set('My Learning Journey','A record of your attendance, Hifdh and Muraja’ah.','<div class="sp-grid"><div class="sp-stat"><b>'+(rate===null?'—':rate+'%')+'</b><small>Attendance rate</small></div><div class="sp-stat"><b>'+hifdh.length+'</b><small>Hifdh records</small></div><div class="sp-stat"><b>'+murajaah.length+'</b><small>Muraja’ah records</small></div></div><section class="sp-card"><h2>Hifdh progress records</h2>'+table(['Date','Surah','Ayah range','Juz','Notes'],hifdh.map(x=>row([date(x.recorded_on),esc(x.surah||'—'),(x.from_ayah??'—')+'–'+(x.to_ayah??'—'),x.juz??'—',esc(x.notes||'—')])))+'</section><section class="sp-card"><h2>Muraja’ah records</h2>'+table(['Date','Surah','Juz','Pages','Quality','Notes'],murajaah.map(x=>row([date(x.completed_on),esc(x.surah||'—'),x.juz??'—',esc(x.pages||'—'),esc(x.quality||'—'),esc(x.notes||'—')])))+'</section><section class="sp-card"><h2>Attendance history</h2>'+table(['Class date','Halaqa','Status','Notes'],attendance.map(x=>row([date(x.class_date),esc(hname(x.halaqa_id)),esc(x.status),esc(x.notes||'—')])))+'</section>');
 }else if(page==='announcements'){
  set('Announcements','Updates from URWA and your assigned halaqas.','<section class="sp-card">'+(visibleAnnouncements.length?visibleAnnouncements.map(x=>'<article class="sp-row"><div><b>'+esc(x.title)+'</b><p class="sp-note">'+esc(x.message)+'</p><small class="sp-note">'+new Date(x.published_at).toLocaleString()+' · '+(x.halaqa_id?esc(hname(x.halaqa_id)):'URWA')+'</small></div></article>').join(''):empty('No announcements yet.'))+'</section>');
 }else if(page==='resources'){
  set('Learning Resources','Study materials shared by your educators.','<section class="sp-card"><h2>Resources & recordings</h2>'+empty('The current URWA database does not yet contain a student resources or recordings library. This section is ready for that feature, but no files are being invented or displayed.')+'</section>');
 }else if(page==='profile'){
  set('My Profile','Your account details registered with URWA.','<section class="sp-card"><h2>Personal details</h2><div class="sp-row"><span>Full name</span><b>'+esc(name)+'</b></div><div class="sp-row"><span>Email</span><b>'+esc(p.email||user.email)+'</b></div><div class="sp-row"><span>Phone</span><b>'+esc(p.phone||'Not provided')+'</b></div><div class="sp-row"><span>Account status</span><b>'+esc(p.status)+'</b></div><p class="sp-note">To change your registered name or phone number, contact URWA administration so account permissions remain protected.</p></section>');
 }else if(page==='settings'){
  set('Settings','Manage your password and sign-in session.','<section class="sp-card"><h2>Change password</h2><form class="sp-form" id="sp-password"><label>New password<input type="password" name="password" minlength="8" autocomplete="new-password" required></label><label>Confirm new password<input type="password" name="confirm" minlength="8" autocomplete="new-password" required></label><button class="sp-btn">Update password</button><p class="sp-note" role="status"></p></form></section><section class="sp-card"><h2>Account security</h2><p class="sp-note">You can sign out from this device using the button at the bottom of the sidebar.</p></section>');
  $('#sp-password').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget,pw=f.password.value;if(pw!==f.confirm.value){f.querySelector('[role=status]').textContent='Passwords do not match.';return}const b=f.querySelector('button');b.disabled=true;const {error}=await supabase.auth.updateUser({password:pw});f.querySelector('[role=status]').textContent=error?error.message:'Password updated successfully.';b.disabled=false;if(!error)f.reset()});
 }
}
document.addEventListener('click',async e=>{if(e.target.closest('[data-signout]')){await supabase.auth.signOut();location.replace('student-login.html')}});
boot().catch(e=>{const n=$('#sp-content');if(n)n.innerHTML='<div class="sp-alert" role="alert">Could not load this page: '+esc(e.message)+'</div>'});
