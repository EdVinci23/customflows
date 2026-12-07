import {reminders} from '../lib/agenda.mjs';
export default async()=>{if(process.env.CF9_AUTH_ENABLED==='true')return;try{console.log('Agenda reminders:',await reminders())}catch(e){console.error('Agenda reminders:',e.message)}};
export const config={schedule:'*/15 * * * *'};
