const f=document.querySelector('form'),msg=document.getElementById('msg'),eye=document.getElementById('eye');
eye.innerHTML=ICONS.eye;
eye.onclick=()=>f.password.type=f.password.type==='password'?'text':'password';
f.onsubmit=async e=>{
  e.preventDefault();
  msg.textContent='';
  const body={email:f.email.value,password:f.password.value,role:f.role.value};
  try{
    if(f.dataset.mode==='signup'){
      const r=await api('/signup',{method:'POST',body:{...body,name:f.fullname.value}});
      f.reset();
      msg.textContent=r.message;
      return;
    }
    const r=await api('/login',{method:'POST',body});
    sessionStorage.setItem('token',r.token);
    sessionStorage.setItem('me',JSON.stringify({name:r.name,role:r.role}));
    location.href='pages/dashboard.html';
  }catch(err){msg.textContent=err.message}
};