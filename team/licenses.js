'use strict';
const db=globalThis.supabase?.createClient(
 'https://bzpfoasmyieiuwaxevnt.supabase.co',
 'sb_publishable_V3qbfr4RXyp1upEKoOePPQ_pkd8i24x',
 {auth:{detectSessionInUrl:false}}
);
const app=document.getElementById('app'),editor=document.getElementById('editor');
const escapeHtml=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const e=escapeHtml;
const money=n=>new Intl.NumberFormat('ru-KZ',{maximumFractionDigits:2}).format(Number(n))+' ₸';
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Almaty',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const addDays=(s,n)=>{const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const result=r=>{if(r.error)throw r.error;return r.data};
const rpc=async(n,args)=>result(await db.rpc('nodefora_license_'+n,args));
const states={active:'Активна',grace:'Льготный период',expired:'Истекла',scheduled:'Запланирована',suspended:'Приостановлена',revoked:'Отозвана',confirmation_required:'Приостановлена: нет подтверждения'};
const when=t=>t?new Date(t).toLocaleString('ru-KZ',{timeZone:'Asia/Almaty'}):'—';
const isVenue=l=>(l?.project_slug??project)==='venueos';
let own=[],project='',projects=[],plans=[],clients=[],licenses=[],devices=[],audit=[],tab='licenses',search='',seq=0;
function status(l){if(l.state!=='enabled')return l.state;if(day()<l.starts_on)return 'scheduled';if(isVenue(l)){if(day()>l.ends_on)return 'expired';return !l.confirmed_until||Date.parse(l.confirmed_until)<=Date.now()?'confirmation_required':'active'}return day()<=l.ends_on?'active':day()<=addDays(l.ends_on,l.grace_days)?'grace':'expired'}
const badge=l=>{const st=status(l);return '<span class="tag '+(['active','scheduled'].includes(st)?'':st==='grace'?'warn':'bad')+'">'+states[st]+'</span>'};
const opt=(value,label,selected)=>'<option value="'+e(value)+'"'+(value===selected?' selected':'')+'>'+e(label)+'</option>';
const input=(title,name,value='',type='text',extra='')=>'<label>'+e(title)+'<input name="'+name+'" value="'+e(value)+'" type="'+type+'" '+extra+'></label>';
const btn=(act,label,id='',kind='quiet')=>'<button type="button" class="'+kind+'" data-action="'+act+'" data-id="'+e(id)+'">'+label+'</button>';
const table=(headers,rows,empty)=>rows.length?'<div class="scroller"><table class="data"><thead><tr>'+headers.map(h=>'<th>'+e(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<p class="muted">'+e(empty)+'</p>';
const clientName=id=>clients.find(c=>c.id===id)?.name??'—';
const filtered=arr=>arr.filter(x=>JSON.stringify(x).toLowerCase().includes(search.toLowerCase()));
function resetData(){plans=[];clients=[];licenses=[];devices=[];audit=[];search=''}
function denied(message){seq++;own=[];project='';resetData();if(editor.open)editor.close();editor.innerHTML='';app.innerHTML='<section class="panel"><h1>Центр лицензий</h1><p>'+e(message)+'</p><a class="btn" href="./index.html#/team">В рабочий кабинет</a></section>'}
async function list(tableName,fields='*',order='created_at',asc=false,limit=null){
 const out=[];
 for(let offset=0;;offset+=200){
  let q=db.from(tableName).select(fields).eq('project_slug',project).order(order,{ascending:asc}).range(offset,offset+199);
  const rows=result(await q);out.push(...rows);
  if(rows.length<200||limit&&out.length>=limit)return limit?out.slice(0,limit):out;
 }
}
async function init(){
 if(!db){denied('Библиотека подключения не загрузилась.');return}
 try{
  const {user}=result(await db.auth.getUser());
  if(!user){denied('Сначала войдите в NODEFORA.');return}
  const member=result(await db.from('nodefora_members').select('active').eq('user_id',user.id).maybeSingle());
  if(!member?.active){denied('Учётная запись недоступна.');return}
  own=result(await db.from('nodefora_projects').select('slug,name,lead_id,co_lead_ids').is('archived_at',null).order('name')).filter(p=>p.lead_id===user.id||p.co_lead_ids?.includes(user.id));
  if(!own.length){denied('У вас нет проектов, в которых вы ведущий разработчик.');return}
  const requested=new URLSearchParams(location.search).get('project');
  project=own.some(p=>p.slug===requested)?requested:own[0].slug;
  await load();
 }catch(err){denied('Не удалось проверить доступ. '+err.message)}
}
async function load(){
 const request=++seq;resetData();
 app.innerHTML='<p>Загружаем лицензии…</p>';
 try{
  const {user}=result(await db.auth.getUser());
  if(!user)return denied('Сеанс завершён.');
  const member=result(await db.from('nodefora_members').select('active').eq('user_id',user.id).maybeSingle());
  const row=result(await db.from('nodefora_projects').select('slug,name,lead_id,co_lead_ids').eq('slug',project).is('archived_at',null).maybeSingle());
  const allowed=row&&(row.lead_id===user.id||row.co_lead_ids?.includes(user.id));
  if(request!==seq)return;
  if(!member?.active||!allowed)return denied('Права ведущего проекта изменились. Обновите рабочий кабинет.');
  const data=await Promise.all([list('nodefora_license_clients'),list('nodefora_license_plans'),list('nodefora_licenses'),list('nodefora_license_devices','*','activated_at'),list('nodefora_license_audit','*','created_at',false,200)]);
  if(request!==seq)return;
  [clients,plans,licenses,devices,audit]=data;render();
 }catch(err){if(request===seq){app.innerHTML='<section class="panel"><h1>Центр лицензий</h1><p class="error">'+e(err.message)+'</p><p>Если раздел ещё не подключён, требуется миграция NODEFORA-009.</p><a href="./index.html#/team/me">В кабинет</a></section>'}}
}
function render(){
 const title=own.find(p=>p.slug===project)?.name??project;
 const stats=[['Всего',licenses.length],['Активные',licenses.filter(l=>status(l)==='active').length],isVenue()?['Требуют подтверждения',licenses.filter(l=>status(l)==='confirmation_required'||(status(l)==='active'&&Date.parse(l.confirmed_until)<=Date.now()+7*86400000)).length]:['Истекают за 14 дней',licenses.filter(l=>status(l)==='active'&&l.ends_on<=addDays(day(),14)).length],['Клиенты',clients.length]];
 const tabs=[['licenses','Лицензии'],['clients','Клиенты'],['plans','Тарифы'],['audit','История']];
 let body='',action='';
 if(tab==='licenses'){
  action=btn('issue','Выдать лицензию','','btn');
  body=table(['Клиент / ключ','Тариф','Период','Статус','Установки','Действия'],filtered(licenses.map(l=>({...l,clientName:clientName(l.client_id)}))).map(l=>[e(clientName(l.client_id))+'<br><small>…'+e(l.key_suffix)+'</small>',e(l.plan_name)+'<br><small>'+money(l.price_kzt)+' · '+e(l.deployment)+'</small>',e(l.starts_on)+'<br>'+e(l.ends_on)+(isVenue(l)?'<br><small>Подтверждение до '+e(when(l.confirmed_until))+'</small>':''),badge(l),devices.filter(d=>d.license_id===l.id&&!d.revoked_at).length+' / '+l.device_limit+(isVenue(l)?'<br><small>Касс: '+e(l.terminal_limit)+'</small>':''),btn('detail','Открыть',l.id)]),'Лицензий пока нет. Добавьте клиента и тариф, затем выдайте лицензию.');
 }else if(tab==='clients'){
  action=btn('client','Добавить клиента','','btn');
  body=table(['Клиент','Контакт','Лицензий','Действия'],filtered(clients).map(c=>[e(c.name),e(c.contact),licenses.filter(l=>l.client_id===c.id).length,btn('client','Изменить',c.id)]),'Клиентов пока нет.');
 }else if(tab==='plans'){
  action=btn('plan','Добавить тариф','','btn');
  body=table(['Тариф','Размещение','Цена','Лимит / льгота','Статус','Действия'],filtered(plans).map(p=>[e(p.name),p.deployment==='cloud'?'Cloud':'Local',money(p.price_kzt),p.device_limit+' установок / '+(isVenue(p)?e(p.terminal_limit)+' касс':p.grace_days+' дн.'),p.enabled?'Доступен':'Архив',btn('plan','Изменить',p.id)]),'Тарифов пока нет. Укажите свои согласованные цены.');
 }else{
  const labels={client_saved:'Клиент сохранён',plan_saved:'Тариф сохранён',issued:'Выдача',renew:'Продление',suspend:'Приостановка',resume:'Возобновление',revoke:'Отзыв',rotate:'Замена ключа',device_activated:'Активация установки',device_revoked:'Отключение установки',monthly_confirmed:'Подтверждение на 30 дней',lease_authorized:'Разрешение подписанного допуска'};
  body=table(['Время','Действие','Лицензия','Сведения'],filtered(audit).map(a=>[e(new Date(a.created_at).toLocaleString('ru-KZ',{timeZone:'Asia/Almaty'})),e(labels[a.action]??a.action),e(a.license_id??'—'),e(JSON.stringify(a.details))]),'История пока пуста.');
 }
 app.innerHTML='<div class="top"><div><p class="tag">Только ведущий разработчик</p><h1>Центр лицензий</h1><p class="muted">'+e(title)+' · клиенты, продажи и доступы'+(isVenue()?' · подтверждение каждые 30 дней':'')+'</p></div><label>Проект<select id="project">'+own.map(p=>opt(p.slug,p.name,project)).join('')+'</select></label></div><div class="metrics">'+stats.map(([label,n])=>'<section class="metric"><small>'+label+'</small><strong>'+n+'</strong></section>').join('')+'</div><div class="toolbar">'+tabs.map(([t,label])=>'<button class="quiet" data-tab="'+t+'" aria-current="'+(t===tab)+'">'+label+'</button>').join('')+'</div><section class="panel"><div class="top"><h2>'+tabs.find(x=>x[0]===tab)[1]+'</h2><div class="toolbar">'+action+btn('refresh','Обновить')+'</div></div><label>Поиск<input id="search" placeholder="Клиент, тариф, ключ…" value="'+e(search)+'"></label><div id="data">'+body+'</div></section><p class="muted">Проверка лицензии выполняется на сервере. Изменение тарифа не меняет уже выданные условия.</p>';
}
function openForm(title,fields,submit){
 editor.innerHTML='<form><div class="top"><h2>'+e(title)+'</h2><button type="button" data-action="close" class="quiet">×</button></div>'+fields+'<p class="error" role="alert"></p><div class="toolbar"><button type="submit">Сохранить</button><button type="button" class="quiet" data-action="close">Отмена</button></div></form>';
 const f=editor.querySelector('form');f.onsubmit=async ev=>{ev.preventDefault();const b=f.querySelector('[type=submit]');b.disabled=true;try{const r=await submit(new FormData(f));editor.close();editor.innerHTML='';await load();if(r?.key)showKey(r.key)}catch(err){f.querySelector('[role=alert]').textContent=err.message;b.disabled=false}};
 if(!editor.open)editor.showModal();
}
function showKey(key){
 editor.innerHTML='<h2>Ключ лицензии выдан</h2><p>Сохраните его и передайте клиенту безопасным способом. Повторно ключ не отображается.</p><p class="key">'+e(key)+'</p><div class="toolbar"><button type="button" id="copy-key">Копировать</button><button type="button" class="quiet" data-action="close">Закрыть</button></div>';
 editor.querySelector('#copy-key').onclick=async ev=>{try{await navigator.clipboard.writeText(key);ev.target.textContent='Скопировано'}catch{ev.target.textContent='Скопируйте вручную'}};
 editor.showModal();
}
function detail(id){
 const l=licenses.find(x=>x.id===id);if(!l)return;
 const d=devices.filter(x=>x.license_id===id);const monthly=isVenue(l);
 editor.innerHTML='<div class="top"><h2>'+e(clientName(l.client_id))+'</h2>'+btn('close','×')+'</div><p>'+e(l.plan_name)+' · '+badge(l)+'</p><p>Ключ: …'+e(l.key_suffix)+'<br>Период: '+e(l.starts_on)+' — '+e(l.ends_on)+'<br>Макс. установок: '+l.device_limit+(monthly?'<br>Касс: '+e(l.terminal_limit)+'<br>Подтверждение до: '+e(when(l.confirmed_until))+'<br><small>Без подтверждения новые продажи приостанавливаются. Уже выданный офлайн-допуск действует до своего срока.</small>':' · Льгота: '+l.grace_days+' дней')+'</p><p><small>Возможности: '+e(l.features.join(', ')||'—')+'</small></p>'+(l.state==='revoked'?'': '<div class="toolbar">'+btn('renew','Продлить',id,'btn')+(monthly&&l.state==='enabled'&&day()<=l.ends_on?btn('confirm-monthly','Подтвердить на 30 дней',id,'btn'):'')+btn(l.state==='suspended'?'resume':'suspend',l.state==='suspended'?'Возобновить':'Приостановить',id)+btn('rotate','Новый ключ',id)+btn('revoke','Отозвать',id,'danger')+'</div>')+'<h3>Установки</h3>'+d.map(x=>'<div class="panel"><small>'+e(x.installation_id)+'</small><p>'+ (x.revoked_at?'Отключена':monthly?(x.lease_valid_until?(Date.parse(x.lease_valid_until)>Date.now()?'Допуск действует':'Допуск истёк'):'Подписанный допуск не получен'):'Активна')+' · '+e(when(x.last_seen_at))+(monthly?'<br>Последний подписанный допуск: '+e(when(x.last_lease_at))+'<br>Допуск до: '+e(when(x.lease_valid_until)):'')+'</p>'+(!x.revoked_at?btn('revoke-device','Отключить',id+'|'+x.installation_id,'danger'):'')+'</div>').join('')+(d.length?'':'<p class="muted">Установок пока нет.</p>');
 if(!editor.open)editor.showModal();
}
async function mutate(action,id,extra={}){
 if(!confirm({'confirm-monthly':'Подтвердить доступ на 30 дней (но не позднее окончания договора)?',suspend:'Приостановить доступ по лицензии?',resume:'Возобновить лицензию?',rotate:'Выпустить новый ключ? Старый ключ сразу перестанет работать.',revoke:'Отозвать лицензию без возможности восстановления?', 'revoke-device':'Отключить эту установку?'}[action]))return;
 try{let r;if(action==='revoke-device'){const [l,d]=id.split('|');await rpc('revoke_device',{p_project:project,p_id:l,p_installation:d})}else if(action==='confirm-monthly')r=await rpc('confirm_monthly',{p_project:project,p_id:id});else r=await rpc('update',{p_project:project,p_id:id,p_action:action,...extra});editor.close();editor.innerHTML='';await load();if(r?.key)showKey(r.key)}catch(err){alert(err.message)}
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button');if(!b)return;
 if(b.dataset.tab){tab=b.dataset.tab;search='';render();return}
 const a=b.dataset.action,id=b.dataset.id;
 if(!a)return;
 if(a==='close'){editor.close();editor.innerHTML='';return}
 if(a==='refresh'){void load();return}
 if(a==='detail'){detail(id);return}
 if(a==='client'){
  const c=clients.find(x=>x.id===id);
  openForm(c?'Изменить клиента':'Новый клиент',input('Компания / клиент','name',c?.name,'text','required maxlength="180"')+input('Контакт','contact',c?.contact,'text','maxlength="300"'),f=>rpc('save_client',{p_project:project,p_id:c?.id??null,p_name:f.get('name'),p_contact:f.get('contact')}));return;
 }
 if(a==='plan'){
  const p=plans.find(x=>x.id===id);
  openForm(p?'Изменить тариф':'Новый тариф',input('Название','name',p?.name,'text','required maxlength="100"')+'<label>Размещение<select name="deployment">'+opt('cloud','Cloud',p?.deployment)+opt('local','Local',p?.deployment)+'</select></label>'+input('Цена, ₸','price',p?.price_kzt??0,'number','required min="0" step="0.01" max="9999999999"')+'<div class="field-pair">'+input('Макс. установок','limit',p?.device_limit??1,'number','required min="1" max="10000"')+(isVenue()?input('Макс. касс на сервере','terminals',p?.terminal_limit??4,'number','required min="1" max="100"') : input('Льготный период, дней','grace',p?.grace_days??7,'number','required min="0" max="90"'))+'</div><label>Возможности (по одной на строке)<textarea name="features" rows="4" maxlength="10000">'+e(p?.features.join('\n'))+'</textarea></label><label><span><input type="checkbox" name="enabled" '+(p?.enabled!==false?'checked':'')+'> Доступен для выдачи</span></label>',f=>rpc(isVenue()?'save_venueos_plan':'save_plan',{p_project:project,p_id:p?.id??null,p_name:f.get('name'),p_deployment:f.get('deployment'),p_price:Number(f.get('price')),p_device_limit:Number(f.get('limit')),p_grace_days:isVenue()?0:Number(f.get('grace')),...(isVenue()?{p_terminal_limit:Number(f.get('terminals'))}:{}),p_features:f.get('features').split('\n').map(x=>x.trim()).filter(Boolean),p_enabled:f.has('enabled')}));return;
 }
 if(a==='issue'){
  if(!clients.length||!plans.some(p=>p.enabled)){alert('Сначала создайте клиента и доступный тариф.');return}
  openForm('Выдать лицензию',(isVenue()?'<p class="muted">Первый допуск: до 30 дней, не позднее окончания договора. Ведущий подтверждает каждый следующий период.</p>':'')+'<label>Клиент<select name="client" required>'+clients.map(c=>opt(c.id,c.name)).join('')+'</select></label><label>Тариф<select name="plan" required>'+plans.filter(p=>p.enabled).map(p=>opt(p.id,p.name+' · '+money(p.price_kzt))).join('')+'</select></label><div class="field-pair">'+input('Дата начала','start',day(),'date','required')+input('Дата окончания (включительно)','end',addDays(day(),29),'date','required')+'</div>',f=>rpc('issue',{p_project:project,p_client:f.get('client'),p_plan:f.get('plan'),p_start:f.get('start'),p_end:f.get('end')}));return;
 }
 if(a==='renew'){
  const l=licenses.find(x=>x.id===id);if(!l)return;
  openForm('Продлить лицензию',input('Новая дата окончания','end',addDays(l.ends_on,30),'date','required min="'+addDays(l.ends_on,1)+'"'),f=>rpc('update',{p_project:project,p_id:id,p_action:'renew',p_end:f.get('end')}));return;
 }
 if(['suspend','resume','rotate','revoke','revoke-device','confirm-monthly'].includes(a))void mutate(a,id);
});
document.addEventListener('change',ev=>{if(ev.target.id==='project'){project=ev.target.value;history.replaceState(null,'','?project='+encodeURIComponent(project));tab='licenses';void load()}});
document.addEventListener('input',ev=>{if(ev.target.id==='search'){search=ev.target.value;const position=ev.target.selectionStart;render();const field=document.getElementById('search');field.focus();field.setSelectionRange(position,position)}});
editor.addEventListener('close',()=>{if(!editor.open)editor.innerHTML=''});
if(db)db.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT')denied('Сеанс завершён.');});
void init();
