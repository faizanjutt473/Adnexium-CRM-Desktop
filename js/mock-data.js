const API='http://127.0.0.1:3000';
async function api(path,{method='GET',body}={}){
  const headers={};
  const token=sessionStorage.getItem('token');
  if(token)headers.Authorization=`Bearer ${token}`;
  if(body)headers['Content-Type']='application/json';
  let res;
  try{res=await fetch(API+path,{method,headers,body:body&&JSON.stringify(body)})}
  catch{throw new Error('Server se connection nahi ho saka')}
  const data=await res.json().catch(()=>({}));
  if(res.status===401&&path!=='/login'){
    sessionStorage.clear();
    location.href=location.pathname.includes('/pages/')?'../index.html':'index.html';
  }
  if(!res.ok)throw new Error(data.message||'Request fail ho gayi');
  return data;
}
// Nakli data: backend banne par ye Rust API se ayega
const SEED={
users:[['Owner Demo','owner@demo.com','Owner'],['Manager Demo','manager@demo.com','Manager'],['Employee Demo','employee@demo.com','Employee']].map(([name,email,role])=>({name,email,role,status:'Active'})),
deals:[['Website rebuild','Northfield Homes',6500,'New'],['Booking app','City Gym',8900,'New'],['Field service app','Pennine Build',14000,'Qualified'],['Customer portal','Oak Lettings',18000,'Qualified'],['ERP phase 2','Northfield Homes',29500,'Proposal'],['Data migration','Smile Dental',3000,'Negotiation']].map(([title,account,value,stage],i)=>({title,account,value,stage,owner:i%2?'Manager Demo':'Employee Demo'})),
leads:[['Sara Malik','City Gym','Website','New'],['John Carter','Pennine Build','Referral','Contacted']].map(([name,company,source,status])=>({name,company,source,status,owner:'Employee Demo'})),
accounts:[['Northfield Homes','Construction','Huddersfield'],['City Gym','Fitness','Leeds'],['Smile Dental','Healthcare','Bradford']].map(([name,industry,city])=>({name,industry,city,owner:'Employee Demo'})),
contacts:[['Emma Hughes','Northfield Homes','emma@example.com'],['Ali Raza','City Gym','ali@example.com']].map(([name,company,email])=>({name,company,email,owner:'Employee Demo'})),
activities:[['Call','Discuss timeline','Northfield Homes','2026-12-24'],['Meeting','Product demo','City Gym','2026-12-30']].map(([type,subject,account,due])=>({type,subject,account,due,status:'Open',owner:'Employee Demo'}))
};
let DB; try{DB=JSON.parse(localStorage.getItem('crm'))}catch{} DB=DB||SEED;
const save=()=>localStorage.setItem('crm',JSON.stringify(DB));
// Dark / light mode
const SUN='<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>';
const MOON='<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>';
const themeBtn=document.createElement('button');
themeBtn.type='button';
themeBtn.className='btn theme-btn';
function setTheme(t){
  document.documentElement.dataset.theme=t;
  localStorage.setItem('theme',t);
  themeBtn.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${t==='dark'?SUN:MOON}</svg>`;
  themeBtn.setAttribute('aria-label',t==='dark'?'Light mode':'Dark mode');
}
themeBtn.onclick=()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');
setTheme(localStorage.getItem('theme')||'light');
document.body.append(themeBtn);
