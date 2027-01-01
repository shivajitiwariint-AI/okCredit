import ExcelJS from "exceljs";
import {db} from "../../../../lib/db";
import {protectedRoute,requireSuperAdmin,input,json,settings,configure,accountList,extendUserAccess,getUserAccessStatus} from "../../../../lib/access";
import {ist,selectUsers} from "../../../../lib/access-display";
async function excel(rows){
 const w=new ExcelJS.Workbook(),sheet=w.addWorksheet("User access",{views:[{state:"frozen",ySplit:1}]});
 sheet.columns=["No.","Name","Business","Registered (IST)","Access type","Access start (IST)","Expiry (IST)","Remaining","Last login (IST)","Status"].map((header,i)=>({header,width:i===0?8:32}));
 sheet.getRow(1).font={bold:true,color:{argb:"FFFFFFFF"}};
 sheet.getRow(1).fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF5743DF"}};
 rows.forEach((r,i)=>sheet.addRow([i+1,r.full_name,r.business_name,ist(r.registered),r.accessType,ist(r.start),ist(r.expiry),r.remaining,ist(r.lastLogin),r.status]));
 return new Response(await w.xlsx.writeBuffer(),{headers:{"Cache-Control":"private, no-store","Content-Disposition":"attachment; filename=khata-user-access.xlsx","Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}});
}
export const GET=protectedRoute(requireSuperAdmin,async(req)=>{
 const p=Object.fromEntries(req.nextUrl.searchParams);
 if(p.view==="history"){
 const [history]=await db().execute("SELECT h.*,u.full_name,u.email,a.full_name AS actor FROM access_history h JOIN users u ON u.id=h.user_id LEFT JOIN users a ON a.id=h.performed_by "+(p.userId?"WHERE h.user_id=? ":"")+"ORDER BY h.performed_at DESC,h.id DESC",p.userId?[p.userId]:[]);
 return json({history})
 }
 if(p.userId)return json({status:await getUserAccessStatus(p.userId)});
 const users=await accountList();
 if(p.view==="excel")return excel(selectUsers(users,p));
 const [requests]=await db().query("SELECT * FROM access_requests ORDER BY created_at DESC");
 return json({users,requests,settings:await settings()});
});
export const POST=protectedRoute(requireSuperAdmin,async(req,user)=>{
 const b=await input(req);
 if(b.action==="settings"){await configure(b);return json({ok:true})}
 return json(await extendUserAccess(user,b));
})
