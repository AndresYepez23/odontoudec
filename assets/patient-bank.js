const PB_URL="https://jqbrheonqqsiijrprsqs.supabase.co";
const PB_KEY="sb_publishable_bXfNGlIlersAhrUNR99wlA_golwgRC8";
const pbClient=window.supabase.createClient(PB_URL,PB_KEY);
const pbTabs=[...document.querySelectorAll(".pb-tab")];
const patientPanel=document.getElementById("pb-patient-panel"),studentPanel=document.getElementById("pb-student-panel");
function pbSelectTab(name){pbTabs.forEach(t=>t.classList.toggle("active",t.dataset.tab===name));patientPanel.hidden=name!=="patient";studentPanel.hidden=name!=="student";}
pbTabs.forEach(t=>t.addEventListener("click",()=>pbSelectTab(t.dataset.tab)));
const pbStatusLabels={available:"Disponible",claimed:"En gestión",completed:"Finalizado"};
let pbCases=[],pbFilter="all",pbSession=null,pbCaseRequest=0;
const pbShareForm=document.getElementById("pb-student-share-form");
const pbIntakeForm=document.getElementById("pb-intake-form");
const pbCaseList=document.getElementById("pb-case-list");
const pbCaseIdPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
async function pbInvokeIntake(form,source,statusEl){
 const userId=pbSession?.user.id;
 if(source==="student"&&!userId)return;
 const button=form.querySelector('button[type="submit"]');button.disabled=true;statusEl.textContent="Enviando solicitud…";
 try{
  const data=Object.fromEntries(new FormData(form).entries());
  const response=await fetch(PB_URL+"/functions/v1/patient-bank-intake",{method:"POST",headers:{"Content-Type":"application/json","apikey":PB_KEY,...(source==="student"?{Authorization:"Bearer "+pbSession.access_token}:{})},body:JSON.stringify({name:data.name,phone:data.phone,summary:data.summary,area:data.area||null,availability:data.availability||null,source,consent:data.consent==="on"})});
  const result=await response.json().catch(()=>null);
  if(!response.ok||result?.ok!==true||typeof result.case_id!=="string"||!pbCaseIdPattern.test(result.case_id)){
   throw new Error(result?.error||"No se pudo confirmar el registro de la solicitud.");
  }
  if(source==="patient"||userId===pbSession?.user.id){
   form.reset();statusEl.textContent="Solicitud registrada. El contacto depende de la disponibilidad de los estudiantes.";
  }
 }catch(error){
  if(source==="patient"||userId===pbSession?.user.id)statusEl.textContent=error.message;
 }finally{button.disabled=false;}
}
pbIntakeForm.addEventListener("submit",e=>{e.preventDefault();if(!e.currentTarget.reportValidity())return;pbInvokeIntake(e.currentTarget,"patient",document.getElementById("pb-intake-status"));});
function pbRender(){
 const list=pbCaseList,filtered=pbCases.filter(c=>pbFilter==="all"||c.status===pbFilter);
 document.getElementById("pb-count-available").textContent=pbCases.filter(c=>c.status==="available").length;
 document.getElementById("pb-count-progress").textContent=pbCases.filter(c=>c.status==="claimed").length;
 document.getElementById("pb-count-completed").textContent=pbCases.filter(c=>c.status==="completed").length;
 if(!filtered.length){list.innerHTML='<div class="pb-empty">No hay pacientes en esta categoría por ahora.</div>';return;}
 list.innerHTML=filtered.map(c=>{const status=pbStatusLabels[c.status]||"Disponible";const source=c.source==="student"?"Compartido por un estudiante":"Solicitud de paciente";let actions="";
 if(c.status==="available")actions='<button class="primary" data-action="claim" data-id="'+pbEscape(c.id)+'">Gestionar este caso</button>';
 if(c.status==="claimed")actions=c.is_mine?'<button data-action="release" data-id="'+pbEscape(c.id)+'">Devolver al banco</button><button class="primary" data-action="complete" data-id="'+pbEscape(c.id)+'">Marcar finalizado</button>':'<span class="pb-case-meta">Este caso ya está siendo gestionado.</span>';
 if(c.status==="completed")actions='<span class="pb-case-meta">Caso finalizado · Registro histórico</span>';
 return '<article class="pb-case"><div class="pb-case-top"><span class="pb-code">'+pbEscape(c.public_code)+'</span><span class="pb-status '+pbEscape(c.status)+'">'+status+'</span></div><h3>'+pbEscape(c.reason_summary)+'</h3><p>'+source+'</p><div class="pb-case-meta">'+(c.general_area?'<span>⌖ '+pbEscape(c.general_area)+'</span>':"")+(c.availability?'<span>◷ '+pbEscape(c.availability)+'</span>':"")+'</div><div class="pb-case-actions">'+actions+'</div><div class="pb-contact" id="pb-contact-'+pbEscape(c.id)+'" hidden></div></article>';}).join("");
 filtered.filter(c=>c.status==="claimed"&&c.is_mine).forEach(c=>void pbLoadPrivateContact(c.id));
}
function pbEscape(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function pbLoadCases(){
 const userId=pbSession?.user.id;
 if(!userId)return;
 const request=++pbCaseRequest;
 const list=pbCaseList;list.innerHTML='<div class="pb-empty">Actualizando casos…</div>';
 const {data,error}=await pbClient.rpc("patient_bank_list_cases");
 if(request!==pbCaseRequest||userId!==pbSession?.user.id)return;
 if(error){list.innerHTML='<div class="pb-empty">No pudimos cargar el banco. Intenta actualizar.</div>';return;}
 pbCases=Array.isArray(data)?data:[];
 pbRender();
}
async function pbLoadPrivateContact(id){
 const userId=pbSession?.user.id;
 const box=document.getElementById("pb-contact-"+id);if(!box||!userId)return;
 box.hidden=false;box.innerHTML='<div class="pb-contact-loading"><span class="pb-contact-lock" aria-hidden="true">⌑</span><span>Consultando contacto privado…</span></div>';
 const {data,error}=await pbClient.rpc("patient_bank_my_contact",{p_case_id:id});
 if(!box.isConnected||userId!==pbSession?.user.id)return;
 if(error||!data?.length){box.innerHTML='<strong>No pudimos mostrar el contacto.</strong><p>Actualiza el banco e inténtalo de nuevo. Solo el estudiante responsable puede consultar estos datos.</p>';return;}
 const person=data[0],phone=String(person.phone??""),tel=phone.replace(/[^0-9+]/g,"").replace(/(?!^)\+/g,"");
 box.innerHTML='<div class="pb-contact-heading"><span class="pb-contact-lock" aria-hidden="true">⌑</span><div><b>Contacto desbloqueado</b><small>Este caso está asignado a tu cuenta</small></div></div><div class="pb-contact-details"><div><small>Nombre del paciente</small><strong>'+pbEscape(person.patient_name)+'</strong></div><div><small>Teléfono de contacto</small><a href="tel:'+pbEscape(tel)+'">'+pbEscape(phone)+'</a></div></div><p class="pb-contact-foot">Información privada. Utilízala únicamente para coordinar la atención de este caso.</p>';
}
async function pbHandleAction(button){
 const id=button.dataset.id,action=button.dataset.action;button.disabled=true;
 try{
  if(action==="claim"){
   if(!confirm("¿Confirmas que deseas gestionar este caso? Al continuar, dejará de estar disponible para otros estudiantes."))return;
   const {data,error}=await pbClient.rpc("patient_bank_claim_case",{p_case_id:id});if(error)throw error;if(!data)throw new Error("Otro estudiante acaba de tomar este caso. Actualiza el banco.");
   pbFilter="all";document.querySelectorAll(".pb-filters button").forEach(x=>x.classList.toggle("active",x.dataset.filter==="all"));
   await pbLoadCases();
  }else if(action==="release"||action==="complete"){
   const promptText=action==="release"?"¿Quieres devolver este caso al banco para que otro estudiante pueda gestionarlo?":"¿Confirmas que la atención de este caso ya finalizó?";
   if(!confirm(promptText))return;
   const rpc=action==="release"?"patient_bank_release_case":"patient_bank_complete_case";
   const {data,error}=await pbClient.rpc(rpc,{p_case_id:id});if(error)throw error;
   if(!data)throw new Error("No se pudo actualizar el estado del caso.");
   await pbLoadCases();
  }
 }catch(error){alert(error.message||"No se pudo actualizar el caso.");}finally{button.disabled=false;}
}
pbCaseList.addEventListener("click",e=>{const b=e.target.closest("button[data-action]");if(b)pbHandleAction(b);});
document.querySelectorAll(".pb-filters button").forEach(b=>b.addEventListener("click",()=>{pbFilter=b.dataset.filter;document.querySelectorAll(".pb-filters button").forEach(x=>x.classList.toggle("active",x===b));pbRender();}));
document.getElementById("pb-refresh").addEventListener("click",pbLoadCases);
document.getElementById("pb-share-toggle").addEventListener("click",()=>{const f=document.getElementById("pb-student-share-form");f.hidden=!f.hidden;});
pbShareForm.addEventListener("submit",e=>{e.preventDefault();if(e.currentTarget.reportValidity())pbInvokeIntake(e.currentTarget,"student",document.getElementById("pb-share-status"));});
const pbGate=document.getElementById("pb-student-gate");
const pbContent=document.getElementById("pb-student-content");
pbClient.auth.onAuthStateChange(function (_event,session) {
 const previousUserId=pbSession?.user.id;
 pbSession=session;
 const userId=session?.user.id;
 if(previousUserId===userId)return;
 pbCaseRequest++;
 pbCases=[];
 pbRender();
 pbShareForm.reset();
 pbShareForm.hidden=true;
 document.getElementById("pb-share-status").textContent="";
 pbGate.hidden=Boolean(userId);
 pbContent.hidden=!userId;
 // El callback de Auth se ejecuta con un bloqueo de sesión. Difiere las RPC.
 if(userId)setTimeout(()=>{if(userId===pbSession?.user.id)void pbLoadCases();},0);
});
pbIntakeForm.querySelector('button[type="submit"]').disabled=false;
pbShareForm.querySelector('button[type="submit"]').disabled=false;
