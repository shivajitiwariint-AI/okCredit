"use client";
import { useEffect, useMemo, useState } from "react";
import { ist, localInput } from "../../lib/access-display";
import { AppIcon as I } from "../components/AppIcons";

const TABS = ["All Users","Trial Users","Active Users","Expiring Soon","Expired Users","Suspended Users","Access Requests","Access History","Settings"];
const DURATIONS = [7,15,30,60,90,180,365];
const statusColor = (s) => s==="TRIAL"?"orange":s==="ACTIVE"?"green":s==="EXPIRED"?"red":s==="SUSPENDED"?"grey":"amber";
const fmt = (v) => v ? ist(v) : "—";
const daysLeft = (u) => u.remainingMs==null ? "—" : (u.remainingMs < 86400000 ? (u.remainingMs<=0?"0":Math.max(1,Math.ceil(u.remainingMs/3600000))+" hr") : Math.ceil(u.remainingMs/86400000)+" d");

function Badge({status}){ return <span className={"badge access-badge "+statusColor(status)}>{status}</span>; }

export default function AccessManagement({currentUserId}){
  const [data,setData]=useState({users:[],requests:[],settings:null});
  const [tab,setTab]=useState("All Users");
  const [q,setQ]=useState("");
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [msg,setMsg]=useState("");
  const [err,setErr]=useState("");
  const [history,setHistory]=useState([]);
  const [modal,setModal]=useState(null); // {user, actionForm}
  const [form,setForm]=useState({action:"grant",days:"30",customDays:"",newExpiry:"",reason:"",remarks:"",confirmShorten:false,requestId:""});
  const [reqBusy,setReqBusy]=useState("");

  async function loadAll(){
    setLoading(true); setErr("");
    try{
      const r=await fetch("/api/admin/access",{cache:"no-store"});
      const j=await r.json(); if(!r.ok) throw Error(j.error||"Failed to load");
      setData({users:j.users||[],requests:j.requests||[],settings:j.settings||null});
    }catch(e){ setErr(e.message); }
    finally{ setLoading(false); }
  }
  async function loadHistory(userId){
    try{
      const url = "/api/admin/access?view=history"+(userId?"&userId="+encodeURIComponent(userId):"");
      const r=await fetch(url,{cache:"no-store"}); const j=await r.json();
      if(r.ok) setHistory(j.history||[]); else setErr(j.error||"Failed to load history");
    }catch(e){ setErr(e.message); }
  }
  useEffect(()=>{ loadAll(); },[]);
  useEffect(()=>{ if(tab==="Access History") loadHistory(""); },[tab]);

  const counts = useMemo(()=>{
    const users=data.users||[]; const now=Date.now();
    const isSoon=(u,days)=>u.status!=="SUSPENDED" && u.status!=="EXPIRED" && u.remainingMs!=null && u.remainingMs<=days*86400000 && u.remainingMs>0;
    return {
      total: users.length,
      trial: users.filter(u=>u.status==="TRIAL").length,
      active: users.filter(u=>u.status==="ACTIVE").length,
      expired: users.filter(u=>u.status==="EXPIRED").length,
      suspended: users.filter(u=>u.status==="SUSPENDED").length,
      today: users.filter(u=>isSoon(u,1)).length,
      in3: users.filter(u=>isSoon(u,3)).length,
      in7: users.filter(u=>isSoon(u,7)).length,
      pending: (data.requests||[]).filter(r=>r.status==="PENDING").length,
    };
  },[data]);

  const filteredUsers = useMemo(()=>{
    let list=[...(data.users||[])];
    if(tab==="Trial Users") list=list.filter(u=>u.status==="TRIAL");
    else if(tab==="Active Users") list=list.filter(u=>u.status==="ACTIVE");
    else if(tab==="Expired Users") list=list.filter(u=>u.status==="EXPIRED");
    else if(tab==="Suspended Users") list=list.filter(u=>u.status==="SUSPENDED");
    else if(tab==="Expiring Soon") list=list.filter(u=>u.status!=="SUSPENDED"&&u.status!=="EXPIRED"&&u.remainingMs!=null&&u.remainingMs<=7*86400000);
    const needle=q.trim().toLowerCase();
    if(needle) list=list.filter(u=>[u.full_name,u.business_name,u.email,u.mobile].filter(Boolean).join(" ").toLowerCase().includes(needle));
    return list;
  },[data.users,tab,q]);

  function openManage(u, preset={}){
    setErr(""); setMsg("");
    setForm({action:preset.action||"grant",days:String(preset.days||30),customDays:"",newExpiry:"",reason:"",remarks:"",confirmShorten:false,requestId:preset.requestId||""});
    setModal({user:u});
  }
  function closeModal(){ if(!busy) setModal(null); }

  function computePreview(){
    if(!modal) return null;
    const u=modal.user; const now=Date.now();
    if(form.action==="suspend"||form.action==="archive") return "Status will become SUSPENDED (access blocked).";
    if(form.action==="reactivate") return (u.remainingMs>0 && u.suspended) ? "Account will be reactivated (existing valid access remains)." : "Reactivation requires a valid future expiry; grant access first.";
    if(form.action==="reject") return "Request will be rejected (no access granted).";
    if(form.newExpiry){
      const t = Date.parse(form.newExpiry);
      if(!Number.isFinite(t)) return "Invalid expiry date/time.";
      return "New expiry: " + new Date(t).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}) + " IST";
    }
    const n = Number(form.days==="custom"?form.customDays:form.days);
    if(!Number.isInteger(n)||n<=0) return "Enter a valid number of days.";
    if(u.status==="EXPIRED" || u.accessType==="NONE" || !u.expiry) {
      const base = now + n*86400000; return "New expiry (from now): " + new Date(base).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}) + " IST";
    }
    const base = Math.max(now, Date.parse(u.expiry)) + n*86400000;
    return "New expiry (preserves remaining): " + new Date(base).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}) + " IST";
  }

  async function submitAction(e){
    e.preventDefault(); if(!modal) return;
    setBusy(true); setErr(""); setMsg("");
    try{
      const body={action:form.action,userId:modal.user.id,operationId:crypto.randomUUID(),revision:modal.user.revision,reason:form.reason||undefined,remarks:form.remarks||undefined,confirmShorten:form.confirmShorten||undefined};
      if(form.requestId) body.requestId=form.requestId;
      if(form.action==="approve"||form.action==="grant"||form.action==="extend"||form.action==="reactivate"){
        if(form.newExpiry) body.newExpiry = new Date(form.newExpiry).toISOString();
        else body.days = Number(form.days==="custom"?form.customDays:form.days);
      }
      const r=await fetch("/api/admin/access",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const j=await r.json(); if(!r.ok) throw Error(j.error||j.message||"Action failed");
      setMsg("Access updated."); setModal(null); await loadAll(); if(tab==="Access History") loadHistory("");
    }catch(e){ setErr(e.message); }
    finally{ setBusy(false); }
  }

  async function quickRequestAction(req, action){
    setReqBusy(req.id+action); setErr(""); setMsg("");
    try{
      const body = action==="approve"
        ? {action:"approve",userId:req.user_id,requestId:req.id,days:req.requested_days,operationId:crypto.randomUUID(),revision:(data.users.find(u=>u.id===req.user_id)||{}).revision}
        : {action:"reject",userId:req.user_id,requestId:req.id,reason:"Rejected by administrator",operationId:crypto.randomUUID(),revision:(data.users.find(u=>u.id===req.user_id)||{}).revision};
      const r=await fetch("/api/admin/access",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const j=await r.json(); if(!r.ok) throw Error(j.error||j.message||"Failed");
      setMsg(action==="approve"?"Request approved.":"Request rejected."); await loadAll();
    }catch(e){ setErr(e.message); }
    finally{ setReqBusy(""); }
  }

  async function saveSettings(e){
    e.preventDefault(); if(!data.settings) return;
    setBusy(true); setErr(""); setMsg("");
    try{
      const s=data.settings;
      const body={action:"settings",free_trial_enabled:Number(s.free_trial_enabled)?1:0,default_trial_days:Number(s.default_trial_days),access_requests_enabled:Number(s.access_requests_enabled)?1:0,available_durations:String(s.available_durations),reminder_days:String(s.reminder_days),support_email:s.support_email||"",support_mobile:s.support_mobile||"",support_whatsapp:s.support_whatsapp||"",expired_message:s.expired_message||""};
      const r=await fetch("/api/admin/access",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const j=await r.json(); if(!r.ok) throw Error(j.error||"Failed to save settings");
      setMsg("Settings saved. Default trial duration applies to future registrations only.");
      await loadAll();
    }catch(e){ setErr(e.message); }
    finally{ setBusy(false); }
  }

  function exportExcel(){
    const p=new URLSearchParams({view:"excel"});
    if(tab==="Trial Users") p.set("status","TRIAL");
    if(tab==="Active Users") p.set("status","ACTIVE");
    if(tab==="Expired Users") p.set("status","EXPIRED");
    if(tab==="Suspended Users") p.set("status","SUSPENDED");
    if(q.trim()) p.set("q",q.trim());
    window.open("/api/admin/access?"+p.toString(),"_blank");
  }

  const pendingRequests = (data.requests||[]).filter(r=>r.status==="PENDING");

  return <section id="user-management" className="box" style={{marginTop:16}}>
    <div className="row spread wrap" style={{gap:12, marginBottom:12}}>
      <div><h2 style={{margin:0}}>User Management</h2><p className="muted" style={{margin:"4px 0 0"}}>7-day free trial, access grants, requests and history.</p></div>
      <div className="row" style={{gap:8}}>
        <button className="btn ghost" onClick={loadAll} disabled={busy||loading}><I name="refreshCw" size={16}/> Refresh</button>
        <button className="btn ghost" onClick={exportExcel}><I name="download" size={16}/> Export Excel</button>
      </div>
    </div>

    <div className="stats" style={{marginBottom:12}}>
      {[
        ["Total Registered Users",counts.total,"All Users"],
        ["Free Trial Users",counts.trial,"Trial Users"],
        ["Active Users",counts.active,"Active Users"],
        ["Expired Users",counts.expired,"Expired Users"],
        ["Expiring Today",counts.today,"Expiring Soon"],
        ["Expiring Within 3 Days",counts.in3,"Expiring Soon"],
        ["Expiring Within 7 Days",counts.in7,"Expiring Soon"],
        ["Suspended Users",counts.suspended,"Suspended Users"],
        ["Pending Access Requests",counts.pending,"Access Requests"],
      ].map(([label,val,to])=>(
        <button key={label} className={"card box"+(tab===to&&label.indexOf("Expiring")<0?" on":"")} style={{textAlign:"left",cursor:"pointer"}} onClick={()=>setTab(to)}>
          <div className="row muted" style={{fontSize:12}}>{label}</div>
          <strong style={{fontSize:24}}>{val}</strong>
        </button>
      ))}
    </div>

    <div className="row wrap" style={{gap:8, marginBottom:12}}>
      {TABS.map(t=>(
        <button key={t} className={"btn "+(tab===t?"primary":"ghost")} onClick={()=>setTab(t)}>
          {t}{t==="Access Requests" && counts.pending>0 ? ` (${counts.pending})` : ""}
        </button>
      ))}
    </div>

    {msg && <p role="status" style={{color:"var(--green,#16a34a)",margin:"8px 0"}}>{msg}</p>}
    {err && <p role="alert" className="error" style={{margin:"8px 0"}}>{err}</p>}

    {(tab!=="Access Requests" && tab!=="Access History" && tab!=="Settings") && <>
      <div className="row" style={{gap:8, marginBottom:10}}>
        <label className="admin-search" style={{flex:1}}>
          <I name="search" />
          <input aria-label="Search users" type="search" value={q} placeholder="Search name, email, mobile, business" onChange={e=>setQ(e.target.value)} />
        </label>
      </div>
      <div style={{overflowX:"auto"}}>
        <table style={{width:"100%",borderCollapse:"collapse",fontSize:14}}>
          <thead><tr style={{textAlign:"left",borderBottom:"1px solid var(--line,#e5e7eb)"}}>
            {["#","User Name","Business","Email","Mobile","Registered (IST)","Access Type","Start (IST)","Expiry (IST)","Remaining","Last Login","Status","Actions"].map(h=><th key={h} style={{padding:"8px 6px",whiteSpace:"nowrap"}}>{h}</th>)}
          </tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={13} style={{padding:16}} className="muted">Loading…</td></tr>
            : filteredUsers.length===0 ? <tr><td colSpan={13} style={{padding:16}} className="muted">No users found.</td></tr>
            : filteredUsers.map((u,i)=>(
              <tr key={u.id} style={{borderBottom:"1px solid var(--line,#f1f5f9)"}}>
                <td style={{padding:"8px 6px"}}>{i+1}</td>
                <td style={{padding:"8px 6px"}}><b>{u.full_name}</b></td>
                <td style={{padding:"8px 6px"}}>{u.business_name||"—"}</td>
                <td style={{padding:"8px 6px"}}>{u.email}</td>
                <td style={{padding:"8px 6px"}}>{u.mobile}</td>
                <td style={{padding:"8px 6px",whiteSpace:"nowrap"}}>{fmt(u.registered)}</td>
                <td style={{padding:"8px 6px"}}>{u.accessType}</td>
                <td style={{padding:"8px 6px",whiteSpace:"nowrap"}}>{fmt(u.start)}</td>
                <td style={{padding:"8px 6px",whiteSpace:"nowrap"}}>{fmt(u.expiry)}</td>
                <td style={{padding:"8px 6px"}}>{daysLeft(u)}</td>
                <td style={{padding:"8px 6px",whiteSpace:"nowrap"}}>{fmt(u.lastLogin)}</td>
                <td style={{padding:"8px 6px"}}><Badge status={u.status}/></td>
                <td style={{padding:"8px 6px",whiteSpace:"nowrap"}}>
                  <button className="btn ghost" onClick={()=>openManage(u)}>Manage</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>}

    {tab==="Access Requests" && <div style={{overflowX:"auto"}}>
      <table style={{width:"100%",borderCollapse:"collapse",fontSize:14}}>
        <thead><tr style={{textAlign:"left",borderBottom:"1px solid var(--line,#e5e7eb)"}}>
          {["Request ID","User","Business","Mobile","Requested Days","Current Expiry","Request Date","Message","Status","Actions"].map(h=><th key={h} style={{padding:"8px 6px"}}>{h}</th>)}
        </tr></thead>
        <tbody>
          {(data.requests||[]).length===0 ? <tr><td colSpan={10} style={{padding:16}} className="muted">No access requests.</td></tr>
          : (data.requests||[]).map(r=>{
            const u=data.users.find(x=>x.id===r.user_id);
            return <tr key={r.id} style={{borderBottom:"1px solid var(--line,#f1f5f9)"}}>
              <td style={{padding:"8px 6px",fontFamily:"monospace",fontSize:12}}>{String(r.id).slice(0,8)}</td>
              <td style={{padding:"8px 6px"}}>{u?.full_name||r.user_id}</td>
              <td style={{padding:"8px 6px"}}>{u?.business_name||"—"}</td>
              <td style={{padding:"8px 6px"}}>{u?.mobile||"—"}</td>
              <td style={{padding:"8px 6px"}}>{r.requested_days}</td>
              <td style={{padding:"8px 6px",whiteSpace:"nowrap"}}>{fmt(u?.expiry)}</td>
              <td style={{padding:"8px 6px",whiteSpace:"nowrap"}}>{fmt(r.created_at)}</td>
              <td style={{padding:"8px 6px"}}>{r.message||"—"}</td>
              <td style={{padding:"8px 6px"}}><Badge status={r.status}/></td>
              <td style={{padding:"8px 6px",whiteSpace:"nowrap"}}>
                {r.status==="PENDING" ? <div className="row" style={{gap:6}}>
                  <button className="btn ghost" disabled={!!reqBusy} onClick={()=>openManage(u||{id:r.user_id,full_name:r.user_id,revision:u?.revision}, {action:"approve",days:r.requested_days,requestId:r.id})}>Review</button>
                  <button className="btn ghost" disabled={!!reqBusy} onClick={()=>quickRequestAction(r,"approve")}>{reqBusy===r.id+"approve"?"…":"Approve"}</button>
                  <button className="btn ghost" disabled={!!reqBusy} onClick={()=>quickRequestAction(r,"reject")}>{reqBusy===r.id+"reject"?"…":"Reject"}</button>
                </div> : <span className="muted">—</span>}
              </td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>}

    {tab==="Access History" && <div>
      <div className="row" style={{gap:8,marginBottom:10}}>
        <span className="muted">Showing recent access actions (all users). Use "Manage" on a user for context.</span>
      </div>
      <div style={{overflowX:"auto"}}>
        <table style={{width:"100%",borderCollapse:"collapse",fontSize:14}}>
          <thead><tr style={{textAlign:"left",borderBottom:"1px solid var(--line,#e5e7eb)"}}>
            {["Time (IST)","User","Action","Previous","New","Prev Expiry","New Expiry","Days","Reason","By"].map(h=><th key={h} style={{padding:"8px 6px"}}>{h}</th>)}
          </tr></thead>
          <tbody>
            {history.length===0 ? <tr><td colSpan={10} style={{padding:16}} className="muted">No history.</td></tr>
            : history.map(h=>(
              <tr key={h.id} style={{borderBottom:"1px solid var(--line,#f1f5f9)"}}>
                <td style={{padding:"8px 6px",whiteSpace:"nowrap"}}>{fmt(h.performed_at)}</td>
                <td style={{padding:"8px 6px"}}>{h.full_name||h.user_id}</td>
                <td style={{padding:"8px 6px"}}>{h.action_type}</td>
                <td style={{padding:"8px 6px"}}>{h.previous_status||"—"}</td>
                <td style={{padding:"8px 6px"}}>{h.new_status||"—"}</td>
                <td style={{padding:"8px 6px",whiteSpace:"nowrap"}}>{fmt(h.previous_expiry)}</td>
                <td style={{padding:"8px 6px",whiteSpace:"nowrap"}}>{fmt(h.new_expiry)}</td>
                <td style={{padding:"8px 6px"}}>{h.days_granted ?? "—"}</td>
                <td style={{padding:"8px 6px"}}>{h.reason||"—"}</td>
                <td style={{padding:"8px 6px"}}>{h.actor||"—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>}

    {tab==="Settings" && data.settings && <form onSubmit={saveSettings} className="stack" style={{maxWidth:720}}>
      <p className="muted">Changes apply to future registrations/behavior as noted. Existing trial expiries are not retroactively changed.</p>
      <div className="admin-form-grid">
        <label>Enable Free Trial
          <select value={String(data.settings.free_trial_enabled)} onChange={e=>setData(d=>({...d,settings:{...d.settings,free_trial_enabled:Number(e.target.value)}}))}>
            <option value="1">Enabled</option><option value="0">Disabled (approval required)</option>
          </select>
        </label>
        <label>Default Trial Duration (days)
          <input type="number" min="1" max="3650" value={data.settings.default_trial_days} onChange={e=>setData(d=>({...d,settings:{...d.settings,default_trial_days:e.target.value}}))} />
        </label>
      </div>
      <div className="admin-form-grid">
        <label>Enable Access Requests
          <select value={String(data.settings.access_requests_enabled)} onChange={e=>setData(d=>({...d,settings:{...d.settings,access_requests_enabled:Number(e.target.value)}}))}>
            <option value="1">Enabled</option><option value="0">Disabled</option>
          </select>
        </label>
        <label>Expiry Reminder Days (comma-separated)
          <input value={data.settings.reminder_days||""} onChange={e=>setData(d=>({...d,settings:{...d.settings,reminder_days:e.target.value}}))} />
        </label>
      </div>
      <label>Available Extension Durations (comma-separated days)
        <input value={data.settings.available_durations||""} onChange={e=>setData(d=>({...d,settings:{...d.settings,available_durations:e.target.value}}))} />
      </label>
      <div className="admin-form-grid">
        <label>Support Email<input value={data.settings.support_email||""} onChange={e=>setData(d=>({...d,settings:{...d.settings,support_email:e.target.value}}))} /></label>
        <label>Support Mobile<input value={data.settings.support_mobile||""} onChange={e=>setData(d=>({...d,settings:{...d.settings,support_mobile:e.target.value}}))} /></label>
      </div>
      <div className="admin-form-grid">
        <label>Support WhatsApp<input value={data.settings.support_whatsapp||""} onChange={e=>setData(d=>({...d,settings:{...d.settings,support_whatsapp:e.target.value}}))} /></label>
        <div />
      </div>
      <label>Custom Expired Access Message
        <textarea rows={3} value={data.settings.expired_message||""} onChange={e=>setData(d=>({...d,settings:{...d.settings,expired_message:e.target.value}}))} />
      </label>
      <div><button className="btn primary" disabled={busy}>{busy?"Saving…":"Save Settings"}</button></div>
    </form>}

    {modal && <dialog open className="admin-dialog" aria-label="Manage access" style={{maxWidth:760}}>
      <div className="row spread" style={{marginBottom:12}}>
        <h2 style={{margin:0}}>Manage Access</h2>
        <button className="bare" onClick={closeModal} disabled={busy} aria-label="Close"><I name="x"/></button>
      </div>
      <div className="stack" style={{marginBottom:12}}>
        <div className="admin-form-grid">
          <label>User Name<input readOnly value={modal.user.full_name||""} /></label>
          <label>Business<input readOnly value={modal.user.business_name||""} /></label>
        </div>
        <div className="admin-form-grid">
          <label>Email<input readOnly value={modal.user.email||""} /></label>
          <label>Mobile<input readOnly value={modal.user.mobile||""} /></label>
        </div>
        <div className="admin-form-grid">
          <label>Current Status<input readOnly value={modal.user.status||""} /></label>
          <label>Current Expiry (IST)<input readOnly value={fmt(modal.user.expiry)} /></label>
        </div>
        <div className="admin-form-grid">
          <label>Remaining<input readOnly value={modal.user.remaining||daysLeft(modal.user)} /></label>
          <label>Access Type<input readOnly value={modal.user.accessType||""} /></label>
        </div>
      </div>

      <form onSubmit={submitAction} className="stack">
        <label>Action
          <select value={form.action} onChange={e=>setForm(f=>({...f,action:e.target.value}))}>
            <option value="grant">Grant Access</option>
            <option value="extend">Extend Access</option>
            <option value="approve">Approve Request</option>
            <option value="reject">Reject Request</option>
            <option value="suspend">Suspend Access</option>
            <option value="archive">Archive (Suspend)</option>
            <option value="reactivate">Reactivate Access</option>
          </select>
        </label>
        {(form.action==="approve") && <label>Request ID (for approval/rejection)
          <input value={form.requestId} onChange={e=>setForm(f=>({...f,requestId:e.target.value}))} placeholder="Request ID" />
        </label>}
        {["grant","extend","approve","reactivate"].includes(form.action) && <>
          <div className="admin-form-grid">
            <label>Duration
              <select value={form.days} onChange={e=>setForm(f=>({...f,days:e.target.value}))}>
                {DURATIONS.map(d=><option key={d} value={String(d)}>{d} Days</option>)}
                <option value="custom">Custom Number of Days</option>
                <option value="date">Custom Expiry Date and Time</option>
              </select>
            </label>
            {form.days==="custom" && <label>Custom Days<input type="number" min="1" max="3650" value={form.customDays} onChange={e=>setForm(f=>({...f,customDays:e.target.value}))} required /></label>}
            {form.days==="date" && <label>Custom Expiry (local)<input type="datetime-local" value={form.newExpiry} onChange={e=>setForm(f=>({...f,newExpiry:e.target.value}))} required /></label>}
          </div>
          {form.days==="date" && <label className="row" style={{gap:8}}><input type="checkbox" checked={form.confirmShorten} onChange={e=>setForm(f=>({...f,confirmShorten:e.target.checked}))} /> I confirm shortening access (if new expiry is earlier) and have provided a reason.</label>}
        </>}
        <label>Reason / Rejection Reason<input value={form.reason} onChange={e=>setForm(f=>({...f,reason:e.target.value}))} placeholder={form.action==="reject"?"Required for rejection":"Optional (required when shortening)"} /></label>
        <label>Internal Remarks<textarea rows={2} value={form.remarks} onChange={e=>setForm(f=>({...f,remarks:e.target.value}))} /></label>
        <div className="box" style={{padding:10,background:"var(--bg,#f8fafc)"}}>
          <b>New Expiry Preview</b>
          <div className="muted" style={{marginTop:4}}>{computePreview()}</div>
        </div>
        {err && <p role="alert" className="error">{err}</p>}
        <div className="row" style={{gap:8,justifyContent:"flex-end"}}>
          <button type="button" className="btn ghost" onClick={closeModal} disabled={busy}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy?"Saving…":(form.action==="approve"?"Approve / Grant":form.action==="reject"?"Reject Request":form.action==="suspend"||form.action==="archive"?"Suspend":"Save Access")}</button>
        </div>
      </form>
    </dialog>}
  </section>;
}
