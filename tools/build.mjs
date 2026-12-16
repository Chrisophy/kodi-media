import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import{execFileSync}from'node:child_process';
const te=new TextEncoder(),td=new TextDecoder();
const CRC_T=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(u8){let c=0xFFFFFFFF;for(let i=0;i<u8.length;i++)c=CRC_T[(c^u8[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0}
async function streamToU8(s){return new Uint8Array(await new Response(s).arrayBuffer())}
async function inflateRaw(u8){return streamToU8(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw')))}
async function deflateRaw(u8){return streamToU8(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate-raw')))}
function dosNow(){const n=new Date();return{date:((n.getFullYear()-1980)<<9)|((n.getMonth()+1)<<5)|n.getDate(),time:(n.getHours()<<11)|(n.getMinutes()<<5)|(n.getSeconds()>>1)}}

async function openZip(blob){
  const size=blob.size,tl=Math.min(size,65557+22);
  const tail=new Uint8Array(await blob.slice(size-tl,size).arrayBuffer());
  const dv=new DataView(tail.buffer);let e=-1;
  for(let i=tail.length-22;i>=0;i--){if(dv.getUint32(i,true)===0x06054b50){e=i;break}}
  if(e<0)throw new Error('Das ist keine gültige ZIP/APK-Datei.');
  const total=dv.getUint16(e+10,true),cdSize=dv.getUint32(e+12,true),cdOff=dv.getUint32(e+16,true);
  if(cdOff===0xFFFFFFFF||total===0xFFFF)throw new Error('ZIP64 wird nicht unterstützt.');
  const cd=new Uint8Array(await blob.slice(cdOff,cdOff+cdSize).arrayBuffer());
  const c=new DataView(cd.buffer);const entries=[];let p=0;
  for(let i=0;i<total;i++){
    if(c.getUint32(p,true)!==0x02014b50)throw new Error('Zentralverzeichnis defekt.');
    const nl=c.getUint16(p+28,true),xl=c.getUint16(p+30,true),cl=c.getUint16(p+32,true);
    entries.push({name:td.decode(cd.subarray(p+46,p+46+nl)),method:c.getUint16(p+10,true),time:c.getUint16(p+12,true),date:c.getUint16(p+14,true),crc:c.getUint32(p+16,true),csize:c.getUint32(p+20,true),usize:c.getUint32(p+24,true),lho:c.getUint32(p+42,true)});
    p+=46+nl+xl+cl;
  }
  return{blob,entries,byName:new Map(entries.map(x=>[x.name,x]))};
}
async function dataRange(zip,e){
  const h=new DataView(await zip.blob.slice(e.lho,e.lho+30).arrayBuffer());
  const s=e.lho+30+h.getUint16(26,true)+h.getUint16(28,true);return[s,s+e.csize];
}
async function readEntry(zip,e){
  const[s,t]=await dataRange(zip,e);
  const raw=new Uint8Array(await zip.blob.slice(s,t).arrayBuffer());
  if(e.method===0)return raw;
  if(e.method===8)return inflateRaw(raw);
  throw new Error('Kompressionsart '+e.method+' wird nicht unterstützt.');
}

class ZipOut{
  constructor(){this.parts=[];this.pos=0;this.cd=[];this.names=new Set()}
  has(n){return this.names.has(n)}
  addRaw(name,m,data){
    if(this.names.has(name))return;this.names.add(name);
    const nb=te.encode(name),stored=m.method===0&&!name.endsWith('/');
    const align=stored?(name.endsWith('.so')?4096:4):0;let pad=0;
    if(align){pad=(align-((this.pos+30+nb.length)%align))%align;while(pad>0&&pad<6)pad+=align}
    const h=new Uint8Array(30+nb.length+pad),d=new DataView(h.buffer);
    d.setUint32(0,0x04034b50,true);d.setUint16(4,20,true);d.setUint16(6,0x0800,true);d.setUint16(8,m.method,true);
    d.setUint16(10,m.time,true);d.setUint16(12,m.date,true);d.setUint32(14,m.crc,true);d.setUint32(18,m.csize,true);d.setUint32(22,m.usize,true);
    d.setUint16(26,nb.length,true);d.setUint16(28,pad,true);h.set(nb,30);
    if(pad){const o=30+nb.length;d.setUint16(o,0xD935,true);d.setUint16(o+2,pad-4,true);d.setUint16(o+4,align,true)}
    const off=this.pos;this.parts.push(h,data);this.pos+=h.length+m.csize;
    this.cd.push({nb,m,off});
  }
  async addBytes(name,u8,compress=true){
    const t=dosNow(),crc=crc32(u8);let method=0,data=u8;
    if(compress&&u8.length>256){const z=await deflateRaw(u8);if(z.length<u8.length){method=8;data=z}}
    this.addRaw(name,{method,crc,csize:data.length,usize:u8.length,time:t.time,date:t.date},data);
  }
  finish(){
    const cdStart=this.pos,chunks=[];let len=0;
    for(const{nb,m,off}of this.cd){
      const r=new Uint8Array(46+nb.length),d=new DataView(r.buffer);
      d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x0800,true);d.setUint16(10,m.method,true);
      d.setUint16(12,m.time,true);d.setUint16(14,m.date,true);d.setUint32(16,m.crc,true);d.setUint32(20,m.csize,true);d.setUint32(24,m.usize,true);
      d.setUint16(28,nb.length,true);d.setUint32(42,off,true);r.set(nb,46);chunks.push(r);len+=r.length;
    }
    const eo=new Uint8Array(22),e=new DataView(eo.buffer);
    e.setUint32(0,0x06054b50,true);e.setUint16(8,this.cd.length,true);e.setUint16(10,this.cd.length,true);e.setUint32(12,len,true);e.setUint32(16,cdStart,true);
    return new Blob([...this.parts,...chunks,eo],{type:'application/vnd.android.package-archive'});
  }
}

function parsePool(u8,off){
  const d=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);
  if(d.getUint16(off,true)!==1)throw new Error('String-Pool nicht gefunden.');
  const hdr=d.getUint16(off+2,true),size=d.getUint32(off+4,true),n=d.getUint32(off+8,true),sn=d.getUint32(off+12,true);
  const flags=d.getUint32(off+16,true),sStart=d.getUint32(off+20,true),stStart=d.getUint32(off+24,true);
  const utf8=(flags&0x100)!==0,strs=[];
  for(let i=0;i<n;i++){
    let p=off+sStart+d.getUint32(off+hdr+4*i,true);
    if(utf8){
      const b=u8[p++];if(b&0x80)p++;
      let bl=u8[p++];if(bl&0x80)bl=((bl&0x7f)<<8)|u8[p++];
      strs.push(td.decode(u8.subarray(p,p+bl)));
    }else{
      let l=d.getUint16(p,true);p+=2;
      if(l&0x8000){l=((l&0x7fff)<<16)|d.getUint16(p,true);p+=2}
      strs.push(new TextDecoder('utf-16le').decode(u8.subarray(p,p+l*2)));
    }
  }
  return{off,size,hdr,strs,utf8,flags,sn,
    styleOffsets:u8.slice(off+hdr+4*n,off+hdr+4*n+4*sn),
    styleRaw:sn>0?u8.slice(off+stStart,off+size):new Uint8Array(0)};
}
function buildPool(P){
  const chunks=[],offs=[];let len=0;
  for(const s of P.strs){
    let b;
    if(P.utf8){
      const body=te.encode(s),l1=s.length,l2=body.length,h=[];
      if(l1>0x7f)h.push((l1>>8)|0x80,l1&0xff);else h.push(l1);
      if(l2>0x7f)h.push((l2>>8)|0x80,l2&0xff);else h.push(l2);
      b=new Uint8Array(h.length+body.length+1);b.set(h);b.set(body,h.length);
    }else{
      const big=s.length>0x7fff,hl=big?4:2;
      b=new Uint8Array(hl+s.length*2+2);const dd=new DataView(b.buffer);
      if(big){dd.setUint16(0,(s.length>>16)|0x8000,true);dd.setUint16(2,s.length&0xffff,true)}else dd.setUint16(0,s.length,true);
      for(let i=0;i<s.length;i++)dd.setUint16(hl+i*2,s.charCodeAt(i),true);
    }
    offs.push(len);chunks.push(b);len+=b.length;
  }
  const pad=(4-(len%4))%4,n=P.strs.length,sn=P.sn,sStart=28+4*n+4*sn,dataLen=len+pad;
  const stStart=sn?sStart+dataLen:0,total=sStart+dataLen+P.styleRaw.length;
  const out=new Uint8Array(total),dv=new DataView(out.buffer);
  dv.setUint16(0,1,true);dv.setUint16(2,28,true);dv.setUint32(4,total,true);dv.setUint32(8,n,true);dv.setUint32(12,sn,true);
  dv.setUint32(16,P.flags&~1,true);dv.setUint32(20,sStart,true);dv.setUint32(24,stStart,true);
  offs.forEach((o,i)=>dv.setUint32(28+4*i,o,true));out.set(P.styleOffsets,28+4*n);
  let q=sStart;for(const c of chunks){out.set(c,q);q+=c.length}
  out.set(P.styleRaw,sStart+dataLen);return out;
}
function joinBytes(list){
  let n=0;for(const x of list)n+=x.length;const o=new Uint8Array(n);let p=0;
  for(const x of list){o.set(x,p);p+=x.length}return o;
}

function processManifest(u8,opts){
  const w=opts?u8.slice():u8,dv=new DataView(w.buffer,w.byteOffset,w.byteLength);
  if(dv.getUint16(0,true)!==3)throw new Error('AndroidManifest.xml ist kein Binär-XML.');
  const pool=parsePool(w,8),info={package:null,versionName:null,versionCode:null,label:null,labelRef:null,refs:[]};
  const S=s=>{let i=pool.strs.indexOf(s);if(i<0){pool.strs.push(s);i=pool.strs.length-1}return i};
  const setStr=(a,v)=>{const i=S(v);dv.setUint32(a+8,i,true);w[a+15]=3;dv.setUint32(a+16,i,true)};
  const setInt=(a,v)=>{dv.setUint32(a+8,0xFFFFFFFF,true);w[a+15]=0x10;dv.setUint32(a+16,v>>>0,true)};
  const classTags=new Set(['application','activity','activity-alias','service','receiver','provider']);
  const classAttrs=new Set(['name','targetActivity','parentActivityName','backupAgent','manageSpaceActivity']);
  const permTags=new Set(['permission','uses-permission','permission-group','permission-tree']);
  let old=null,change=false,p=8+pool.size;
  while(p+8<=w.length){
    const type=dv.getUint16(p,true),size=dv.getUint32(p+4,true);
    if(size<8)break;
    if(type===0x0102){
      const tag=pool.strs[dv.getUint32(p+20,true)];
      const as=p+16+dv.getUint16(p+24,true),asz=dv.getUint16(p+26,true),ac=dv.getUint16(p+28,true);
      for(let i=0;i<ac;i++){
        const a=as+i*asz,nm=pool.strs[dv.getUint32(a+4,true)],ty=w[a+15],data=dv.getUint32(a+16,true);
        const sv=ty===3?pool.strs[data]:null;
        if((tag==='application'||tag==='activity'||tag==='activity-alias')&&ty===1&&(nm==='icon'||nm==='roundIcon'||nm==='logo'||nm==='banner'))info.refs.push({role:nm,id:data});
        if(tag==='manifest'){
          if(nm==='package'&&sv!=null){info.package=old=sv;if(opts&&opts.package){change=opts.package!==old;setStr(a,opts.package)}}
          else if(nm==='versionName'&&sv!=null){info.versionName=sv;if(opts&&opts.versionName)setStr(a,opts.versionName)}
          else if(nm==='versionCode'){info.versionCode=data;if(opts&&opts.versionCode)setInt(a,opts.versionCode)}
        }else if(tag==='application'&&nm==='label'){
          if(ty===3){info.label=sv;if(opts&&opts.label)setStr(a,opts.label)}
          else if(ty===1)info.labelRef='0x'+data.toString(16);
        }
        if(change&&sv!=null){
          if(classTags.has(tag)&&classAttrs.has(nm)){
            if(sv.startsWith('.'))setStr(a,old+sv);
            else if(!sv.includes('.'))setStr(a,old+'.'+sv);
          }else if(!opts.keepPerm&&permTags.has(tag)&&nm==='name'&&sv.startsWith(old+'.')){
            setStr(a,opts.package+sv.slice(old.length));
          }else if(!opts.keepAuth&&tag==='provider'&&nm==='authorities'&&sv.includes(old)){
            setStr(a,sv.split(old).join(opts.package));
          }else if(!opts.keepProc&&(nm==='taskAffinity'||nm==='process')&&sv.startsWith(old)){
            setStr(a,opts.package+sv.slice(old.length));
          }
        }
      }
    }
    p+=size;
  }
  if(!opts)return{info};
  const np=buildPool(pool),rest=w.subarray(8+pool.size);
  const out=joinBytes([w.subarray(0,8),np,rest]);
  new DataView(out.buffer).setUint32(4,out.length,true);
  return{info,out};
}

function editArsc(u8,oldName,newName){
  const d=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);
  if(d.getUint16(0,true)!==2)throw new Error('resources.arsc hat ein unbekanntes Format.');
  const pool=parsePool(u8,d.getUint16(2,true));let n=0;
  pool.strs=pool.strs.map(s=>s===oldName?(n++,newName):s);
  if(!newName||!n)return{u8,count:n};
  const np=buildPool(pool),out=joinBytes([u8.subarray(0,pool.off),np,u8.subarray(pool.off+pool.size)]);
  new DataView(out.buffer).setUint32(4,out.length,true);return{u8:out,count:n};
}
function dropArscEntries(u8,names){
  const d0=new DataView(u8.buffer,u8.byteOffset,u8.byteLength),hs=d0.getUint16(2,true),gp=parsePool(u8,hs),want=new Set();
  gp.strs.forEach((s,i)=>{if(names.includes(s))want.add(i)});
  const out=new Uint8Array(u8),d=new DataView(out.buffer);let n=0,p=hs+gp.size;
  while(p+8<=out.length){
    const type=d.getUint16(p,true),size=d.getUint32(p+4,true);
    if(size<8)break;
    if(type===0x0200){
      const end=p+size;let q=p+d.getUint16(p+2,true);
      while(q+8<=end){
        const t=d.getUint16(q,true),h=d.getUint16(q+2,true),sz=d.getUint32(q+4,true);
        if(sz<8)break;
        if(t===0x0201&&(out[q+9]&1)===0){
          const cnt=d.getUint32(q+12,true),es=d.getUint32(q+16,true);
          for(let i=0;i<cnt;i++){
            const off=d.getUint32(q+h+4*i,true);if(off===0xFFFFFFFF)continue;
            const ep=q+es+off,esz=d.getUint16(ep,true);
            if(d.getUint16(ep+2,true)&1)continue;
            if(out[ep+esz+3]===3&&want.has(d.getUint32(ep+esz+4,true))){d.setUint32(q+h+4*i,0xFFFFFFFF,true);n++}
          }
        }
        q+=sz;
      }
    }
    p+=size;
  }
  return{u8:out,count:n};
}
function countInArsc(u8,name){
  const d=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);
  return parsePool(u8,d.getUint16(2,true)).strs.filter(s=>s===name).length;
}
function setDefaultSkin(xml,id){
  const re=/(<setting\s+id="lookandfeel\.skin"[\s\S]*?<default>)([^<]*)(<\/default>)/;
  return re.test(xml)?xml.replace(re,'$1'+id+'$3'):null;
}
function setSettingDefault(xml,id,val){
  const re=new RegExp('(<setting\\s+id="'+id.replace(/\./g,'\\.')+'"(?:(?!</setting>)[\\s\\S])*?<default>)([^<]*)(</default>)');
  return re.test(xml)?xml.replace(re,(m,a,b,d)=>a+val+d):null;
}
function parseAddonsXml(txt){
  const out=[],seen=new Set(),re=/<addon\s[^>]*>/g;let m;
  while((m=re.exec(txt))){
    const t=m[0],g=k=>(new RegExp('\\s'+k+'="([^"]*)"').exec(t)||[])[1];
    const id=g('id');if(!id||seen.has(id))continue;seen.add(id);
    out.push({id,version:g('version')||'',name:g('name')||id});
  }
  return out;
}
function parseRequires(xml){
  const out=[],re=/<import\s[^>]*>/g;let m;
  while((m=re.exec(xml))){
    const t=m[0],a=/\saddon="([^"]+)"/.exec(t);
    if(!a||/optional="true"/.test(t)||/^(xbmc|kodi)\./.test(a[1]))continue;out.push(a[1]);
  }
  return out;
}
function pngSize(u8){
  const sig=[137,80,78,71,13,10,26,10];
  if(u8.length<24||sig.some((v,i)=>u8[i]!==v))return null;
  const d=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);return{w:d.getUint32(16),h:d.getUint32(20)};
}
function jpegSize(u8){
  if(u8[0]!==0xFF||u8[1]!==0xD8)return null;
  let p=2;
  while(p+9<u8.length){
    if(u8[p]!==0xFF){p++;continue}
    const t=u8[p+1];
    if(t>=0xC0&&t<=0xCF&&t!==0xC4&&t!==0xC8&&t!==0xCC)return{h:(u8[p+5]<<8)|u8[p+6],w:(u8[p+7]<<8)|u8[p+8]};
    p+=2+((u8[p+2]<<8)|u8[p+3]);
  }
  return null;
}
function webpSize(u8){
  const s=(o,n)=>String.fromCharCode(...u8.subarray(o,o+n));
  if(u8.length<30||s(0,4)!=='RIFF'||s(8,4)!=='WEBP')return null;
  const k=s(12,4);
  if(k==='VP8X')return{w:1+(u8[24]|(u8[25]<<8)|(u8[26]<<16)),h:1+(u8[27]|(u8[28]<<8)|(u8[29]<<16))};
  if(k==='VP8L'){const b=u8[21]|(u8[22]<<8)|(u8[23]<<16)|(u8[24]<<24);return{w:1+(b&0x3FFF),h:1+((b>>>14)&0x3FFF)}}
  if(k==='VP8 ')return{w:(u8[26]|(u8[27]<<8))&0x3FFF,h:(u8[28]|(u8[29]<<8))&0x3FFF};
  return null;
}
function imageSize(u8){return pngSize(u8)||jpegSize(u8)||webpSize(u8)}
function arscIndex(u8){
  const d=new DataView(u8.buffer,u8.byteOffset,u8.byteLength),hs=d.getUint16(2,true),gp=parsePool(u8,hs),map=new Map();
  let p=hs+gp.size;
  while(p+8<=u8.length){
    const type=d.getUint16(p,true),size=d.getUint32(p+4,true);
    if(size<8)break;
    if(type===0x0200){
      const pid=d.getUint32(p+8,true)&0xff,end=p+size;let q=p+d.getUint16(p+2,true);
      while(q+8<=end){
        const t=d.getUint16(q,true),h=d.getUint16(q+2,true),sz=d.getUint32(q+4,true);
        if(sz<8)break;
        if(t===0x0201){
          const tid=u8[q+8],sparse=(u8[q+9]&1)!==0,cnt=d.getUint32(q+12,true),es=d.getUint32(q+16,true);
          for(let i=0;i<cnt;i++){
            let idx=i,off;
            if(sparse){const e=d.getUint32(q+h+4*i,true);idx=e&0xffff;off=(e>>>16)*4}
            else{off=d.getUint32(q+h+4*i,true);if(off===0xFFFFFFFF)continue}
            const ep=q+es+off,esz=d.getUint16(ep,true);
            if(d.getUint16(ep+2,true)&1)continue;
            const vt=u8[ep+esz+3],vd=d.getUint32(ep+esz+4,true);
            const id=(((pid<<24)|(tid<<16)|idx)>>>0);
            let arr=map.get(id);if(!arr){arr=[];map.set(id,arr)}
            if(vt===3)arr.push({t:3,v:gp.strs[vd]});else if(vt===1)arr.push({t:1,v:vd});
          }
        }
        q+=sz;
      }
    }
    p+=size;
  }
  return map;
}
function xmlRefs(u8){
  const d=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);
  if(d.getUint16(0,true)!==3)return[];
  const pool=parsePool(u8,8),out=[];let p=8+pool.size;
  while(p+8<=u8.length){
    const type=d.getUint16(p,true),size=d.getUint32(p+4,true);
    if(size<8)break;
    if(type===0x0102){
      const as=p+16+d.getUint16(p+24,true),asz=d.getUint16(p+26,true),ac=d.getUint16(p+28,true);
      for(let i=0;i<ac;i++){const a=as+i*asz;if(u8[a+15]===1){const v=d.getUint32(a+16,true);if((v>>>24)===0x7f)out.push(v)}}
    }
    p+=size;
  }
  return out;
}
async function brandFiles(zip){
  const man=zip.byName.get('AndroidManifest.xml'),arsc=zip.byName.get('resources.arsc');
  if(!man||!arsc)return{files:[],adaptive:[]};
  const info=processManifest(await readEntry(zip,man)).info,idx=arscIndex(await readEntry(zip,arsc)),out=new Map(),adaptive=new Set();
  async function walk(id,role,depth){
    if(depth>4)return;
    for(const x of idx.get(id)||[]){
      if(x.t===1){await walk(x.v>>>0,role,depth+1);continue}
      const f=x.v,e=zip.byName.get(f);if(!e)continue;
      if(/\.xml$/i.test(f)){const xu=await readEntry(zip,e);if(role==='icon'&&depth===0&&parsePool(xu,8).strs.includes('adaptive-icon'))adaptive.add(f);for(const r of xmlRefs(xu))await walk(r,role,depth+1)}
      else if(!out.has(f)||(role==='banner'&&out.get(f)!=='banner'))out.set(f,role);
    }
  }
  for(const r of info.refs)await walk(r.id,r.role,0);
  return{files:[...out].map(([name,role])=>({name,role})),adaptive:[...adaptive]};
}
async function detectIcons(zip){
  try{
    const items=[],bf=await brandFiles(zip);
    for(const b of bf.files){
      const s=imageSize(await readEntry(zip,zip.byName.get(b.name)));if(!s)continue;
      items.push({name:b.name,w:s.w,h:s.h,role:b.role==='banner'?'banner':b.role==='logo'?'logo':'icon',trusted:true});
    }
    if(items.length)return{items,checked:true,adaptive:bf.adaptive};
  }catch(e){}
  const pick=[],fallback=[];
  for(const e of zip.entries){
    if(!/^res\/.+\.png$/i.test(e.name))continue;
    const base=e.name.split('/').pop();
    const named=/(ic_launcher|icon|banner|logo)/i.test(base);
    const inDir=/^res\/(mipmap|drawable)/.test(e.name);
    if(!named&&!inDir)continue;
    if(!named&&e.usize>200000)continue;
    const s=pngSize(await readEntry(zip,e));if(!s)continue;
    const item={name:e.name,w:s.w,h:s.h,role:/banner/i.test(base)?'banner':'icon'};
    if(named)pick.push(item);else if(s.w===s.h&&[36,48,72,96,144,192,256,512].includes(s.w))fallback.push(item);
  }
  return pick.length?{items:pick,checked:true}:{items:fallback,checked:false};
}
function iconDefaults(items){
  return items.map(x=>({...x,on:x.trusted||x.w===x.h||x.role==='banner'}));
}

async function sourceAddonFiles(zip,id){
  const out=[];
  for(const e of zip.entries){
    if(e.name.endsWith('/'))continue;
    const parts=e.name.split('/');if(parts.length<2)continue;
    out.push({path:'assets/addons/'+id+'/'+parts.slice(1).join('/'),zip,e});
  }
  return out;
}

async function buildApk(cfg,log,prog){
  const zip=cfg.zip,repl=new Map();
  const mEntry=zip.byName.get('AndroidManifest.xml');
  if(!mEntry)throw new Error('AndroidManifest.xml fehlt.');
  log('Manifest wird bearbeitet');
  const man=processManifest(await readEntry(zip,mEntry),cfg.manifest);
  if(man.out)repl.set('AndroidManifest.xml',{u8:man.out,compress:true});
  if(cfg.dexU8)repl.set('classes.dex',{u8:cfg.dexU8,compress:true});
  if(cfg.libPatch&&man.out&&cfg.manifest&&cfg.manifest.package){
    const from=man.info.package,to=cfg.manifest.package,te2=new TextEncoder();
    if(to.length>from.length||to===from)log('WARNUNG: libPatch braucht einen anderen, höchstens gleich langen Paketnamen');
    else for(const e of zip.entries){
      if(!/^lib\/[^/]+\/libkodi\.so$/.test(e.name))continue;
      const u=(await readEntry(zip,e)).slice(),buf=Buffer.from(u.buffer,u.byteOffset,u.length),a1=Buffer.from(from+'\0'),b1=Buffer.alloc(a1.length);
      te2.encodeInto(to,b1);
      let n=0,i=buf.indexOf(a1);
      while(i>=0){b1.copy(buf,i);n++;i=buf.indexOf(a1,i+a1.length)}
      log('Bibliothek '+e.name+': Paketname '+n+'x ersetzt');
      if(n)repl.set(e.name,{u8:u,compress:true});
    }
  }
  const aEntry=zip.byName.get('resources.arsc');
  let aU8=null;
  if(aEntry&&cfg.newName&&cfg.oldName&&cfg.newName!==cfg.oldName){
    log('App-Name wird in den Ressourcen geändert');
    const r=editArsc(await readEntry(zip,aEntry),cfg.oldName,cfg.newName);
    log(r.count+' Stelle(n) mit „'+cfg.oldName+'“ ersetzt');
    aU8=r.u8;
  }
  if(aEntry&&cfg.arscDrop&&cfg.arscDrop.length){
    const r=dropArscEntries(aU8||await readEntry(zip,aEntry),cfg.arscDrop);
    log('Adaptives Icon entfernt, Standard-Icons gelten: '+r.count);aU8=r.u8;
  }
  if(aU8)repl.set('resources.arsc',{u8:aU8,compress:false});
  if(cfg.defaultSkin){
    let done=false;
    for(const n of['assets/system/settings/settings.xml','assets/system/settings/android.xml']){
      const e=zip.byName.get(n);if(!e)continue;
      const r=setDefaultSkin(td.decode(await readEntry(zip,e)),cfg.defaultSkin);
      if(r){repl.set(n,{u8:te.encode(r),compress:true});done=true;log('Standard-Skin in '+n+' gesetzt')}
    }
    if(!done)log('WARNUNG: Standard-Skin-Eintrag nicht gefunden – Skin ist eingebaut, aber nicht voreingestellt');
  }
  if(cfg.settings&&Object.keys(cfg.settings).length){
    const n='assets/system/settings/settings.xml',e=zip.byName.get(n);
    if(e){
      let x=repl.has(n)?td.decode(repl.get(n).u8):td.decode(await readEntry(zip,e)),ok=[],miss=[];
      for(const[k,v]of Object.entries(cfg.settings)){const r=setSettingDefault(x,k,v);if(r!==null){x=r;ok.push(k)}else miss.push(k)}
      repl.set(n,{u8:te.encode(x),compress:true});
      log('Voreinstellungen gesetzt: '+ok.length+(miss.length?' (nicht gefunden: '+miss.join(', ')+')':''));
    }else log('WARNUNG: settings.xml fehlt – Voreinstellungen nicht gesetzt');
  }
  {
    const mf=zip.byName.get('assets/system/addon-manifest.xml');
    if(!mf){if(cfg.addons.length)log('WARNUNG: addon-manifest.xml fehlt – eingebaute Addons werden nicht aktiviert')}
    else if(cfg.addons.length){
      let x=td.decode(await readEntry(zip,mf));const add=[];
      for(const a of cfg.addons){
        const re=new RegExp('<addon[^>]*>\\s*'+a.id.replace(/\./g,'\\.')+'\\s*</addon>');
        if(!re.test(x))add.push('  <addon>'+a.id+'</addon>');
      }
      if(add.length){
        if(!x.includes('</addons>'))throw new Error('addon-manifest.xml hat ein unbekanntes Format.');
        x=x.replace('</addons>',add.join('\n')+'\n</addons>');
        repl.set('assets/system/addon-manifest.xml',{u8:te.encode(x),compress:true});
        log(add.length+' Addon(s) im Addon-Manifest aktiviert');
      }
    }
  }
  for(const[n,u8]of Object.entries(cfg.replace||{}))if(zip.byName.has(n))repl.set(n,{u8,compress:false});
  for(const ic of cfg.icons||[]){
    if(!zip.byName.has(ic.name))continue;
    repl.set(ic.name,{u8:await cfg.makeIcon(ic.w,ic.h,ic),compress:false});
  }
  const files=[];
  for(const a of cfg.addons){
    const fl=await sourceAddonFiles(a.zip,a.id);
    if((cfg.noService||[]).includes(a.id)){
      const ax=fl.find(f=>f.path==='assets/addons/'+a.id+'/addon.xml');
      if(ax){
        const x=td.decode(await readEntry(ax.zip,ax.e));
        const y=x.replace(/<extension\b[^>]*point="xbmc\.service"[^>]*\/>/g,'').replace(/<extension\b[^>]*point="xbmc\.service"[^>]*>[\s\S]*?<\/extension>/g,'');
        if(y!==x){ax.u8=te.encode(y);log('Start-Dienst entfernt (Absturzschutz): '+a.id)}
      }
    }
    files.push(...fl);
  }
  const extraFiles=Object.entries(cfg.extraFiles||{});
  const newPaths=new Set([...files.map(f=>f.path),...extraFiles.map(x=>x[0])]),out=new ZipOut(),total=zip.entries.length+files.length+extraFiles.length;let done=0;
  for(const e of zip.entries){
    prog(++done/total);
    if(/^META-INF\/.*\.(SF|RSA|DSA|EC)$/i.test(e.name)||e.name==='META-INF/MANIFEST.MF')continue;
    if(newPaths.has(e.name))continue;
    const r=repl.get(e.name);
    if(r){await out.addBytes(e.name,r.u8,r.compress);continue}
    const[s,t]=await dataRange(zip,e);
    out.addRaw(e.name,{method:e.method,crc:e.crc,csize:e.csize,usize:e.usize,time:e.time,date:e.date},zip.blob.slice(s,t));
  }
  for(const f of files){
    prog(++done/total);
    if(f.u8){await out.addBytes(f.path,f.u8,true);continue}
    const e=f.e,[s,t]=await dataRange(f.zip,e);
    out.addRaw(f.path,{method:e.method,crc:e.crc,csize:e.csize,usize:e.usize,time:e.time,date:e.date},f.zip.blob.slice(s,t));
  }
  for(const[p,txt]of extraFiles){prog(++done/total);await out.addBytes(p,te.encode(txt),true)}
  return out.finish();
}

const cfg=JSON.parse(fs.readFileSync(process.env.BUILD_CONFIG||'build.json','utf8'));
if(!Array.isArray(cfg.noService))cfg.noService=['plugin.program.ftp'];
const log=m=>console.log(m);
const GH=process.env.GITHUB_TOKEN;
for(const k of['icon','banner','splash','logo']){
  if(cfg[k]&&fs.existsSync(cfg[k]))continue;
  const f=['png','jpg','jpeg','webp'].map(x=>k+'.'+x).find(x=>fs.existsSync(x));
  if(f)cfg[k]=f;else delete cfg[k];
}
async function getBlob(url){
  if(url.startsWith('file://')){if(!fs.existsSync(new URL(url))){const e=new Error(url+' -> 404');e.status=404;throw e}return fs.openAsBlob(new URL(url))}
  const h={'user-agent':'kodi-build'};
  if(GH&&url.startsWith('https://api.github.com/'))h.authorization='Bearer '+GH;
  const r=await fetch(url,{headers:h,redirect:'follow'});
  if(!r.ok){const e=new Error(url+' -> '+r.status);e.status=r.status;throw e}
  return r.blob();
}
const base=cfg.repoBase.endsWith('/')?cfg.repoBase:cfg.repoBase+'/';
function verKey(s){return s.split(/[^0-9]+/).filter(Boolean).map(Number)}
function verCmp(a,b){const x=verKey(a),y=verKey(b);for(let i=0;i<Math.max(x.length,y.length);i++){const d=(x[i]||0)-(y[i]||0);if(d)return d}return 0}
async function listZips(id){
  if(base.startsWith('file://'))return fs.readdirSync(new URL(base+id+'/')).filter(n=>n.endsWith('.zip'));
  const m=/^https:\/\/([^.\/]+)\.github\.io\/([^\/]+)\//.exec(base);
  if(!m)return[];
  const j=JSON.parse(td.decode(new Uint8Array(await(await getBlob('https://api.github.com/repos/'+m[1]+'/'+m[2]+'/contents/'+id)).arrayBuffer())));
  return j.map(f=>f.name).filter(n=>n.endsWith('.zip'));
}
async function fetchAddonZip(id,version){
  try{return await getBlob(base+id+'/'+id+'-'+version+'.zip')}
  catch(e){
    if(e.status!==404)throw e;
    const zips=(await listZips(id)).filter(n=>n.startsWith(id+'-'));
    if(!zips.length)throw new Error(id+': keine ZIP im Repo gefunden');
    const ver=n=>n.slice(id.length+1,-4);
    zips.sort((a,b)=>verCmp(ver(a),ver(b)));
    const near=zips.filter(n=>ver(n).startsWith(version)),pick=near.length?near.at(-1):zips.at(-1);
    log('  '+id+': nehme '+pick);
    return getBlob(base+id+'/'+pick);
  }
}
const repoXml=td.decode(new Uint8Array(await(await getBlob(base+'addons.xml')).arrayBuffer()));
const repo=new Map(parseAddonsXml(repoXml).map(a=>[a.id,a]));
const got=new Map(),extern=new Set(),queue=[...cfg.addons];
const umbenannt=new Set();
async function echteId(z,fallback){
  const e0=z.entries.find(e=>!e.name.startsWith('__MACOSX/'));
  const folder=e0?e0.name.split('/')[0]:fallback;
  const ae=z.byName.get(folder+'/addon.xml');
  if(!ae)return{folder,id:fallback,xml:''};
  const xml=td.decode(await readEntry(z,ae));
  const m=/<addon\s[^>]*?\bid="([^"]+)"/.exec(xml);
  return{folder,id:m?m[1]:fallback,xml};
}
const DESK='plugin.video.kodidesktop',SMENU='script.itspossible.start',OWNB='script.itspossible.ownbuild';
async function addExtra(blob,label){
  const z=await openZip(blob),f0=z.entries[0].name.split('/')[0];
  const r=await echteId(z,f0),id=r.id;
  if(id!==f0)log('HINWEIS: Ordner '+f0+' heißt in der addon.xml '+id+', es wird '+id+' verwendet');
  if(id===DESK&&!cfg.desktop){log('Zusatz übersprungen: '+id+' (Desktop-Ansicht nicht gewählt)');return}
  if(id===SMENU&&!cfg.startmenu){log('Zusatz übersprungen: '+id+' (Startmenü nicht gewählt)');return}
  if(id===OWNB&&!(cfg.ownBuild&&cfg.ownBuild.url)){log('Zusatz übersprungen: '+id+' (kein eigener Build)');return}
  if((cfg.repoAll||[]).includes(id)&&!(cfg.repos||[]).includes(id)){log('Zusatz übersprungen: '+id+' (Repository nicht gewählt)');return}
  got.set(id,{id,zip:z});log('Zusatz: '+id+' ('+label+')');
  if(r.xml)parseRequires(r.xml).forEach(d=>queue.push(d));
}
if(fs.existsSync('extra'))for(const f of fs.readdirSync('extra').filter(n=>n.endsWith('.zip')))await addExtra(await fs.openAsBlob('extra/'+f),f);
for(const u of cfg.extraZipUrls||[])await addExtra(await getBlob(u),u);
for(const id of cfg.repos||[]){
  if(got.has(id))continue;
  const u=(cfg.repoZips||{})[id];
  if(!u){log('WARNUNG: Für das Repository '+id+' ist keine Adresse hinterlegt');continue}
  try{await addExtra(await getBlob(u),u)}catch(e){log('WARNUNG: Repository '+id+' konnte nicht geladen werden: '+e.message)}
  if(!got.has(id))log('WARNUNG: Repository '+id+' fehlt im Paket');
}
const fremdListen=new Map();
const fremdText=async u=>{const x=new Uint8Array(await(await getBlob(u)).arrayBuffer());return td.decode(x[0]===0x1f&&x[1]===0x8b?zlib.gunzipSync(x):x)};
async function fremdListe(b){
  b=b.endsWith('/')?b:b+'/';
  if(!fremdListen.has(b)){
    try{fremdListen.set(b,new Map(parseAddonsXml(await fremdText(b+'addons.xml')).map(a=>[a.id,a])))}
    catch(e){log('WARNUNG: Liste '+b+' nicht erreichbar: '+e.message);fremdListen.set(b,new Map())}
  }
  return fremdListen.get(b);
}
async function fremdLaden(id,bases,label){
  for(let b of bases){
    b=b.endsWith('/')?b:b+'/';
    const a=(await fremdListe(b)).get(id);
    if(!a)continue;
    let blob=null,last=null;
    for(const u of[b+'zip/'+id+'/'+id+'-'+a.version+'.zip',b+id+'/'+id+'-'+a.version+'.zip']){
      try{blob=await getBlob(u);break}catch(e){last=e}
    }
    if(!blob){log('WARNUNG: '+id+' '+a.version+' nicht ladbar: '+(last&&last.message));continue}
    await addExtra(blob,(label||'Fremd-Repository')+' '+a.version);
    if(got.has(id))return true;
  }
  return false;
}
for(const f of cfg.foreign||[]){
  if(got.has(f.id))continue;
  try{await fremdLaden(f.id,f.bases||[f.base],f.repo)}catch(e){log('WARNUNG: Addon '+f.id+' aus '+f.repo+' konnte nicht geladen werden: '+e.message)}
  if(!got.has(f.id))log('WARNUNG: Addon '+f.id+' fehlt im Paket');
}
const KODI_FEST=new Set(['script.module.pil','script.module.pycryptodome']);
let offRepo=null;
async function offizielleModule(){
  if(offRepo)return offRepo;
  offRepo={base:'',map:new Map()};
  for(const br of(cfg.kodi==='21'?['omega']:['piers','omega'])){
    for(const host of(process.env.KODI_MIRROR?[process.env.KODI_MIRROR]:['https://mirrors.kodi.tv/addons/','https://ftp.fau.de/xbmc/addons/'])){
      try{
        const x=td.decode(new Uint8Array(await(await getBlob(host+br+'/addons.xml')).arrayBuffer()));
        const m=new Map(parseAddonsXml(x).filter(a=>/^script\.module\./.test(a.id)).map(a=>[a.id,a]));
        if(m.size){offRepo={base:host+br+'/',map:m};log('Offizielles Kodi-Repo: '+br+' ('+m.size+' Module)');return offRepo}
      }catch(e){log('  Offizielles Repo '+host+br+' nicht erreichbar: '+e.message)}
    }
  }
  return offRepo;
}
while(queue.length){
  const id=queue.shift();if(got.has(id)||umbenannt.has(id))continue;
  let a=repo.get(id);
  if(!a){
    if(!/^script\.module\./.test(id)||KODI_FEST.has(id)){if((cfg.foreignBases||[]).length&&await fremdLaden(id,cfg.foreignBases,'Abhängigkeit aus Fremd-Repository'))continue;extern.add(id);continue}
    const off=await offizielleModule(),o=off.map.get(id);
    if(!o){if((cfg.foreignBases||[]).length&&await fremdLaden(id,cfg.foreignBases,'Abhängigkeit aus Fremd-Repository'))continue;extern.add(id);continue}
    try{
      log('Lade '+id+' '+o.version+' (Abhängigkeit, offizielles Kodi-Repo)');
      const zip=await openZip(await getBlob(off.base+id+'/'+id+'-'+o.version+'.zip'));got.set(id,{id,zip});
      const e=zip.byName.get(id+'/addon.xml');
      if(e)parseRequires(td.decode(await readEntry(zip,e))).forEach(d=>queue.push(d));
    }catch(e){log('WARNUNG: '+id+' konnte nicht geladen werden: '+e.message);extern.add(id)}
    continue;
  }
  log('Lade '+id+' '+a.version+(cfg.addons.includes(id)?'':' (Abhängigkeit)'));
  const zip=await openZip(await fetchAddonZip(id,a.version));
  const r=await echteId(zip,id);
  if(r.id!==id){log('HINWEIS: '+id+' heißt in der addon.xml '+r.id+', es wird '+r.id+' verwendet');umbenannt.add(id)}
  if(got.has(r.id))continue;
  got.set(r.id,{id:r.id,zip});
  if(r.xml)parseRequires(r.xml).forEach(d=>queue.push(d));
}
for(const id of[...extern])if(got.has(id))extern.delete(id);
if(extern.size)log('HINWEIS: nicht im Repo und nicht in extra/: '+[...extern].join(', '));
if(cfg.defaultSkin&&!got.has(cfg.defaultSkin))log('WARNUNG: Standard-Skin '+cfg.defaultSkin+' ist nicht unter den Addons.');

let extraFiles={};
if(cfg.desktop){
  if(!got.has(DESK))log('WARNUNG: Desktop-Addon fehlt (Repo oder extra/) – Desktop-Ansicht wird nicht eingerichtet');
  else{
    const skip=/^(script\.(module|service|skin|common|kodi)\.|repository\.|resource\.|skin\.|service\.)/;
    const items=cfg.addons.filter(id=>id!==DESK&&!skip.test(id)&&got.has(id)).map(id=>({id}));
    extraFiles['assets/addons/'+DESK+'/desk_seed.json']=JSON.stringify({v:1,autostart:cfg.desktopAutostart!==false,style:cfg.desktopStyle||'',items});
    log('Desktop: '+items.length+' Symbole vorbereitet'+(cfg.desktopAutostart!==false?', Autostart an':'')+(cfg.desktopStyle?', Design '+cfg.desktopStyle:''));
  }
}

if(cfg.ownBuild&&cfg.ownBuild.url){
  if(!got.has(OWNB))log('WARNUNG: Addon für den eigenen Build fehlt (extra/) – der Build wird nicht angeboten');
  else{
    extraFiles['assets/addons/'+OWNB+'/ownbuild.json']=JSON.stringify({v:1,name:cfg.name,url:cfg.ownBuild.url});
    log('Eigener Build hinterlegt: '+new URL(cfg.ownBuild.url).hostname);
  }
}
if(cfg.startmenu){
  if(!got.has(SMENU))log('WARNUNG: Startmenü-Addon fehlt (extra/) – Startmenü wird nicht eingerichtet');
  else{
    const skip=/^(script\.(module|service|skin|common|kodi)\.|repository\.|resource\.|skin\.|service\.)/;
    const items=cfg.addons.filter(id=>id!==DESK&&id!==SMENU&&!skip.test(id)&&got.has(id)).map(id=>({id}));
    extraFiles['assets/addons/'+SMENU+'/tiles_seed.json']=JSON.stringify({v:1,items});
    log('Startmenü: '+items.length+' Kacheln vorbereitet');
  }
}

function convertImage(src,w,h,fmt){
  const pre=/\.png$/i.test(src)?'png:':/\.jpe?g$/i.test(src)?'jpeg:':/\.webp$/i.test(src)?'webp:':'';
  const args=['-limit','area','64MP','-limit','memory','512MiB',pre+src,'-resize',w+'x'+h+'^','-gravity','center','-extent',w+'x'+h,fmt+':-'];
  for(const bin of['magick','convert']){
    try{return new Uint8Array(execFileSync(bin,args,{maxBuffer:64<<20}))}catch(e){if(e.code!=='ENOENT')throw e}
  }
  throw new Error('ImageMagick fehlt');
}
const PLATT={'arm64-v8a':'android-aarch64','armeabi-v7a':'android-armv7'};
async function binaerAddon(id,abi){
  const pf=PLATT[abi];if(!pf)throw new Error('ABI '+abi+' wird nicht unterstützt');
  const hosts=process.env.KODI_MIRROR?[process.env.KODI_MIRROR]:['https://mirrors.kodi.tv/addons/','https://ftp.fau.de/xbmc/addons/'];
  let last=null;
  for(const host of hosts){
    const dir=host+(cfg.kodi==='21'?'omega':'piers')+'/'+id+(host.startsWith('file://')?'+':'%2B')+pf+'/';
    try{
      let names;
      if(dir.startsWith('file://'))names=fs.readdirSync(new URL(dir));
      else names=[...td.decode(new Uint8Array(await(await getBlob(dir)).arrayBuffer())).matchAll(/href="([^"]+\.zip)"/g)].map(m=>decodeURIComponent(m[1]).split('/').pop());
      const zips=names.filter(n=>n.startsWith(id+'-')&&n.endsWith('.zip')).sort((a,b)=>verCmp(a.slice(id.length+1,-4),b.slice(id.length+1,-4)));
      if(!zips.length)throw new Error('keine ZIP in '+dir);
      log('  '+id+' ('+pf+'): nehme '+zips.at(-1));
      return {id,zip:await openZip(await getBlob(dir+encodeURIComponent(zips.at(-1))))};
    }catch(e){last=e}
  }
  throw last||new Error('kein Spiegelserver erreichbar');
}

function kopiereKlassen(root,pkg){
  const np=pkg.replace(/\./g,'/'),src=path.join(root,'org/xbmc/kodi');let n=0;
  const walk=d=>{for(const f of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,f.name);if(f.isDirectory())walk(p);else if(f.name.endsWith('.smali')){
    const rel=path.relative(src,p),t=fs.readFileSync(p,'utf8').split('org/xbmc/kodi').join(np).split('org.xbmc.kodi').join(pkg),q=path.join(root,np,rel);
    fs.mkdirSync(path.dirname(q),{recursive:true});fs.writeFileSync(q,t);n++}}};
  walk(src);return n;
}
async function klonDex(zip,pkg,log){
  const e=zip.byName.get('classes.dex');if(!e)throw new Error('classes.dex fehlt');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dexklon-'));
  let jar=process.env.DEX_JAR;
  if(!jar||!fs.existsSync(jar)){
    jar=path.join(dir,'apktool.jar');
    log('  Lade Apktool für die Klassen-Kopie');
    fs.writeFileSync(jar,Buffer.from(await(await getBlob('https://github.com/iBotPeaches/Apktool/releases/download/v2.10.0/apktool_2.10.0.jar')).arrayBuffer()));
  }
  const cls=path.join(dir,'j');fs.mkdirSync(cls);
  const src=fs.existsSync('tools/Dx.java')?'tools/Dx.java':null;if(!src)throw new Error('tools/Dx.java fehlt');
  fs.copyFileSync(src,path.join(dir,'Dx.java'));
  const sh=(args)=>execFileSync('java',['-Xmx2g','-cp',jar+path.delimiter+cls,'Dx',...args],{stdio:'pipe',maxBuffer:1<<28});
  execFileSync('javac',['-cp',jar,'-d',cls,path.join(dir,'Dx.java')],{stdio:'pipe'});
  const dex=path.join(dir,'classes.dex'),sm=path.join(dir,'sm'),neu=path.join(dir,'new.dex');
  fs.writeFileSync(dex,await readEntry(zip,e));
  sh(['dis',dex,sm]);
  const n=kopiereKlassen(sm,pkg);if(!n)throw new Error('keine Klassen unter org/xbmc/kodi gefunden');
  sh(['build',sm,neu]);
  const u8=new Uint8Array(fs.readFileSync(neu));
  log('  Klassen kopiert: '+n+' (classes.dex '+(u8.length/1048576).toFixed(1)+' MB)');
  fs.rmSync(dir,{recursive:true,force:true});
  return u8;
}
const have=f=>f&&fs.existsSync(f);
fs.mkdirSync('out',{recursive:true});
const safe=cfg.name.replace(/[^A-Za-z0-9._-]+/g,'-').replace(/^-+|-+$/g,'')||'kodi';
let made=0;
for(const a of cfg.apks){
  if(!a.url){log('Überspringe '+a.abi+' (keine URL)');continue}
  log('\n=== '+a.abi+' ===\nLade Kodi-APK');
  const blob=await getBlob(a.url),zip=await openZip(blob);
  {
    const ve=zip.entries.find(x=>x.name==='assets/addons/xbmc.addon/addon.xml');
    const vm=ve?/<addon[^>]*\sversion="([^"]+)"/.exec(new TextDecoder().decode(await readEntry(zip,ve))):null;
    const kv=vm?vm[1]:'unbekannt';
    const libs=zip.entries.filter(x=>/^lib\/[^/]+\/libkodi\.so$/.test(x.name)).map(x=>x.name.split('/')[1]);
    log('Kodi-Basis: Version '+kv+', Bibliotheken: '+(libs.join(', ')||'keine libkodi.so gefunden'));
    if(!libs.includes(a.abi))log('WARNUNG: Diese APK enthält keine libkodi.so für '+a.abi+'. Das ist die falsche Basis-APK.');
    if(globalThis.__kv&&globalThis.__kv!==kv)log('WARNUNG: Die Kodi-Basis-Versionen der APKs sind verschieden ('+globalThis.__kv+' und '+kv+'). Die Pakete passen dann nicht zusammen.');
    globalThis.__kv=globalThis.__kv||kv;
  }
  let icons=[],arscDrop=null;const replace={};
  if(have(cfg.icon)||have(cfg.banner)||have(cfg.logo)){
    const d=await detectIcons(zip);
    if(d.checked){
      for(const x of iconDefaults(d.items)){
        if(!x.on)continue;
        const src=x.role==='banner'?cfg.banner:x.role==='logo'?(have(cfg.logo)?cfg.logo:cfg.icon):cfg.icon;
        if(have(src))icons.push({...x,src});
      }
    }
    if(icons.some(x=>x.role==='icon')&&d.adaptive&&d.adaptive.length)arscDrop=d.adaptive.slice();
    log('Icons/Banner/Logo: '+icons.length+(icons.length?' ('+icons.map(x=>x.role+' '+x.w+'x'+x.h).join(', ')+')':''));
  }
  const pngJpg=e=>/\.png$/i.test(e.name)?'PNG32':'JPEG';
  async function swap(e,src,note){
    const raw=await readEntry(zip,e),s=/\.png$/i.test(e.name)?pngSize(raw):jpegSize(raw);
    if(!s)return;
    replace[e.name]=convertImage(src,s.w,s.h,pngJpg(e));media.push(note+' '+s.w+'x'+s.h);
  }
  const media=[];
  for(const e of zip.entries){
    const n=e.name;
    if(/^assets\/media\/(splash\.(png|jpe?g)|applaunch_screen\.png)$/i.test(n)){if(have(cfg.splash))await swap(e,cfg.splash,'Startbild')}
    else if(/^assets\/media\/icon\d+x\d+\.png$/i.test(n)||/^assets\/media\/vendor_icon\.png$/i.test(n)){if(have(cfg.icon))await swap(e,cfg.icon,'Symbol')}
    else if(/^assets\/media\/banner\.png$/i.test(n)){if(have(cfg.banner))await swap(e,cfg.banner,'Banner')}
    else if(/^assets\/media\/vendor_logo\.png$/i.test(n)){if(have(cfg.logo))await swap(e,cfg.logo,'Logo')}
    else if(have(cfg.splash)&&/^res\/[^/]+\.(png|jpe?g)$/i.test(n)&&e.usize>2000&&e.usize<3000000){
      const s=imageSize(await readEntry(zip,e));
      if(s&&s.w>=1280&&s.h>=720&&Math.abs(s.w/s.h-16/9)<0.02)await swap(e,cfg.splash,'Start-Hintergrund');
    }
  }
  if(media.length)log('Bilder in der App ersetzt: '+media.length+' ('+[...new Set(media)].slice(0,8).join(', ')+')');
  const settings={};
  if(cfg.unknownSources!==false)settings['addons.unknownsources']='true';
  if(cfg.german!==false&&got.has('resource.language.de_de')){
    Object.assign(settings,{'locale.language':'resource.language.de_de','locale.country':'Deutschland','locale.keyboardlayouts':'German QWERTZ','locale.activekeyboardlayout':'German QWERTZ','locale.audiolanguage':'default','subtitles.languages':'German'});
  }else if(cfg.german!==false)log('HINWEIS: Sprachpaket resource.language.de_de fehlt in extra/ – Deutsch wird nicht voreingestellt');
  if(cfg.guiSounds!==true)settings['audiooutput.guisoundmode']='0';
  const addonsA=[...got.values()].filter(x=>{
    const ok=x.zip.entries.some(e=>/^[^/]+\/addon\.xml$/.test(e.name));
    if(!ok)log('WARNUNG: '+x.id+' hat keine addon.xml und wird nicht eingebaut');
    return ok;
  });
  {
    const ss=cfg.screensaver||'';let mode=null;
    if(ss==='asteroids'){
      try{addonsA.push(await binaerAddon('screensaver.asteroids',a.abi));mode='screensaver.asteroids';log('Bildschirmschoner Asteroids eingebaut')}
      catch(e){log('WARNUNG: Asteroids konnte nicht geladen werden ('+e.message+'). Es bleibt beim Kodi-Standard.')}
    }else if(ss==='black')mode='screensaver.xbmc.builtin.black';
    else if(ss==='dim')mode='screensaver.xbmc.builtin.dim';
    else if(ss==='aus')mode='';
    if(mode!==null)settings['screensaver.mode']=mode;
  }
  Object.assign(settings,cfg.settings||{});
  const SK=new Set(Array.isArray(cfg.skip)?cfg.skip:[]);
  if(SK.size)log('TESTLAUF: übersprungen wird: '+[...SK].join(', '));
  const noPkg=SK.has('paket')||SK.has('pkg'),noVer=SK.has('paket')||SK.has('ver'),noLbl=SK.has('paket')||SK.has('label');
  const mo={};
  let pkg=cfg.package,dexU8=null;
  if(!noPkg&&pkg&&pkg!=='org.xbmc.kodi'){
    try{dexU8=await klonDex(zip,pkg,log);log('Java-Klassen für '+pkg+' kopiert')}
    catch(e){log('WARNUNG: Klassen-Kopie fehlgeschlagen ('+e.message+'). die App behält deshalb org.xbmc.kodi.');pkg='org.xbmc.kodi'}
  }
  if(!noPkg){mo.package=pkg;if(SK.has('rechte'))mo.keepPerm=true;if(SK.has('provider'))mo.keepAuth=true;if(SK.has('prozess'))mo.keepProc=true}
  if(!noVer){mo.versionName=cfg.versionName;mo.versionCode=cfg.versionCode}
  const out=await buildApk({zip,dexU8,libPatch:!!cfg.libPatch,manifest:Object.keys(mo).length?mo:null,
    oldName:cfg.oldName||'Kodi',newName:noLbl?(cfg.oldName||'Kodi'):cfg.name,defaultSkin:SK.has('einstellungen')?'':cfg.defaultSkin,addons:SK.has('addons')?[]:addonsA,icons:SK.has('bilder')?[]:icons,replace:SK.has('bilder')?{}:replace,arscDrop:SK.has('bilder')||SK.has('paket')?null:arscDrop,settings:SK.has('einstellungen')?{}:settings,extraFiles:SK.has('addons')?{}:extraFiles,noService:cfg.noService,makeIcon:async(w,h,ic)=>convertImage(ic.src,w,h,'PNG32')},log,()=>{});
  const file='out/'+safe+(cfg.fileTag||'')+'-'+cfg.versionName+'-'+a.abi+'-unsigned.apk';
  fs.writeFileSync(file,Buffer.from(await out.arrayBuffer()));log('Geschrieben: '+file);made++;
}
if(!made){console.error('FEHLER: Keine APK-URL in build.json (apks[].url).');process.exit(1)}
