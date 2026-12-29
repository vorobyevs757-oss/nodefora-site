// Public pricing is opt-in. Internal license-plan records are never exposed here.
export const publicTariffs = Object.freeze({
  telcore: {
    published: true,
    product: 'TELCORE',
    currency: 'KZT',
    terms: [3, 6, 12],
    trialDays: 14,
    graceDays: 7,
    promo: { percent: 30, expires: '2027-01-05', label: 'Новогодний предзаказ' },
    plans: [
      { name: 'CLOUD', title: 'Облачная версия', price: 29900, description: 'Размещение на облачной инфраструктуре TELCORE.', features: ['Доступ к платформе через интернет', 'Веб-кабинеты и TELCORE Crew', 'Управление заявками и бригадами'] },
      { name: 'LOCAL', title: 'Локальная версия', price: 19900, description: 'Развёртывание на собственной инфраструктуре компании.', features: ['Размещение на сервере заказчика', 'Веб-кабинеты и TELCORE Crew', 'Управление заявками и бригадами'] }
    ]
  }
});

export function almatyDate(now=new Date()) {
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Almaty',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(p=>[p.type,p.value]));
  return parts.year+'-'+parts.month+'-'+parts.day;
}
export function pricingFor(id, now=new Date()) {
  const tariff=Object.prototype.hasOwnProperty.call(publicTariffs,id)?publicTariffs[id]:null;
  if(!tariff?.published||!tariff.plans.length)return null;
  const promoActive=Boolean(tariff.promo&&almatyDate(now)<=tariff.promo.expires);
  return {...tariff,promoActive,plans:tariff.plans.map(p=>({...p,offer:promoActive?Math.round(p.price*(100-tariff.promo.percent)/100):p.price}))};
}
const money=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0}).format(n)+' ₸';
export function tariffSection(id,esc,icon,now=new Date()){
  const t=pricingFor(id,now);
  if(!t)return '';
  const end=t.promo?.expires.split('-').reverse().join('.');
  return `<section class="glass tariff-section section-block" id="published-tariffs" aria-labelledby="tariff-heading">
    <div class="tariff-header"><div><span class="kicker">ЛИЦЕНЗИРОВАНИЕ</span><h2 id="tariff-heading">Тарифы ${esc(t.product)}</h2><p>Выберите способ развёртывания. Стоимость указана за месяц.</p></div>${t.promoActive?`<div class="tariff-promo">${icon('spark',20)} <span><strong>−${t.promo.percent}%</strong><small>Предзаказ до ${esc(end)}</small></span></div>`:''}</div>
    <div class="tariff-grid">${t.plans.map((plan,i)=>`<article class="tariff-card ${i===0?'tariff-cloud':'tariff-local'}">
      <div class="tariff-plan-top"><span class="tariff-icon">${icon(i===0?'cloud':'server',26)}</span><div><h3>${esc(plan.name)}</h3><p>${esc(plan.title)}</p></div>${t.promoActive?`<span class="tariff-discount">−${t.promo.percent}%</span>`:''}</div>
      <p class="tariff-plan-description">${esc(plan.description)}</p>
      ${t.promoActive?`<div class="tariff-original"><s>${money(plan.price)}</s> <span>/ мес.</span></div>`:''}
      <div class="tariff-price">${money(plan.offer)}<span>/ мес.</span></div>
      ${t.promoActive?'<p class="tariff-price-caption">Цена со скидкой предзаказа</p>':'<p class="tariff-price-caption">Базовая месячная стоимость</p>'}
      <div class="tariff-features">${plan.features.map(f=>`<div>${icon('check',17)}<span>${esc(f)}</span></div>`).join('')}</div>
    </article>`).join('')}</div>
    <div class="tariff-terms"><div>${icon('calendar',22)}<span><b>${t.terms.join(' / ')} мес.</b><small>Срок лицензии</small></span></div><div>${icon('clock',22)}<span><b>${t.trialDays} дней</b><small>Пробный период</small></span></div><div>${icon('shield',22)}<span><b>${t.graceDays} дней</b><small>Льготный период после окончания лицензии</small></span></div></div>
    <p class="tariff-footnote">${t.promoActive?'Скидка 30% распространяется на оба тарифа до 05.01.2027 включительно. После окончания акции отображается базовая стоимость.':'Цены опубликованы для ознакомления; условия подключения согласуются отдельно.'}</p>
  </section>`;
}
