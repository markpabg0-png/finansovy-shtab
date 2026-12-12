(function(){
 const read=k=>{try{return JSON.parse(localStorage.getItem(k)||'{}')||{};}catch{return {};}};
 const list=x=>Array.isArray(x)?x:[];
 const num=x=>Number.isFinite(Number(x))?Math.max(0,Number(x)):0;
 const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Moscow'});
 const rub=x=>Math.round(x).toLocaleString('ru-RU')+' ₽';
 const card=document.createElement('div');card.className='section';
 const title=document.createElement('h3');title.textContent='Сводка для виджета';
 const summary=document.createElement('p');summary.style.whiteSpace='pre-line';
 const btn=document.createElement('button');btn.type='button';btn.className='n7-full';btn.textContent='Обновить виджет iPhone';
 const hint=document.createElement('small');hint.className='muted';hint.textContent='Передача сводки в Scriptable на этом устройстве. Сервер не нужен.';
 card.append(title,summary,btn,hint);
 document.getElementById('n7marathon').append(card);
 function snapshot(){
  const date=today(),start='2026-12-08',end='2026-12-31';
  const within=d=>typeof d==='string'&&d>=start&&d<=end&&d<=date;
  const ledger=list(read('financeData').entries);
  const entries=ledger.filter(x=>within(x.date));
  const sum=a=>a.reduce((s,x)=>s+num(x.amount),0);
  const courier=x=>x.type==='income'&&x.source==='courier';
  // Retain the numeric field required by older Scriptable installations.
  return {version:1,mode:'courier',updatedAt:Date.now(),date,metersToday:0,
    earnedToday:sum(ledger.filter(x=>courier(x)&&x.date===date)),
    earned:sum(entries.filter(courier)),received:sum(entries.filter(x=>x.type==='income')),
    spent:sum(entries.filter(x=>x.type==='expense')),paid:sum(entries.filter(x=>x.type==='payment'))};
 }
 function render(){
  const s=snapshot();
  summary.textContent='Доставки сегодня · '+rub(s.earnedToday)+'\nДоставки за марафон · '+rub(s.earned)+'\nРасходы · '+rub(s.spent)+'\nПогашено долгов · '+rub(s.paid);
 }
 btn.onclick=()=>{const url='scriptable:///run?scriptName='+encodeURIComponent('n7 test')+'&snapshot='+encodeURIComponent(JSON.stringify(snapshot()));location.href=url;};
 document.addEventListener('n7-finance-saved',render);document.addEventListener('visibilitychange',render);window.addEventListener('storage',render);render();
})();
