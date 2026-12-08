function openAureosEdit(btn){
  const sid=btn.dataset.sid;
  const current=parseInt(btn.dataset.aureos)||0;
  openPopup('🪙 Editar Áureos','Nuevo saldo de Áureos para este alumno',current,btn,async val=>{
    try{
      const res=await fetch('/api/players/admin-aureos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:sid,aureos:val,password:_adminPass})});
      const data=await res.json();
      if(data.ok){
        const s=studentsData.find(x=>x.id===sid);
        if(s){ s.aureos=data.aureos; const card=document.getElementById('sca-'+sid); if(card) card.outerHTML=renderCard(s); }
        showMsg('✅ Áureos actualizados');
      }
    }catch(e){ showMsg('Error al actualizar Áureos',false); }
  });
}
// ── Restablecer contraseña ──
function openPinEdit(btn){
  const sid=btn.dataset.sid;
  const input=document.getElementById('epInput');
  const title=document.getElementById('epTitle');
  const hint=document.getElementById('epHint');
  // Configurar popup para PIN (texto, no número)
  title.textContent='🔑 Restablecer contraseña';
  hint.textContent='Nueva contraseña: 4–16 caracteres, sin espacios, con al menos una letra o un número. No se puede consultar la contraseña actual.';
  document.getElementById('epSelect').style.display='none';
  input.style.display=''; input.value=''; input.type='text';
  input.maxLength=64; input.pattern=''; input.placeholder='Nueva contraseña'; input.type='password';
  const popup=document.getElementById('editPopup');
  const overlay=document.getElementById('editOverlay');
  popup.style.display='block';
  overlay.classList.add('open');
  const rect=btn.getBoundingClientRect();
  const popW=280,popH=170;
  let left=rect.left, top=rect.bottom+8;
  if(left+popW>window.innerWidth-8) left=window.innerWidth-popW-8;
  if(top+popH>window.innerHeight-8) top=rect.top-popH-8;
  popup.style.left=Math.max(8,left)+'px';
  popup.style.top=Math.max(8,top)+'px';
  input.focus();
  _popupCb=async ()=>{
    const password=input.value;
    if([...password].length<4||[...password].length>16||/\s/u.test(password)||(! /\p{L}/u.test(password)&&!/[0-9]/.test(password))){ showMsg('❌ Usa 4–16 caracteres sin espacios, con al menos una letra o un número',false); return false; }
    try{
      const res=await fetch('/api/players/admin-pin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(withAdminPassword({id:sid,newPassword:password}))});
      const data=await res.json();
      if(data.ok){ showMsg('✅ Contraseña restablecida'); input.type='password'; return true; }
      else { showMsg('❌ '+(data.error||'Error'),false); return false; }
    }catch(e){ showMsg('Error al restablecer la contraseña',false); return false; }
  };
}

// ── La contraseña nunca se revela en el panel ──
async function showPin(btn){
  const sid=btn.dataset.sid;
  const orig=btn.innerHTML;
  btn.textContent='...';
  try{
    const res=await fetch('/api/players/get-pin?id='+sid+'&pwd='+encodeURIComponent(_adminPass));
    const data=await res.json();
    if(data.ok){
      btn.textContent=data.configured?'CONFIGURADA':'SIN CONFIGURAR';
      btn.style.background='rgba(96,165,250,.2)';
      btn.style.color='#60a5fa';
      setTimeout(()=>{ btn.innerHTML=orig; btn.style.background=''; btn.style.color=''; },4000);
    } else { btn.innerHTML=orig; }
  }catch(e){ btn.innerHTML=orig; }
}

// ── Cambiar grado escolar ──
function openGradeEdit(btn){
  const sid=btn.dataset.sid;
  const currentGrade=btn.dataset.grade||'';
  const input=document.getElementById('epInput');
  const sel=document.getElementById('epSelect');
  const title=document.getElementById('epTitle');
  const hint=document.getElementById('epHint');
  title.textContent='🎓 Cambiar grado escolar';
  hint.textContent='Selecciona el nuevo grado del alumno';
  input.style.display='none';
  sel.style.display='';
  sel.value=currentGrade;
  const popup=document.getElementById('editPopup');
  const overlay=document.getElementById('editOverlay');
  popup.style.display='block';
  overlay.classList.add('open');
  const rect=btn.getBoundingClientRect();
  const popW=230,popH=160;
  let left=rect.left, top=rect.bottom+8;
  if(left+popW>window.innerWidth-8) left=window.innerWidth-popW-8;
  if(top+popH>window.innerHeight-8) top=rect.top-popH-8;
  popup.style.left=Math.max(8,left)+'px';
  popup.style.top=Math.max(8,top)+'px';
  sel.focus();
  _popupCb=async (grade)=>{
    try{
      const res=await fetch('/api/players/admin-grade',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(withAdminPassword({id:sid,grade}))});
      const data=await res.json();
      if(data.ok){
        const s=studentsData.find(x=>x.id===sid);
        if(s) s.grade=data.grade;
        btn.dataset.grade=data.grade||'';
        const lbl=document.getElementById('sgrd-'+sid);
        if(lbl) lbl.textContent=data.grade||'Sin grado';
        showMsg('✅ Grado actualizado');
        return true;
      } else { showMsg('❌ '+(data.error||'Error'),false); return false; }
    }catch(e){ showMsg('Error al cambiar grado',false); return false; }
  };
}

// ── Editar poder ──
function openPowerEdit(tile){
  const sid=tile.dataset.sid;
  const pid=tile.dataset.pid;
  const current=parseInt(tile.querySelector('.ptile-qty').textContent)||0;
  const def=POWERS_DEF.find(p=>p.id===pid);
  if(!def) return;
  openPopup(def.icon+' '+def.name,'Cantidad en el inventario del alumno',current,tile,async val=>{
    try{
      const res=await fetch('/api/players/admin-power',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:sid,powerId:pid,qty:val,password:_adminPass})});
      const data=await res.json();
      if(data.ok){
        const s=studentsData.find(x=>x.id===sid);
        if(s){ s.inventory=s.inventory||{}; if(val>0) s.inventory[pid]=val; else delete s.inventory[pid]; }
        // Actualizar solo la tarjeta afectada
        const card=document.getElementById('sca-'+sid);
        if(card&&s) card.outerHTML=renderCard(s);
        showMsg('✅ Poder actualizado');
      }
    }catch(e){ showMsg('Error al actualizar poder',false); }
  });
}
