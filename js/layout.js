const me=JSON.parse(sessionStorage.getItem('me')||'null');
if(!me)location.replace('../index.html');
const page=document.body.dataset.page,boss=me&&me.role!=='Employee';
const allowed={reports:boss,settings:me&&me.role==='Owner'};
if(allowed[page]===false)location.replace('dashboard.html');
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const money=n=>'£'+Number(n).toLocaleString('en-GB');
const mine=list=>boss?list:list.filter(x=>x.owner===me.name);
const nav=[['dashboard','layout-dashboard'],['pipeline','square-kanban'],['leads','magnet'],['accounts','building-2'],['contacts','contact'],['activities','calendar-check'],['reports','chart-column'],['settings','settings']];
document.body.insertAdjacentHTML('afterbegin',`<div class="shell"><aside><img src="../assets/logo/adnexium-logo-horizontal.webp" alt="AdNexium">${nav.filter(([p])=>allowed[p]!==false).map(([p,i])=>`<a href="${p}.html" class="${p===page?'on':''}">${ICONS[i]}${p[0].toUpperCase()+p.slice(1)}</a>`).join('')}<div class="me"><a href="#" id="out">${ICONS['log-out']}Sign out</a>${esc(me?.name)}<br><small>${esc(me?.role)}</small></div></aside><main></main></div>`);
const main=document.querySelector('main');
document.getElementById('out').onclick=async e=>{e.preventDefault();try{await api('/logout',{method:'POST'})}catch{}sessionStorage.clear();location.href='../index.html'};
function modal(html,side){const d=document.createElement('dialog');d.className=side?'side':'';d.innerHTML=html;document.body.append(d);d.onclose=()=>d.remove();d.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>d.close());d.showModal();return d}
function formModal(title,fields,data,done){
 const d=modal(`<form><h2>${title}</h2>${fields.map(([k,l,t])=>`<label>${l}${Array.isArray(t)?`<select name="${k}">${t.map(o=>`<option${data[k]===o?' selected':''}>${o}</option>`).join('')}</select>`:`<input name="${k}" type="${t||'text'}" value="${esc(data[k])}" ${t==='number'?'min="0"':''} required>`}</label>`).join('')}<div class="row"><button class="btn primary">Save</button><button type="button" class="btn" data-close>Cancel</button></div></form>`);
 d.querySelector('form').onsubmit=e=>{e.preventDefault();Object.assign(data,Object.fromEntries(new FormData(e.target)));done(data);save();d.close()};
}