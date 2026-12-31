'use strict';
const base='https://bzpfoasmyieiuwaxevnt.supabase.co',api='sb_publishable_V3qbfr4RXyp1upEKoOePPQ_pkd8i24x',expected='54B74BF2946305D0655966227904AD216A5B7D90376A547A30CF0BD1F1A4D9AC';
const db=globalThis.supabase?.createClient(base,api,{auth:{detectSessionInUrl:false}});
const app=document.getElementById('app'),status=document.getElementById('status');
const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hex=a=>Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,'0')).join('');
const date=d=>d?new Date(d).toLocaleString('ru-KZ',{timeZone:'Asia/Almaty'}):'—';
let state=null,busy=false;
function msg(m,err=false){status.textContent=m;status.className='status-live '+(err?'error':'')}
function result(r){if(r.error)throw r.error;return r.data}
async function command(action,args={}){
 const session=result(await db.auth.getSession()).session;
 if(!session)throw Error('Войдите в рабочий кабинет NODEFORA.');
 const r=await fetch(base+'/functions/v1/venueos-updates',{method:'POST',headers:{apikey:api,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,...args})});
 const b=await r.json().catch(()=>({}));if(!r.ok)throw Error(b.error||'Ошибка сервиса: '+r.status);return b;
}
function render(){
 const k=state.key;
 const head='<section class="panel release-card"><h1>Центр релизов VENUEOS</h1><p>Подписанные обновления Server, Office и POS. Доступ только ведущим VENUEOS. Клиент самостоятельно проверяет подпись, размер и SHA-256. Приватный ключ хранится только у разработчика.</p><p>Публикация делает релиз доступным для проверки и загрузки из Office; снятие публикации убирает его из каталога, но уже загруженные файлы не удаляет.</p></section>';
 const key=k?'<section class="panel release-card"><h2>Ключ подписи закреплён</h2><p class="hash">'+e(k.fingerprint.toUpperCase())+'</p><p>Добавлен '+e(date(k.enrolled_at))+'. Замена через этот интерфейс запрещена.</p></section>':'<section class="panel release-card"><h2>1. Установите публичный ключ</h2><p>Ожидаемый SHA-256 SPKI:</p><p class="hash">'+expected+'</p><label>Выберите только публичный .pem файл<input id="pem-file" type="file" accept=".pem,.pub,text/plain"></label><label>Или вставьте PUBLIC KEY PEM<textarea id="pem" maxlength="3000" placeholder="-----BEGIN PUBLIC KEY-----"></textarea></label><button data-action="enroll" class="btn">Закрепить публичный ключ</button></section>';
 const create=k?'<section class="panel release-card"><h2>2. Новый подписанный каталог</h2><p>Загрузите JSON, содержащий <code>manifest</code> и <code>signature</code> в base64url. Сначала сервер проверит подпись и создаст черновик, затем загрузите ZIP-файлы из его списка. Не используйте закрытый ключ в браузере.</p><label>Подписанный каталог<input id="catalog" type="file" accept=".json,application/json"></label><button class="btn" data-action="stage">Создать черновик</button></section>':'';
 const cards=state.releases.map(r=>{
 const draft=r.state==='draft',published=r.state==='published';
 const label=draft?'Черновик':published?'Опубликован':'Снят с публикации';
 return '<section class="panel release-card"><h2>v'+e(r.version)+' <span class="tag '+(published?'':draft?'warn':'bad')+'">'+label+'</span></h2><p>Минимальная версия: '+e(r.parsed.minimumVersion)+' · Подписан '+e(date(r.parsed.publishedUtc))+'</p><p class="notes">'+e(r.parsed.notes)+'</p>'+r.parsed.components.map(c=>'<div class="row"><strong>'+e(c.component)+'</strong> · '+(c.size/1048576).toFixed(2)+' МиБ<p class="hash">'+e(c.sha256)+'</p>'+(draft?'<label>ZIP '+e(c.component)+'<input type="file" id="f-'+e(r.version)+'-'+e(c.component)+'" accept=".zip,application/zip"></label><button class="quiet" data-action="upload" data-version="'+e(r.version)+'" data-component="'+e(c.component)+'">Проверить SHA-256 и загрузить</button>':'')+'</div>').join('')+'<div class="release-actions">'+(draft?'<button class="btn" data-action="publish" data-version="'+e(r.version)+'">Проверить все ZIP и опубликовать</button>':'')+((draft||published)?'<button class="quiet" data-action="withdraw" data-version="'+e(r.version)+'">'+(draft?'Отменить черновик':'Снять с публикации')+'</button>':'')+'</div></section>'
 }).join('');
 app.innerHTML=head+key+create+'<h2>История релизов</h2>'+(cards||'<p class="muted">Релизов пока нет. Публичный каталог пуст.</p>');
}
async function init(){try{if(!db)throw Error('Не удалось загрузить библиотеку подключения.');const {user}=result(await db.auth.getUser());if(!user)throw Error('Сначала войдите в NODEFORA.');state=await command('list');render();msg('Доступ подтверждён.')}catch(err){state=null;app.innerHTML='<section class="panel"><h1>Центр релизов VENUEOS</h1><p>Войдите в кабинет ведущего VENUEOS.</p><a class="btn" href="./index.html#/team/me">Рабочий кабинет</a></section>';msg(err.message,true)}}
app.addEventListener('click',async ev=>{
 const b=ev.target.closest('button[data-action]');if(!b||busy||!state)return;
 const action=b.dataset.action,v=b.dataset.version;const row=state.releases.find(r=>r.version===v);
 if(action==='publish'&&!confirm('Опубликовать подписанный релиз v'+v+' для клиентов? Сервер проверит все ZIP.'))return;
 if(action==='withdraw'&&!confirm('Снять релиз v'+v+'? Повторная публикация этой версии запрещена.'))return;
 busy=true;for(const btn of app.querySelectorAll('button'))btn.disabled=true;
 try{
 if(action==='enroll'){
 const f=document.getElementById('pem-file').files[0];if(f&&f.size>3000)throw Error('Публичный ключ должен быть не более 3 КБ');
 const pem=f?await f.text():document.getElementById('pem').value;
 if(!confirm('Закрепить публичный ключ? Заменить его в интерфейсе нельзя.'))return;
 state=await command('enroll',{pem});render();msg('Ключ закреплён.');
 }else if(action==='stage'){
 const f=document.getElementById('catalog').files[0];if(!f||f.size>100000)throw Error('Выберите JSON каталога до 100 КБ');
 const x=JSON.parse(await f.text());state=await command('stage',{manifest:x.manifest,signature:x.signature});render();msg('Подпись проверена. Загрузите ZIP-файлы в черновик.');
 }else if(action==='upload'){
 if(!row||row.state!=='draft')throw Error('Черновик отсутствует');
 const c=row.parsed.components.find(x=>x.component===b.dataset.component),f=document.getElementById('f-'+v+'-'+c.component).files[0];
 if(!f||f.size!==c.size||f.size>52428800)throw Error('Размер файла не совпадает с подписанным каталогом (лимит 50 МиБ).');
 msg('Проверяем SHA-256 '+c.component+'…');
 if(hex(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))!==c.sha256)throw Error('SHA-256 файла не совпадает.');
 msg('Загружаем '+c.component+'…');
 result(await db.storage.from('venueos-updates').upload(c.path,f,{upsert:false,contentType:'application/zip',cacheControl:'3600'}));
 msg(c.component+' загружен. Для публикации сервер повторно проверит все файлы.');
 }else if(action==='publish'||action==='withdraw'){
 msg(action==='publish'?'Сервер проверяет подпись и все ZIP…':'Снимаем публикацию…');
 state=await command(action,{version:v});render();msg(action==='publish'?'Релиз опубликован.':'Релиз снят с публикации.');
 }
 }catch(err){msg(err.message,true)}finally{busy=false;for(const btn of app.querySelectorAll('button'))btn.disabled=false}
});
db?.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'){state=null;app.textContent='Сеанс завершён.';msg('Войдите снова.',true)}});init();
