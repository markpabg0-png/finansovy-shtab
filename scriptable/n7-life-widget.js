// Install as Scriptable script "n7 life". Never upload financial snapshots.
const fm=FileManager.local(), path=fm.joinPath(fm.documentsDirectory(),"n7-widget-v1.json");
const fields=["metersToday","earnedToday","earned","received","spent","paid"];
function valid(s){return s&&s.version===1&&Number.isFinite(s.updatedAt)&&/^\d{4}-\d{2}-\d{2}$/.test(s.date)&&fields.every(k=>Number.isFinite(s[k])&&s[k]>=0&&s[k]<=1e12);}
let s=null;
try{if(fm.fileExists(path)){const x=JSON.parse(fm.readString(path));if(valid(x))s=x;}}catch{}
const raw=args.queryParameters?.snapshot;
if(typeof raw==="string"&&raw.length<4096){try{const x=JSON.parse(raw);if(valid(x)&&(!s||x.updatedAt>=s.updatedAt)){fm.writeString(path,JSON.stringify(x));s=x;}}catch{}}
const w=new ListWidget();w.backgroundColor=new Color("#101418");w.setPadding(15,15,15,15);
function t(v,size,color="#FFFFFF",bold=false){const x=w.addText(v);x.font=bold?Font.boldSystemFont(size):Font.systemFont(size);x.textColor=new Color(color);x.minimumScaleFactor=.6;return x;}
const rub=v=>Math.round(v).toLocaleString("ru-RU")+" ₽";
const date=new Date().toLocaleDateString("sv-SE",{timeZone:"Europe/Moscow"});
const days=Math.max(0,Math.round((Date.parse("2027-01-06")-Date.parse(date))/86400000));
t("N7 LIFE · НОВАЯ ЖИЗНЬ",12,"#E4B86A",true);w.addSpacer(7);
t(days+" дн. до дня рождения",24,"#FFFFFF",true);w.addSpacer(9);
if(s){
 t("ПОЛУЧЕНО ЗА МАРАФОН",11,"#8D99A6");t(rub(s.received)+" / "+rub(275000),23,"#61D99B",true);
 const bar=w.addStack();bar.size=new Size(220,7);bar.backgroundColor=new Color("#303840");bar.cornerRadius=4;
 const p=Math.min(1,s.received/275000);if(p>0){const f=bar.addStack();f.size=new Size(220*p,7);f.backgroundColor=new Color("#61D99B");f.cornerRadius=4;}bar.addSpacer();
 w.addSpacer(9);t("Начислено: "+rub(s.earned),14);t("Погашено долгов: "+rub(s.paid),14);t("Расходы: "+rub(s.spent),14);w.addSpacer(8);
 t("СЕГОДНЯ",11,"#8D99A6");t((s.date===date?s.metersToday:0)+" / 75 м · "+rub(s.date===date?s.earnedToday:0),20,"#FFFFFF",true);
 t("Сводка от "+new Date(s.updatedAt).toLocaleString("ru-RU"),10,"#8D99A6");
}else{t("Нет данных",22,"#61D99B",true);t("В мини-аппе нажми «Обновить виджет iPhone».",14);}
w.addSpacer();t("Вагончик — временно.",14,"#E4B86A",true);
w.refreshAfterDate=new Date(Date.now()+15*60000);
if(config.runsInWidget){Script.setWidget(w);}else{await w.presentLarge();}Script.complete();
