import mysql from "mysql2/promise";
export function connectTiDB(){
 const url=new URL(process.env.DATABASE_URL||"about:blank");
 if(url.protocol!=="mysql:"||!url.hostname.endsWith(".tidbcloud.com")||url.pathname!=="/okcredit")throw Error("Provide the okcredit TiDB DATABASE_URL in the environment");
 return mysql.createConnection({host:url.hostname,port:Number(url.port||4000),user:decodeURIComponent(url.username),password:decodeURIComponent(url.password),database:"okcredit",ssl:{rejectUnauthorized:true},dateStrings:true});
}
