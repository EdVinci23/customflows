import {authConfig,requireUser} from '../lib/auth.mjs';
import {json} from '../lib/agenda.mjs';
export default async req=>{
 if(req.method!=='GET')return json({error:'Use GET.'},405);
 try{
  if(new URL(req.url).searchParams.get('session')==='1'){
   await requireUser(req);return json({authenticated:true});
  }
  return json(authConfig(req));
 }catch(e){return json({error:e?.status?e.message:'Configuração de autenticação incompleta.'},e?.status||503)}
};
