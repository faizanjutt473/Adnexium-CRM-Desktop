const STAGES=['New','Qualified','Proposal','Negotiation','Won','Lost'];
const head=(t,extra='')=>`<div class="top"><h1>${t}</h1>${extra}</div>`;
const sum=l=>l.reduce((a,d)=>a+Number(d.value),0);
const note=text=>modal(`<p>${esc(text)}</p><div class="row"><button class="btn primary" data-close>OK</button></div>`).querySelector('[data-close]').onclick=e=>e.target.closest('dialog').close();
window.addEventListener('unhandledrejection',e=>note(e.reason.message));

const bars=rows=>{const max=Math.max(1,...rows.map(r=>r[1]));return rows.map(([k,v])=>`<div>${esc(k)}: <b>${money(v)}</b><div class="bar" style="width:${v/max*100}%"></div></div>`).join('')};
const stageRows=list=>STAGES.map(s=>[s,list.find(x=>x.stage===s)?.total||0]);

function csv(name,rows){
 const keys=Object.keys(rows[0]||{});
 const q=v=>{v=String(v??'');if(/^[=+\-@]/.test(v))v="'"+v;return `"${v.replace(/"/g,'""')}"`};
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([[keys,...rows.map(r=>keys.map(k=>r[k]))].map(r=>r.map(q).join(',')).join('\n')],{type:'text/csv'}));
 a.download=name+'.csv';a.click();
}

function apiForm(title,fields,data,send){
 const d=modal(`<form><h2>${title}</h2>${fields.map(([k,l,t])=>`<label>${l}${Array.isArray(t)
  ?`<select name="${k}">${t.map(o=>`<option${data[k]===o?' selected':''}>${o}</option>`).join('')}</select>`
  :`<input name="${k}" type="${t||'text'}" value="${esc(data[k])}" ${t==='number'?'min="0" step="1"':''} required>`}</label>`).join('')}
  <p class="err" role="alert"></p><div class="row"><button class="btn primary">Save</button><button type="button" class="btn" data-close>Cancel</button></div></form>`);
 d.querySelector('[data-close]').onclick=()=>d.close();
 d.querySelector('form').onsubmit=async e=>{
  e.preventDefault();
  try{await send(Object.fromEntries(new FormData(e.target)));d.close()}
  catch(err){d.querySelector('.err').textContent=err.message}
 };
}

const LISTS={
 leads:{path:'/leads',fields:[['name','Name'],['company','Company'],['source','Source'],['status','Status',['New','Contacted','Qualified']]]},
 accounts:{path:'/records/accounts',fields:[['name','Account'],['industry','Industry'],['city','City']]},
 contacts:{path:'/records/contacts',fields:[['name','Name'],['company','Company'],['email','Email','email']]},
 activities:{path:'/records/activities',fields:[['type','Type',['Call','Meeting','Note','Task']],['subject','Subject'],['account','Account'],['due','Due date','date'],['status','Status',['Open','Done']]]}
};

async function list(){
 const {path,fields}=LISTS[page];let q='',n=1,latest=0;
 main.innerHTML=head(page[0].toUpperCase()+page.slice(1),`<input id="q" placeholder="Search" aria-label="Search"><button class="btn" id="exp">${ICONS.download}Export CSV</button><button class="btn primary" id="add">${ICONS.plus}Add new</button>`)+'<div id="out2"></div>';
 const out=main.querySelector('#out2');
 const url=p=>`${path}?q=${encodeURIComponent(q)}&page=${p}`;
 async function draw(){
  const ticket=++latest,r=await api(url(n));
  if(ticket!==latest)return;
  const rows=r.items,pages=Math.max(1,Math.ceil(r.total/50));
  out.innerHTML=`<div class="card tablewrap"><table><tr>${fields.map(f=>`<th>${f[1]}</th>`).join('')}<th></th></tr>${rows.map((x,i)=>`<tr>${fields.map(f=>`<td>${esc(x[f[0]])}</td>`).join('')}<td><button class="btn" data-e="${i}">Edit</button>${page==='leads'?` <button class="btn" data-c="${i}">Convert to deal</button>`:''}</td></tr>`).join('')||'<tr><td colspan="9">Koi record nahi mila. "Add new" se record banayein.</td></tr>'}</table></div><div class="pager"><button class="btn" id="p" ${n>1?'':'disabled'}>Previous</button>Page ${n} of ${pages}<button class="btn" id="x" ${n<pages?'':'disabled'}>Next</button></div>`;
  out.querySelector('#p').onclick=()=>{n--;draw()};
  out.querySelector('#x').onclick=()=>{n++;draw()};
  out.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>{const x=rows[b.dataset.e];apiForm('Edit record',fields,x,async v=>{await api(`${path}/${x.id}`,{method:'PUT',body:v});await draw()})});
  out.querySelectorAll('[data-c]').forEach(b=>b.onclick=async()=>{b.disabled=true;await api(`/leads/${rows[b.dataset.c].id}/convert`,{method:'POST'});await draw()});
 }
 main.querySelector('#q').oninput=e=>{q=e.target.value;n=1;draw()};
 main.querySelector('#add').onclick=()=>apiForm('Add new',fields,{},async v=>{await api(path,{method:'POST',body:v});n=1;await draw()});
 main.querySelector('#exp').onclick=async()=>{
  const all=[];let p=1,r;
  do{r=await api(url(p++));all.push(...r.items)}while(r.items.length&&all.length<r.total);
  csv(page,all);
 };
 await draw();
}

const DEAL_FIELDS=[['title','Deal'],['account','Account'],['value','Value (£)','number'],['stage','Stage',STAGES]];
const saveDeal=(id,d)=>api(`/deals/${id}`,{method:'PUT',body:{title:d.title,account:d.account,value:Number(d.value),stage:d.stage}});

async function pipeline(view='board',onlyMine=false){
 const all=await api('/deals'),deals=all.filter(d=>!onlyMine||d.owner===me.name);
 const again=()=>pipeline(view,onlyMine);
 const live=deals.filter(d=>!['Won','Lost'].includes(d.stage));
 main.innerHTML=head('Sales pipeline',`<span>${live.length} open deals, ${money(sum(live))}</span><button class="btn ${view==='board'?'dark':''}" id="b">Board</button><button class="btn ${view==='list'?'dark':''}" id="l">List</button><button class="btn ${onlyMine?'dark':''}" id="m">My deals</button><button class="btn primary" id="add">${ICONS.plus}Add deal</button>`)+(view==='board'
 ?`<div class="board">${STAGES.map(s=>{const c=deals.filter(d=>d.stage===s);return `<div class="col" data-s="${s}"><h2>${s}<small>${money(sum(c))}</small></h2>${c.map(d=>`<div class="card deal" draggable="true" tabindex="0" data-i="${d.id}"><b>${esc(d.title)}</b>${esc(d.account)}<br>${money(d.value)}</div>`).join('')}</div>`}).join('')}</div>`
 :`<div class="card tablewrap"><table><tr><th>Deal</th><th>Account</th><th>Value</th><th>Stage</th><th>Owner</th></tr>${deals.map(d=>`<tr tabindex="0" data-i="${d.id}"><td>${esc(d.title)}</td><td>${esc(d.account)}</td><td>${money(d.value)}</td><td><span class="tag">${d.stage}</span></td><td>${esc(d.owner)}</td></tr>`).join('')}</table></div>`);
 const $=s=>main.querySelector(s),find=id=>all.find(d=>d.id===Number(id));
 $('#b').onclick=()=>pipeline('board',onlyMine);
 $('#l').onclick=()=>pipeline('list',onlyMine);
 $('#m').onclick=()=>pipeline(view,!onlyMine);
 $('#add').onclick=()=>apiForm('Add deal',DEAL_FIELDS,{stage:'New'},async v=>{await api('/deals',{method:'POST',body:{...v,value:Number(v.value)}});await again()});
 main.querySelectorAll('[data-i]').forEach(el=>{
  el.ondragstart=e=>e.dataTransfer.setData('text',el.dataset.i);
  el.onclick=()=>panel(find(el.dataset.i),all,again);
  el.onkeydown=e=>{if(e.key==='Enter')el.click()};
 });
 main.querySelectorAll('.col').forEach(c=>{
  c.ondragover=e=>{e.preventDefault();c.classList.add('over')};
  c.ondragleave=()=>c.classList.remove('over');
  c.ondrop=async e=>{e.preventDefault();const d=find(e.dataTransfer.getData('text'));if(d)await saveDeal(d.id,{...d,stage:c.dataset.s});await again()};
 });
}

async function panel(deal,all,again){
 const acts=(await api(`/records/activities?q=${encodeURIComponent(deal.account)}`)).items.filter(a=>a.account===deal.account);
 const d=modal(`<h2>${esc(deal.account)}</h2><div class="row"><button class="btn" data-t="o">Overview</button><button class="btn" data-t="a">Activity</button><button class="btn" data-t="d">Deals</button></div><div id="pb"></div><div class="row"><button class="btn primary" id="ed">Edit deal</button><button class="btn" data-close>Close</button></div>`,true);
 const views={
  o:`<p><b>${esc(deal.title)}</b></p><p>${money(deal.value)}, ${deal.stage}</p><p>Owner: ${esc(deal.owner)}</p>`,
  a:acts.map(a=>`<p><b>${esc(a.type)}</b>: ${esc(a.subject)} (${esc(a.due)}, ${esc(a.status)})</p>`).join('')||'<p>Abhi koi activity nahi.</p>',
  d:all.filter(x=>x.account===deal.account).map(x=>`<p>${esc(x.title)}: ${money(x.value)}</p>`).join('')
 };
 const tabs=d.querySelectorAll('[data-t]');
 tabs.forEach(b=>b.onclick=()=>{tabs.forEach(t=>t.classList.toggle('dark',t===b));d.querySelector('#pb').innerHTML=views[b.dataset.t]});
 tabs[0].click();
 d.querySelector('#ed').onclick=()=>{d.close();apiForm('Edit deal',DEAL_FIELDS,deal,async v=>{await saveDeal(deal.id,v);await again()})};
}

async function dashboard(){
 const r=await api('/dashboard');
 main.innerHTML=head('Dashboard')+`<div class="stats">${[['Open pipeline',money(r.open_pipeline)],['Total won',money(r.won)],['New leads',r.new_leads],['Overdue activities',r.overdue]].map(([k,v])=>`<div class="card">${k}<b>${v}</b></div>`).join('')}</div><div class="card"><h2>Pipeline by stage</h2><br>${bars(stageRows(r.by_stage))}</div>`;
}

async function reports(){
 const r=await api('/reports');
 main.innerHTML=head('Reports',`<button class="btn" id="exp">${ICONS.download}Export deals</button>`)+`<div class="card"><h2>Value by stage</h2><br>${bars(stageRows(r.by_stage))}</div><br><div class="card"><h2>Won value by person</h2><br>${bars(r.won_by_person.map(p=>[p.name,p.total]))}</div>`;
 main.querySelector('#exp').onclick=async()=>csv('deals',await api('/deals'));
}

async function settings(){
 const users=await api('/users');
 main.innerHTML=head('Settings')+`<div class="card tablewrap"><table><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr>${users.map(u=>`<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.role)}${u.status==='Pending'?` (requested ${esc(u.requested)})`:''}</td><td><span class="tag">${esc(u.status)}</span></td><td>${u.status==='Pending'?`<button class="btn primary" data-a="${u.id}">${ICONS.check}Approve</button>`:''}</td></tr>`).join('')}</table></div>`;
 main.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{
  const u=users.find(x=>x.id===Number(b.dataset.a));
  apiForm('Approve user',[['role','Role',['Employee','Manager']]],{role:u.requested},async v=>{await api(`/users/${u.id}/approve`,{method:'POST',body:v});await settings()});
 });
}

if(me)(LISTS[page]?list:{dashboard,pipeline,reports,settings}[page])();
