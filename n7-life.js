(function life(){
 const $=id=>document.getElementById(id), key='n7.life.v2', read=k=>{try{return JSON.parse(localStorage.getItem(k)||'{}')||{};}catch{return {};}},
 fmt=n=>Number(n||0).toLocaleString('ru-RU',{maximumFractionDigits:2}), rub=n=>fmt(n)+' ₽', date=(t=Date.now())=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'Europe/Moscow'}),
 node=(tag,t,c)=>{const a=document.createElement(tag);if(t!==undefined)a.textContent=t;if(c)a.className=c;return a;}, id=()=>crypto.randomUUID?.()||'n7-'+Date.now()+'-'+Math.random().toString(36).slice(2);
 const get=()=>read(key), set=(x)=>{try{localStorage.setItem(key,JSON.stringify(x));return true;}catch{alert('Не удалось сохранить данные на устройстве.');return false;}};
 const list=x=>Array.isArray(x)?x:[], n=x=>Number(x)||0, positive=x=>Number.isFinite(x)&&x>0, validDate=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'');
 function row(root,a,b){const r=node('div',undefined,'n7-line item');r.append(node('span',a),node('b',b));root.append(r);return r;}
 function button(t,fn){const b=node('button',t);b.type='button';b.onclick=fn;return b;}
 function progress(root,p){const a=node('div',undefined,'n7-track'),b=node('i');b.style.width=Math.max(0,Math.min(100,p))+'%';a.append(b);root.append(a);}
 function goals(){
  const root=$('n7GoalList'),s=get(),finance=read('financeData'),fit=read('mass70.v1');root.replaceChildren();
  const debt=list(finance.debts).reduce((a,d)=>a+Math.max(0,n(d.amount)),0);
  row(root,'Остаток долгов',rub(debt));
  const weights=Object.entries(fit.weights||{}).filter(([d,v])=>validDate(d)&&positive(Number(v))).sort((a,b)=>a[0].localeCompare(b[0]));
  const weight=weights.at(-1)?.[1];row(root,'Последний замер веса',weight?fmt(weight)+' кг':'Нет замера');
  const goalWeight=n(s.weightTarget)||70;row(root,'Цель массы',fmt(goalWeight)+' кг');if(weight)progress(root,n(weight)/goalWeight*100);
  const p=read('n7.dashboard.v1').prayers?.[date()]?.done||{};row(root,'Намаз сегодня',['Fajr','Dhuhr','Asr','Maghrib','Isha'].filter(k=>p[k]).length+' / 5');
  for(const g of list(s.goals)){const box=node('div',undefined,'section');box.append(node('h3',g.title));row(box,'Отложено',rub(g.saved)+' / '+rub(g.target));progress(box,n(g.saved)/g.target*100);box.append(node('small','Осталось '+rub(Math.max(0,g.target-g.saved)),'muted'));
  const input=node('input');input.type='number';input.min='0';input.max='1000000000';input.step='.01';input.inputMode='decimal';input.value=g.saved;input.setAttribute('aria-label','Отложено: '+g.title);
  box.append(input,button('Обновить сумму',()=>{if(!input.checkValidity()||input.value==='')return;const x=get(),v=list(x.goals).find(z=>z.id===g.id);if(!v)return;v.saved=Number(input.value);if(set(x))goals();}),button('Удалить цель',()=>{if(confirm('Удалить цель? Финансовые записи не изменятся.')){const x=get();x.goals=list(x.goals).filter(z=>z.id!==g.id);if(set(x))goals();}}));root.append(box);}
  $('n7WeightTarget').value=goalWeight;
 }
 $('n7WeightTarget').onchange=e=>{if(e.target.checkValidity()&&positive(Number(e.target.value))){const s=get();s.weightTarget=Number(e.target.value);set(s);goals();}};
 $('n7GoalForm').onsubmit=e=>{e.preventDefault();const title=$('n7GoalName').value.trim(),target=Number($('n7GoalTarget').value);if(!title||!positive(target)||!e.target.checkValidity())return;const s=get();s.goals=list(s.goals);s.goals.push({id:id(),title,target,saved:0});if(set(s)){e.target.reset();goals();}};
 // Shift stopwatch persists timestamps, not ticks. Time while closed is included unless paused.
 const active=()=>get().timer||null;
 function elapsed(t,now=Date.now()){if(!t)return 0;return Math.max(0,n(t.elapsed)+(t.running?Math.max(0,now-n(t.since)):0));}
 function time(ms){let v=Math.floor(ms/1000);return [Math.floor(v/3600),Math.floor(v/60)%60,v%60].map(x=>String(x).padStart(2,'0')).join(':');}
 function timerUI(){const t=active(),ms=elapsed(t);$('n7TimerClock').textContent=time(ms);$('n7TimerState').textContent=t?(t.running?'Смена идёт':'Перерыв / пауза'):'Смена не запущена';$('n7TimerStart').disabled=!!t;$('n7TimerPause').disabled=!t||!t.running;$('n7TimerResume').disabled=!t||t.running;$('n7TimerFinish').disabled=!t;$('n7TimerCancel').disabled=!t;$('n7TimerMeters').disabled=!t;$('n7TimerRate').disabled=!!t;$('n7TimerEarn').textContent=rub((t?n(t.meters)*n(t.rate):0));
  const timer=$('n7HomeTimer');
  const label=t?(t.running?'Смена':'Перерыв')+'\n'+time(ms):'Начать смену';
  if(timer.textContent!==label) timer.textContent=label;
  timer.toggleAttribute('data-timing',Boolean(t));
 }
 function timerInputs(){const t=active();$('n7TimerMeters').value=t?.meters??0;$('n7TimerRate').value=t?.rate??(n(read('n7.dashboard.v1').rate)||100);timerUI();}
 $('n7TimerStart').onclick=()=>{const rate=Number($('n7TimerRate').value);if(!positive(rate)||!$('n7TimerRate').checkValidity())return;const s=get();if(s.timer)return;s.timer={id:id(),date:date(),since:Date.now(),elapsed:0,running:true,meters:0,rate};if(set(s))timerInputs();};
 $('n7HomeTimer').onclick = () => {
  show('work');
  $('n7WorkTimer').scrollIntoView({block:'start'});
  if (!active()) $('n7TimerStart').click();
 };
 $('n7TimerPause').onclick=()=>{const s=get();if(!s.timer?.running)return;s.timer.elapsed=elapsed(s.timer);s.timer.running=false;if(set(s))timerUI();};
 $('n7TimerResume').onclick=()=>{const s=get();if(!s.timer||s.timer.running)return;s.timer.since=Date.now();s.timer.running=true;if(set(s))timerUI();};
 $('n7TimerMeters').onchange=e=>{const s=get(),v=Number(e.target.value);if(!s.timer)return;if(e.target.value===''||!e.target.checkValidity()||v<0){e.target.value=s.timer.meters;return;}s.timer.meters=v;set(s);timerUI();};
 $('n7TimerCancel').onclick=()=>{const s=get();if(s.timer&&confirm('Отменить текущий таймер без записи смены?')){delete s.timer;if(set(s))timerInputs();}};
 $('n7TimerFinish').onclick=()=>{const s=get(),t=s.timer;if(!t)return;const meters=Number($('n7TimerMeters').value),hours=Math.round(elapsed(t)/36000)/100;
 if(!positive(meters)||!$('n7TimerMeters').checkValidity()||hours<.1||hours>24){$('n7TimerNote').textContent='Для записи нужны метры больше нуля и 0,1–24 часа работы. При необходимости используй ручной калькулятор.';return;}
 if(!confirm('Сохранить '+fmt(meters)+' м за '+fmt(hours)+' ч? Начислено '+rub(meters*t.rate)+'.'))return;
 // Use the existing calculator and its validation; do not write another independent shift ledger.
 const before=list(read('n7.dashboard.v1').shifts).map(x=>x.id);
 $('n7ShiftDate').value=t.date;$('n7Meters').value=meters;$('n7Rate').value=t.rate;$('n7Hours').value=Math.round(hours*10)/10;
 $('n7ShiftForm').requestSubmit();
 const saved=list(read('n7.dashboard.v1').shifts).some(x=>!before.includes(x.id));
 if(saved){delete s.timer;set(s);timerInputs();$('n7TimerNote').textContent='Смена записана. Оплату отметь отдельно в истории.';}else $('n7TimerNote').textContent='Смена не записана. Таймер сохранён; проверь поля калькулятора.';};
 setInterval(timerUI,1000);timerInputs();
 function recovery(){const s=get(),v=s.recovery?.[$('n7RecoveryDate').value]||{};$('n7Sleep').value=v.sleep??'';$('n7Energy').value=v.energy||'medium';$('n7Soreness').value=v.soreness||'none';recoveryHint();}
 function recoveryHint(){const sleep=Number($('n7Sleep').value),e=$('n7Energy').value,p=$('n7Soreness').value;const low=e==='low'||e==='verylow'||p==='strong'||($('n7Sleep').value!==''&&sleep<6);
 $('n7RecoveryHint').textContent=low?'Приоритет — отдых, питание, сон. Тяжёлую тренировку лучше отложить. Если выраженная усталость или боль сохраняется, обратись к врачу.':'Оцени самочувствие перед нагрузкой. При нормальном восстановлении можно придерживаться плана; не тренируйся через боль.';}
 $('n7RecoveryDate').value=date();$('n7RecoveryDate').onchange=recovery;['n7Sleep','n7Energy','n7Soreness'].forEach(k=>$(k).oninput=recoveryHint);
 $('n7RecoveryForm').onsubmit=e=>{e.preventDefault();const d=$('n7RecoveryDate').value;if(!validDate(d)||!e.target.checkValidity())return;const s=get();s.recovery=s.recovery||{};s.recovery[d]={sleep:Number($('n7Sleep').value),energy:$('n7Energy').value,soreness:$('n7Soreness').value};if(set(s))$('n7RecoveryStatus').textContent='Самочувствие сохранено.';};
 function calendar(){const d=$('n7CalendarDate').value||date(),s=get(),root=$('n7CalendarRows'),dash=read('n7.dashboard.v1');root.replaceChildren();
 for(const [k,name] of [['Fajr','Фаджр'],['Dhuhr','Зухр'],['Asr','Аср'],['Maghrib','Магриб'],['Isha','Иша']]){const v=dash.prayers?.[d];if(v?.times?.[k])row(root,name,v.times[k]+(v.done?.[k]?' · отмечен':''));}
 for(const p of list(read('financeData').plans).filter(x=>x.date===d))row(root,'Платёж: '+(p.creditorName||'Кредитор'),rub(p.amount)+(p.done?' · оплачен':''));
 for(const x of list(dash.shifts).filter(x=>x.date===d))row(root,'Смена: '+fmt(x.meters)+' м',rub(n(x.meters)*n(x.rate)));
 const fit=read('mass70.v1').days?.[d];if(fit?.workouts&&Object.keys(fit.workouts).length)row(root,'Тренировки','Есть записи');
 for(const a of list(s.events).filter(x=>x.date===d).sort((a,b)=>(a.time||'').localeCompare(b.time||''))){const r=row(root,(a.time?a.time+' · ':'')+a.title,a.type);r.append(button('Удалить',()=>{if(!confirm('Удалить событие?'))return;const x=get();x.events=list(x.events).filter(v=>v.id!==a.id);set(x);calendar();}));}
 if(!root.children.length)root.textContent='На этот день нет записанных событий. Расписание намаза загружается в разделе FAITH.';}
 $('n7CalendarDate').value=date();$('n7CalendarDate').onchange=calendar;
 $('n7CalendarForm').onsubmit=e=>{e.preventDefault();const d=$('n7CalendarDate').value,title=$('n7EventTitle').value.trim();if(!validDate(d)||!title||!e.target.checkValidity())return;const s=get();s.events=list(s.events);s.events.push({id:id(),date:d,title,time:$('n7EventTime').value,type:$('n7EventType').value});if(set(s)){$('n7EventTitle').value='';calendar();}};
 function analytics(){const month=$('n7AnalyticsMonth').value||date().slice(0,7),r=$('n7AnalyticsRows'),finance=read('financeData'),dash=read('n7.dashboard.v1'),fit=read('mass70.v1');r.replaceChildren();
 const entries=list(finance.entries).filter(e=>String(e.date).startsWith(month+'-')),shifts=list(dash.shifts).filter(x=>String(x.date).startsWith(month+'-')),income=entries.filter(e=>e.type==='income').reduce((a,e)=>a+n(e.amount),0),out=entries.filter(e=>['expense','payment'].includes(e.type)).reduce((a,e)=>a+n(e.amount),0),earned=shifts.reduce((a,x)=>a+n(x.meters)*n(x.rate),0),hours=shifts.reduce((a,x)=>a+n(x.hours),0),unpaid=ShiftPayments.balances(shifts,list(finance.entries)).reduce((sum,row)=>sum+row.due,0)/100;
 for(const [a,b] of [['Получено',rub(income)],['Расходы и выплаты',rub(out)],['Разница',rub(income-out)],['Начислено за смены',rub(earned)],['К оплате за смены месяца',rub(unpaid)],['Выполнено',fmt(shifts.reduce((a,x)=>a+n(x.meters),0))+' м'],['Рабочие часы',fmt(hours)],['Начислено за час',hours?rub(earned/hours):'—']])row(r,a,b);
 const w=Object.entries(fit.weights||{}).filter(([d,v])=>d.startsWith(month+'-')&&positive(Number(v))).sort((a,b)=>a[0].localeCompare(b[0]));row(r,'Изменение веса за месяц',w.length>=2?fmt(n(w.at(-1)[1])-n(w[0][1]))+' кг':'Нужно два замера');const food=Object.entries(fit.days||{}).filter(([d,v])=>d.startsWith(month+'-')&&v?.meals&&Object.values(v.meals).some(Boolean));const cal=food.reduce((a,[d,v])=>a+[710,420,720,350,660,250].reduce((z,x,i)=>z+(v.meals[i]?x:0),0)+(v.shake?400:0),0);row(r,'Среднее по дням с отметками еды',food.length?fmt(cal/food.length)+' ккал':'Нет отметок');
 }
 $('n7AnalyticsMonth').value=date().slice(0,7);$('n7AnalyticsMonth').onchange=analytics;
 function forecast(){const inc=n($('n7ForecastDaily').value),days=n($('n7ForecastDays').value),expenses=n($('n7ForecastCosts').value),net=inc*days-expenses; $('n7ForecastResult').textContent=rub(net);$('n7ForecastLong').textContent='3 месяца: '+rub(net*3)+' · 6 месяцев: '+rub(net*6);}
 ['n7ForecastDaily','n7ForecastDays','n7ForecastCosts'].forEach(k=>$(k).oninput=forecast);forecast();
 const old=window.show;window.show=function(page){old(page);if(page==='n7goals')goals();if(page==='n7calendar')calendar();if(page==='n7recovery')recovery();if(page==='n7analytics')analytics();if(page==='work')timerInputs();};
 goals();recovery();calendar();analytics();
})();
