// Release attachments keyed by immutable patch-note IDs. Renaming a project or
// changing the release date/version in the editor will not detach its gallery.
const venueOffice = ['venueos-office.svg','Office · 2.0.1 Beta','Скриншот Office на тестовом стенде; интерфейс сохранён в 2.0.2.'];
const venueEditor = ['venueos-editor.svg','Редактор чеков · 2.0.1 Beta','Скриншот редактора печатных форм; интерфейс сохранён в 2.0.2.'];
const venueLoyalty = ['venueos-loyalty.svg','Loyalty Office · 2.0.1 Beta','Скриншот администрирования бонусной программы.'];
const venueGuest = ['venueos-guest.svg','Гостевой WEB · 2.0.1 Beta','Скриншот предыдущей версии на демонстрационных данных.'];
const webLogin = ['loyalty-web-login.svg','WEB 2.0.2 · вход','Предпросмотр из исходного HTML, без подключения к серверу.'];
const webAccount = ['loyalty-web-account.svg','WEB 2.0.2 · личный кабинет','Предпросмотр из исходного HTML с демонстрационным балансом и историей.'];
const androidDesign = ['loyalty-android-design.webp','Android · Spatial Experience','Утверждённая дизайн-концепция; не скриншот APK. Показаны демонстрационные данные и целевые возможности.'];
const releaseMediaById = Object.freeze({
 'f4b9f71d-f0f0-49de-ac1c-03842bddf4ec':[venueOffice,venueEditor,venueLoyalty,webAccount],
 '9f6a9b9a-a718-4750-9587-180ef3273681':[venueOffice,venueEditor,venueLoyalty,venueGuest],
 '4e38b30f-5fef-4521-8575-4444d0938989':[androidDesign,webLogin,webAccount],
 'd057c341-da36-485f-9eb9-dbdc4a5fc828':[androidDesign]
});
const releaseMediaProjects=Object.freeze({
 'venueos':[venueOffice,venueEditor,venueLoyalty,venueGuest,webLogin,webAccount],
 'project-d4140e23-1ea8-4394-abd8-f617375a884e':[androidDesign,webLogin,webAccount]
});
function releaseMediaMarkup(items,base,compact){
 if(!items?.length)return '';
 return '<div class="release-media'+(compact?' release-media-compact':'')+'" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,'+(compact?'135':'270')+'px),1fr));gap:'+(compact?'9':'16')+'px;margin-top:14px">'+items.map(([file,title,description])=>
 '<figure style="margin:0;min-width:0;padding:'+(compact?'7':'12')+'px;border:1px solid rgba(148,163,184,.28);border-radius:12px"><a href="'+base+file+'" target="_blank" rel="noopener noreferrer" aria-label="Открыть: '+title+'"><img src="'+base+file+'" alt="'+title+'" loading="lazy" style="display:block;width:100%;height:'+(compact?'clamp(115px,20vw,170px)':'clamp(235px,36vw,390px)')+';object-fit:contain;background:#111827;border-radius:7px"></a><figcaption style="margin-top:8px"><strong style="display:block;font-size:'+(compact?'12':'15')+'px;overflow-wrap:anywhere">'+title+'</strong><small style="display:block;font-size:12px;line-height:1.4;margin-top:4px;overflow-wrap:anywhere">'+description+'</small></figcaption></figure>').join('')+'</div>';
}
globalThis.NODEFORA_RELEASE_MEDIA=Object.freeze({
 patch:(id,base)=>releaseMediaMarkup(releaseMediaById[id],base,true),
 project:(id,base)=>releaseMediaMarkup(releaseMediaProjects[id],base,false)
});
