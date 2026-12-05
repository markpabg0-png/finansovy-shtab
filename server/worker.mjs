export {PrayerClock} from './prayers.mjs';
// n7 private gateway, deploy separately from GitHub Pages.
// No secrets in this file. Configure server-side environment variables.
const ORIGIN_DEFAULT = "https://markpabg0-png.github.io";
const MAX_AGE = 86400;
const encoder = new TextEncoder();
const limits = new Map();
const sys = "Ты персональный помощник n7. Отвечай кратко по-русски. У тебя нет доступа к дневникам пользователя, кроме явно переданного текста. Не утверждай, что изменил записи, отправил сообщение или выполнил действие. Не выдумывай факты. При медицинских, финансовых и религиозных вопросах обозначай неопределённость.";
async function hmac(key, message) {
  const k = await crypto.subtle.importKey("raw", typeof key === "string" ? encoder.encode(key) : key, {name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC",k,encoder.encode(message)));
}
const hex = b => Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");
function equal(a,b){if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
async function authenticate(raw,env,now=Math.floor(Date.now()/1000)){
  if(typeof raw!=="string"||raw.length>16384||!env.TELEGRAM_BOT_TOKEN||!env.N7_OWNER_ID)return null;
  const p=new URLSearchParams(raw), keys=new Set();
  for(const [k] of p){if(keys.has(k))return null;keys.add(k);}
  const hash=p.get("hash"), auth=Number(p.get("auth_date"));
  if(!/^[a-f0-9]{64}$/.test(hash||"")||!Number.isInteger(auth)||auth>now+60||now-auth>MAX_AGE)return null;
  p.delete("hash");
  const check=[...p.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+"="+v).join("\n");
  const secret=await hmac("WebAppData",env.TELEGRAM_BOT_TOKEN);
  if(!equal(hex(await hmac(secret,check)),hash))return null;
  let user;try{user=JSON.parse(p.get("user")||"null");}catch{return null;}
  if(!user||!Number.isSafeInteger(user.id)||String(user.id)!==String(env.N7_OWNER_ID))return null;
  return String(user.id);
}
function rate(id,path){
  const window=path==="/notify"?300000:60000, max=path==="/notify"?1:path==="/transcribe"?3:5, k=id+path, now=Date.now();
  let r=limits.get(k);if(!r||now-r.t>=window)r={t:now,n:0};
  if(r.n>=max)return false;r.n++;limits.set(k,r);return true;
}
async function requestJSON(url,options){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);
  try{const res=await fetch(url,{...options,signal:controller.signal});
    if(!res.ok)throw Error("Upstream request failed");
    return await res.json();
  }finally{clearTimeout(timer);}
}
const provider=env=>env.AI_PROVIDER||"cloudflare";
const defaultModel="@cf/google/gemma-4-26b-a4b-it";
const defaultSpeech="@cf/openai/whisper-large-v3-turbo";
function ready(env,speech=false){
 if(provider(env)==="cloudflare")return typeof env.AI?.run==="function";
 if(speech)return provider(env)==="openai"&&!!env.AI_API_KEY&&!!env.AI_TRANSCRIBE_MODEL;
 return ["openai","gemini"].includes(provider(env))&&!!env.AI_API_KEY&&!!env.AI_MODEL;
}
function failure(e){
 const msg=String(e?.message||"");
 if(/3036|429|quota|free allocation|rate.limit/i.test(msg))return {error:"Дневной лимит ИИ или частота запросов исчерпаны. Используй локальные команды или повтори позже.",status:429};
 return {error:"ИИ недоступен. Проверь настройки и лимиты сервера.",status:502};
}
async function ask(env,message){
  if(provider(env)==="cloudflare"){
    if(!ready(env))throw Error("Missing Workers AI binding");
    const result=await env.AI.run(env.AI_MODEL||defaultModel,{messages:[{role:"system",content:sys},{role:"user",content:message}],max_tokens:700,temperature:0.35,stream:false});
    const answer=result?.response??result?.choices?.[0]?.message?.content;
    if(typeof answer!=="string"||!answer.trim())throw Error("No text returned");
    return answer.slice(0,10000);
  }

  if(!env.AI_API_KEY||!env.AI_MODEL)throw Error("AI is not configured");
  const model=env.AI_MODEL;
  if(!/^[A-Za-z0-9._:-]{1,120}$/.test(model))throw Error("Invalid model configuration");
  if(provider(env)==="openai"){
    const j=await requestJSON("https://api.openai.com/v1/responses",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+env.AI_API_KEY},body:JSON.stringify({model,instructions:sys,input:message,max_output_tokens:700,store:false})});
    const result=(j.output||[]).flatMap(x=>x.type==="message"?(x.content||[]):[]).filter(x=>x.type==="output_text").map(x=>x.text).join("\n");
    if(!result)throw Error("No text returned");return result;
  }
  if(env.AI_PROVIDER==="gemini"){
    const j=await requestJSON("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":env.AI_API_KEY},body:JSON.stringify({systemInstruction:{parts:[{text:sys}]},contents:[{role:"user",parts:[{text:message}]}],generationConfig:{maxOutputTokens:700}})});
    const result=(j.candidates?.[0]?.content?.parts||[]).filter(p=>typeof p.text==="string"&&!p.thought).map(p=>p.text).join("\n");if(!result)throw Error("No text returned");return result;
  }
  throw Error("Unknown AI provider");
}
export {authenticate,hmac,hex,ask,ready};
export default {async fetch(req,env){
  const origin=env.N7_ORIGIN||ORIGIN_DEFAULT, supplied=req.headers.get("Origin");
  const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Vary":"Origin"};
  if(supplied===origin){headers["Access-Control-Allow-Origin"]=origin;headers["Access-Control-Allow-Methods"]="POST, OPTIONS";headers["Access-Control-Allow-Headers"]="Content-Type";}
  const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  if(supplied!==origin)return json({error:"Недопустимый источник"},403);
  const path=new URL(req.url).pathname;
  if(!["/ai","/notify","/transcribe","/prayers"].includes(path))return json({error:"Not found"},404);
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return json({error:"Method not allowed"},405);
  if(!env.TELEGRAM_BOT_TOKEN||!env.N7_OWNER_ID)return json({error:"Сервер не настроен"},503);
  if(path==="/transcribe"){
    if(!ready(env,true))return json({error:"Настрой Workers AI binding или OpenAI transcription"},503);
    if(provider(env)==="openai"&&!/^[A-Za-z0-9._:-]{1,120}$/.test(env.AI_TRANSCRIBE_MODEL))return json({error:"Модель распознавания не настроена"},503);
    const max=3*1024*1024+32768;
    if(Number(req.headers.get("Content-Length")||0)>max)return json({error:"Аудио слишком большое"},413);
    let form;try{
      const reader=req.body.getReader(), chunks=[];let total=0;
      while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();return json({error:"Аудио слишком большое"},413);}chunks.push(value);}
      form=await new Response(new Blob(chunks),{headers:{"Content-Type":req.headers.get("Content-Type")||""}}).formData();
    }catch{return json({error:"Неверный формат аудио"},400);}
    let id;try{id=await authenticate(form.get("initData"),env);}catch{return json({error:"Ошибка авторизации"},401);}
    if(!id)return json({error:"Открой Mini App заново в Telegram"},401);
    const audio=form.get("audio"), types={"audio/mp4":"m4a","audio/webm":"webm","audio/ogg":"ogg","audio/wav":"wav"},ext=audio instanceof Blob?types[audio.type.split(";")[0]]:null;
    if(!ext||!audio.size||audio.size>3*1024*1024)return json({error:"Неподдерживаемое аудио"},400);
    if(!rate(id,path))return json({error:"Лимит запросов"},429);
    if(env.N7_RATE_LIMITER){const r=await env.N7_RATE_LIMITER.limit({key:id+":"+path});if(!r.success)return json({error:"Лимит запросов"},429);}
    try{
      if(provider(env)==="cloudflare"){
        const bytes=new Uint8Array(await audio.arrayBuffer());let binary="";
        for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
        const result=await env.AI.run(env.AI_TRANSCRIBE_MODEL||defaultSpeech,{audio:btoa(binary),task:"transcribe",language:"ru",vad_filter:true});
        if(typeof result?.text!=="string")throw Error("No transcript");
        return json({text:result.text.slice(0,2000)});
      }
      const upload=new FormData();upload.append("file",audio,"voice."+ext);upload.append("model",env.AI_TRANSCRIBE_MODEL);upload.append("language","ru");
      const j=await requestJSON("https://api.openai.com/v1/audio/transcriptions",{method:"POST",headers:{"Authorization":"Bearer "+env.AI_API_KEY},body:upload});
      if(typeof j.text!=="string")throw Error("No transcript");
      return json({text:j.text.slice(0,2000)});
    }catch(e){const f=failure(e);return json({error:f.error},f.status);}
  }
  let body;try{const raw=await req.text();if(raw.length>22000)return json({error:"Запрос слишком длинный"},413);body=JSON.parse(raw);}catch{return json({error:"Неверный запрос"},400);}
  let id;try{id=await authenticate(body?.initData,env);}catch{return json({error:"Ошибка авторизации"},401);}
  if(!id)return json({error:"Открой Mini App заново в Telegram"},401);
  if(path==="/prayers"){
    if(!env.PRAYER_CLOCK)return json({error:"Планировщик не подключён"},503);
    if(!rate(id,path))return json({error:"Повтори через минуту"},429);
    const clock=env.PRAYER_CLOCK.get(env.PRAYER_CLOCK.idFromName(id));
    const reply=await clock.fetch("https://clock.local/",{method:"POST",body:JSON.stringify(body && {action:body.action,config:body.config,token:body.token})});
    return json(await reply.json(),reply.status);
  }
  if(typeof body.message!=="string"||!body.message.trim()||body.message.length>2000)return json({error:"Сообщение должно содержать 1–2000 символов"},400);
  if(!rate(id,path))return json({error:"Слишком много запросов. Повтори позже."},429);
  // Optional Cloudflare rate-limiter binding; in-memory limit alone is best-effort.
  if(env.N7_RATE_LIMITER){const r=await env.N7_RATE_LIMITER.limit({key:id+":"+path});if(!r.success)return json({error:"Лимит запросов"},429);}
  try{
    if(path==="/ai"){if(!ready(env))return json({error:"Подключи Workers AI binding либо настрой выбранного провайдера"},503);return json({answer:await ask(env,body.message.trim())});}
    // No arbitrary recipient or free-form messages: this endpoint only sends a test to the verified owner.
    const j=await requestJSON("https://api.telegram.org/bot"+env.TELEGRAM_BOT_TOKEN+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:id,text:"n7 — тест уведомлений"})});
    if(!j.ok)throw Error("Telegram rejected message");return json({ok:true});
  }catch(e){const f=failure(e);return json({error:f.error},f.status);}
}};
