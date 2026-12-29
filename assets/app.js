import {pricingFor,tariffSection,almatyDate} from './tariffs.js';
import {winterHeader,mountWinter} from './holiday.js';
import './release-media.js';
import {projects as originalProjects,updates,milestones,workItems,versionInfo,releases,formatDate} from './data.js';

const siteVersion='v3.5.8';
let projects=[...originalProjects];
const root = document.getElementById('root');
const menu = [['home','Главная','home'],['projects','Проекты','layers'],['updates','Обновления','activity'],['roadmap','Roadmap','route'],['about','Наша команда','book'],['team','Вход','layers']];
let activeWorkTab='done', activeRoadmap='telcore', filterProject='all', filterKind='all', searchOpen=false, noticeOpen=false, mobileOpen=false;
const icons={
 cloud:'<path d="M6 18h12a4 4 0 0 0 0-8h-1a6 6 0 0 0-11.6-1.4A4.7 4.7 0 0 0 6 18Z"/>',
 server:'<rect x="3" y="3" width="18" height="8" rx="2"/><rect x="3" y="13" width="18" height="8" rx="2"/><path d="M7 7h.01M7 17h.01M11 7h6M11 17h6"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
 home:'<path d="M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
 layers:'<path d="m12 2 9 5-9 5-9-5 9-5Zm-9 10 9 5 9-5M3 17l9 5 9-5"/>',
 activity:'<path d="M2 12h4l3-8 4 16 3-8h6"/>',
 route:'<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h8a5 5 0 0 0 0-10h-5"/>',
 book:'<path d="M12 6c-3-2-7-2-10-1v15c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1ZM12 6v15"/>',
 radio:'<path d="M12 17v5m-4 0h8M12 3v2m-7-2a11 11 0 0 0 0 13m14-13a11 11 0 0 1 0 13M8 7a6 6 0 0 0 0 6m8-6a6 6 0 0 1 0 6"/><circle cx="12" cy="11" r="2"/>',
 flask:'<path d="M9 3h6m-5 0v6L4 20a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2L14 9V3M7 16h10"/>',
 building:'<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 21v-5h6v5M8 7h2m4 0h2M8 11h2m4 0h2"/>',
 store:'<path d="M3 10 5 3h14l2 7v3a3 3 0 0 1-5 2 3 3 0 0 1-4 0 3 3 0 0 1-4 0 3 3 0 0 1-5-2v-3ZM5 16v5h14v-5M3 10h18"/>',
 game:'<path d="M7 7h10a5 5 0 0 1 5 4l1 8a2 2 0 0 1-3 2l-4-3H8l-4 3a2 2 0 0 1-3-2l1-8a5 5 0 0 1 5-4ZM6 12h6m-3-3v6m8-3h.01m3 2h.01"/>',
 arrow:'<path d="M5 12h14m-7-7 7 7-7 7"/>',
 up:'<path d="M6 18 18 6M9 6h9v9"/>',
 right:'<path d="m9 18 6-6-6-6"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>',
 bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 10h18c0-2-3-3-3-10Zm-8 13h4"/>',
 menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
 close:'<path d="M5 5 19 19M19 5 5 19"/>',
 check:'<path d="m4 12 5 5L20 6"/>',
 shield:'<path d="M12 2 3 6v6c0 6 4 9 9 10 5-1 9-4 9-10V6l-9-4Zm-4 10 3 3 5-6"/>',
 wrench:'<path d="M14 7a6 6 0 0 1 8-4l-5 5 1 3 3 1a6 6 0 0 1-9 3l-8 8-3-3 8-8"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 3"/>',
 terminal:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m6 9 4 3-4 3m6 1h6"/>',
 spark:'<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z"/>',
 graduation:'<path d="m2 9 10-5 10 5-10 5L2 9Zm4 4v5c4 3 8 3 12 0v-5m4-4v9"/>',
 code:'<path d="m8 5-6 7 6 7m8-14 6 7-6 7"/>',
 down:'<path d="M12 4v16m-6-6 6 6 6-6"/>',
 lock:'<rect x="4" y="10" width="16" height="12" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'
};
function icon(name,size=21){return `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]||icons.spark}</svg>`;}
function esc(value){return String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));}
function route(p='home',id=''){if(p==='team')return './team/#/team';return p==='home'?'#/':p==='project'?'#/projects/'+id:'#/'+p;}
let ownProfile=null, profileClient=null, publicProfiles=[];
let sectionData=new Map();
const profileFields=[
 ['experience','Практика и опыт','С каких задач ты начинал и с чем работал','wrench'],
 ['skills','Навыки и технологии','Какими инструментами и технологиями пользуешься','code'],
 ['contribution','Что делаю в NODEFORA','Какие задачи берёшь на себя в команде','layers'],
 ['plans','Что хочу развивать','Какие задачи и направления тебе интересны','route']
];
const teamProfiles=[
 {id:'sergey', name:'Сергей Воробьёв', role:'Основатель и разработчик NODEFORA'},
 {id:'developer-2', name:'Владимир', previousName:'Разработчик 2', role:'Разработчик NODEFORA'},
 {id:'developer-3', name:'Илья', previousName:'Разработчик 3', role:'Разработчик NODEFORA'}
];
function page(){let bits=location.hash.replace(/^#\/?/,'').split('/'); if(bits[0]==='projects'&&projects.some(p=>p.id===bits[1]))return {name:'project',id:bits[1]}; return {name:['home','projects','updates','roadmap','about'].includes(bits[0])?bits[0]:'home', profile:bits[1]};}
function projectIcon(p,size=24){return icon(p.id==='telcore'?'radio':p.id==='testlab'?'flask':(p.id==='venueos'||p.id==='project-d4140e23-1ea8-4394-abd8-f617375a884e')?'store':p.id==='estaos'?'building':'game',size);}
function header(cur){return `<header class="header"><a class="brand" href="#/" aria-label="NODEFORA, главная"><span class="brand-symbol" aria-hidden="true">N<span>◢</span></span><span><b>NODEFORA</b><small>Engineering · Software · ${siteVersion}</small></span></a><nav class="nav ${mobileOpen?'open':''}" aria-label="Навигация">${menu.map(([id,title,ic])=>`<a class="${cur.name===id||(cur.name==='project'&&id==='projects')?'active':''}" href="${route(id)}">${icon(ic,18)}<span>${title}</span></a>`).join('')}</nav><div class="header-tools"><button aria-label="Открыть поиск" data-action="search">${icon('search')}</button><div class="notice-wrap"><button aria-label="Последние обновления" data-action="notice">${icon('bell')}<i></i></button>${noticeOpen?`<div class="notice-pop"><strong>Последние обновления</strong>${sortedUpdates().slice(0,2).map(u=>`<p>${esc(u.title)}</p>`).join('')}<a href="#/updates">Перейти в журнал →</a></div>`:''}</div><button class="hamburger" data-action="menu" aria-label="Меню">${icon(mobileOpen?'close':'menu')}</button></div></header>`}
function footer(){return `<footer><div class="footer-brand"><span class="brand-symbol">N</span><span><b>NODEFORA</b><small>Инженерные продукты для реальных задач</small></span></div><span>© ${almatyDate().slice(0,4)} NODEFORA · ${siteVersion} · Независимые разработки</span><a href="#/about">Об основателе ${icon('arrow',15)}</a></footer>`}
let publishedNotes=[], publicTeam=[];
const displayStages=new Map();
function sortedUpdates(){return [...publishedNotes,...updates].filter(u=>u.public&&projects.some(p=>p.id===u.project)).sort((a,b)=>b.date.localeCompare(a.date)||(Number(b.publicationOrder)||0)-(Number(a.publicationOrder)||0));}
function cardDescription(p){
 const description=String(p.description??'').replace(/\s+/g,' ').trim();
 if(description.length<=150)return description;
 if(p.id==='project-d4140e23-1ea8-4394-abd8-f617375a884e')return 'Программа лояльности VENUEOS: цифровая карта гостя, бонусы, QR-чек, Android и WEB.';
 const cut=description.slice(0,147).replace(/\s+\S*$/,'').trimEnd();
 return (cut||description.slice(0,147))+'…';
}
function card(p){return `<a class="project-card ${p.accent}" href="${route('project',p.id)}"><div class="project-decor"><span class="orb o1"></span><span class="orb o2"></span></div><div class="project-top"><span class="project-icon">${projectIcon(p,28)}</span><span class="project-stage">${esc(displayStages.get(p.id)??p.stage)}</span>${icon('up')}</div><h3>${esc(p.name)}</h3><p style="overflow-wrap:anywhere">${esc(cardDescription(p))}</p><div class="tags">${p.tags.map(tag=>`<span>${esc(tag)}</span>`).join('')}</div>${pricingFor(p.id)?'<span class="tariff-chip">Тарифы опубликованы</span>':''}</a>`}
function updateRow(u){let p=projects.find(p=>p.id===u.project);return `<article class="update-row"><span class="update-project-icon ${u.project}">${projectIcon(p)}</span><div class="update-main"><strong>${esc(u.title)}</strong><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(u.text)}</p>${globalThis.NODEFORA_RELEASE_MEDIA.patch(u.id,"./assets/screenshots/")}<div class="update-meta"><span>${esc(p.name)}</span><span>${esc(u.kind)}</span>${u.version?`<span>${esc(u.version)}</span>`:''}${u.author?`<span>${esc(u.author)}</span>`:''}</div></div><time datetime="${esc(u.date)}">${formatDate(u.date)}</time></article>`}
function releaseCard(r,open=false){return `<details class="release-card glass" ${open?'open':''}><summary class="release-summary"><span class="release-symbol">${icon(r.project==='venueos'?'store':r.project==='estaos'?'building':'flask',27)}</span><span class="release-title"><span class="release-label">${(projects.find(p=>p.id===r.project)?.name||r.project).toUpperCase()} ${r.channel.toUpperCase()} · ИСТОРИЯ ВЕРСИЙ</span><strong>${esc(r.title)}</strong><small>${esc(r.description)}</small></span><span class="release-stamp"><span class="release-badge">${esc(r.status || (r.current ? "Текущая версия" : "Архив"))}</span><time>${r.date?formatDate(r.date):'Дата не указана'}</time></span>${icon('right')}</summary><div class="release-details"><h3>Полный список изменений</h3><ul>${r.notes.map(note=>`<li>${icon('check',17)}<span>${esc(note)}</span></li>`).join('')}</ul><p class="release-footnote">Статус указан на дату записи. Планируемые возможности не являются реализованными. Патч-ноты NODEFORA обновляются вручную.</p></div></details>`}
function releasesPanel(open=true){return `<section class="release-section"><div class="release-heading"><span class="kicker">РЕЛИЗЫ И КАНДИДАТЫ НА ВЫПУСК</span><h2>Релизы TestLab</h2><p>Текущая версия TestLab Web — v3.2.7 от 12.11.2026: обучающие игры, командные расследования и обновлённый интерфейс. Предыдущие Web v2.2.2, v2.2.1, v2.1.0 RC и v2.0.2 сохранены; Mobile v1.5.0 — отдельная ветка.</p></div><div class="release-cards">${releases.filter(r=>r.project==='testlab').map((r,i)=>releaseCard(r,open&&i===0)).join('')}</div></section>`}
function miniRoadmap(){let m=milestones.filter(m=>m.project==='telcore').slice(0,4);return `<section class="glass roadmap-mini"><div class="section-heading compact"><h2>${icon('route')} Roadmap</h2><a href="#/roadmap">Открыть ${icon('arrow',16)}</a></div><div class="roadmap-mini-content"><div class="route-art"><span class="route-track"></span><span class="route-pin p1"></span><span class="route-pin p2"></span><span class="route-flag">⚑</span></div><div><p class="eyebrow">Ближайшая цель</p><h3>Бета TELCORE</h3>${m.map(a=>`<div class="mini-step">${a.done?icon('check',16):'<span class="empty-step"></span>'}<span>${esc(a.title)}</span></div>`).join('')}</div></div></section>`}
function teamOverview(projectId){
 const listed=projects.filter(p=>!projectId||p.id===projectId);
 return `<section class="glass updates-preview section-block"><div class="section-heading compact"><h2>${projectId?'Команда проекта':'Наша команда'}</h2><a class="btn outline" href="./team/#/team">Вход</a></div>
 ${projectId?'':'<p>Мы работаем втроём.</p>'}
 <div class="status-list">${listed.map(p=>{
  const entries=publicTeam.filter(entry=>entry.project_slug===p.id);
  if(!entries.length)return '';
  const leads=entries.filter(entry=>entry.leads_project);
  const participants=entries.filter(entry=>!entry.leads_project);
  return `<a class="status-item" href="${route('project',p.id)}"><span class="status-icon ${p.accent}">${projectIcon(p,20)}</span><span><b>${esc(p.name)}</b>${leads.length?`<small>${leads.length>1?'Ведут проект':'Ведёт проект'} · ${leads.map(entry=>esc(entry.display_name)).join(', ')}</small>`:''}${participants.length?`<small>Участвуют · ${participants.map(entry=>esc(entry.display_name)).join(', ')}</small>`:''}</span></a>`;
 }).join('')}</div></section>`;
}
async function loadPublicWorkspace(){
 const base='https://bzpfoasmyieiuwaxevnt.supabase.co/rest/v1/';
 const headers={apikey:'sb_publishable_V3qbfr4RXyp1upEKoOePPQ_pkd8i24x'};
 async function read(path){
  const response=await fetch(base+path,{headers});
  if(!response.ok)throw new Error('HTTP '+response.status);
  return response.json();
 }
 const results=await Promise.allSettled([
  read('nodefora_patch_notes?select=id,project_slug,version,title,body,author_name,release_date,publication_order&order=release_date.desc,publication_order.desc&limit=100'),
  read('rpc/nodefora_public_project_team'),
  read('nodefora_project_status?select=project_slug,version,stage'),
  read('rpc/nodefora_public_profiles'),
  read('rpc/nodefora_profile_sections'),
  read('rpc/nodefora_public_catalog')
 ]);
 if(results[5].status==='fulfilled'){
  const catalog=new Map(results[5].value.map(row=>[row.slug,row]));
  const known=new Map(originalProjects.map(p=>[p.id,p]));
  const ordered=[...originalProjects.map(p=>p.id),...catalog.keys()].filter((id,i,ids)=>catalog.has(id)&&ids.indexOf(id)===i);
  projects=ordered.map(id=>{
   const row=catalog.get(id), existing=known.get(id);
   return {...(existing??{id,category:'Разработка',stage:'В работе',tags:[],accent:'cyan'}),
    name:row.name,description:row.description||existing?.description||'',
    detail:row.description||existing?.detail||''};
  });
 }
 if(results[0].status==='fulfilled')publishedNotes=results[0].value.filter(n=>projects.some(p=>p.id===n.project_slug)).map(n=>({
  id:n.id,project:n.project_slug,date:n.release_date,publicationOrder:n.publication_order,title:n.title,text:n.body,
  version:n.version,author:n.author_name,kind:'Разработка',public:true
 }));
 if(results[1].status==='fulfilled')publicTeam=results[1].value;
 if(results[2].status==='fulfilled')for(const row of results[2].value)displayStages.set(row.project_slug,row.version+' · '+row.stage);
 if(results[3].status==='fulfilled')publicProfiles=results[3].value;
 if(results[4].status==='fulfilled')sectionData=new Map(results[4].value.map(row=>[row.slug,row.sections]));
 if(!document.querySelector('#profile-editor[open]'))render();
}

function home(){return `<section class="dashboard-grid"><div class="hero glass"><div class="hero-photo" aria-hidden="true"></div><div class="hero-shade"></div><div class="hero-content"><span class="kicker">НЕЗАВИСИМАЯ ЛАБОРАТОРИЯ ИНЖЕНЕРНЫХ РЕШЕНИЙ</span><h1>От идей<br>к реальным<br><em>продуктам</em></h1><p>Разработка программных продуктов, автоматизация процессов, телеком, обучение и эксперименты в единой экосистеме NODEFORA.</p><div class="hero-actions"><a class="btn primary" href="#/projects">${icon('spark',17)} Изучить проекты ${icon('arrow',16)}</a><a class="btn outline" href="#/updates">${icon('book',17)} Последние обновления</a></div></div></div><aside class="sidebar"><section class="glass status-card"><div class="section-heading compact"><h2>Статус разработки</h2><span class="live-pill">● В РАБОТЕ</span></div><div class="status-caption">${icon('activity',27)}<div><strong>${projects.length} направлений</strong><span>Развиваются независимо</span></div></div><div class="status-list">${projects.map(p=>`<a class="status-item" href="${route('project',p.id)}"><span class="status-icon ${p.accent}">${projectIcon(p,20)}</span><span><b>${esc(p.name)}</b><small>${esc(displayStages.get(p.id)??p.stage)}</small></span>${icon('right',16)}</a>`).join('')}</div></section><section class="glass activity-card"><div class="section-heading compact"><h2>${icon('code',20)} Лента разработки</h2></div><div class="activity-timeline">${sortedUpdates().slice(0,3).map(u=>`<div class="activity-entry"><time>${formatDate(u.date)}</time><strong>${esc(u.title)}</strong></div>`).join('')}</div><a class="activity-link" href="#/updates">Вся активность ${icon('arrow',17)}</a></section></aside></section><section class="section-block"><div class="section-heading"><h2>Мои продукты</h2><a href="#/projects">Все продукты ${icon('arrow',17)}</a></div><div class="project-grid">${projects.map(card).join('')}</div></section><div class="bottom-grid"><section class="glass updates-preview"><div class="section-heading compact"><h2>Последние обновления</h2><a href="#/updates">Все патч-ноты ${icon('arrow',16)}</a></div>${siteRelease()}${sortedUpdates().slice(0,3).map(updateRow).join('')}</section>${miniRoadmap()}</div>${teamOverview()}<section class="expertise">${[['code','Разработка','Программные продукты'],['layers','Автоматизация','Процессы и системы'],['radio','Телеком','Сетевая инфраструктура'],['graduation','Обучение','Инструменты знаний'],['game','Эксперименты','Игры и прототипы']].map(([ic,name,desc])=>`<div>${icon(ic,39)}<strong>${name}</strong><span>${desc}</span></div>`).join('')}</section></section>`}
function projectsPage(){return `<section class="inner-page"><div class="page-title"><span class="kicker">ПРОДУКТЫ NODEFORA</span><h1>Мои продукты<span class="accent-dot">.</span></h1><p>Инженерные продукты: телекоммуникации, образование, автоматизация заведений, лояльность и другие направления.</p></div><div class="project-grid roomy">${projects.map(card).join('')}</div></section>`}
function releaseGallery(id){
 const gallery=globalThis.NODEFORA_RELEASE_MEDIA.project(id,'./assets/screenshots/');
 if(!gallery)return '';
 const loyalty=id==='project-d4140e23-1ea8-4394-abd8-f617375a884e';
 return `<section class="glass detail-section section-block" aria-label="Интерфейсы продукта"><div class="section-heading compact"><h2>${loyalty?'VENUEOS Loyalty · интерфейсы':'VENUEOS · интерфейсы'}</h2></div><p>${loyalty?'Android: утверждённое направление дизайна. WEB: предпросмотр актуального HTML-интерфейса с демонстрационными данными; Android 0.2.0 Beta пока не собран.':'Office и редактор чеков — скриншоты 2.0.1 Beta с тестового стенда; интерфейс Office сохранён в 2.0.2. Новые экраны гостевого WEB показаны на демонстрационных данных из исходного HTML.'} Нажмите на изображение, чтобы открыть его в полном размере.</p>${gallery}</section>`;
}
function developmentNotice(id){
 if(id!=='telcore')return '';
 return `<section class="glass dev-callout section-block" aria-label="Новый модуль TELCORE в разработке"><span class="dev-callout-icon">${icon('layers',25)}</span><div><span class="dev-badge">В РАЗРАБОТКЕ</span><h2>Управление региональными складами</h2><p>Разрабатывается складской модуль: отдельный склад в каждом регионе под управлением диспетчера, учёт остатков, выдача и возврат материалов бригадам. Планируется связать резервирование и фактические затраты материалов со складом при выполнении ПИР и СМР.</p><p>Модуль ещё не выпущен и не входит в перечень подтверждённых рабочих функций.</p></div></section>`;
}
function projectPage(id){const p=projects.find(p=>p.id===id),items=workItems.filter(w=>w.project===id),pu=sortedUpdates().filter(u=>u.project===id),ms=milestones.filter(m=>m.project===id);if(!p)return home();const labels=[['done','Выполнено'],['doing','В работе'],['planned','Планируется'],['history','История']];const counts=Object.fromEntries(labels.slice(0,3).map(([status])=>[status,items.filter(x=>x.status===status).length]));return `<section class="inner-page"><a class="back-link" href="#/projects">← Все проекты</a><div class="project-hero glass ${p.accent}"><span class="big-icon">${projectIcon(p,50)}</span><div><span class="kicker">${esc(p.category)}</span><h1>${esc(p.name)}</h1><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(p.detail)}</p><div class="tags">${p.tags.map(t=>`<span>${esc(t)}</span>`).join('')}</div><span class="project-state">● ${esc(displayStages.get(p.id)??p.stage)}</span>${pricingFor(id)?'<div class="project-price-action"><button class="btn primary" data-action="show-tariffs">Смотреть тарифы ↓</button></div>':''}</div></div>${tariffSection(id,esc,icon)}${developmentNotice(id)}${releaseGallery(id)}${id==='testlab'?releasesPanel(true):['estaos','venueos','project-d4140e23-1ea8-4394-abd8-f617375a884e'].includes(id)?`<section class="release-section"><div class="release-heading"><span class="kicker">ИСТОРИЯ РАЗРАБОТКИ</span><h2>Патч-ноты ${esc(p.name)}</h2><p>Последнее обновление и история предыдущих версий.</p></div>${pu.length?`<div class="glass updates-list">${updateRow(pu[0])}</div>`:''}<div class="release-cards">${releases.filter(r=>r.project===id).map((r,i)=>releaseCard(r,i===0)).join('')}</div></section>`:''}<section class="glass work-dashboard"><div class="work-header"><div><span class="kicker">ПРОЗРАЧНАЯ РАЗРАБОТКА</span><h2>Что сделано по ${esc(p.name)}</h2><p>Подробные выполненные работы, текущие задачи и планы. Выполненная работа не гарантирует финальную проверку всего продукта.</p></div><div class="work-version"><span>Версия / этап</span><strong>${esc(displayStages.get(id)??versionInfo[id]?.label??p.stage)}</strong><small>${esc(versionInfo[id]?.note??'')}</small></div></div><div class="work-summary">${[['done','check','Выполнено'],['doing','wrench','В работе'],['planned','route','Планируется']].map(([id,ic,t])=>`<button data-work="${id}" class="${activeWorkTab===id?'selected':''}">${icon(ic,20)}<strong>${counts[id]}</strong><span>${t}</span></button>`).join('')}</div><div class="work-tabs" role="tablist" aria-label="Типы работ">${labels.map(([id,t])=>`<button data-work="${id}" class="${activeWorkTab===id?'active':''}" role="tab" aria-selected="${activeWorkTab===id}">${t} · ${id==='history'?pu.length:counts[id]}</button>`).join('')}</div><div class="work-items">${activeWorkTab==='history'?(pu.length?pu.map(updateRow).join(''):'<p class="muted">Пока нет опубликованных записей.</p>'):(items.filter(w=>w.status===activeWorkTab).map(w=>`<article class="work-item"><span class="work-item-mark ${w.status}">${icon(w.status==='done'?'check':w.status==='doing'?'wrench':'route',17)}</span><div><span class="work-group">${esc(w.group)}</span><h3>${esc(w.title)}</h3><p>${esc(w.detail)}</p></div></article>`).join('')||'<p class="muted">Задач в этой категории пока нет.</p>')}</div><p class="work-disclaimer">${icon('shield',17)} Статусы отражают историю разработки, а не завершение всех испытаний.</p></section><div class="detail-columns"><section class="glass detail-section"><h2>${icon('route')} Основные этапы</h2>${ms.map(m=>`<div class="roadmap-list-item"><span class="${m.done?'done-mark':'open-mark'}">${m.done?icon('check',15):''}</span><div><strong>${esc(m.title)}</strong><p>${esc(m.description)}</p></div></div>`).join('')}</section><section class="glass detail-section"><h2>${icon('bell')} Последние записи</h2>${pu.length?pu.map(updateRow).join(''):'<p class="muted">Пока нет публичных записей.</p>'}</section></div></section>`}
function siteRelease(){return `<article class="update-row"><span class="update-project-icon">${icon('code')}</span><div class="update-main"><strong>NODEFORA ${siteVersion} — личные кабинеты и центр лицензий</strong><p>Добавлены персональные кабинеты разработчиков, отдельный центр управления лицензиями, карточки клиентов и тарифов, выдача, продление, приостановка и отзыв ключей, учёт установок и журнал действий. Управление лицензиями доступно только ведущим конкретного проекта; поддерживаются несколько равноправных ведущих. Серверные права проверены на действующей базе. Подключение самих приложений к центру лицензирования выполняется отдельным этапом.</p><div class="update-meta"><span>NODEFORA</span><span>Релиз сайта</span><span>${siteVersion}</span><span>Сергей Воробьёв</span></div></div><time datetime="2026-12-27">27.12.2026</time></article>`}
function updatesPage(){let filtered=sortedUpdates().filter(u=>(filterProject==='all'||u.project===filterProject)&&(filterKind==='all'||u.kind===filterKind));return `<section class="inner-page"><div class="page-title"><span class="kicker">ИСТОРИЯ РАЗВИТИЯ</span><h1>Журнал обновлений<span class="accent-dot">.</span></h1><p>Релизы, кандидаты на выпуск и рабочие заметки. У Web TestLab и Android — разные ветки версий.</p></div>${releasesPanel(true)}<div class="filter-row"><label>Проект<select data-filter="project"><option value="all">Все проекты</option>${projects.map(p=>`<option value="${p.id}" ${filterProject===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label><label>Тип<select data-filter="kind"><option value="all">Все типы</option>${['Разработка','Исправление','Тестирование','Релиз'].map(k=>`<option value="${k}" ${filterKind===k?'selected':''}>${k}</option>`).join('')}</select></label><span class="result-count">Записей: ${filtered.length}</span></div><div class="glass updates-list">${filterProject==='all'&&(filterKind==='all'||filterKind==='Релиз')?siteRelease():''}${filtered.length?filtered.map(updateRow).join(''):'<div class="empty">Записей не найдено.</div>'}</div><p class="data-note">${icon('shield',17)} NODEFORA хранит подтверждённые описания релизов в файлах сайта. Прямая автоматическая синхронизация с закрытой базой TestLab пока не настроена.</p></section>`}
function roadmapPage(){return `<section class="inner-page"><div class="page-title"><span class="kicker">ПЛАН И ВЕХИ</span><h1>Дорожная карта<span class="accent-dot">.</span></h1><p>Выполненные и будущие этапы разработки по каждому продукту.</p></div><div class="tabs">${projects.map(p=>`<button data-roadmap="${p.id}" class="${activeRoadmap===p.id?'active':''}">${projectIcon(p,18)} ${esc(p.name)}</button>`).join('')}</div><div class="glass roadmap-full">${milestones.filter(m=>m.project===activeRoadmap).map((m,i)=>`<div class="roadmap-node"><span class="roadmap-number ${m.done?'complete':''}">${m.done?icon('check',17):String(i+1).padStart(2,'0')}</span><div><span class="node-label">${m.done?'Реализовано':'Предстоит / проверяется'}</span><h3>${esc(m.title)}</h3><p>${esc(m.description)}</p></div></div>`).join('')}</div></section>`}
const career=[
['ПОЛЕВЫЕ РАБОТЫ','Когда проблема находится не в отчёте, а на объекте','Я работал с оборудованием и линиями связи: подключал и обслуживал абонентов, занимался оптикой, поиском неисправностей и восстановлением работоспособности сети. На выездах особенно заметно, насколько важно быстро получать точную информацию, понимать историю заявки и иметь связь с теми, кто координирует работы.','radio'],
['ИНЖЕНЕРНАЯ ПРАКТИКА','От отдельных задач — к организации процессов','Со временем к работе руками добавились настройка сетевого оборудования, контроль качества, техническая документация, координация бригад и приёмка выполненных работ. Я видел, как даже сильной команде мешают разрозненные таблицы, несвоевременные данные и неудобные инструменты отчётности.','wrench'],
['ОФИС И ОБУЧЕНИЕ','Увидеть всю картину целиком','В офисной работе и техническом обучении я столкнулся с другой стороной тех же проблем: диспетчеризация, отчёты, контроль задач, подготовка специалистов и оценка их знаний. Стало очевидно, что существующие программы не всегда дают руководителю, тренеру и исполнителю одну понятную картину.','graduation'],
['СОБСТВЕННЫЕ ПРОДУКТЫ','От наблюдений — к разработке решений','Именно поэтому я начал создавать свои платформы. Не ради ещё одного красивого интерфейса, а чтобы собрать необходимые инструменты в одном месте и сделать сложные рабочие процессы понятнее — в телекоме, обучении, управлении заведениями и недвижимостью.','code']
];
const philosophy=[['telcore','Не хватало актуальной информации и удобных инструментов для отчётов и работы с бригадами.','Единая система диспетчеризации, контроля и выполнения заявок.'],['testlab','Существующие решения не давали достаточно полной картины знаний специалистов.','Более содержательное тестирование и аналитика образовательных результатов.'],['venueos','Управление заведениями требует разрозненных систем с неполным набором функций.','Единая платформа для ключевых процессов заведения.'],['telekompolia','Новому поколению специалистов нужны более вовлекающие форматы обучения.','Практика и обучение через инженерный игровой симулятор.'],['estaos','Для управления бизнес-центром нужны согласованные данные о помещениях и связанных процессах.','Единое локальное пространство управления коммерческой недвижимостью.']];
function teamProfilePage(profileId){
 const profiles=teamProfiles.map(member=>{
  const saved=publicProfiles.find(entry=>entry.slug===member.id);
  return saved?{...member,name:saved.display_name,bio:saved.bio}:member;
 });
 const profile=profiles.find(member=>member.id===profileId)??profiles[0];
 const editor=ownProfile?.slug===profile.id?
  '<button class="btn outline" data-action="edit-profile">Редактировать профиль</button>':
  ownProfile?'':'<a class="btn outline" href="./team/#/team">Войти в кабинет</a>';
 const bio=profile.bio?'<p class="about-lead" style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(profile.bio)+'</p>':'';

 const tabs=`<div class="section-heading"><h1>Наша команда</h1></div>
 <nav class="hero-actions" aria-label="Профили разработчиков" style="margin-bottom:20px">${profiles.map(member=>
 `<a href="#/about/${member.id}" class="btn ${member===profile?'primary':'outline'}"${member===profile?' aria-current="page"':''}>${esc(member.name)}</a>`).join('')}</nav>`;
 const projectLinks=publicTeam.filter(entry=>(entry.display_name===profile.name||entry.display_name===profile.previousName)).map(entry=>{
  const project=projects.find(item=>item.id===entry.project_slug);
  return project?`<a class="status-item" href="${route('project',project.id)}"><span class="status-icon ${project.accent}">${projectIcon(project,20)}</span><span><b>${esc(project.name)}</b><small>${entry.leads_project?'Ведёт проект':'Участвует в проекте'}</small></span></a>`:'';
 }).join('');
 const portfolio=projectLinks?`<section class="glass updates-preview section-block"><div class="section-heading compact"><h2>Проекты</h2></div><div class="status-list">${projectLinks}</div></section>`:'';
 const fields=sectionData.get(profile.id)??{};
 const cards=profileFields.filter(([key])=>fields[key]).map(([key,label,,symbol])=>
  `<article class="career-node glass"><div class="career-rail"><span class="career-icon">${icon(symbol,20)}</span><span class="career-line"></span></div><div class="career-copy"><h3>${label}</h3><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(fields[key])}</p></div></article>`).join('');
 const experience=cards?`<section class="about-section"><div class="about-section-heading"><h2>Опыт и работа в команде</h2></div><div class="career-timeline">${cards}</div></section>`:'';
 if(profile.id==='sergey')return aboutPage(tabs).replace(/<\/section>\s*$/, (bio||editor?'<section class="glass updates-preview section-block"><h2>О себе</h2>'+bio+editor+'</section>':'')+experience+portfolio+"</section>");
 return `<section class="inner-page about-page">${tabs}<div class="about-intro glass"><div><span class="kicker">${esc(profile.role)}</span><h1>${esc(profile.name)}</h1>${bio}<div class="about-cta">${editor}</div></div><div class="about-intro-symbol">${icon('terminal',84)}</div></div>${experience}${portfolio}</section>`;
}
function aboutPage(tabs='',portfolio=''){return `<section class="inner-page about-page">${tabs}<div class="about-intro glass"><div><span class="kicker">СЕРГЕЙ ВОРОБЬЁВ · ОСНОВАТЕЛЬ NODEFORA</span><h1>Я видел эти задачи<br><em>по обе стороны процесса.</em></h1><p class="about-lead">Сначала — на выездах, рядом с оборудованием, кабелем и реальными неисправностями. Затем — в инженерной, организационной и офисной работе: с заявками, отчётами, бригадами и обучением специалистов. Именно этот опыт показал мне, каких инструментов на самом деле не хватает.</p><div class="about-cta"><a class="btn primary" href="#history">Мой опыт ${icon('down',17)}</a><a class="btn outline" href="#why-products">Как появились продукты ${icon('arrow',17)}</a></div></div><div class="about-intro-symbol">${icon('terminal',84)}<span>FIELD EXPERIENCE<br>→ DIGITAL PRODUCTS</span></div></div><section class="about-section" id="history"><div class="about-section-heading"><span class="kicker">01 / ПРАКТИКА И ОПЫТ</span><h2>От полевых работ до системного взгляда</h2><p>Это не перечень моих работодателей и должностей. Это опыт, из которого вырос мой подход к разработке.</p></div><div class="career-timeline">${career.map(([phase,title,desc,ic])=>`<article class="career-node glass"><div class="career-rail"><span class="career-icon">${icon(ic,20)}</span><span class="career-line"></span></div><div class="career-copy"><span class="career-year">${phase}</span><h3>${title}</h3><p>${desc}</p></div></article>`).join('')}</div></section><section class="glass philosophy" style="margin-top:35px">${icon('spark',32)}<div><span class="kicker">02 / ПОВОРОТНЫЙ МОМЕНТ</span><h2>А что, если нужные инструменты создать самому?</h2><p>В работе постоянно повторялась одна ситуация: информации не хватает, отчётность занимает слишком много времени, а разные программы решают только отдельные части задачи. Вместо того чтобы мириться с этими ограничениями, я решил проектировать собственные решения на основе того, как люди действительно работают.</p></div></section><section class="about-section" id="why-products"><div class="about-section-heading"><span class="kicker">03 / ИДЕИ, РОЖДЁННЫЕ ИЗ ПРАКТИКИ</span><h2>Пять направлений — пять задач для разработки</h2><p>TELCORE вырос из задач инженеров и бригад. TestLab — из потребности точнее понимать знания специалистов. Телекомполия — из идеи учиться через практику и игру. VenueOS — из желания объединить возможности управления заведением в одной удобной системе. ESTAOS — из задачи объединить управление коммерческой недвижимостью в локальной системе.</p></div><div class="why-grid">${philosophy.map(([id,problem,goal],i)=>{let p=projects.find(p=>p.id===id);return `<a href="${route('project',id)}" class="why-card glass ${p.accent}"><div class="why-head"><span class="why-icon">${projectIcon(p,26)}</span><span class="why-number">0${i+1}</span></div><h3>${esc(p.name)}</h3><div class="why-label">ЧЕГО НЕ ХВАТАЛО</div><p>${esc(problem)}</p><div class="why-transition">${icon('down',17)} ЧТО Я ХОЧУ СОЗДАТЬ</div><strong>${esc(goal)}</strong><span class="why-open">Подробнее о продукте ${icon('up',15)}</span></a>`}).join('')}</div></section><section class="glass philosophy">${icon('spark',32)}<div><span class="kicker">04 / ПРИНЦИП NODEFORA</span><h2>От реальной проблемы — к работающему инструменту</h2><p>Я хочу, чтобы разработки не оставались только идеями. Поэтому здесь открыто показываю выполненную работу, возможности продуктов, историю обновлений и дальнейшие планы — без выдуманных достижений и процентов готовности.</p><a class="btn primary" href="#/projects">Посмотреть проекты ${icon('arrow',17)}</a></div></section></section>`}
function editOwnProfile(){
 if(!profileClient||!ownProfile)return;
 const editor=document.createElement('dialog');
 editor.id='profile-editor';
 editor.className='glass';
 editor.style.cssText='width:min(96vw,560px);padding:24px;color:#eef8f8;background:#102c31;max-height:90vh;overflow:auto';
 editor.innerHTML=`<form><h2>Редактировать профиль</h2>
 <label style="display:block;margin:12px 0">Имя на сайте<input style="display:block;width:100%" name="name" required maxlength="100" value="${esc(ownProfile.display_name)}"></label>
 <label style="display:block;margin:12px 0">О себе<textarea style="display:block;width:100%" name="bio" rows="6" maxlength="2000">${esc(ownProfile.bio)}</textarea></label>
 ${profileFields.map(([key,label,hint])=>`<label style="display:block;margin:12px 0">${label}<textarea style="display:block;width:100%" name="${key}" rows="3" maxlength="1500" placeholder="${esc(hint)}">${esc(sectionData.get(ownProfile.slug)?.[key]??'')}</textarea></label>`).join('')}
 <p role="status"></p><div class="hero-actions"><button class="btn primary">Сохранить</button><button type="button" class="btn outline">Закрыть</button></div></form>`;
 document.body.append(editor);
 editor.addEventListener('close',()=>editor.remove(),{once:true});
 const form=editor.querySelector('form');
 form.querySelector('[type=button]').onclick=()=>editor.close();
 form.onsubmit=async event=>{
  event.preventDefault();
  const button=form.querySelector('button');
  const status=form.querySelector('[role=status]');
  const fields=new FormData(form);
  const name=fields.get('name').trim(), bio=fields.get('bio').trim();
  if(!name){status.textContent='Укажи имя.';return}
  button.disabled=true;
  const sections=Object.fromEntries(profileFields.map(([key])=>[key,fields.get(key).trim()]));
  const result=await profileClient.rpc('nodefora_save_profile_sections',{p_name:name,p_bio:bio,p_sections:sections});
  if(result.error){status.textContent='Сохранить не удалось. '+result.error.message;button.disabled=false;return}
  ownProfile={...ownProfile,display_name:name,bio};
  sectionData.set(ownProfile.slug,sections);
  editor.close();
  await loadPublicWorkspace();
 };
 editor.showModal();
}
async function loadOwnProfile(){
 if(!globalThis.supabase)return;
 profileClient=globalThis.supabase.createClient(
  'https://bzpfoasmyieiuwaxevnt.supabase.co',
  'sb_publishable_V3qbfr4RXyp1upEKoOePPQ_pkd8i24x',
  {auth:{detectSessionInUrl:false}}
 );
 const {data}=await profileClient.auth.getSession();
 if(!data?.session)return;
 const profile=await profileClient.rpc('nodefora_my_profile');
 ownProfile=profile.data?.[0]??null;
 if(page().name==='about')render();
}
function searchModal(){return `<div class="modal-backdrop" id="search-backdrop"><div class="search-modal" role="dialog" aria-modal="true" aria-label="Поиск по продуктам"><div class="search-box">${icon('search')}<input autofocus id="search-input" placeholder="Найти проект…" value=""><button data-action="close-search" aria-label="Закрыть">${icon('close')}</button></div><div class="search-results" id="search-results">${projects.map(p=>`<a href="${route('project',p.id)}"><span class="status-icon ${p.accent}">${projectIcon(p,19)}</span><div><strong>${esc(p.name)}</strong><small>${esc(p.description)}</small></div>${icon('up',17)}</a>`).join('')}</div></div></div>`}
function render(){let cur=page();let body=cur.name==='home'?home():cur.name==='projects'?projectsPage():cur.name==='project'?projectPage(cur.id):cur.name==='updates'?updatesPage():cur.name==='roadmap'?roadmapPage():teamProfilePage(cur.profile);root.innerHTML=`<div class="app-shell">${winterHeader(header(cur))}<main>${body}${cur.name==='project'?teamOverview(cur.id):''}</main>${footer()}</div>${searchOpen?searchModal():''}`;mountWinter();if(searchOpen)document.getElementById('search-input')?.focus();}
function navigate(){mobileOpen=false;noticeOpen=false;searchOpen=false;activeWorkTab='done';window.scrollTo(0,0);render(); if(location.hash==='#history'||location.hash==='#why-products'){location.hash='#/about';}}
window.addEventListener('hashchange',()=>{if(location.hash==='#history'||location.hash==='#why-products'){document.getElementById(location.hash.slice(1))?.scrollIntoView({behavior:'smooth'});return;}navigate()});
document.addEventListener('click',e=>{const a=e.target.closest('[data-action]');if(a){const act=a.dataset.action;if(act==='edit-profile')editOwnProfile();if(act==='show-tariffs')document.getElementById('published-tariffs')?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});if(act==='search'){searchOpen=true;render()}if(act==='close-search'){searchOpen=false;render()}if(act==='notice'){noticeOpen=!noticeOpen;render()}if(act==='menu'){mobileOpen=!mobileOpen;render()}return;}const work=e.target.closest('[data-work]');if(work){activeWorkTab=work.dataset.work;render();return;}const map=e.target.closest('[data-roadmap]');if(map){activeRoadmap=map.dataset.roadmap;render();return;}if(e.target.id==='search-backdrop'){searchOpen=false;render();}});
document.addEventListener('change',e=>{if(e.target.dataset.filter){if(e.target.dataset.filter==='project')filterProject=e.target.value;else filterKind=e.target.value;render();}});
document.addEventListener('input',e=>{if(e.target.id==='search-input'){let q=e.target.value.toLocaleLowerCase('ru');document.getElementById('search-results').innerHTML=projects.filter(p=>(p.name+' '+p.description).toLocaleLowerCase('ru').includes(q)).map(p=>`<a href="${route('project',p.id)}"><span class="status-icon ${p.accent}">${projectIcon(p,19)}</span><div><strong>${esc(p.name)}</strong><small>${esc(p.description)}</small></div>${icon('up',17)}</a>`).join('')||'<p class="muted">Ничего не найдено.</p>';}});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&searchOpen){searchOpen=false;render()}});
render();

loadPublicWorkspace();

const profileSdk=document.createElement('script');
profileSdk.src='./team/vendor/supabase.js';
profileSdk.onload=()=>{void loadOwnProfile()};
document.head.append(profileSdk);


