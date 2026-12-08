import { supabase } from './supabase.js';
const rows = document.getElementById('account-rows');
const statusNote = document.getElementById('access-status');
const search = document.getElementById('account-search');
const roleFilter = document.getElementById('account-role');
const statusFilter = document.getElementById('account-status');
let profiles = [];
function roleName(role){return ({admin:'Administrator',teacher:'Abla / Educator',student:'Student',department_member:'Department member'})[role]||role||'—';}
function statusName(status){return ({approved:'Approved',pending:'Pending',suspended:'Suspended',cancelled:'Cancelled'})[status]||status||'—';}
function setCount(id,value){document.getElementById(id).textContent=String(value);}
function render(){
 const term=(search.value||'').trim().toLowerCase(), role=roleFilter.value, status=statusFilter.value;
 const list=profiles.filter(p=>(!role||p.role===role)&&(!status||p.status===status)&&(!term||[p.full_name,p.email,p.phone].join(' ').toLowerCase().includes(term)));
 rows.replaceChildren();
 if(!list.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=5;td.className='empty';td.textContent='No accounts match these filters.';tr.append(td);rows.append(tr);return;}
 list.forEach(p=>{const tr=document.createElement('tr');for(const value of [p.full_name||'—',p.email||'—',roleName(p.role)]){const td=document.createElement('td');td.textContent=value;tr.append(td);}
 const state=document.createElement('td'),pill=document.createElement('span');pill.className='pill '+(p.status||'');pill.textContent=statusName(p.status);state.append(pill);tr.append(state);
 const created=document.createElement('td');created.textContent=p.created_at?new Date(p.created_at).toLocaleDateString():'—';tr.append(created);rows.append(tr);});
}
async function init(){
 try{
  const {data:{user},error:authError}=await supabase.auth.getUser();
  if(authError||!user){location.replace('/portal/admin/login.html');return;}
  const {data:current,error:profileError}=await supabase.from('profiles').select('role,status').eq('id',user.id).maybeSingle();
  if(profileError)throw profileError;
  if(!current||current.role!=='admin'||current.status!=='approved'){await supabase.auth.signOut();location.replace('/portal/admin/login.html');return;}
  const {data,error}=await supabase.from('profiles').select('id,full_name,email,phone,role,status,created_at').order('created_at',{ascending:false});
  if(error)throw error;
  profiles=data||[];
  setCount('count-total',profiles.length);
  setCount('count-approved',profiles.filter(p=>p.status==='approved').length);
  setCount('count-pending',profiles.filter(p=>p.status==='pending').length);
  setCount('count-suspended',profiles.filter(p=>p.status==='suspended').length);
  render();
  statusNote.textContent='Account directory loaded. This page is read-only; use User Management for account actions.';
 }catch(error){
  console.error('Access & Security could not load:',error);
  rows.innerHTML='<tr><td colspan="5" class="empty">Account records could not be loaded. Check your administrator permissions or refresh the page.</td></tr>';
  statusNote.textContent='Could not verify account records: '+(error.message||'unknown error');
 }
}
search.addEventListener('input',render);roleFilter.addEventListener('change',render);statusFilter.addEventListener('change',render);init();