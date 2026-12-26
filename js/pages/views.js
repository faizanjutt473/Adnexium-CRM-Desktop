const STAGES=['New','Qualified','Proposal','Negotiation','Won','Lost'];
const head=(t,extra='')=>`<div class="top"><h1>${t}</h1>${extra}</div>`;
const sum=l=>l.reduce((a,d)=>a+Number(d.value),0);
const open=()=>mine(DB.deals).filter(d=>!['Won','Lost'].includes(d.stage));
const bars=(rows)=>{const max=Math.max(1,...rows.map(r=>r[1]));return rows.map(([k,v])=>`<div>${esc(k)}: <b>${money(v)}</b><div class="bar" style="width:${v/max*100}%"></div></div>`).join('')};
const byStage=()=>STAGES.map(s=>[s,sum(mine(DB.deals).filter(d=>d.stage===s))]);
function csv(name,rows){const k=Object.keys(rows[0]||{});const q=v=>{v=String(v??'');if(/^[=+\-@]/.test(v))v="'"+v;return `"${v.replace(/"/g,'""')}"`};
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([[k,...rows.map(r=>k.map(x=>r[x]))].map(r=>r.map(q).join(',')).join('\n')],{type:'text/csv'}));a.download=name+'.csv';a.click()}

const LISTS={
 leads:[['name','Name'],['company','Company'],['source','Source'],['status','Status',['New','Contacted','Qualified']]],
 accounts:[['name','Account'],['industry','Industry'],['city','City']],
 contacts:[['name','Name'],['company','Company'],['email','Email','email']],
 activities:[['type','Type',['Call','Meeting','Note','Task']],['subject','Subject'],['account','Account'],['due','Due date','date'],['status','Status',['Open','Done']]]
};
function list(){
 const F=LISTS[page];let q='',n=0;
 main.innerHTML=head(page[0].toUpperCase()+page.slice(1),`<input id="q" placeholder="Search" aria-label="Search"><button class="btn" id="exp">${ICONS.download}Export CSV</button><button class="btn primary" id="add">${ICONS.plus}Add new</button>`)+'<div id="out2"></div>';
 const out=main.querySelector('#out2');
 const found=()=>mine(DB[page]).filter(r=>Object.values(r).join(' ').toLowerCase().includes(q));
 const draw=()=>{const all=found(),pages=Math.max(1,Math.ceil(all.length/50));n=Math.min(n,pages-1);const rows=all.slice(n*50,n*50+50);
  out.innerHTML=`<div class="card tablewrap"><table><tr>${F.map(f=>`<th>${f[1]}</th>`).join('')}<th></th></tr>${rows.map((r,i)=>`<tr>${F.map(f=>`<td>${esc(r[f[0]])}</td>`).join('')}<td><button class="btn" data-e="${i}">Edit</button>${page==='leads'?` <button class="btn" data-c="${i}">Convert to deal</button>`:''}</td></tr>`).join('')||`<tr><td colspan="9">Koi record nahi mila. "Add new" se record banayein.</td></tr>`}</table></div><div class="pager"><button class="btn" id="p" ${n?'':'disabled'}>Previous</button>Page ${n+1} of ${pages}<button class="btn" id="x" ${n<pages-1?'':'disabled'}>Next</button></div>`;
  out.querySelector('#p').onclick=()=>{n--;draw()};out.querySelector('#x').onclick=()=>{n++;draw()};
  out.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>formModal('Edit record',F,rows[b.dataset.e],draw));
  out.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{const l=rows[b.dataset.c];DB.deals.push({title:l.name+' deal',account:l.company,value:0,stage:'New',owner:l.owner});DB.leads.splice(DB.leads.indexOf(l),1);save();draw()});
 };
 main.querySelector('#q').oninput=e=>{q=e.target.value.toLowerCase();n=0;draw()};
 main.querySelector('#exp').onclick=()=>csv(page,found());
 main.querySelector('#add').onclick=()=>formModal('Add new',F,{owner:me.name},d=>{DB[page].unshift(d);draw()});
 draw();
}
function pipeline(view='board',onlyMine=false){
 const deals=mine(DB.deals).filter(d=>!onlyMine||d.owner===me.name),again=()=>pipeline(view,onlyMine);
 const F=[['title','Deal'],['account','Account'],['value','Value (£)','number'],['stage','Stage',STAGES]];
 const live=deals.filter(d=>!['Won','Lost'].includes(d.stage));
 main.innerHTML=head('Sales pipeline',`<span>${live.length} open deals, ${money(sum(live))}</span><button class="btn ${view==='board'?'dark':''}" id="b">Board</button><button class="btn ${view==='list'?'dark':''}" id="l">List</button><button class="btn ${onlyMine?'dark':''}" id="m">My deals</button><button class="btn primary" id="add">${ICONS.plus}Add deal</button>`)+(view==='board'
 ?`<div class="board">${STAGES.map(s=>{const c=deals.filter(d=>d.stage===s);return `<div class="col" data-s="${s}"><h2>${s}<small>${money(sum(c))}</small></h2>${c.map(d=>`<div class="card deal" draggable="true" tabindex="0" data-i="${DB.deals.indexOf(d)}"><b>${esc(d.title)}</b>${esc(d.account)}<br>${money(d.value)}</div>`).join('')}</div>`}).join('')}</div>`
 :`<div class="card tablewrap"><table><tr><th>Deal</th><th>Account</th><th>Value</th><th>Stage</th><th>Owner</th></tr>${deals.map(d=>`<tr tabindex="0" data-i="${DB.deals.indexOf(d)}"><td>${esc(d.title)}</td><td>${esc(d.account)}</td><td>${money(d.value)}</td><td><span class="tag">${d.stage}</span></td><td>${esc(d.owner)}</td></tr>`).join('')}</table></div>`);
 const $=s=>main.querySelector(s);
 $('#b').onclick=()=>pipeline('board',onlyMine);$('#l').onclick=()=>pipeline('list',onlyMine);$('#m').onclick=()=>pipeline(view,!onlyMine);
 $('#add').onclick=()=>formModal('Add deal',F,{stage:'New',owner:me.name},d=>{d.value=+d.value;DB.deals.push(d);setTimeout(again)});
 main.querySelectorAll('[data-i]').forEach(el=>{el.ondragstart=e=>e.dataTransfer.setData('text',el.dataset.i);el.onclick=()=>panel(DB.deals[el.dataset.i],F,again);el.onkeydown=e=>{if(e.key==='Enter')el.click()}});
 main.querySelectorAll('.col').forEach(c=>{c.ondragover=e=>{e.preventDefault();c.classList.add('over')};c.ondragleave=()=>c.classList.remove('over');c.ondrop=e=>{e.preventDefault();const d=DB.deals[e.dataTransfer.getData('text')];if(d){d.stage=c.dataset.s;save()}again()}});
}
function panel(deal,F,again){
 const d=modal(`<h2>${esc(deal.account)}</h2><div class="row"><button class="btn dark" data-t="o">Overview</button><button class="btn" data-t="a">Activity</button><button class="btn" data-t="d">Deals</button></div><div id="pb"></div><div class="row"><button class="btn primary" id="ed">Edit deal</button><button class="btn" data-close>Close</button></div>`,true);
 const views={o:`<p><b>${esc(deal.title)}</b></p><p>${money(deal.value)}, ${deal.stage}</p><p>Owner: ${esc(deal.owner)}</p>`,
  a:mine(DB.activities).filter(a=>a.account===deal.account).map(a=>`<p><b>${esc(a.type)}</b>: ${esc(a.subject)} (${esc(a.due)}, ${a.status})</p>`).join('')||'<p>Abhi koi activity nahi.</p>',
  d:mine(DB.deals).filter(x=>x.account===deal.account).map(x=>`<p>${esc(x.title)}: ${money(x.value)}</p>`).join('')};
 const tabs=d.querySelectorAll('[data-t]');tabs.forEach(b=>b.onclick=()=>{tabs.forEach(t=>t.classList.toggle('dark',t===b));d.querySelector('#pb').innerHTML=views[b.dataset.t]});tabs[0].click();
 d.querySelector('#ed').onclick=()=>{d.close();formModal('Edit deal',F,deal,x=>{x.value=+x.value;setTimeout(again)})};
}
function dashboard(){
 const today=new Date().toLocaleDateString('en-CA'),acts=mine(DB.activities).filter(a=>a.status==='Open'&&a.due<today);
 main.innerHTML=head('Dashboard')+`<div class="stats">${[['Open pipeline',money(sum(open()))],['Total won',money(sum(mine(DB.deals).filter(d=>d.stage==='Won')))],['New leads',mine(DB.leads).filter(l=>l.status==='New').length],['Overdue activities',acts.length]].map(([k,v])=>`<div class="card">${k}<b>${v}</b></div>`).join('')}</div><div class="card"><h2>Pipeline by stage</h2><br>${bars(byStage())}</div>`;
}
function reports(){
 const names=[...new Set(DB.deals.map(d=>d.owner))];
 main.innerHTML=head('Reports',`<button class="btn" id="exp">${ICONS.download}Export deals</button>`)+`<div class="card"><h2>Value by stage</h2><br>${bars(byStage())}</div><br><div class="card"><h2>Won value by person</h2><br>${bars(names.map(n=>[n,sum(DB.deals.filter(d=>d.owner===n&&d.stage==='Won'))]))}</div>`;
 main.querySelector('#exp').onclick=()=>csv('deals',DB.deals);
}
function settings(){
 main.innerHTML=head('Settings')+`<div class="card tablewrap"><table><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr>${DB.users.map((u,i)=>`<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${u.role}${u.status==='Pending'?` (requested ${esc(u.requested)})`:''}</td><td><span class="tag">${u.status}</span></td><td>${u.status==='Pending'?`<button class="btn primary" data-a="${i}">${ICONS.check}Approve</button>`:''}</td></tr>`).join('')}</table></div>`;
 main.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{const u=DB.users[b.dataset.a];formModal('Approve user',[['role','Role',['Employee','Manager']]],u,x=>{x.status='Active';setTimeout(settings)})});
}
if(me)(LISTS[page]?list:{dashboard,pipeline,reports,settings}[page])();
