import fs from 'node:fs';
const base=JSON.parse(fs.readFileSync('build.json','utf8'));
const body=process.env.ISSUE_BODY||'';
const fail=m=>{fs.writeFileSync('fehler.txt',m);console.error(m);process.exit(1)};
const mt=body.match(/```json\s*([\s\S]*?)```/);
if(!mt)fail('Im Ticket wurde kein Bauauftrag gefunden. Bitte die Seite „Kodi Build Bestellung“ benutzen und den vorausgefüllten Text nicht ändern.');
let req;try{req=JSON.parse(mt[1])}catch(e){fail('Der Bauauftrag ist kein gültiges JSON.')}
const b=base.repoBase.endsWith('/')?base.repoBase:base.repoBase+'/';
const r=await fetch(b+'addons.xml');
if(!r.ok)fail('Die Addon-Liste ist gerade nicht erreichbar ('+r.status+').');
const allowed=new Set([...(await r.text()).matchAll(/<addon\s[^>]*?\bid="([^"]+)"/g)].map(m=>m[1]));
const out={...base};
let name=String(req.name||'').trim();
if(name){
  if(name.length>30||!/^[\p{L}\p{N} ._-]+$/u.test(name))fail('Der App-Name darf höchstens 30 Zeichen haben und nur Buchstaben, Ziffern, Leerzeichen, Punkt, Bindestrich und Unterstrich enthalten.');
  out.name=name;
}
const pkg=String(req.package||'').trim();
if(pkg){
  if(pkg.length>60||!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(pkg)||/^(org\.xbmc|com\.android|android)\./.test(pkg))fail('Der Paketname ist ungültig. Beispiel: de.meinname.kodi');
  out.package=pkg;
}
let addons=Array.isArray(req.addons)?req.addons.map(String):[];
if(addons.length>60)fail('Zu viele Addons gewählt (höchstens 60).');
const bad=addons.filter(a=>!allowed.has(a));
if(bad.length)fail('Diese Addons gibt es im Repo nicht: '+bad.slice(0,5).join(', '));
let skin=String(req.defaultSkin||'');
if(skin&&!allowed.has(skin))fail('Der gewählte Standard-Skin existiert nicht.');
if(skin&&!addons.includes(skin))addons.unshift(skin);
out.addons=[...new Set(addons)];
out.defaultSkin=skin;
const want=Array.isArray(req.abis)&&req.abis.length?req.abis:['arm64-v8a'];
out.apks=base.apks.filter(a=>a.url&&want.includes(a.abi));
if(!out.apks.length)fail('Für die gewählte Prozessor-Art gibt es keine Basis-APK.');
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
fs.writeFileSync('build-user.json',JSON.stringify(out,null,1));
console.log('Auftrag ok:',out.name,out.package,out.addons.length+' Addons',out.apks.map(a=>a.abi).join('+'));
