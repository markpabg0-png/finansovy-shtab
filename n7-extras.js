(function extras(){
 const $=id=>document.getElementById(id), read=k=>{try{return JSON.parse(localStorage.getItem(k)||'{}')||{};}catch{return {};}},
 write=(k,v)=>localStorage.setItem(k,JSON.stringify(v)), fmt=n=>Number(n||0).toLocaleString('ru-RU',{maximumFractionDigits:2}), day=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Moscow'});
 const el=(tag,text,cls)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;if(cls)a.className=cls;return a;};
 const note=(id,t)=>$(id).textContent=t;
 const copy=async (t,id)=>{try{await navigator.clipboard.writeText(t);note(id,'Скопировано.');}catch{note(id,'Не удалось скопировать.');}};
 const tg=window.Telegram?.WebApp;
 // Inventory: a baseline plus meal-log deltas; toggling a meal twice is reversible.
 const pk='n7.pantry.v1', catalog=[['oats','Овсянка','кг',.09,.04],['rice','Рис','кг',.12,0],['pasta','Макароны','кг',.11,0],['bread','Хлеб','кг',.09,0],['chicken','Куриное филе, сырое','кг',.135,0],['beef','Говядина, сырая','кг',.14,0],['eggs','Яйца','шт.',2,0],['milk','Молоко','л',.25,.15],['cheese','Сыр','кг',.03,0],['yogurt','Йогурт','л',.25,0],['curd','Творог','кг',.10,0],['banana','Бананы','шт.',3,.5],['veg','Овощи','кг',.25,0],['nuts','Орехи','кг',.035,0],['oil','Масло','кг',.015,0],['peanut','Арахисовая паста','кг',0,.02],['honey','Мёд','кг',0,.0075]];
 const recipes=[{oats:.09,milk:.25,eggs:2,banana:1},{bread:.09,cheese:.03,nuts:.015},{rice:.12,chicken:.135,veg:.15,oil:.01},{yogurt:.25,banana:1,nuts:.015},{pasta:.11,beef:.14,veg:.10,oil:.005},{curd:.10,banana:1,nuts:.005},{milk:.15,oats:.04,peanut:.02,banana:.5,honey:.0075}];
 function used(){const totals={};for(const d of Object.values(read('mass70.v1').days||{})){if(!d||typeof d!=='object')continue;recipes.forEach((r,i)=>{if(i===6?!d.shake:!d.meals?.[i])return;for(const [k,v] of Object.entries(r))totals[k]=(totals[k]||0)+v;});}return totals;}
 function stock(k){const p=read(pk).items?.[k];return p?Math.round((Number(p.qty)-(used()[k]||0)+Number(p.used||0))*1000)/1000:null;}
 function missing(){const days=Number($('n7PantryDays').value)||3,shake=$('n7PantryShake').checked;return catalog.map(([k,n,u,a,b])=>[n,u,Math.max(0,Math.round(((a+(shake?b:0))*days-Math.max(0,stock(k)||0))*1000)/1000)]).filter(x=>x[2]>0);}
 function renderMissing(){const root=$('n7PantryMissing');root.replaceChildren();for(const [n,u,q] of missing()){root.append(el('div',n+' — '+fmt(q)+' '+u,'item'));}if(!root.children.length)root.textContent='Запасов хватает на выбранный период.';}
 function renderPantry(){const root=$('n7PantryRows');root.replaceChildren();const consumption=used();for(const [k,n,u] of catalog){const row=el('div',undefined,'item');const l=el('label',n+' · '+u);const current=stock(k);const input=el('input');input.type='number';input.inputMode='decimal';input.min='0';input.max='100000';input.step='0.001';input.placeholder=current===null?'Не учтено':String(Math.max(0,current));input.setAttribute('aria-label','Фактический остаток '+n);const btn=el('button','Записать остаток');btn.type='button';btn.onclick=()=>{const v=Number(input.value);if(!input.value||!input.checkValidity()||!Number.isFinite(v)||v<0)return;const p=read(pk);p.items=p.items||{};p.items[k]={qty:v,used:used()[k]||0};write(pk,p);note('n7PantryStatus','Остаток сохранён.');renderPantry();};const label=el('small',current===null?'Не учтено':current<0?'Не хватает '+fmt(-current)+' '+u:fmt(current)+' '+u,'muted');l.append(input);row.append(label,l,btn);root.append(row);}renderMissing();}
 $('n7PantryDays').onchange=renderMissing;$('n7PantryShake').onchange=renderMissing;$('n7PantryCopy').onclick=()=>copy(missing().map(([n,u,q])=>n+' — '+fmt(q)+' '+u).join('\n'),'n7PantryStatus');
 // True-north great-circle initial bearing from city centre; no location collection.
 const rad=x=>x*Math.PI/180,deg=x=>x*180/Math.PI;
 const bearing=(lat,lon)=>{const a=rad(lat),b=rad(21.4225),d=rad(39.8262-lon);return (deg(Math.atan2(Math.sin(d),Math.cos(a)*Math.tan(b)-Math.sin(a)*Math.cos(d)))+360)%360;};
 let heading=null;
 function renderQibla(){const q=bearing(59.9343,30.3351);note('n7QiblaValue',q.toFixed(1)+'° от истинного севера');$('n7QiblaArrow').style.transform='rotate('+ (heading===null?q:q-heading)+'deg)';note('n7QiblaStatus',heading===null?'Статическая схема: север сверху, восток справа.':'Датчик: '+heading.toFixed(0)+'°. Учитывай магнитное склонение и возможную погрешность; проверь по карте.');}
 function orient(e){const h=typeof e.webkitCompassHeading==='number'?e.webkitCompassHeading:e.absolute&&typeof e.alpha==='number'?(360-e.alpha)%360:null;if(h!==null&&Number.isFinite(h)){heading=h;renderQibla();}}
 $('n7Compass').onclick=async()=>{try{if(!window.DeviceOrientationEvent)throw Error();if(typeof DeviceOrientationEvent.requestPermission==='function'&&await DeviceOrientationEvent.requestPermission()!=='granted')throw Error();window.addEventListener('deviceorientationabsolute',orient);window.addEventListener('deviceorientation',orient);note('n7QiblaStatus','Поверни телефон горизонтально. Если датчик не отвечает, используй статическую схему.');}catch{note('n7QiblaStatus','Датчик недоступен. Используй схему и карту.');}};
 // Cloud storage: versioned immutable chunks, verified before publishing head.
 const cloudKeys=['financeData','mass70.v1','mass70.shopping.v1','mass70.life.v1','n7.dashboard.v1',pk,'n7.reminders.v1','n7.life.v2'];
 const uid=String(tg?.initDataUnsafe?.user?.id||''),cs=tg?.CloudStorage,available=!!(uid&&tg?.initData&&cs&&tg.isVersionAtLeast?.('6.9')&&crypto?.subtle);
 const mk='n7.cloud.local.v2.'+(uid||'browser'),uk='n7.cloud.undo.v2.'+(uid||'browser'),hk='n7c2_head';
 let meta=read(mk),busy=false;
 function snap(){return JSON.stringify({v:2,records:Object.fromEntries(cloudKeys.map(k=>[k,localStorage.getItem(k)]))});}
 function checked(raw){const x=JSON.parse(raw);if(x?.v!==2||!x.records||cloudKeys.some(k=>k!=='n7.life.v2'&&!Object.prototype.hasOwnProperty.call(x.records,k)))throw Error('Неверный формат копии');if(!Object.prototype.hasOwnProperty.call(x.records,'n7.life.v2'))x.records['n7.life.v2']=null;for(const k of cloudKeys){const v=x.records[k];if(v===null)continue;if(typeof v!=='string')throw Error('Повреждённая запись');const p=JSON.parse(v);if(!p||typeof p!=='object'||Array.isArray(p))throw Error('Повреждённая запись');if(k==='financeData'&&(!Array.isArray(p.entries)||!Array.isArray(p.debts)))throw Error('Повреждённые финансы');}return x.records;}
 const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
 function call(m,...args){return new Promise((ok,no)=>{const t=setTimeout(()=>no(Error('Telegram не ответил')),15000);try{cs[m](...args,(err,v)=>{clearTimeout(t);err?no(Error(String(err))):ok(v);});}catch(e){clearTimeout(t);no(e);}});}
 async function put(k,v){if(v.length>4096||await call('setItem',k,v)!==true)throw Error('Ошибка сохранения части');}
 const good=m=>m&&/^[a-f0-9]{32}$/.test(m.id)&&Number.isInteger(m.n)&&m.n>=1&&m.n<=300&&/^[a-f0-9]{64}$/.test(m.hash);
 async function head(){const s=await call('getItem',hk);if(!s)return null;const h=JSON.parse(s);if(h.v!==2||!good(h.current)||(h.previous&&!good(h.previous)))throw Error('Оглавление повреждено');return h;}
 const parts=m=>Array.from({length:m.n},(_,i)=>'n7c2_'+m.id+'_'+i);
 async function get(m){let b64='';const kk=parts(m);for(let i=0;i<kk.length;i+=20){const sub=kk.slice(i,i+20),v=await call('getItems',sub);for(const k of sub){if(!v?.[k])throw Error('Часть копии отсутствует');b64+=v[k];}}const raw=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(b64),x=>x.charCodeAt(0)));if(await hash(raw)!==m.hash)throw Error('Контрольная сумма не совпала');checked(raw);return raw;}
 const same=(a,b)=>(a?.current?.id||null)===(b?.current?.id||null);
 async function remove(m){if(!m)return;const kk=parts(m);for(let i=0;i<kk.length;i+=20)if(await call('removeItems',kk.slice(i,i+20))!==true)throw Error('Не удалось очистить старую копию');}
 const cloudNote=t=>note('n7CloudStatus',t);
 function cloudUI(){const on=available&&!!meta.consent;for(const id of ['n7CloudCheck','n7CloudSave','n7CloudLoad','n7CloudPrev','n7CloudDelete'])$(id).disabled=!on||busy;$('n7CloudConsent').checked=on;$('n7CloudConsent').disabled=!available||busy;$('n7CloudAuto').checked=on&&!!meta.auto;$('n7CloudAuto').disabled=!on||busy||!meta.base;$('n7CloudUndo').disabled=busy||!localStorage.getItem(uk);}
 async function run(fn){if(busy)return;busy=true;cloudUI();try{await fn();}catch(e){cloudNote('Ошибка: '+e.message+'. Локальные данные сохранены.');}finally{busy=false;cloudUI();}}
 function showHead(h){note('n7CloudInfo',h?'Копия от '+new Date(h.current.at).toLocaleString('ru-RU'):'В облаке пока нет копии.');}
 async function check(){const h=await head();showHead(h);const hsh=await hash(snap());if(h&&hsh===h.current.hash){meta.base=h.current.id;meta.hash=hsh;cloudNote('Локальные записи совпадают с облаком.');}else if(h&&meta.base!==h.current.id){meta.auto=false;cloudNote('Найдена другая версия. Восстанови её или явно сохрани свою.');}else cloudNote(h?'Есть локальные изменения.':'Можно сохранить первую копию.');write(mk,meta);}
 async function upload(auto){const raw=snap();checked(raw);const h=await head(),digest=await hash(raw);if(h?.current.hash===digest){meta.base=h.current.id;meta.hash=digest;write(mk,meta);showHead(h);cloudNote('Копия актуальна.');return;}
 if((h?.current?.id||null)!==(meta.base||null)){if(auto){meta.auto=false;write(mk,meta);cloudNote('Конфликт версий: автосохранение остановлено.');return;}if(!confirm('Сохранить данные этого устройства поверх облачной версии? Предыдущая копия останется доступна.'))return;}
 const bytes=new TextEncoder().encode(raw);let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));const chunks=btoa(binary).match(/.{1,3500}/g)||[];if(!chunks.length||chunks.length>300)throw Error('Копия слишком большая; используй локальный экспорт');
 const m={id:Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join(''),n:chunks.length,hash:digest,at:new Date().toISOString()};
 const all=await call('getKeys');if(!Array.isArray(all)||all.length+chunks.length+1>1024)throw Error('Недостаточно места в облаке');let attempted=false;cloudNote('Сохранение '+chunks.length+' частей…');
 try{const kk=parts(m);for(let i=0;i<kk.length;i+=4)await Promise.all(kk.slice(i,i+4).map((k,j)=>put(k,chunks[i+j])));await get(m);if(!same(h,await head()))throw Error('Облако изменилось на другом устройстве');if(snap()!==raw)throw Error('Локальные данные изменились; повтори');attempted=true;await put(hk,JSON.stringify({v:2,current:m,previous:h?.current||null}));const now=await head();if(now?.current.id!==m.id)throw Error('Конфликт записи');meta.base=m.id;meta.hash=digest;write(mk,meta);showHead(now);cloudNote('Копия сохранена и проверена.');try{if(h?.previous&&(await head())?.current.id===m.id)await remove(h.previous);}catch{cloudNote('Копия сохранена; старые части не очищены.');}}catch(e){if(!attempted)try{await remove(m);}catch{}throw e;}
 }
 function replace(raw){const v=checked(raw),before=snap();localStorage.setItem(uk,before);try{for(const k of cloudKeys)v[k]===null?localStorage.removeItem(k):localStorage.setItem(k,v[k]);}catch(e){const old=checked(before);for(const k of cloudKeys)try{old[k]===null?localStorage.removeItem(k):localStorage.setItem(k,old[k]);}catch{}throw e;}}
 async function restore(prev){const before=snap(),h=await head(),m=prev?h?.previous:h?.current;if(!m){cloudNote('Копия отсутствует.');return;}const raw=await get(m);if(!same(h,await head())||before!==snap())throw Error('Данные изменились; повтори');if(!confirm('Заменить локальные записи копией от '+new Date(m.at).toLocaleString('ru-RU')+'? Можно отменить после перезапуска.'))return;meta.auto=false;meta.base=prev?null:m.id;meta.hash=prev?null:m.hash;write(mk,meta);replace(raw);location.reload();}
 $('n7CloudConsent').onchange=()=>{meta.consent=$('n7CloudConsent').checked;if(!meta.consent)meta.auto=false;write(mk,meta);cloudUI();if(meta.consent)run(check);else cloudNote('Синхронизация выключена. Облачные копии не удалены.');};
 $('n7CloudCheck').onclick=()=>run(check);$('n7CloudSave').onclick=()=>run(()=>upload(false));$('n7CloudLoad').onclick=()=>run(()=>restore(false));$('n7CloudPrev').onclick=()=>run(()=>restore(true));
 $('n7CloudAuto').onchange=()=>{meta.auto=$('n7CloudAuto').checked;write(mk,meta);cloudUI();cloudNote(meta.auto?'Автосохранение включено при открытом n7.':'Автосохранение выключено.');};
 $('n7CloudUndo').onclick=()=>{try{const raw=localStorage.getItem(uk);if(raw&&confirm('Вернуть локальную копию до восстановления?')){meta.auto=false;meta.base=null;meta.hash=null;write(mk,meta);replace(raw);location.reload();}}catch(e){cloudNote(e.message);}};
 $('n7CloudExport').onclick=()=>{try{const raw=snap();checked(raw);const url=URL.createObjectURL(new Blob([raw],{type:'application/json'})),a=el('a');a.href=url;a.download='n7-backup-'+day()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);cloudNote('Проверь, что JSON сохранился. Файл содержит личные данные.');}catch(e){cloudNote(e.message);}};
 $('n7CloudDelete').onclick=()=>run(async()=>{if(!confirm('Удалить все облачные копии n7? Локальные данные останутся. Не выполняй одновременно на другом устройстве.'))return;meta.auto=false;meta.base=null;meta.hash=null;write(mk,meta);const kk=(await call('getKeys')).filter(k=>k===hk||/^n7c2_[a-f0-9]{32}_\d+$/.test(k));for(let i=0;i<kk.length;i+=20)if(await call('removeItems',kk.slice(i,i+20))!==true)throw Error('Не все части удалены');showHead(null);cloudNote('Облачные копии удалены.');});
 note('n7CloudInfo',available?'Telegram CloudStorage доступен.':'Открой через Telegram с поддержкой CloudStorage (6.9+).');cloudUI();if(available&&meta.consent)run(check);
 setInterval(()=>{if(available&&meta.consent&&meta.auto&&meta.base&&!busy&&!document.hidden)run(async()=>{if(await hash(snap())!==meta.hash)await upload(true);else if((await head())?.current?.id!==meta.base){meta.auto=false;write(mk,meta);cloudNote('Другая версия в облаке. Выбери копию вручную.');}});},30000);
 // Local assistant: no model or external data transfer; explicit confirmation for writes.
 let pending=null;
 const aiNote=t=>note('n7AIAnswer',t);
 const fin=()=>read('financeData');
 function summary(){const entries=(fin().entries||[]).filter(e=>e.date===day()),inc=entries.filter(e=>e.type==='income').reduce((a,e)=>a+(Number(e.amount)||0),0),out=entries.filter(e=>['expense','payment'].includes(e.type)).reduce((a,e)=>a+(Number(e.amount)||0),0),shifts=(read('n7.dashboard.v1').shifts||[]).filter(x=>x.date===day());return 'Доходы '+fmt(inc)+' ₽; расходы и выплаты '+fmt(out)+' ₽; денежный итог '+fmt(inc-out)+' ₽; работа '+fmt(shifts.reduce((a,x)=>a+Number(x.meters||0),0))+' м.';}
 function local(text){pending=null;$('n7AIConfirm').hidden=true;const t=text.toLowerCase();
 const m=t.match(/^(?:сделал|утеплил)\s+(\d+(?:[.,]\d+)?)\s*(?:м|метр[а-яё]*)\s+(?:за\s+)?(\d+(?:[.,]\d+)?)\s*(?:ч|час[а-яё]*)$/u);if(m){const meters=Number(m[1].replace(',','.')),hours=Number(m[2].replace(',','.')),rate=Number(read('n7.dashboard.v1').rate)||100;if(meters<=0||meters>100000||hours<=0||hours>24)return 'Проверь метры и часы.';pending={kind:'shift',meters,hours,rate};$('n7AIConfirm').hidden=false;return 'Смена: '+fmt(meters)+' м × '+fmt(rate)+' ₽ = '+fmt(meters*rate)+' ₽ начислено. Подтверди запись.';}
 const f=t.match(/^(получил|заработал|потратил)\s+(\d+(?:[.,]\d+)?)\s*(?:₽|руб(?:лей|ля)?\.?)?\s*(.*)$/u);if(f){const amount=Number(f[2].replace(',','.'));if(amount<=0||amount>1e8)return 'Проверь сумму.';pending={kind:f[1]==='потратил'?'expense':'income',amount,description:f[3]};$('n7AIConfirm').hidden=false;return 'Записать '+(pending.kind==='income'?'полученный доход':'расход')+' '+fmt(amount)+' ₽?';}
 if(/холодильник|продукт|покупк/.test(t))return 'Докупить на выбранный период:\n'+missing().map(([n,u,q])=>n+' — '+fmt(q)+' '+u).join('\n');if(/итог|отч[её]т|баланс|сколько.*заработ/.test(t))return summary();
 return 'Локальный режим понимает команды: «сделал 35 м за 8 ч», «получил 3500», «потратил 500 еда», «итоги дня», «что купить». Для свободного диалога подключи сервер ИИ.';}
 $('n7AIForm').onsubmit=e=>{e.preventDefault();aiNote(local($('n7AIInput').value.trim()));};
 $('n7AIConfirm').onclick=()=>{if(!pending)return;const x=pending;pending=null;$('n7AIConfirm').hidden=true;if(x.kind==='shift'){const a=read('n7.dashboard.v1');a.shifts=Array.isArray(a.shifts)?a.shifts:[];a.shifts.push({id:'n7-ai-'+crypto.randomUUID(),date:day(),meters:x.meters,hours:x.hours,rate:x.rate});write('n7.dashboard.v1',a);location.reload();return;}if(typeof data==='undefined'||!Array.isArray(data.entries)){aiNote('Финансовый журнал недоступен.');return;}data.entries.push({id:makeId(),type:x.kind,amount:x.amount,date:day(),note:x.description||'Запись через n7',...(x.kind==='expense'?{category:'Другое'}:{})});save();aiNote('Записано. '+summary());};
 const endpointKey='n7.ai.endpoint.v1';
 const productionGateway='https://n7-private-gateway.nierolas.workers.dev';
 $('n7Endpoint').value=localStorage.getItem(endpointKey)||productionGateway;
 function endpoint(){
  const raw=$('n7Endpoint').value.trim()||productionGateway;
  let u;
  try{
   u=new URL(/^[-a-z0-9.]+\.workers\.dev(?:\/|$)/i.test(raw)?'https://'+raw:raw);
  }catch{throw Error('Проверь адрес в «Ещё → n7 AI». Адрес сервера: '+productionGateway);}
  if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('Нужен HTTPS-адрес собственного сервера без параметров.');
  if(u.origin===productionGateway && /^\/(prayers|ai|notify|transcribe)\/?$/.test(u.pathname))return u.origin;
  return u.href.replace(/\/$/,'');
 }
 $('n7EndpointSave').onclick=()=>{try{const url=endpoint();localStorage.setItem(endpointKey,url);$('n7Endpoint').value=url;aiNote('Адрес сохранён.');}catch(e){aiNote(e.message);}};
 async function api(path,body){
  if(!tg?.initData)throw Error('Открой n7 в Telegram');
  const url=endpoint(),ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),30000);
  try{
   const response=await fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({initData:tg.initData,...body}),signal:ctl.signal});
   let result;
   try{result=await response.json();}catch{throw Error('Сервер '+new URL(url).hostname+' вернул ответ другого формата (HTTP '+response.status+'). Проверь адрес в «Ещё → n7 AI».');}
   if(!result||typeof result!=='object')throw Error('Сервер вернул неожиданный ответ (HTTP '+response.status+').');
   if(!response.ok)throw Error(result.error||'Ошибка сервера (HTTP '+response.status+').');
   return result;
  }catch(e){
   if(ctl.signal.aborted)throw Error('Сервер не ответил за 30 секунд.');
   if(e instanceof TypeError)throw Error('Не удалось получить ответ от '+new URL(url).hostname+'. Проверь адрес сервера в «Ещё → n7 AI».');
   throw e;
  }finally{clearTimeout(timer);}
 }
 $('n7AIAsk').onclick=async()=>{const message=$('n7AIInput').value.trim();if(!message)return;const withContext=$('n7AIContext').checked;let target;try{target=endpoint();}catch(e){aiNote('Укажи HTTPS-адрес собственного сервера.');return;}if(!confirm('Отправить запрос на '+target+'? '+(withContext?'Будет добавлена сводка сегодняшних финансов, работы и питания. ':'Дневники не передаются. ')+'Отметки намаза не передаются.'))return;pending=null;$('n7AIConfirm').hidden=true;$('n7AIAsk').disabled=true;try{aiNote('Запрос к серверу…');const f=read('mass70.v1'),d=f.days?.[day()]||{},cal=[710,420,720,350,660,250].reduce((a,c,i)=>a+(d.meals?.[i]?c:0),0)+(d.shake?400:0);const context=withContext?'\n\nСводка пользователя за сегодня: '+summary()+' Питание '+cal+' из '+(Number(f.target)||3100)+' ккал.':'';const r=await api('/ai',{message:(message+context).slice(0,2000)});aiNote(r.answer||'Нет ответа');}catch(e){aiNote('ИИ не подключён или сервер недоступен: '+e.message);}finally{$('n7AIAsk').disabled=false;}};
 const prayerNames={Fajr:'Фаджр',Dhuhr:'Зухр',Asr:'Аср',Maghrib:'Магриб',Isha:'Иша'};
 const selects={}, panel=$('prayerAlerts'), prefKey='n7.prayer-modes.v1';
 for(const [key,name] of Object.entries(prayerNames)){
  const label=document.createElement('label'), select=document.createElement('select');
  label.textContent=name;
  for(const [v,t] of [['off','Выключено'],['at','При наступлении'],['before','За 15 минут'],['both','За 15 минут и при наступлении']])select.add(new Option(t,v));
  select.value=read(prefKey)[key]||'off';selects[key]=select;label.append(select);$('prayerModes').append(label);
 }
 const repeatToken=new URLSearchParams(location.search).get('prayerRepeat');
 if(repeatToken && /^[a-f0-9-]{36}$/.test(repeatToken)){
  panel.querySelector('[data-prayer-action=snooze]').hidden=false;show('prayer');panel.scrollIntoView();
 }
 panel.onclick=async event=>{
  const button=event.target.closest('[data-prayer-action]');if(!button||button.disabled)return;
  const action=button.dataset.prayerAction, payload={action};
  const buttons=panel.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);
  try{
   if(!tg?.initData)throw Error('Открой мини-апп из Telegram.');
   const gateway=endpoint();
   if(action==='save'||action==='test'){
    if(!confirm((action==='save'?'Сохранить расписание на сервере ':'Запланировать тестовое сообщение через минуту на сервере ')+gateway+'?'))return;
    if(tg.requestWriteAccess && !tg.initDataUnsafe?.user?.allows_write_to_pm){
     if(!await new Promise(resolve=>tg.requestWriteAccess(resolve)))throw Error('Telegram не разрешил боту писать.');
    }
   }
   const dash=read('n7.dashboard.v1'), cfg={city:'Saint Petersburg',country:'Russia',zone:'Europe/Moscow',method:'3',school:'0',...dash.settings};
   if(action==='save'){
    const modes=Object.fromEntries(Object.entries(selects).map(([k,v])=>[k,v.value]));
    if(Object.values(modes).every(v=>v==='off'))throw Error('Выбери хотя бы одну молитву.');
    const overrides={};
    const today=new Date().toLocaleDateString('sv-SE',{timeZone:cfg.zone});
    for(const [d,p] of Object.entries(dash.prayers||{})){
     if(d>=today && p.source==='Ручная корректировка')overrides[d]=Object.fromEntries(Object.entries(p.times||{}).filter(([k,t])=>k in prayerNames && /^\d\d:\d\d$/.test(t)));
    }
    payload.config={...cfg,modes,overrides};
   }
   if(action==='snooze')payload.token=repeatToken;
   const reply=await api('/prayers',payload);
   if(reply.modes){write(prefKey,reply.modes);for(const k of Object.keys(selects))selects[k].value=reply.modes[k];}
   if(action==='snooze')button.hidden=true;
   const next=reply.next?' Ближайшее: '+new Date(reply.next.when).toLocaleString('ru-RU',{timeZone:cfg.zone})+' ('+cfg.zone+'). '+reply.next.text:'';
   const message={test:'Закрой приложение. Тест запланирован через минуту.',stop:'Сообщения отключены.',save:'Расписание сохранено.',snooze:'Повтор запланирован.',status:reply.enabled?'Расписание включено.':'Расписание выключено.'};
   note('prayerAlertStatus',message[action]+next);
  }catch(e){note('prayerAlertStatus',e.message||'Сервер недоступен.');}
  finally{buttons.forEach(b=>b.disabled=false);}
 };
 // Foreground reminders, optional bot message test via owned server.
 const rk='n7.reminders.v1',rs=read(rk);$('n7ReminderEnable').checked=!!rs.enabled;$('n7ReminderEnable').onchange=()=>{rs.enabled=$('n7ReminderEnable').checked;write(rk,rs);note('n7ReminderStatus',rs.enabled?'Напоминания внутри открытого n7 включены.':'Выключено.');};
 $('n7WriteAccess').onclick=()=>{try{if(!tg?.requestWriteAccess)throw Error('Недоступно в браузере');tg.requestWriteAccess(ok=>note('n7ReminderStatus',ok?'Telegram разрешил боту писать. Для отправки нужен сервер.':'Разрешение не предоставлено.'));}catch(e){note('n7ReminderStatus',e.message);}};
 $('n7TestMessage').onclick=async()=>{if(!confirm('Отправить одно тестовое сообщение от бота в личный чат?'))return;$('n7TestMessage').disabled=true;try{await api('/notify',{message:'n7 — тест уведомлений'});note('n7ReminderStatus','Сервер подтвердил отправку.');}catch(e){note('n7ReminderStatus','Не отправлено: '+e.message);}finally{$('n7TestMessage').disabled=false;}};
 let last='';setInterval(()=>{if(document.hidden||!rs.enabled)return;const p=read('n7.dashboard.v1'),zone=p.settings?.zone||'Europe/Moscow';let parts;try{parts=Object.fromEntries(new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(x=>[x.type,x.value]));}catch{return;}const d=parts.year+'-'+parts.month+'-'+parts.day,t=parts.hour+':'+parts.minute;const names={Fajr:'Фаджр',Dhuhr:'Зухр',Asr:'Аср',Maghrib:'Магриб',Isha:'Иша'};for(const [k,v] of Object.entries(p.prayers?.[d]?.times||{})){if(v===t&&names[k]&&last!==d+k){last=d+k;note('n7Foreground','Наступило расчётное время: '+names[k]+'.');$('n7Foreground').hidden=false;try{tg?.HapticFeedback?.notificationOccurred('success');}catch{}break;}}},10000);
 const original=window.show;window.show=function(id){original(id);if(id==='pantry')renderPantry();if(id==='qibla')renderQibla();};renderPantry();renderQibla();
})();
