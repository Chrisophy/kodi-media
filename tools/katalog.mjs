import fs from 'node:fs';
import zlib from 'node:zlib';
const cfg=JSON.parse(fs.readFileSync('repos-erlaubt.json','utf8'));
const td=new TextDecoder();
const HART=/^(net\.kodinerds\.maven\.|repository\.|script\.module\.|script\.common\.|xbmc\.|kodi\.)/;
async function text(u){
  const r=await fetch(u,{headers:{'user-agent':'kodi-build'},redirect:'follow'});
  if(!r.ok)throw new Error(u+' -> '+r.status);
  const x=new Uint8Array(await r.arrayBuffer());
  return td.decode(x[0]===0x1f&&x[1]===0x8b?zlib.gunzipSync(x):x);
}
const clean=t=>String(t||'').replace(/\[\/?(COLOR[^\]]*|B|I|CR|LIGHT|UPPERCASE|LOWERCASE)\]/gi,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
const attr=(t,k)=>(new RegExp('\\s'+k+'="([^"]*)"').exec(t)||[])[1]||'';
const res={repos:{}};
for(const r of cfg.repos||[]){
  const map=new Map(),excl=new Set(r.ausgeschlossen||[]);
  for(const[br,base]of Object.entries(r.branches||{})){
    const b=base.endsWith('/')?base:base+'/';
    let x;
    try{x=await text(b+'addons.xml')}catch(e){console.error('Übersprungen:',br,e.message);continue}
    let n=0;
    for(const m of x.matchAll(/<addon\s[^>]*>[\s\S]*?<\/addon>/g)){
      const blk=m[0],head=/<addon\s[^>]*>/.exec(blk)[0],id=attr(head,'id');
      if(!id||HART.test(id)||excl.has(id))continue;
      const sm=/<summary lang="de"[^>]*>([\s\S]*?)<\/summary>/.exec(blk)||/<summary[^>]*>([\s\S]*?)<\/summary>/.exec(blk);
      const e=map.get(id)||{id,name:clean(attr(head,'name'))||id,text:clean(sm&&sm[1]).slice(0,160),branches:[],versions:{}};
      e.branches.push(br);e.versions[br]=attr(head,'version');
      map.set(id,e);n++;
    }
    console.log(r.id,br,n,'Addons');
  }
  res.repos[r.id]={addons:[...map.values()].sort((a,b)=>a.name.localeCompare(b.name,'de'))};
}
if(!Object.values(res.repos).some(r=>r.addons.length)){console.error('Kein Addon gefunden, Katalog bleibt unverändert.');process.exit(1)}
fs.writeFileSync('repos-katalog.json',JSON.stringify(res,null,1)+'\n');
console.log('repos-katalog.json geschrieben');
