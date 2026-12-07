import {authConfig} from '../lib/auth.mjs';
import {json} from '../lib/agenda.mjs';
export default async req=>{if(req.method!=='GET')return json({error:'Use GET.'},405);try{return json(authConfig(req))}catch{return json({error:'Configuração de autenticação incompleta.'},503)}};
