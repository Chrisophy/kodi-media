import fs from 'node:fs';
const base=JSON.parse(fs.readFileSync('build.json','utf8'));
const body=process.env.ISSUE_BODY||'';
const fail=m=>{fs.writeFileSync('fehler.txt',m);console.error(m);process.exit(1)};
let req;
if(process.env.STANDARD_FILE){
  try{req=JSON.parse(fs.readFileSync(process.env.STANDARD_FILE,'utf8'))}catch(e){fail('Die Datei '+process.env.STANDARD_FILE+' ist ungültig.')}
}else{
  const mt=body.match(/```json\s*([\s\S]*?)```/);
  if(!mt)fail('Im Ticket wurde kein Bauauftrag gefunden. Bitte die Seite „Kodi Build Bestellung“ benutzen und den vorausgefüllten Text nicht ändern.');
  try{req=JSON.parse(mt[1])}catch(e){fail('Der Bauauftrag ist kein gültiges JSON.')}
}
let erlaubt=null;
if(fs.existsSync('addons-erlaubt.json')){try{erlaubt=new Set(JSON.parse(fs.readFileSync('addons-erlaubt.json','utf8')).addons||[])}catch(e){fail('Die Datei addons-erlaubt.json ist ungültig.')}}
const b=base.repoBase.endsWith('/')?base.repoBase:base.repoBase+'/';
const r=await fetch(b+'addons.xml');
if(!r.ok)fail('Die Addon-Liste ist gerade nicht erreichbar ('+r.status+').');
const allowed=new Set([...(await r.text()).matchAll(/<addon\s[^>]*?\bid="([^"]+)"/g)].map(m=>m[1]));
const out={...base};
const KODI=String(process.env.KODI_BASE||req.kodi||'21')==='22'?'22':'21';
out.kodi=KODI;out.fileTag=KODI==='22'?'-Kodi22':'';
{const t=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
out.versionName=t.year+'.'+t.month+'.'+t.day;out.versionCode=Number(t.year+t.month+t.day+t.hour)}
let name=String(req.name||'').trim();
if(name){
  if(name.length>30||!/^[\p{L}\p{N} ._'()-]+$/u.test(name))fail('Der App-Name darf höchstens 30 Zeichen haben und nur Buchstaben, Ziffern, Leerzeichen, Punkt, Bindestrich, Unterstrich, Apostroph und Klammern enthalten.');
  out.name=name;
}
const pkg=String(req.package||'').trim();
if(pkg){
  if(pkg.length>60||!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(pkg)||/^(org\.xbmc|com\.android|android)\./.test(pkg))fail('Der Paketname ist ungültig. Beispiel: de.meinname.kodi');
  out.package=pkg;
}
if(!pkg&&KODI==='22'&&base.package)out.package=base.package+'.pre';
let addons=Array.isArray(req.addons)?req.addons.map(String).filter(a=>a!=='plugin.video.kodidesktop'&&a!=='script.itspossible.start'):[];
if(addons.length>60)fail('Zu viele Addons gewählt (höchstens 60).');
const bad=addons.filter(a=>!allowed.has(a)||(erlaubt&&!erlaubt.has(a)));
if(bad.length)fail('Diese Addons sind nicht erlaubt oder gibt es nicht: '+bad.slice(0,5).join(', '));
let repoCat={};
if(fs.existsSync('repos-erlaubt.json')){try{for(const r of JSON.parse(fs.readFileSync('repos-erlaubt.json','utf8')).repos||[])if(r&&/^repository\.[a-z0-9._-]+$/.test(r.id)&&/^https:\/\//.test(r.zip||''))repoCat[r.id]=r}catch(e){fail('Die Datei repos-erlaubt.json ist ungültig.')}}
const wantRepos=[...new Set(Array.isArray(req.repos)?req.repos.map(String):[])];
if(wantRepos.length>5)fail('Zu viele Repositories gewählt (höchstens 5).');
const badRepos=wantRepos.filter(x=>!repoCat[x]);
if(badRepos.length)fail('Diese Repositories sind nicht erlaubt: '+badRepos.slice(0,5).join(', '));
addons=addons.filter(a=>!repoCat[a]);
out.repoAll=Object.keys(repoCat);
out.repos=wantRepos;
out.repoZips=Object.fromEntries(wantRepos.map(x=>[x,repoCat[x].zip]));
addons.push(...wantRepos);
const KB=KODI==='22'?'piers':'omega';
let katalog={};
if(fs.existsSync('repos-katalog.json')){try{katalog=JSON.parse(fs.readFileSync('repos-katalog.json','utf8')).repos||{}}catch(e){katalog={}}}
const reihenfolge=rc=>((rc.order&&rc.order[KODI])||[KB]).filter(br=>/^https:\/\//.test((rc.branches||{})[br]||''));
const wantFA=[...new Set(Array.isArray(req.repoAddons)?req.repoAddons.map(String):[])];
if(wantFA.length>30)fail('Zu viele Addons aus Repositories gewählt (höchstens 30).');
const foreign=[],foreignBases=new Set();
for(const id of wantFA){
  let hit=null;
  for(const rid of wantRepos){
    const rc=repoCat[rid];
    if((rc.ausgeschlossen||[]).includes(id))continue;
    const liste=(katalog[rid]&&katalog[rid].addons&&katalog[rid].addons.length)?katalog[rid].addons:(rc.addons||[]);
    const a=liste.find(x=>x&&x.id===id);
    if(!a)continue;
    const brs=reihenfolge(rc).filter(br=>!a.branches||a.branches.includes(br));
    if(brs.length){hit={id,repo:rid,bases:brs.map(br=>rc.branches[br])};break}
  }
  if(!hit)fail('Dieses Addon ist nicht erlaubt, nicht mit dem gewählten Repository verbunden oder für diese Kodi-Version nicht vorhanden: '+id);
  foreign.push(hit);
}
for(const rid of wantRepos)if(foreign.some(f=>f.repo===rid))for(const br of reihenfolge(repoCat[rid]))foreignBases.add(repoCat[rid].branches[br]);
addons=addons.filter(a=>!foreign.some(f=>f.id===a));
out.foreign=foreign;
out.foreignBases=[...foreignBases];
addons.push(...foreign.map(f=>f.id));
let skin=String(req.defaultSkin||'');
if(skin==='skin.estuary')skin='';
if(skin&&!foreign.some(f=>f.id===skin)&&(!allowed.has(skin)||(erlaubt&&!erlaubt.has(skin))))fail('Der gewählte Standard-Skin ist nicht erlaubt.');
if(skin&&!addons.includes(skin))addons.unshift(skin);
const DESK='plugin.video.kodidesktop';
addons=addons.filter(a=>a!==DESK);
if(req.desktop===true){addons.push(DESK);out.desktop=true;out.desktopAutostart=req.desktopAutostart!==false;const st=String(req.desktopStyle||'').trim();if(/^[\p{L}\p{N} '()._-]{1,40}$/u.test(st))out.desktopStyle=st;else delete out.desktopStyle}else{delete out.desktop;delete out.desktopStyle}
const SM='script.itspossible.start';
addons=addons.filter(a=>a!==SM);
if(req.startmenu===true&&req.desktop!==true){addons.push(SM);out.startmenu=true}else delete out.startmenu;
const OWNB='script.itspossible.ownbuild';
addons=addons.filter(a=>a!==OWNB);
delete out.ownBuild;
if(req.buildUrl!==undefined&&req.buildUrl!==null&&String(req.buildUrl).trim()!==''){
  const bu=String(req.buildUrl).trim();
  if(/[\p{L}\p{N}]*itspossible/iu.test(out.name.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')))fail('Für einen eigenen Build muss der App-Name geändert werden. Der Name IT(\'s) Possible ist dafür nicht erlaubt.');
  let u=null;try{u=new URL(bu)}catch(e){}
  const h=u?u.hostname.toLowerCase():'';
  if(bu.length>400||!u||u.protocol!=='https:'||u.username||u.password||u.port&&u.port!=='443'||!h.includes('.')||/^[\d.]+$/.test(h)||h.includes(':')||h.startsWith('[')||/(^|\.)(localhost|local|internal|lan|home|test|invalid)$/.test(h))fail('Der Link zum eigenen Build ist ungültig. Er muss mit https:// beginnen und auf eine normale Internetadresse zeigen.');
  out.ownBuild={url:u.href};
}
if(['dim','black','asteroids','aus'].includes(req.screensaver))out.screensaver=req.screensaver;else delete out.screensaver;
out.addons=[...new Set(addons)];
out.defaultSkin=skin;
const want=Array.isArray(req.abis)&&req.abis.length?req.abis.filter(x=>['arm64-v8a','armeabi-v7a'].includes(x)):['arm64-v8a'];
let assets=null;
async function basisAssets(){
  if(assets)return assets;
  const repo=process.env.GITHUB_REPOSITORY||'Chrisophy/kodi-media';
  const h={'User-Agent':'kodi-build','Accept':'application/vnd.github+json'};
  if(process.env.GH_TOKEN)h.Authorization='Bearer '+process.env.GH_TOKEN;
  try{
    const rr=await fetch('https://api.github.com/repos/'+repo+'/releases/tags/basis',{headers:h,signal:AbortSignal.timeout(20000)});
    assets=rr.ok?((await rr.json()).assets||[]).filter(a=>/\.apk$/i.test(a.name)):[];
  }catch(e){assets=[]}
  return assets;
}
const K21={
  'arm64-v8a':['https://mirrors.mit.edu/kodi/releases/android/arm64-v8a/kodi-21.3-Omega-arm64-v8a.apk','https://mirrors.kodi.tv/releases/android/arm64-v8a/kodi-21.3-Omega-arm64-v8a.apk'],
  'armeabi-v7a':['https://mirrors.mit.edu/kodi/releases/android/arm/kodi-21.3-Omega-armeabi-v7a.apk','https://mirrors.kodi.tv/releases/android/arm/kodi-21.3-Omega-armeabi-v7a.apk']
};
async function erreichbar(u){
  try{const r=await fetch(u,{headers:{Range:'bytes=0-0'},redirect:'follow',signal:AbortSignal.timeout(20000)});return r.ok||r.status===206}catch(e){return false}
}
out.apks=[];
for(const abi of want){
  let url='';
  if(KODI==='21'){
    for(const u of K21[abi]||[]){if(await erreichbar(u)){url=u;break}}
    if(!url&&(K21[abi]||[]).length)url=K21[abi][0];
  }else{
    url=(base.apks.find(a=>a.abi===abi)||{}).url||'';
    if(!url){const a=(await basisAssets()).find(x=>x.name.includes(abi));if(a)url=a.browser_download_url}
  }
  if(url)out.apks.push({abi,url});
}
if(!out.apks.length)fail('Für die gewählte Prozessor-Art wurde keine Kodi-APK gefunden. Lade die offizielle Kodi-APK in den Release „basis“ hoch. Der Dateiname muss arm64-v8a (64 Bit) bzw. armeabi-v7a (32 Bit) enthalten.');
out.extraZipUrls=[];
for(const k of['icon','banner','splash','logo'])if(base[k]&&!fs.existsSync(base[k]))delete out[k];
const kinds={icon:'Symbol',banner:'Banner',splash:'Startbild'};
for(const k of Object.keys(kinds)){
  const u=String(req[k+'Url']||'').trim();
  if(!u)continue;
  let url;try{url=new URL(u)}catch(e){fail('Der Bildlink für '+kinds[k]+' ist ungültig.')}
  if(url.protocol!=='https:')fail('Bildlinks müssen mit https:// beginnen ('+kinds[k]+').');
  const h=url.hostname;
  if(!h.includes('.')||/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/.test(h)||/\.(local|internal)$/.test(h))fail('Dieser Bildlink ist nicht erlaubt ('+kinds[k]+').');
  let res;try{res=await fetch(url,{redirect:'follow',signal:AbortSignal.timeout(20000)})}catch(e){fail('Das Bild für '+kinds[k]+' konnte nicht geladen werden.')}
  if(!res.ok)fail('Das Bild für '+kinds[k]+' konnte nicht geladen werden (Status '+res.status+').');
  const fin=new URL(res.url);if(fin.protocol!=='https:')fail('Das Bild für '+kinds[k]+' wird über eine unsichere Weiterleitung geliefert.');
  const buf=Buffer.from(await res.arrayBuffer());
  if(buf.length>3000000)fail('Das Bild für '+kinds[k]+' ist größer als 3 MB.');
  const ext=buf.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'png':(buf[0]===0xFF&&buf[1]===0xD8)?'jpg':(buf.subarray(0,4).toString()==='RIFF'&&buf.subarray(8,12).toString()==='WEBP')?'webp':null;
  if(!ext)fail('Das Bild für '+kinds[k]+' muss PNG, JPG oder WebP sein.');
  const f='user-'+k+'.'+ext;fs.writeFileSync(f,buf);out[k]=f;
}
fs.writeFileSync(process.env.BUILD_OUT||'build-user.json',JSON.stringify(out,null,1));
console.log('Auftrag ok:','Kodi '+(KODI==='22'?'22 (Vorabversion)':'21.3'),out.name,out.package,out.addons.length+' Addons',out.apks.map(a=>a.abi).join('+'));
