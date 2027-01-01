import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import {readFileSync,mkdirSync,statSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
dotenv.config({path:'.env.local'});
const [mode,...approved]=process.argv.slice(2);
const {DB_HOST:host,DB_USER:user,DB_PASSWORD:password,DB_PORT:port}=process.env;
if(!['localhost','127.0.0.1'].includes(host)||!['preview','qa','apply'].includes(mode))throw Error("Use preview, qa or apply on loopback only");
const qa=mode==='qa',database=qa?'ok_credit_access_qa':'ok_credit_v1';
const c=await mysql.createConnection({host,user,password,port,dateStrings:true});
const rows=async(sql,args=[])=>(await c.execute(sql,args))[0];
async function run(path){
 for(const line of readFileSync('database/'+path+'.sql','utf8').replace(/^--.*$/gm,'').split(';').map(x=>x.trim()).filter(Boolean)){
 if(/^CREATE DATABASE|^USE /i.test(line))continue;
 const m=line.match(/^ALTER TABLE (\w+) ADD COLUMN (\w+)/);
 if(m&&(await rows('SELECT column_name FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name=? AND column_name=?',m.slice(1))).length)continue;
 await c.query(line);
 }
}
async function snapshot(){
 const hash=createHash('sha256');
 for(const table of ['users','parties','contacts','transactions','transaction_files','transaction_audit']){
 const values=await rows('SELECT * FROM '+table+' ORDER BY 1');
 hash.update(JSON.stringify(values));
 }
 return hash.digest('hex');
}
async function main(){
 if(qa)await c.query("CREATE DATABASE IF NOT EXISTS ok_credit_access_qa CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
 await c.query('USE '+database);
 if(qa){await run('schema');await run('workflow')}
 const users=await rows("SELECT id,role FROM users ORDER BY id");
 const access=(await rows("SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_access'")).length;
 const existing=access?await rows("SELECT user_id FROM user_access"):[];
 const missing=users.filter(u=>u.role==='user'&&!existing.some(x=>x.user_id===u.id));
 console.log(database,'accounts',users.length,'admins',users.filter(u=>u.role==="superadmin").length,'missing entitlement ids',missing.map(u=>u.id));
 if(mode==='preview')return;
 let before;
 if(!qa){
 if(JSON.stringify(approved.sort())!==JSON.stringify(missing.map(u=>u.id).sort()))throw Error("Pass exactly the individually approved IDs after preview");
 before=await snapshot();
 mkdirSync('.private-backups',{recursive:true});
 const file='.private-backups/access-'+Date.now()+'.sql';
 const dump=spawnSync(process.env.MYSQLDUMP||'C:/xampp/mysql/bin/mysqldump.exe',['--no-defaults','--host='+host,'--port='+port,'--user='+user,'--single-transaction','--hex-blob','--skip-add-drop-table','--result-file='+file,database],{env:{...process.env,MYSQL_PWD:password},windowsHide:true});
 if(dump.status!==0||!statSync(file).size||!readFileSync(file,'utf8').includes('CREATE TABLE `users`'))throw Error('Backup failed');
 console.log('Private backup',file,statSync(file).size,'bytes');
 }
 await run('access_management');await run('push_subscriptions');
 if(qa&&!users.length){
 const uid=randomUUID(),pid=randomUUID();
 await c.execute("INSERT INTO users(id,full_name,email,mobile,password_hash) VALUES(?,'Pre-migration fixture','fixture@example.invalid','qa-fixture','disabled')",[uid]);
 await c.execute("INSERT INTO parties(id,user_id,name,kind) VALUES(?,?,'Migration fixture','Customer')",[pid,uid]);
 await c.execute("INSERT INTO transactions(id,party_id,user_id,type,amount,date,note) VALUES(?,?,?,'Given',12005,'2026-01-02','Synthetic preservation check')",[randomUUID(),pid,uid]);
 missing.push({id:uid});
 }
 await c.beginTransaction();
 const [{now}]=await rows("SELECT UTC_TIMESTAMP(3) AS now");
 for(const {id} of missing){
 const [result]=await c.execute("INSERT INTO user_access(user_id,access_type,access_start,access_expiry,last_extension_at) SELECT id,'GRANTED',?,DATE_ADD(?,INTERVAL 7 DAY),? FROM users WHERE id=? AND role='user'",[now,now,now,id]);
 if(result.affectedRows!==1)throw Error('Cohort changed');
 await c.execute("INSERT INTO access_history(user_id,action_type,new_status,new_expiry,days_granted,reason,performed_at) SELECT user_id,'TRANSITION','ACTIVE',access_expiry,7,'Approved seven-day transition',? FROM user_access WHERE user_id=?",[now,id]);
 }
 if(!qa&&before!==await snapshot())throw Error("Business data changed");
 await c.commit();
 console.log('Transition count',missing.length,'UTC',now,'business snapshot',before||'synthetic');
}
try{await main()}catch(e){await c.rollback();throw e}finally{await c.end()}
