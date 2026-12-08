(function(){
 const read=k=>{try{return JSON.parse(localStorage.getItem(k)||'{}')||{};}catch{return {};}};
 const list=x=>Array.isArray(x)?x:[];
 const num=x=>Number.isFinite(Number(x))?Math.max(0,Number(x)):0;
 const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Moscow'});
 const rub=x=>Math.round(x).toLocaleString('ru-RU')+' ₽';
 const card=document.createElement('div');card.className='section';
 const title=document.createElement('h3');title.textContent='N7 LIFE · Марафон';
 const summary=document.createElement('p');summary.style.whiteSpace='pre-line';
 const btn=document.createElement('button');btn.type='button';btn.className='n7-full';btn.textContent='Обновить виджет iPhone';
 const hint=document.createElement('small');hint.className='muted';hint.textContent='Передача сводки в Scriptable на этом устройстве. Сервер не нужен.';
 card.append(title,summary,btn,hint);
 const anchor=document.getElementById('n7TodayEarned')?.closest('.section');if(!anchor)return;anchor.after(card);
 function snapshot(){
  const date=today(),start='2026-12-08',end='2026-12-31';
  const within=d=>typeof d==='string'&&d>=start&&d<=end&&d<=date;
  const dash=read('n7.dashboard.v1'),finance=read('financeData');
  const shifts=list(dash.shifts),entries=list(finance.entries).filter(x=>within(x.date));
  const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
  return {version:1,updatedAt:Date.now(),date,metersToday:sum(shifts.filter(x=>x.date===date),x=>num(x.meters)),earnedToday:sum(shifts.filter(x=>x.date===date),x=>num(x.meters)*num(x.rate)),earned:sum(shifts.filter(x=>within(x.date)),x=>num(x.meters)*num(x.rate)),received:sum(entries.filter(x=>x.type==='income'),x=>num(x.amount)),spent:sum(entries.filter(x=>x.type==='expense'),x=>num(x.amount)),paid:sum(entries.filter(x=>x.type==='payment'),x=>num(x.amount))};
 }
 function render(){const s=snapshot();summary.textContent='Сегодня: '+s.metersToday+' / 75 м · '+rub(s.earnedToday)+'\nНачислено за период: '+rub(s.earned)+'\nПолучено за период: '+rub(s.received)+'\nРасходы: '+rub(s.spent)+' · Погашено долгов: '+rub(s.paid);}
 btn.onclick=()=>{const url='scriptable:///run?scriptName='+encodeURIComponent('n7 life')+'&snapshot='+encodeURIComponent(JSON.stringify(snapshot()));location.href=url;};
 document.addEventListener('n7-finance-saved',render);document.addEventListener('visibilitychange',render);document.getElementById('n7ShiftForm')?.addEventListener('submit',()=>setTimeout(render,0));setInterval(render,5000);render();
})();