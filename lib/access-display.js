export const day=86400000;
export const instant=v=>!v?0:Date.parse(v.includes("T")?v:v.replace(" ","T")+"Z");
export const stamp=ms=>new Date(ms).toISOString().slice(0,23).replace("T"," ");
export const istDay=v=>v?new Date(instant(v)+19800000).toISOString().slice(0,10):"";
export function ist(v){
 if(!v)return "—";
 return new Date(instant(v)).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:true})+" IST";
}
export function remaining(ms){
 if(ms==null)return "Exempt";
 if(ms<=0)return "Expired";
 const [size,label]=ms>=day?[day,"day"]:ms>=3600000?[3600000,"hour"]:[60000,"minute"];
 const n=Math.ceil(ms/size);return n+" "+label+(n===1?"":"s");
}
export const labels={ALL:"All users",TRIAL:"Trial users",ACTIVE:"Active users",SOON:"Expiring soon",EXPIRED:"Expired users",SUSPENDED:"Suspended users",TODAY:"Expiring today",THREE:"Expiring within 3 days",SEVEN:"Expiring within 7 days"};
export function matches(u,key){
 if(!key||key==="ALL"||key===u.status)return true;
 if(u.suspended||!u.remainingMs)return false;
 if(key==="TODAY")return istDay(u.now)===istDay(u.expiry);
 return u.remainingMs<=({THREE:3,SEVEN:7,SOON:7}[key]||0)*day;
}
export function selectUsers(users,{filter,search,joined,expires,order}){
 const q=(search||"").trim().toLowerCase();
 return users.filter(u=>matches(u,filter)&&(!joined||istDay(u.registered)===joined)&&(!expires||istDay(u.expiry)===expires)&&[u.full_name,u.email,u.business_name,u.mobile].join(" ").toLowerCase().includes(q))
 .sort((a,b)=>order==="name"?a.full_name.localeCompare(b.full_name):order==="expiry"?instant(a.expiry)-instant(b.expiry):order==="remaining"?a.remainingMs-b.remainingMs:order==="login"?instant(b.lastLogin)-instant(a.lastLogin):instant(b.registered)-instant(a.registered))
}
