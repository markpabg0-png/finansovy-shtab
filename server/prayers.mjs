export const names = {Fajr:'Фаджр', Dhuhr:'Зухр', Asr:'Аср', Maghrib:'Магриб', Isha:'Иша'};
const minute = 60000, day = 86400000;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
function localStamp(timestamp, zone) {
  return new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(timestamp);
}
export function instant(date,time,zone) {
  const target = Date.parse(date+'T'+time+':00Z');
  let stamp = target;
  for(let i=0;i<3;i++){
    const local=localStamp(stamp,zone);
    if(local===date+' '+time)return stamp;
    stamp += target-Date.parse(local.replace(' ','T')+':00Z');
  }
  return NaN;
}
export function settings(input) {
  if(!input || !['city','country','zone'].every(k=>typeof input[k]==='string' && input[k].trim() && input[k].length<=100))throw Error('Проверь город и часовой пояс.');
  localStamp(Date.now(),input.zone);
  if(!/^\d{1,2}$/.test(input.method)||!/^([01])$/.test(input.school))throw Error('Проверь метод расчёта.');
  const modes={}, overrides={};
  for(const key of Object.keys(names)){
    const value=input.modes?.[key];
    if(!['off','at','before','both'].includes(value))throw Error('Проверь настройки молитв.');
    modes[key]=value;
  }
  if(!Object.values(modes).some(v=>v!=='off'))throw Error('Выбери хотя бы одну молитву.');
  for(const [date,times] of Object.entries(input.overrides||{})){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Неверная дата.');
    overrides[date]={};
    for(const [key,time] of Object.entries(times)){
      if(!Object.hasOwn(names,key)||!timePattern.test(time))throw Error('Неверное время.');
      overrides[date][key]=time;
    }
  }
  return {city:input.city,country:input.country,zone:input.zone,method:input.method,school:input.school,modes,overrides};
}
export async function plan(config,now) {
  const today=localStamp(now,config.zone).slice(0,10), events=[];
  for(let i=0;i<2;i++){
    const date=new Date(Date.parse(today+'T12:00Z')+day*i).toISOString().slice(0,10);
    const q=new URLSearchParams({city:config.city,country:config.country,method:config.method,school:config.school,timezonestring:config.zone,latitudeAdjustmentMethod:"1"});
    const response=await fetch('https://api.aladhan.com/v1/timingsByCity/'+date.split('-').reverse().join('-')+'?'+q,{signal:AbortSignal.timeout(6000)});
    if(!response.ok)throw Error('Расписание недоступно.');
    const payload=await response.json(), times=payload.data?.timings;
    if(!times || payload.data?.meta?.timezone!==config.zone)throw Error('Проверь часовой пояс города.');
    for(const [key,mode] of Object.entries(config.modes)){
      if(mode==='off')continue;
      const t=config.overrides[date]?.[key]||String(times[key]||'').slice(0,5);
      if(!timePattern.test(t))throw Error('Неверное расписание.');
      const at=instant(date,t,config.zone);
      for(const lead of mode==='both'?[15,0]:[mode==='before'?15:0]){
        const when=at-lead*minute;
        if(when>now)events.push({id:date+key+':'+lead,when,text:lead?'Через 15 минут — '+names[key]+' ('+t+').':'Время намаза: '+names[key]+' ('+t+').',prayer:key});
      }
    }
  }
  return events.sort((a,b)=>a.when-b.when);
}
export class PrayerClock {
  constructor(ctx,env){this.ctx=ctx;this.env=env;this.db=ctx.storage;}
  async persist(s){
    const deadlines=s.queue.map(x=>x.when);
    if(s.config)deadlines.push(s.refresh);
    await this.db.transaction(async tx=>{
      await tx.put('state',s);
      if(deadlines.length)await tx.setAlarm(Math.max(Date.now()+100,Math.min(...deadlines)));
      else await tx.deleteAlarm();
    });
  }
  fetch(req){return this.ctx.blockConcurrencyWhile(async()=>{
    const s=await this.db.get('state')||{queue:[],tokens:{}}, b=await req.json(), now=Date.now();
    try{
      if(b.action==='save'){
        const config=settings(b.config), events=await plan(config,now);
        s.config=config;s.queue=s.queue.filter(e=>!e.prayer||e.repeat).concat(events);s.refresh=now+6*3600000;
      }else if(b.action==='stop'){s.queue=[];s.tokens={};delete s.config;}
      else if(b.action==='test'){s.queue=s.queue.filter(e=>e.id!=='test');s.queue.push({id:'test',when:now+minute,text:'n7 — проверка напоминания о намазе.'});}
      else if(b.action==='snooze'){
        const item=s.tokens[b.token];
        if(!s.config||!item||!(item.until>now))return Response.json({error:'Повтор уже использован или истёк.'},{status:400});
        delete s.tokens[b.token];s.queue.push({id:b.token,when:now+10*minute,text:'Повтор: '+names[item.prayer]+'.',prayer:item.prayer,repeat:true});
      }else if(b.action!=='status')throw Error('Неизвестная команда.');
      if(b.action!=='status')await this.persist(s);
      return Response.json({enabled:!!s.config,modes:s.config?.modes,next:s.queue.filter(e=>e.prayer&&e.when>now).sort((a,b)=>a.when-b.when)[0]||null});
    }catch(e){return Response.json({error:e.message},{status:400});}
  });}
  alarm(){return this.ctx.blockConcurrencyWhile(async()=>{
    const s=await this.db.get('state');if(!s)return;
    const now=Date.now();
    for(const [token,item] of Object.entries(s.tokens))if(item.until<now)delete s.tokens[token];
    for(const event of [...s.queue]){
      if(event.when>now)continue;
      s.queue=s.queue.filter(e=>e.id!==event.id);
      if(now-event.when>5*minute)continue;
      const msg={chat_id:this.env.N7_OWNER_ID,text:event.text};
      if(event.prayer&&!event.repeat){
        const token=crypto.randomUUID();s.tokens[token]={until:now+30*minute,prayer:event.prayer};
        msg.reply_markup={inline_keyboard:[[{text:'Напомнить через 10 минут',web_app:{url:'https://markpabg0-png.github.io/finansovy-shtab/?prayerRepeat='+token}}]]};
      }
      await this.persist(s); // Claim before sending: an ambiguous Telegram response must not duplicate a notification.
      const res=await fetch('https://api.telegram.org/bot'+this.env.TELEGRAM_BOT_TOKEN+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(msg),signal:AbortSignal.timeout(5000)});
      if(res.status===403){s.queue=[];delete s.config;s.tokens={};break;}
      if(res.status===429){const retry=(await res.json()).parameters?.retry_after||30;if(!event.retried&&retry<=120)s.queue.push({...event,retried:true,when:now+retry*1000});}
    }
    if(s.config&&now>=s.refresh){
      try{const events=await plan(s.config,Date.now());s.queue=s.queue.filter(e=>!e.prayer||e.repeat).concat(events);s.refresh=now+6*3600000;}
      catch{s.refresh=now+15*minute;}
    }
    await this.persist(s);
  });}
}
