const EXPECTED='54b74bf2946305d0655966227904ad216a5b7d90376a547a30cf0bd1f1a4d9ac';
const LIMIT=52428800;
const URL=Deno.env.get('SUPABASE_URL')!;
const PUBLIC='sb_publishable_V3qbfr4RXyp1upEKoOePPQ_pkd8i24x';
const SECRET=(()=>{try{return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}catch{return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}})();
const cors={'Access-Control-Allow-Origin':'https://nodefora.pages.dev','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8'};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
class Invalid extends Error{}
class Forbidden extends Error{}
const fail=(s:string):never=>{throw new Invalid(s)};
const bytes=(s:string)=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
const b64url=(b:Uint8Array)=>btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const hex=(a:ArrayBuffer)=>Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async(b:BufferSource)=>hex(await crypto.subtle.digest('SHA-256',b));
function decode(s:unknown,max:number){if(typeof s!=='string'||!s.length||s.length>max||!/^[A-Za-z0-9_-]+$/.test(s))fail('Некорректная base64url строка');try{const b=bytes(s as string);if(b64url(b)!==s)fail('Неканоничная base64url строка');return b}catch{fail('Некорректная base64url строка')}}
async function publicKey(pem:unknown){
 if(typeof pem!=='string'||pem.length>3000||!/^-----BEGIN PUBLIC KEY-----\s+[A-Za-z0-9+/=\s]+-----END PUBLIC KEY-----\s*$/.test(pem))fail('Нужен только SPKI PUBLIC KEY PEM');
 const clean=(pem as string).replace(/-----BEGIN PUBLIC KEY-----|-----END PUBLIC KEY-----|\s/g,'');
 let der;try{der=bytes(clean)}catch{fail('Некорректный PEM')}
 if(await digest(der!)!==EXPECTED)fail('Отпечаток ключа не совпадает с закреплённым ключом разработчика');
 let key;try{key=await crypto.subtle.importKey('spki',der!,{name:'RSA-PSS',hash:'SHA-256'},false,['verify']);}catch{fail('Некорректный RSA SPKI')}
 if((key!.algorithm as RsaHashedKeyAlgorithm).modulusLength<2048)fail('RSA ключ слишком короткий');
 const lines=clean.match(/.{1,64}/g)!;
 return {key:key!,pem:'-----BEGIN PUBLIC KEY-----\n'+lines.join('\n')+'\n-----END PUBLIC KEY-----\n'};
}
const version=(s:unknown)=>typeof s==='string'&&/^(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})$/.test(s);
const compare=(a:string,b:string)=>{const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]-y[i];return 0};
function fields(o:any,names:string[]){return o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===names.sort().join(',')}
async function manifest(value:any,pem:string){
 if(!fields(value,['manifest','signature']))fail('Нужны manifest и signature');
 const raw=decode(value.manifest,65536)!;const sig=decode(value.signature,2000)!;const {key}=await publicKey(pem);
 if(!await crypto.subtle.verify({name:'RSA-PSS',saltLength:32},key,sig,raw))fail('Недействительная подпись релиза');
 let m:any;try{m=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))}catch{fail('Некорректный UTF-8 JSON')}
 if(!fields(m,['schema','product','version','minimumVersion','publishedUtc','notes','components'])||m.schema!==1||m.product!=='VENUEOS'||!version(m.version)||!version(m.minimumVersion)||compare(m.minimumVersion,m.version)>=0||typeof m.notes!=='string'||m.notes.length>4000||typeof m.publishedUtc!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,7})?Z$/.test(m.publishedUtc)||!Number.isFinite(Date.parse(m.publishedUtc))||Date.parse(m.publishedUtc)>Date.now()+300000||!Array.isArray(m.components)||m.components.length<1||m.components.length>3)fail('Некорректные поля каталога');
 const seen=new Set();for(const c of m.components){
 if(!fields(c,['component','path','size','sha256'])||!['Server','Office','POS'].includes(c.component)||seen.has(c.component)||!Number.isSafeInteger(c.size)||c.size<22||c.size>LIMIT||typeof c.sha256!=='string'||!/^[a-f0-9]{64}$/.test(c.sha256)||c.path!=='venueos/'+m.version+'/'+c.component+'-'+c.sha256+'.zip')fail('Некорректный компонент, путь, SHA-256 или размер (макс. 50 МиБ)');
 seen.add(c.component);
 }return m;
}
async function rpc(name:string,data:any){
 if(!SECRET)throw Error('Service key unavailable');
 const r=await fetch(URL+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:SECRET,Authorization:'Bearer '+SECRET,'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(!r.ok){const b=await r.json().catch(()=>({}));if(b.code==='42501')throw new Forbidden();if(b.code==='23505')fail('Эта версия уже существует');if(b.code==='22023'||b.code==='P0001')fail(String(b.message||'Недопустимое действие'));throw Error('Database unavailable');}return await r.json();
}
const admin=(actor:string,action:string,data:any={})=>rpc('nodefora_venueos_release_admin',{p_actor:actor,p_action:action,p_data:data});
async function actor(req:Request){
 const h=req.headers.get('authorization');if(!h||!/^Bearer [^\s]+$/i.test(h))throw new Forbidden();
 const u=await fetch(URL+'/auth/v1/user',{headers:{apikey:PUBLIC,Authorization:h}});
 if(!u.ok)throw new Forbidden();const user=await u.json();if(typeof user.id!=='string')throw new Forbidden();return user.id;
}
async function verifyObject(c:any){
 // No custom URLs or redirects; signed path contains only safe ASCII characters.
 const r=await fetch(URL+'/storage/v1/object/public/venueos-updates/'+c.path,{redirect:'error',headers:{'Cache-Control':'no-cache'}});
 if(!r.ok||!r.body)fail('Пакет отсутствует: '+c.component);
 const length=r.headers.get('content-length');if(length!==null&&Number(length)!==c.size)fail('Размер пакета не совпадает: '+c.component);
 // Bounded allocation; stop immediately if advertised size is exceeded.
 const buffer=new Uint8Array(c.size);let pos=0;const reader=r.body!.getReader();
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(pos+value.length>buffer.length){await reader.cancel();fail('Размер пакета не совпадает: '+c.component)}buffer.set(value,pos);pos+=value.length;}}
 finally{reader.releaseLock()}
 if(pos!==c.size||buffer[0]!==80||buffer[1]!==75||buffer[2]!==3||buffer[3]!==4||await digest(buffer)!==c.sha256)fail('ZIP или SHA-256 не совпадает: '+c.component);
}
// Delete only exact immutable paths released by a successful DB claim. Never issue bulk prefix deletion.
async function cleanup(actorId:string,state:any){
 const queue=(state.cleanup||[]).filter((x:any)=>!x.cleaned_at).slice(0,12);
 for(const job of queue){
   try{
     const claim=await admin(actorId,'cleanup_claim',{path:job.path});
     if(!claim.path||claim.path!==job.path)continue;
     if(!/^venueos\/(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\/(Server|Office|POS)-[a-f0-9]{64}\.zip$/.test(claim.path))throw Error('Invalid cleanup path');
     // Storage REST DELETE exact object, not a prefix. DB confirms metadata disappearance.
     try{
       await fetch(URL+'/storage/v1/object/venueos-updates/'+claim.path,{method:'DELETE',headers:{apikey:SECRET,Authorization:'Bearer '+SECRET},redirect:'error',signal:AbortSignal.timeout(10000)});
     }catch{ /* leave pending unless DB confirms the object is gone */ }
     await admin(actorId,'cleanup_result',{path:claim.path});
   }catch{ /* publication stays committed; retry from release center */ }
 }
 try{return await admin(actorId,'list')}catch{return state}
}
Deno.serve(async(req:Request)=>{
 try{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method==='GET'){if(req.headers.get('apikey')!==PUBLIC)return reply({error:'apikey required'},401);return reply(await rpc('nodefora_venueos_release_feed',{}));}
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 const who=await actor(req);const initial=await admin(who,'list');
 const len=req.headers.get('content-length');if(len!==null&&Number(len)>100000)fail('Каталог слишком большой');
 const reader=req.body?.getReader();if(!reader)fail('Пустой запрос');const buf=new Uint8Array(100000);let pos=0;
 try{for(;;){const {done,value}=await reader!.read();if(done)break;if(pos+value.length>buf.length){await reader!.cancel();fail('Каталог слишком большой')}buf.set(value,pos);pos+=value.length}}finally{reader!.releaseLock()}
 let b:any;try{b=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buf.subarray(0,pos)))}catch{fail('Некорректный JSON')}
 if(b?.action==='list')return reply(initial);
 if(b?.action==='cleanup')return reply(await cleanup(who,initial));
 if(b?.action==='enroll'){const k=await publicKey(b.pem);return reply(await admin(who,'enroll',{fingerprint:EXPECTED,pem:k.pem}));}
 if(b?.action==='stage'){if(!initial.key)fail('Сначала зарегистрируйте публичный ключ');const parsed=await manifest({manifest:b.manifest,signature:b.signature},initial.key.pem);return reply(await admin(who,'stage',{manifest:b.manifest,signature:b.signature,parsed}));}
 if(b?.action==='withdraw'&&version(b.version))return reply(await admin(who,'withdraw',{version:b.version}));
 if(b?.action==='publish'&&version(b.version)){
 const row=initial.releases.find((r:any)=>r.version===b.version&&r.state==='draft');if(!row||!initial.key)fail('Черновик не найден');
 const parsed=await manifest({manifest:row.manifest,signature:row.signature},initial.key.pem);
 for(const c of parsed.components)await verifyObject(c);
 const published=await admin(who,'publish',{version:b.version,manifest:row.manifest,signature:row.signature});
 return reply(await cleanup(who,published));
 }
 fail('Неизвестная операция');
 }catch(e){if(e instanceof Forbidden)return reply({error:'Доступ только ведущему VENUEOS'},403);if(e instanceof Invalid)return reply({error:e.message},400);return reply({error:'Временная ошибка сервиса'},503)}
});
