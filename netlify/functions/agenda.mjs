import {createHmac} from 'node:crypto';
import {requireUser,requireAdminOrigin} from '../lib/auth.mjs';
import {admin,db,rpc,eq,one,uuid,str,instant,connectionPublic,googleStart,googleCallback,syncConnection,seal,json,fail,env,required} from '../lib/agenda.mjs';
const table='cf8_';
const num=(x,min,max)=>{const n=Number(x);if(!Number.isInteger(n)||n<min||n>max)throw fail('Número fora do intervalo.');return n};
const text=(x,max)=>{const v=str(x,max);if(!v)throw fail('Preencha os campos obrigatórios.');return v};
const slug=x=>{const v=String(x||'');if(!/^[a-z0-9-]{3,80}$/.test(v))throw fail('Use um slug de 3 a 80 letras minúsculas, números e hífens.');return v};
const day=x=>{if(!/^\d{4}-\d\d-\d\d$/.test(x||'')||!Number.isFinite(Date.parse(x)))throw fail('Data inválida.');return x};
const time=x=>{if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(x||''))throw fail('Horário inválido.');return x};
const phone=x=>{const p=String(x||'').replace(/\D/g,'');if(!/^\d{10,15}$/.test(p))throw fail('WhatsApp: inclua código do país e DDD.');return p};
async function body(req){const t=await req.text();if(t.length>25000)throw fail('Requisição grande demais.',413);try{return JSON.parse(t)}catch{throw fail('JSON inválido.')}}
export default async(req,context={})=>{try{const u=new URL(req.url),op=u.searchParams.get('op')||'',m=req.method;
 if(m==='GET'&&op==='google-callback'){requireAdminOrigin(req);return await googleCallback(u)}
 if(m==='GET'&&op==='service'){const list=await db('cf8_offerings','GET',{slug:eq(slug(u.searchParams.get('slug'))),active:'eq.true',select:'slug,service,unit,duration,tz,cf8_resources(name)',limit:1});if(!list.length)throw fail('Agenda não encontrada.',404);return json(list[0])}
 if(m==='GET'&&op==='slots')return json(await rpc('cf8_slots',{p_slug:slug(u.searchParams.get('slug')),p_day:day(u.searchParams.get('day'))}));
 if(m==='POST'&&op==='book'){if(env('CF8_PUBLIC_BOOKING_ENABLED')!=='true')throw fail('Reservas públicas ainda não habilitadas.',503);if(!context.ip)throw fail('Origem da solicitação indisponível.',503);const actor=createHmac('sha256',required('CF8_ENCRYPTION_KEY')).update(context.ip).digest('hex');if(!await rpc('cf8_limit',{p_actor:actor}))throw fail('Limite de tentativas atingido. Tente novamente mais tarde.',429);const b=await body(req);const id=await rpc('cf8_book',{p_slug:slug(b.slug),p_start:instant(b.start),p_client:text(b.client,150),p_phone:phone(b.phone),p_consent:b.consent===true});return json({id,status:'pending'},201)}
 const user=await requireUser(req);
 const ownResource=async id=>{const rows=await db('cf8_resources','GET',{id:eq(uuid(id)),owner_id:eq(user.id),limit:1});if(!rows.length)throw fail('Registro não encontrado.',404);return rows[0]};
 const ownRow=async (table,id)=>{const row=await one(table,uuid(id));await ownResource(row.resource_id);return row};
 const filter=ids=>'in.('+ids.join(',')+')';
 if(m==='GET'&&op==='dashboard'){
 const resources=await db('cf8_resources','GET',{owner_id:eq(user.id),order:'name.asc',limit:500});
 const ids=resources.map(r=>r.id);let offerings=[],events=[],connections=[],external=[],reminders=[];
 if(ids.length){const f=filter(ids);[offerings,events,connections]=await Promise.all([db('cf8_offerings','GET',{resource_id:f,order:'service.asc'}),db('cf8_events','GET',{resource_id:f,order:'starts.desc',limit:1000}),db('cf8_connections','GET',{resource_id:f,order:'label.asc'})]);
 if(connections.length)external=await db('cf8_external','GET',{connection_id:filter(connections.map(c=>c.id)),order:'starts.asc',limit:1000});
 if(events.length)reminders=await db('cf8_reminders','GET',{event_id:filter(events.map(e=>e.id)),order:'claimed_at.desc',limit:100});}
 return json({resources,offerings,events,connections:connections.map(connectionPublic),external,reminders,user,whatsappEnabled:false});}
 if(m!=='POST')throw fail('Método inválido.',405);const b=await body(req);
 switch(op){
 case'resource':return json(await db('cf8_resources','POST',{}, {name:text(b.name,120),owner_id:user.id}),201);
 case'offering':{await ownResource(b.resource_id);const tz=text(b.tz||'America/Sao_Paulo',100);try{new Intl.DateTimeFormat('en',{timeZone:tz})}catch{throw fail('Fuso horário inválido.')}const days=(b.days||[]).map(n=>num(n,0,6));if(!days.length)throw fail('Escolha dias de funcionamento.');const row={resource_id:uuid(b.resource_id),service:text(b.service,150),unit:text(b.unit,150),slug:slug(b.slug),duration:num(b.duration,5,480),gap:num(b.gap,0,120),tz,days,opens:time(b.opens),closes:time(b.closes),break_from:b.break_from?time(b.break_from):null,break_to:b.break_to?time(b.break_to):null,active:b.active!==false};if(row.opens>=row.closes||Boolean(row.break_from)!==Boolean(row.break_to)||(row.break_from&&(row.break_from>=row.break_to||row.break_from<row.opens||row.break_to>row.closes)))throw fail('Revise a jornada e o intervalo.');if(b.id){const previous=await ownRow('cf8_offerings',b.id);if(previous.resource_id!==row.resource_id)throw fail('Crie outro serviço para trocar o profissional.');return json(await db('cf8_offerings','PATCH',{id:eq(b.id)},row))}return json(await db('cf8_offerings','POST',{},row),201)}
 case'block':{await ownResource(b.resource_id);const start=instant(b.start),end=instant(b.end);if(Date.parse(end)<=Date.parse(start))throw fail('Fim deve ser posterior ao início.');return json(await db('cf8_events','POST',{}, {resource_id:uuid(b.resource_id),kind:'block',starts:start,ends:end,occupied_until:end,status:'confirmed',client:str(b.label||'Bloqueio',150)}),201)}
 case'unblock':{const e=await ownRow('cf8_events',b.id);if(e.kind!=='block')throw fail('Não é um bloqueio.');return json(await db('cf8_events','PATCH',{id:eq(e.id)},{status:'cancelled'}))}
 case'status':{await ownRow('cf8_events',b.id);if(!['pending','confirmed','arrived','done','cancelled'].includes(b.status))throw fail('Status inválido.');await rpc('cf8_status',{p_event:uuid(b.id),p_status:b.status});return json({ok:true})}
 case'reschedule':{const e=await ownRow('cf8_events',b.id);const o=await ownRow('cf8_offerings',e.offering_id);await rpc('cf8_book',{p_slug:o.slug,p_start:instant(b.start),p_client:e.client,p_phone:e.phone,p_consent:e.consent,p_event:e.id});return json({ok:true})}
 case'connection':{await ownResource(b.resource_id);if(b.provider==='microsoft')throw fail('Microsoft Bookings exige credenciais isoladas por conta; ainda não habilitado.',503);if(!['google','calendly','calcom','microsoft'].includes(b.provider))throw fail('Provedor inválido.');const external=str(b.external_id,300);if(b.provider==='microsoft'&&!external)throw fail('Informe o ID da empresa Microsoft Bookings.');if(['calendly','calcom'].includes(b.provider)&&!b.token)throw fail('Informe a chave do provedor.');return json((await db('cf8_connections','POST',{}, {provider:b.provider,label:text(b.label,150),resource_id:uuid(b.resource_id),external_id:external,secret:['calendly','calcom'].includes(b.provider)?seal(text(b.token,2000)):'',write_enabled:b.provider==='google'&&b.write_enabled===true})).map(connectionPublic),201)}
 case'google-start':await ownRow('cf8_connections',b.id);return json({url:await googleStart(b.id)});
 case'sync':{const c=await ownRow('cf8_connections',b.id);if(c.provider==='microsoft')throw fail('Microsoft Bookings ainda não habilitado.',503);await syncConnection(b.id);}return json({ok:true});
 case'disconnect':await ownRow('cf8_connections',b.id);await db('cf8_connections','DELETE',{id:eq(uuid(b.id))});return json({ok:true});
 default:throw fail('Ação não encontrada.',404);
 }
 }catch(e){return json({error:e.status?e.message:'Falha na configuração ou comunicação do servidor. Verifique o ambiente e os logs.'},e.status&&e.status>=400&&e.status<600?e.status:500)}};
