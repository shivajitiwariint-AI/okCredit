import fs from 'node:fs';
import crypto from 'node:crypto';
if(fs.existsSync('.env.local')) { console.log('.env.local already exists'); process.exit(0); }
const env=fs.readFileSync('.env.example','utf8').replace('replace-with-a-random-secret-at-least-32-characters',crypto.randomBytes(32).toString('hex')).replace('ChangeThisLocalPassword123!',crypto.randomBytes(12).toString('base64url'));
fs.writeFileSync('.env.local',env);console.log('Created .env.local. Open it to see your generated APP_PASSWORD and configure MySQL.');
