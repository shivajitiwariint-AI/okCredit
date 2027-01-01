import {connectTiDB} from "./tidb-connection.mjs";
import {createHash} from 'node:crypto';
export const fingerprint=id=>createHash('sha256').update(id).digest('hex').slice(0,12);
export async function preview(c){
 const [tables]=await c.query("SHOW TABLES");
 const names=tables.map(t=>Object.values(t)[0]);
 const [rows]=await c.query("SELECT id,role FROM users ORDER BY id");
 const access=names.includes('user_access')?(await c.query("SELECT user_id FROM user_access"))[0]:[];
 const cohort=rows.filter(u=>u.role==='user'&&!access.some(a=>a.user_id===u.id));
 console.log({tables:names,admins:rows.filter(u=>u.role==="superadmin").length,normal:rows.filter(u=>u.role==="user").length,cohort:cohort.map(u=>fingerprint(u.id))});
 if(names.includes("user_access"))for(const t of names.filter(n=>n.startsWith("access_")||n==="user_access"))console.log(t,(await c.query("SHOW COLUMNS FROM "+t))[0].map(r=>r.Field));
 return cohort;
}
if(process.argv[1].endsWith("access-preview.mjs")){
 let c;
 try{c=await connectTiDB();await preview(c)}catch(e){console.error(e.code||"Cannot verify linked TiDB target");process.exitCode=1}finally{await c?.end()}
}
