import {db} from "./db";
import {getUserBySession,sameOrigin,validateEmail,validateMobile} from "./auth";
import {randomUUID} from "node:crypto";
import {day,instant,stamp,remaining} from "./access-display";

export class AccessError extends Error {
 constructor(message,status=400,code){super(message);this.status=status;this.code=code}
}
function check(valid,message,status){if(!valid)throw new AccessError(message,status)}
export const json=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function requireAuthenticatedUser(req){
 const user=await getUserBySession(req,true);
 check(user,"Login required",401);
 return user;
}
export async function requireSuperAdmin(req){
 const user=await requireAuthenticatedUser(req);
 check(user.role==="superadmin","Superadmin access required",403);
 return user;
}
export async function requireActiveAccess(req){
 const user=await requireAuthenticatedUser(req);
 check(user.role==="user","Superadmin can use the admin dashboard only",403);
 const st=await getUserAccessStatus(user.id);
 if(st.suspended)throw new AccessError("Your account has been suspended.",403,"ACCOUNT_SUSPENDED");
 if(st.status==="EXPIRED")throw new AccessError("Your application access has expired.",403,"ACCESS_EXPIRED");
 return user;
}
export function protectedRoute(guard,handler){
 return async req=>{
 try{
 if(req.method!=="GET"&&req.method!=="HEAD")check(sameOrigin(req),"Forbidden",403);
 const user=await guard(req);
 return await handler(req,user);
 }catch(e){
 if(e instanceof AccessError)return json(e.code?{success:false,code:e.code,message:e.message}:{error:e.message},e.status);
 if(e.code==="ER_DUP_ENTRY")return json({error:"This request was already processed. Refresh to continue."},409);
 console.error("Access validation unavailable",e.code||e.name);
 return json({error:"Access verification is temporarily unavailable. Please retry."},503);
 }
 }
}
export async function input(req){
 const body=await req.json().catch(()=>null);
 check(body&&typeof body==="object"&&!Array.isArray(body),"Invalid input");
 return body;
}
export async function atomic(fn){
 const c=await db().getConnection();
 try{await c.beginTransaction();const value=await fn(c);await c.commit();return value}
 catch(e){await c.rollback();throw e}finally{c.release()}
}
async function one(c,sql,args=[]){return (await c.execute(sql,args))[0][0]}
export async function settings(c=db()){
 try{
  const s=await one(c,"SELECT * FROM access_settings WHERE id=1");
  check(s,"Access configuration unavailable",503);return s;
 }catch(e){
  if(!missingAccessTable(e))throw e;
  return {id:1,free_trial_enabled:0,default_trial_days:7,access_requests_enabled:0,available_durations:"7,15,30,60,90,180,365",reminder_days:"7,3,1",support_email:null,support_mobile:null,support_whatsapp:null,expired_message:null,updated_at:null};
 }
}
const text=(value,max)=>{
 check(value==null||(typeof value==="string"&&value.length<=max),"Check text field lengths");
 return value?.trim()||null;
};
function duration(n){
 check(Number.isInteger(n)&&n>0&&n<=3650,"Enter 1 to 3,650 whole days");return n;
}
export async function configure(body){
 const list=v=>{
 check(typeof v==="string"&&v.length<=255&&/^\s*\d+(\s*,\s*\d+)*\s*$/.test(v),"Enter comma-separated days");
 return [...new Set(v.split(",").map(x=>duration(Number(x))))].join(",");
 };
 const email=text(body.support_email,255),phone=text(body.support_mobile,40),wa=text(body.support_whatsapp,40);
 check(!email||validateEmail(email),"Check support email");
 check([phone,wa].every(v=>!v||(validateMobile(v)&&v.replace(/\D/g,"").length>=7)),"Check support numbers");
 check([body.free_trial_enabled,body.access_requests_enabled].every(x=>[0,1].includes(x)),"Invalid setting");
 await db().execute("UPDATE access_settings SET free_trial_enabled=?,default_trial_days=?,access_requests_enabled=?,available_durations=?,reminder_days=?,support_email=?,support_mobile=?,support_whatsapp=?,expired_message=? WHERE id=1",[body.free_trial_enabled,duration(body.default_trial_days),body.access_requests_enabled,list(body.available_durations),list(body.reminder_days),email,phone,wa,text(body.expired_message,1000)]);
}
const accessColumns="u.id,u.role,u.full_name,u.business_name,u.email,u.mobile,TIMESTAMPADD(SECOND,TIMESTAMPDIFF(SECOND,NOW(),UTC_TIMESTAMP()),u.created_at) registered,a.*,UTC_TIMESTAMP(3) clock_utc";
function describe(r){
 const admin=r.role==="superadmin";
 check(admin||r.user_id,"Access record unavailable. Please contact support.",503);
 const now=instant(r.clock_utc);
 const granted=r.access_type==="GRANTED";
 const expiry=admin?null:granted?r.access_expiry:r.trial_expiry;
 const start=admin?null:granted?r.access_start:r.trial_start;
 const valid=instant(start)<=now&&instant(expiry)>now;
 const suspended=!admin&&!!r.suspended;
 const status=admin?"ACTIVE":suspended?"SUSPENDED":!valid?"EXPIRED":granted?"ACTIVE":"TRIAL";
 const left=admin?null:Math.max(0,instant(expiry)-now);
 return {status,accessType:admin?"SUPERADMIN":r.access_type,expiry,start,now:r.clock_utc,remainingMs:left,remaining:remaining(left),suspended,trialExpiry:r.trial_expiry,trialStart:r.trial_start,accessExpiry:r.access_expiry,lastLogin:r.last_login_at,revision:r.revision,registered:r.registered};
}
function missingAccessTable(e){return e?.code==="ER_NO_SUCH_TABLE"}
export async function getUserAccessStatus(uid){
 try{
  const r=await one(db(),"SELECT "+accessColumns+" FROM users u LEFT JOIN user_access a ON a.user_id=u.id WHERE u.id=?",[uid]);
  check(r,"User unavailable",404);return describe(r);
 }catch(e){
  if(!missingAccessTable(e))throw e;
  const r=await one(db(),"SELECT id,role,full_name,business_name,email,mobile,TIMESTAMPADD(SECOND,TIMESTAMPDIFF(SECOND,NOW(),UTC_TIMESTAMP()),created_at) registered,UTC_TIMESTAMP(3) clock_utc FROM users WHERE id=?",[uid]);
  check(r,"User unavailable",404);
  if(r.role==="superadmin")return {status:"ACTIVE",accessType:"SUPERADMIN",expiry:null,start:null,now:r.clock_utc,remainingMs:null,remaining:null,suspended:false,trialExpiry:null,trialStart:null,accessExpiry:null,lastLogin:null,revision:0,registered:r.registered};
  return {status:"ACTIVE",accessType:"GRANTED",expiry:"2099-12-31 23:59:59.999",start:r.registered,now:r.clock_utc,remainingMs:2147483647000,remaining:"Active",suspended:false,trialExpiry:null,trialStart:null,accessExpiry:"2099-12-31 23:59:59.999",lastLogin:null,revision:0,registered:r.registered};
 }
}
export async function accountList(){
 const [rows]=await db().query("SELECT "+accessColumns+" FROM users u LEFT JOIN user_access a ON a.user_id=u.id WHERE u.role='user'");
 return rows.map(r=>({id:r.id,full_name:r.full_name,email:r.email,mobile:r.mobile,business_name:r.business_name,lastExtension:r.last_extension_at,extendedBy:r.last_extended_by,archived:!!r.archived,...describe(r)}));
}
export async function registerAccess(c,userId,loggedIn=true){
 try{
  const s=await settings(c);
  const days=s.free_trial_enabled?s.default_trial_days:0;
  const {now}=await one(c,"SELECT UTC_TIMESTAMP(3) AS now");
  const expiry=days?stamp(instant(now)+days*day):null;
  await c.execute("INSERT INTO user_access(user_id,trial_start,trial_expiry,access_start,access_expiry,access_type,last_login_at,created_at) VALUES(?,?,?,?,?,?,?,?)",[userId,days?now:null,expiry,days?now:null,expiry,days?"TRIAL":"NONE",loggedIn?now:null,now]);
  await c.execute("INSERT INTO access_history(user_id,action_type,new_status,new_expiry,days_granted,reason,performed_at) VALUES(?,?,?,?,?,?,?)",[userId,days?"TRIAL_GRANTED":"APPROVAL_REQUIRED",days?"TRIAL":"EXPIRED",expiry,days,days?"Registration trial":"Free trial disabled",now]);
  return !!days;
 }catch(e){
  if(!missingAccessTable(e))throw e;
  console.warn("Access tables missing; skipping access provisioning for",userId);
  return true;
 }
}
async function lockUser(c,id){
 check(typeof id==="string"&&/^[a-f0-9-]{32,36}$/i.test(id),"Select a valid account");
 const row=await one(c,"SELECT "+accessColumns+" FROM users u JOIN user_access a ON a.user_id=u.id WHERE u.id=? AND u.role='user' FOR UPDATE",[id]);
 check(row,"Normal user required",404);
 row.clock_utc=(await one(c,"SELECT UTC_TIMESTAMP(3) AS now")).now;
 return describe(row);
}
export async function userRequests(id){
 try{return (await db().execute("SELECT id,requested_days,message,status,created_at,decided_at,granted_days,rejection_reason FROM access_requests WHERE user_id=? ORDER BY created_at DESC,id DESC",[id]))[0];}
 catch(e){if(!missingAccessTable(e))throw e; return []}
}
export async function requestAccess(user,b){
 check(user.role==="user","Only normal users can request access",403);
 return atomic(async c=>{
 const st=await lockUser(c,user.id);
 check(!st.suspended,"Requests are unavailable during suspension",403);
 if(b.action==="cancel"){
 const [r]=await c.execute("UPDATE access_requests SET status='CANCELLED',pending_owner=NULL,decided_at=? WHERE id=? AND user_id=? AND status='PENDING'",[st.now,String(b.requestId),user.id]);
 check(r.affectedRows,"Request already closed",409);return {ok:true};
 }
 check(!b.action||b.action==="request","Invalid request");
 check((await settings(c)).access_requests_enabled,"Access requests are disabled",403);
 const id=randomUUID();
 await c.execute("INSERT INTO access_requests(id,user_id,pending_owner,requested_days,message,created_at) VALUES(?,?,?,?,?,?)",[id,user.id,user.id,duration(b.requestedDays),text(b.message,1000),st.now]);
 return {ok:true,requestId:id,message:"Your access request has been submitted successfully. Please wait for administrator approval."};
 });
}

export async function extendUserAccess(actor,b){
 check(actor.role==="superadmin"&&actor.id!==b.userId,"Superadmin access required",403);
 const {action,userId,operationId}=b;
 check(["grant","extend","approve","reject","reactivate","suspend","archive"].includes(action),"Invalid action");
 check(typeof operationId==="string"&&/^[a-f0-9-]{36}$/i.test(operationId),"A unique operation ID is required");
 const reason=text(b.reason,500),remarks=text(b.remarks,1000);
 return atomic(async c=>{
 const st=await lockUser(c,userId);
 const previous=await one(c,"SELECT user_id,performed_by FROM access_history WHERE operation_id=?",[operationId]);
 if(previous){
 check(previous.user_id===userId&&previous.performed_by===actor.id,"Invalid operation ID",409);
 return {ok:true,replayed:true};
 }
 check(st.revision===b.revision,"Account changed. Refresh before continuing.",409);
 let expiry=st.expiry,status=st.status,days=null,requestId=null;
 if(["approve","reject"].includes(action)){
 const request=await one(c,"SELECT * FROM access_requests WHERE id=? AND user_id=? FOR UPDATE",[String(b.requestId),userId]);
 check(request&&request.status==="PENDING","This request is no longer pending",409);
 requestId=request.id;
 if(action==="reject")check(reason,"Enter a rejection reason");
 else days=duration(b.days??request.requested_days);
 } 
 if(action==="suspend"||action==="archive"){
 check(!st.suspended||action==="archive","Already suspended",409);
 status="SUSPENDED";
 await c.execute("UPDATE user_access SET suspended=1,archived=? WHERE user_id=?",[Number(action==="archive"),userId]);
 }else if(action==="reactivate"){
 check(st.suspended&&st.remainingMs>0,"Grant a valid access period before reactivation");
 status=st.accessType==="GRANTED"?"ACTIVE":"TRIAL";
 await c.execute("UPDATE user_access SET suspended=0,archived=0 WHERE user_id=?",[userId]);
 }else if(action!=="reject"){
 const now=instant(st.now);
 if(b.newExpiry!=null){
 check(!requestId&&typeof b.newExpiry==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3})?Z$/.test(b.newExpiry)&&instant(b.newExpiry)>now,"Choose a valid future expiry");
 expiry=stamp(instant(b.newExpiry));
 check(expiry.slice(0,19)===b.newExpiry.slice(0,19).replace("T"," "),"Invalid date");
 if(instant(expiry)<instant(st.expiry))check(b.confirmShorten===true&&reason,"Confirm shortening and enter a reason");
 }else{
 days=duration(days??b.days);
 expiry=stamp(Math.max(now,instant(st.expiry))+days*day);
 check(expiry.length===23,"Expiry is outside supported range");
 }
 status=st.suspended?"SUSPENDED":"ACTIVE";
 await c.execute("UPDATE user_access SET access_type='GRANTED',access_start=?,access_expiry=?,last_extension_at=?,last_extended_by=? WHERE user_id=?",[st.remainingMs&&st.accessType==="GRANTED"?st.start:st.now,expiry,st.now,actor.id,userId]);
 }
 if(requestId){
 const [r]=await c.execute("UPDATE access_requests SET status=?,pending_owner=NULL,decided_by=?,decided_at=?,granted_days=?,rejection_reason=? WHERE id=? AND user_id=? AND status='PENDING'",[action==="approve"?"APPROVED":"REJECTED",actor.id,st.now,days,action==="reject"?reason:null,requestId,userId]);
 check(r.affectedRows,"Request already closed",409);
 }
 const [updated]=await c.execute("UPDATE user_access SET revision=revision+1 WHERE user_id=? AND revision=?",[userId,b.revision]);
 check(updated.affectedRows,"Stale access change",409);
 await c.execute("INSERT INTO access_history(operation_id,user_id,action_type,previous_status,new_status,previous_expiry,new_expiry,days_granted,reason,internal_remarks,performed_by,performed_at,request_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",[operationId,userId,action.toUpperCase(),st.status,status,st.expiry,expiry,days,reason,remarks,actor.id,st.now,requestId]);
 return {ok:true,status,expiry};
 });
}
