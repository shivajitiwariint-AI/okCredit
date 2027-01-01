"use client";
import {useState,useEffect,useRef,useCallback} from "react";
import {ist,day} from "../../lib/access-display";
import {AppIcon as I} from "./AppIcons";
import {Brand} from "./KhataDesign";

export function AccessGate({children,restricted=false}){
 const [state,set]=useState(null),[error,fail]=useState(""),[checking,busy]=useState(false);
 const seq=useRef(0),timer=useRef();
 const check=useCallback(async(mask=false)=>{
 const id=++seq.current;
 clearTimeout(timer.current);
 busy(true);
 if(mask)set(null);
 try{
 if(!navigator.onLine)throw Error();
 const r=await fetch("/api/access/status",{cache:"no-store",signal:AbortSignal.timeout(10000)});
 if(seq.current!==id)return;
 if(r.status===401){set(null);location.replace("/login");return}
 if(!r.ok)throw Error();
 const v=await r.json();
 if(seq.current!==id)return;
 const blocked=["SUSPENDED","EXPIRED"].includes(v.status);
 if(v.user.role==="superadmin"||blocked!==restricted){
 set(null);location.replace(v.user.role==="superadmin"?"/admin":blocked?"/access-expired":"/");return;
 }
 fail("");set(v);
 const delay=blocked?15000:Math.max(5000,Math.min(30000,Number(v.remainingMs)||30000));
 timer.current=setTimeout(()=>check(false),delay)
 }catch{
 if(seq.current===id){set(null);fail(navigator.onLine?"Unable to verify access. Please retry.":"Reconnect to verify access.");timer.current=setTimeout(()=>check(),15000)}
 }finally{if(seq.current===id)busy(false)}
 },[restricted]);
 useEffect(()=>{
 const verify=()=>check(true);
 const hide=()=>{seq.current++;clearTimeout(timer.current);set(null)};
 const visible=()=>{if(document.visibilityState==="visible")verify()};
 const restore=e=>{if(e.persisted)verify()};
 const events={online:verify,offline:verify,pagehide:hide,pageshow:restore,"access-check":verify};
 for(const [k,v] of Object.entries(events))window.addEventListener(k,v);
 document.addEventListener("visibilitychange",visible);verify();
 return ()=>{seq.current++;clearTimeout(timer.current);for(const [k,v] of Object.entries(events))window.removeEventListener(k,v);document.removeEventListener("visibilitychange",visible)}
 },[check]);
 if(!state)return <div className="gate-wait"><Brand/><p>{error||"Checking your access…"}</p>{error&&<button onClick={()=>check()} disabled={checking}>Check access status</button>}</div>;
 return restricted?<Expired info={state} refresh={check} checking={checking}/>:children(state,check);
}
export function AccessDialog({title,close,children,busy=false}){
 const ref=useRef(null);
 useEffect(()=>{ref.current.showModal()},[]);
 return <dialog className="access-dialog" aria-label={title} ref={ref} onCancel={e=>{e.preventDefault();if(!busy)close()}}>
 <div className="row spread"><h2>{title}</h2><button className="bare" aria-label="Close" onClick={close} disabled={busy}><I name="x"/></button></div>{children}</dialog>
}
export function Identity({user}){
 return <div className="access-id"><span className="av">{user.full_name.slice(0,1)}</span><div><b>{user.full_name}</b><span> · {user.business_name||"Personal account"}</span><small>{user.email} · {user.mobile}</small></div></div>
}
export function Duration({options,exact,value,setValue,custom,setCustom}){
 return <div className="access-grid">
 <label>{exact?"Access duration":"Requested duration"}<select value={value} onChange={e=>setValue(e.target.value)}>
 {options.map(n=><option key={n} value={n}>{n} days</option>)}<option value="custom">Custom days</option>{exact&&<option value="date">Custom expiry date and time</option>}</select></label>
 {value==="custom"&&<label>Number of days<input type="number" required min="1" max="3650" value={custom} onChange={e=>setCustom(e.target.value)}/></label>}</div>
}
function Request({info,refresh}){
 const options=info.settings.available_durations.split(",").filter(n=>n!=="60");
 const [open,setOpen]=useState(false),[value,choose]=useState(options[0]||"custom"),[custom,setCustom]=useState(""),[message,write]=useState(""),[busy,wait]=useState(false),[error,fail]=useState(""),[success,done]=useState("");
 const pending=info.request?.status==="PENDING";
 async function send(action){
 if(busy)return;
 wait(true);fail("");done("");
 try{
 const r=await fetch("/api/access/request",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,requestedDays:Number(value==="custom"?custom:value),message,requestId:info.request?.id})});
 const data=await r.json();if(!r.ok)throw Error(data.error||"Unable to submit");
 setOpen(false);write("");done(data.message||"Request cancelled.");await refresh()
 }catch(e){fail(e.message)}finally{wait(false)}
 }
 if(info.suspended)return null;
 return <div className="access-request">{pending?<div className="row wrap"><b>Request pending</b><button disabled={busy} onClick={()=>send("cancel")}>Cancel request</button></div>:info.settings.access_requests_enabled?<button onClick={()=>{setOpen(true);fail("")}}>{info.status==="ACTIVE"?"Request Extension":"Request Access"}</button>:<small>Requests are disabled. Contact your administrator.</small>}
 {success&&pending&&<p role="status">{success}</p>}{error&&!open&&<p role="alert">{error}</p>}
 {open&&<AccessDialog title="Request access" close={()=>setOpen(false)} busy={busy}>
 <form className="stack" onSubmit={e=>{e.preventDefault();send("request")}}>
 <Identity user={info.user}/><Duration options={options} value={value} setValue={choose} custom={custom} setCustom={setCustom}/>
 <label>Message (optional)<textarea rows={3} maxLength={1000} value={message} onChange={e=>write(e.target.value)}/></label>
 {error&&<p className="error" role="alert">{error}</p>}<button className="primary" disabled={busy}>{busy?"Submitting…":"Request Access"}</button>
 </form></AccessDialog>}</div>
}
function Decision({info}){
 const d=info.decision;
 if(!d||info.request?.status==="PENDING")return null;
 return <p className="decision" role="status">{d.status==="APPROVED"?"Access approved for "+d.granted_days+" days.":"Request rejected · "+d.rejection_reason} <small>{ist(d.decided_at)}</small></p>
}
export function AccessInfo({info,refresh,profile}){
 const trial=info.status==="TRIAL";
 const warning=info.settings.reminder_days.split(",").some(n=>info.remainingMs<=Number(n)*day);
 if(!profile&&!trial&&!warning&&!info.decision&&!info.request)return null;
 return <section className={"access-info "+(profile?"profile-validity ":trial||warning?"warn-validity":"")}>
 <div className="row"><span className="access-icon"><I name={warning&&!trial?"bell":"clock"}/></span><div><b>{trial?"Free Trial":warning?"Access expiring soon":"Active access"} – {info.remaining} remaining</b>
 <small>{profile?info.status+" · "+info.accessType+" · ":""}{trial?"Trial expires":"Valid until"} {ist(info.expiry)}</small>
 <Decision info={info}/></div></div>
 <Request info={info} refresh={refresh}/>
 {profile&&<button onClick={()=>refresh()}>Check Access Status</button>}</section>
}
function Expired({info,refresh,checking}){
 const {user,settings:s,suspended}=info;
 const [contact,toggle]=useState(false),[feedback,show]=useState("");
 return <div className="gate-screen"><section className="gate-panel"><Brand/>
 <span className="access-icon"><I name={suspended?"alertCircle":"clock"}/></span>
 <h1>{suspended?"Your account is suspended":info.accessType==="NONE"?"Access approval required":"Your access has expired"}</h1>
 <p>{suspended?"Your existing records are preserved. Contact your administrator to restore access.":info.accessType==="NONE"?"Request access to start using Digital Khata.":s.expired_message||"Your Digital Khata access period has ended. Your existing records are preserved. Please request an extension to continue using the application."}</p>
 <Identity user={user}/>
 <dl>{[["Current status",info.status],["Expiry",ist(info.expiry)],["Access request",info.request?.status||"No request"]].map(([k,v])=><div className="row spread wrap" key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
 <Decision info={info}/><Request info={info} refresh={refresh}/>
 <button onClick={()=>toggle(!contact)}>Contact Administrator</button>
 {contact&&<div className="row wrap">{s.support_email&&<a href={"mailto:"+s.support_email}>{s.support_email}</a>}{s.support_mobile&&<a href={"tel:"+s.support_mobile}>{s.support_mobile}</a>}{s.support_whatsapp&&<a href={"https://wa.me/"+s.support_whatsapp.replace(/\D/g,"")}>WhatsApp</a>}{!s.support_email&&!s.support_mobile&&!s.support_whatsapp&&<p>Contact details haven’t been added. Please contact the person who set up your account.</p>}</div>}
 <div className="row spread"><button className="bare link" disabled={checking} onClick={async()=>{await refresh();show("Status checked")}}>{checking?"Checking…":"Check Access Status"}</button><button className="bare" onClick={async()=>{await fetch("/api/auth",{method:"DELETE"});location.replace("/login")}}>Logout</button></div>
 {feedback&&<small role="status">{feedback}</small>}</section></div>
}
