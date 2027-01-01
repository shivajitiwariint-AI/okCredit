import {useState,useEffect,useRef} from "react";
import {Identity,AccessDialog,Duration} from "../components/Access";
import {ist,instant,stamp,day,labels,matches,selectUsers} from "../../lib/access-display";
import {AppIcon as I} from "../components/AppIcons";
export const endpoint="/api/admin/access";
export function Tag({value}){
 return <span className={"access-tag t-"+value}>{value.toLowerCase()}</span>
}
export function Metrics({data,navigate}){
 return <div className="ac-metrics">{["TRIAL","ACTIVE","EXPIRED","SUSPENDED","TODAY","THREE","SEVEN","PENDING"].map(k=>{
 const count=k==="PENDING"?data.requests.filter(r=>r.status===k).length:data.users.filter(u=>matches(u,k)).length;
 return <button key={k} className={"metric t-"+k} onClick={()=>navigate(k==="PENDING"?"Access Requests":"User Management",k)}><span>{k==="PENDING"?"Pending access requests":labels[k]}</span><strong>{count}</strong></button>
 })}</div>
}
export function Manage({target,settings,close,save}){
 const {user:u,request:r,reject}=target;
 const options=[...new Set([...(r?[String(r.requested_days)]:[]),...settings.available_durations.split(",")])];
 const [value,choose]=useState(r?String(r.requested_days):options.includes("30")?"30":options[0]),[custom,setCustom]=useState(""),[date,setDate]=useState(""),[reason,why]=useState(""),[remarks,note]=useState(""),[confirm,consent]=useState(false),[error,fail]=useState(""),[busy,wait]=useState(false);
 const [operationId]=useState(()=>crypto.randomUUID());
 const lock=useRef(false);
 const days=Number(value==="custom"?custom:value);
 const exact=value==="date";
 const next=exact?(date?Date.parse(date+"+05:30"):0):Math.max(instant(u.now),instant(u.expiry))+days*day;
 const valid=next>instant(u.now)&&(exact||(Number.isInteger(days)&&days>0&&days<=3650));
 const shorter=valid&&next<instant(u.expiry);
 const action=reject?"reject":r?"approve":u.remainingMs&&u.accessType==="GRANTED"?"extend":"grant";
 async function apply(type){
 if(lock.current)return;
 lock.current=true;wait(true);fail("");
 try{
 await save({action:type,userId:u.id,revision:u.revision,operationId,reason,remarks,requestId:r?.id,...(["approve","grant","extend"].includes(type)?exact?{newExpiry:new Date(next).toISOString(),confirmShorten:confirm}:{days}:{})});
 close()
 }catch(e){fail(e.message)}finally{lock.current=false;wait(false)}
 }
 return <AccessDialog title={reject?"Reject request":r?"Approve request":"Manage access"} close={close} busy={busy}>
 <form className="stack" onSubmit={e=>{e.preventDefault();apply(action)}}>
 <Identity user={u}/>
 <div className="row wrap spread"><Tag value={u.status}/><div className="right"><b>{u.remaining}{u.remainingMs?" remaining":""}</b><small>Current expiry · {ist(u.expiry)}</small></div></div>
 {r&&<p>Requested {r.requested_days} days {r.message&&" · "+r.message}</p>}
 {!reject&&<>
 <Duration options={options} exact={!r} value={value} setValue={v=>{choose(v);consent(false)}} custom={custom} setCustom={setCustom}/>
 {exact&&<label>New expiry (IST)<input type="datetime-local" step="1" required value={date} onChange={e=>{setDate(e.target.value);consent(false)}}/></label>}
 <div className="ac-preview"><small>New expiry preview</small><b>{valid?ist(stamp(next)):"Enter a future date or a valid duration"}</b>{u.suspended&&<p>Granting time keeps this account suspended.</p>}</div>
 {shorter&&<label className="check danger"><input type="checkbox" required checked={confirm} onChange={e=>consent(e.target.checked)}/>I confirm this will shorten existing access.</label>}
 </>}
 <label>{reject?"Reason for rejection":shorter?"Reason for shortening":"Reason for extension or status change"}<input required={!!reject||shorter} maxLength={500} value={reason} onChange={e=>why(e.target.value)}/></label>
 <label>Internal remarks<textarea rows={2} maxLength={1000} value={remarks} onChange={e=>note(e.target.value)}/></label>
 {error&&<p role="alert" className="error">{error}</p>}
 <div className="row wrap form-actions">
 {!r&&<button className={u.suspended?"":"danger"} type="button" disabled={busy||u.suspended&&!u.remainingMs} onClick={()=>apply(u.suspended?"reactivate":"suspend")}>{u.suspended?"Reactivate Access":"Suspend Access"}</button>}
 <span className="push"/><button type="button" disabled={busy} onClick={close}>Cancel</button>
 <button className="primary" disabled={busy||(!reject&&!valid)}>{busy?"Saving…":reject?"Reject":r?"Approve "+days+" days":action==="extend"?"Extend Access":"Grant Access"}</button></div>
 </form></AccessDialog>
}
function Pages({items,render}){
 const [page,change]=useState(0);
 const last=Math.max(0,Math.ceil(items.length/10)-1),current=Math.min(last,page);
 if(!items.length)return <div className="empty">No matching records</div>
 return <>{render(items.slice(current*10,current*10+10),current*10)}<div className="ac-pager row wrap"><small>{current*10+1}–{Math.min(items.length,current*10+10)} of {items.length}</small><span className="push"/><button disabled={!current} onClick={()=>change(current-1)}>Previous</button><button disabled={current===last} onClick={()=>change(current+1)}>Next</button></div></>
}
export function Directory({users,initial,manage,history,edit,reset}){
 const [criteria,change]=useState({filter:initial,search:"",order:"newest",joined:"",expires:""});
 const bind=k=>({value:criteria[k],onChange:e=>change({...criteria,[k]:e.target.value})});
 const list=selectUsers(users,criteria);
 return <section className="box ac-directory">
 <div className="ac-toolbar">
 <input type="search" aria-label="Search directory" placeholder="Name, business, email or phone" {...bind("search")}/>
 <select aria-label="Status" {...bind("filter")}>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
 <select aria-label="Sort users" {...bind("order")}><option value="newest">Newest first</option><option value="name">Name A–Z</option><option value="expiry">Earliest expiry</option><option value="remaining">Remaining days</option><option value="login">Last login</option></select>
 <a className="ac-export" href={endpoint+"?"+new URLSearchParams({...criteria,view:"excel"})}><I name="download"/>Export Excel</a>
 <label>Registered<input type="date" {...bind("joined")}/></label><label>Expiry date<input type="date" {...bind("expires")}/></label>
 <button className="bare link" onClick={()=>change({filter:"ALL",order:"newest",joined:"",expires:"",search:""})}>Clear filters</button></div>
 <Pages key={JSON.stringify(criteria)} items={list} render={(slice,offset)=><div className="ac-scroll"><table><thead><tr>{["No.","User & business","Email & mobile","Registered / last login","Access type / start","Expiry / remaining","Status","Actions"].map(v=><th key={v}>{v}</th>)}</tr></thead>
 <tbody>{slice.map((u,i)=><tr key={u.id}><td>{offset+i+1}</td><td><b>{u.full_name}</b><small>{u.business_name||"Personal"}</small></td><td>{u.email}<small>{u.mobile}</small></td><td>{ist(u.registered)}<small>Login · {ist(u.lastLogin)}</small></td><td>{u.accessType}<small>{ist(u.start)}</small></td><td>{ist(u.expiry)}<small>{u.remaining}</small></td><td><Tag value={u.status}/></td>
 <td><button className="ac-manage" onClick={()=>manage({user:u})}>Manage Access</button><div className="row"><button className="bare link" onClick={()=>history(u)}>History</button><button className="bare" title="Edit" aria-label="Edit" onClick={()=>edit(u)}><I name="edit"/></button><button className="bare" title="Reset password" aria-label="Reset password" onClick={()=>reset(u)}><I name="key"/></button></div></td></tr>)}</tbody></table></div>}/>
 </section>
}
export function Requests({data,initial,manage,history}){
 const [filter,pick]=useState(initial==="PENDING"?"PENDING":"ALL");
 const users=new Map(data.users.map(u=>[u.id,u]));
 return <div className="box"><div className="tabs flex">{["ALL","PENDING","APPROVED","REJECTED","CANCELLED"].map(v=><button className={filter===v?"on":""} key={v} onClick={()=>pick(v)}>{v[0]+v.slice(1).toLowerCase()}</button>)}</div>
 <Pages key={filter} items={data.requests.filter(r=>filter==="ALL"||r.status===filter)} render={slice=>slice.map(r=>{
 const u=users.get(r.user_id);
 if(!u)return null;
 return <article key={r.id} className="ac-event"><div><b>{u.full_name}</b> · {u.business_name||"Personal"}<small>{u.mobile} · {u.email}</small><small>Request ID · {r.id}</small><p>{r.message}</p></div>
 <div><Tag value={r.status}/><p>{r.requested_days} days requested · {ist(r.created_at)}</p><small>Current expiry · {ist(u.expiry)}</small>{r.granted_days&&<b>{r.granted_days} days approved</b>}<p>{r.rejection_reason}</p></div>
 <div className="ac-options">{r.status==="PENDING"&&<><button className="primary" onClick={()=>manage({user:u,request:r})}>Approve</button><button onClick={()=>manage({user:u,request:r})}>Modify duration and approve</button><button className="danger" onClick={()=>manage({user:u,request:r,reject:true})}>Reject</button></>}
 <button className="bare link" onClick={()=>history(u)}>View access history</button></div></article>
 })}/></div>
}
export function History({user,api,clear}){
 const [rows,set]=useState(null),[error,fail]=useState("");
 useEffect(()=>{let live=true;api(endpoint+"?view=history"+(user?"&userId="+user.id:"")).then(d=>live&&set(d.history)).catch(e=>live&&fail(e.message));return ()=>{live=false}},[user]);
 return <div className="box">{user&&<div className="row spread pad"><b>{user.full_name}</b><button onClick={clear}>All history</button></div>}
 {error?<p className="error">{error}</p>:!rows?<div className="empty">Loading history…</div>:<Pages items={rows} render={slice=>slice.map(h=><article key={h.id} className="ac-event"><div><b>{h.full_name}</b><small>{h.email}</small><p>{h.action_type.replaceAll("_"," ")} · {ist(h.performed_at)}</p><small>By {h.actor||"System"}</small></div><div><b>{h.previous_status||"New"} → {h.new_status}</b><small>Previous · {ist(h.previous_expiry)}</small><small>New · {ist(h.new_expiry)}</small>{!!h.days_granted&&<p>{h.days_granted} days</p>}</div><div><p>{h.reason}</p><small>{h.internal_remarks}</small>{h.request_id&&<small>Request · {h.request_id}</small>}</div></article>)}/>}</div>
}
export function Settings({config,save}){
 const [s,set]=useState(config),[busy,wait]=useState(false),[error,fail]=useState("");
 const bind=k=>({value:s[k]??"",onChange:e=>set({...s,[k]:e.target.value})});
 return <form className="box pad stack ac-settings" onSubmit={async e=>{e.preventDefault();wait(true);fail("");try{await save({...s,default_trial_days:Number(s.default_trial_days),action:"settings"})}catch(err){fail(err.message)}finally{wait(false)}}}>
 <h2>Access management</h2><p>Trial changes only apply to future registrations.</p>
 <div className="access-grid">{[["free_trial_enabled","Enable free trial"],["access_requests_enabled","Enable access requests"]].map(([k,name])=><label key={k} className="check"><input type="checkbox" checked={!!s[k]} onChange={e=>set({...s,[k]:Number(e.target.checked)})}/>{name}</label>)}
 {[["default_trial_days","Default trial duration (days)","number"],["available_durations","Extension days, comma-separated"],["reminder_days","Expiry reminder days, comma-separated"],["support_email","Support email","email"],["support_mobile","Support mobile","tel"],["support_whatsapp","Support WhatsApp number","tel"]].map(([k,name,type])=><label key={k}>{name}<input type={type||"text"} {...bind(k)}/></label>)}</div>
 <label>Custom expired access message<textarea rows={4} maxLength={1000} {...bind("expired_message")}/></label>{error&&<p role="alert" className="error">{error}</p>}<button className="primary" disabled={busy}>{busy?"Saving…":"Save settings"}</button></form>
}
