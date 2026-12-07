/* CustomFlows V9: only authenticate on the isolated administrative origin. */
(()=>{'use strict';let cfgPromise,clientPromise;
 const config=()=>cfgPromise||(cfgPromise=location.protocol==='file:'?Promise.resolve({enabled:false,local:true}):fetch('/.netlify/functions/auth-config',{cache:'no-store'}).then(async r=>{if(!r.ok)throw Error('Configuração do login indisponível.');const d=await r.json();if(d.enabled&&(!d.adminOrigin||!d.publicOrigin||d.adminOrigin===d.publicOrigin))throw Error('Origens inválidas.');return d}).catch(e=>({enabled:false,error:e.message})));
 const loadSDK=()=>new Promise((ok,no)=>{if(window.supabase?.createClient)return ok();const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0';s.onload=()=>window.supabase?.createClient?ok():no(Error('Biblioteca de autenticação indisponível.'));s.onerror=()=>no(Error('Não foi possível carregar a biblioteca de autenticação.'));document.head.append(s)});
 const client=()=>clientPromise||(clientPromise=(async()=>{const c=await config();if(!c.enabled||location.origin!==c.adminOrigin||!c.key||!c.url)throw Error('Login ainda não configurado nesta origem.');await loadSDK();return window.supabase.createClient(c.url,c.key,{auth:{flowType:'pkce',storageKey:'cf9-auth-session',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}})})());
 const nextPage=v=>['builder.html','agenda.html'].includes(v)?v:'builder.html';
 const loginURL=(c,next)=>new URL('/login.html?next='+nextPage(next),c.adminOrigin||location.href).href;
 const session=async()=>{const c=await config();if(!c.enabled||location.origin!==c.adminOrigin)return null;const x=await client();const {data,error}=await x.auth.getSession();if(error)throw error;return data.session};
 const token=async()=>{const s=await session();return s?.access_token||''};
 const headers=async()=>{const t=await token();return t?{Authorization:'Bearer '+t}:{}};
 const signout=async()=>{try{await (await client()).auth.signOut()}finally{try{localStorage.removeItem('cf9-auth-session')}catch{};location.replace('login.html')}};
 window.CF9={config,client,session,token,headers,signout,loginURL,nextPage};
})();
