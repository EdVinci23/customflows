import {db,syncConnection,env} from '../lib/agenda.mjs';
// Rotação: processa uma conexão por execução, para limitar tempo e volume.
export default async()=>{if(env('CF8_SYNC_ENABLED')!=='true')return;try{const rows=await db('cf8_connections','GET',{order:'attempted_at.asc.nullsfirst',limit:1,...(env('CF9_AUTH_ENABLED')==='true'?{provider:'neq.microsoft'}:{})});if(rows.length)await syncConnection(rows[0].id)}catch(e){console.error('Agenda sync:',e.message)}};
export const config={schedule:'*/10 * * * *'};
