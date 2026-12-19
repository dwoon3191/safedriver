/* xlsx 셀 배경색 읽기 (v2.10): 배차일지의 색 표시를 앱에서도 같게 보여 주기 위한 작은 도구.
   SheetJS 무료판은 색을 주지 않으므로 xlsx(zip) 안의 styles.xml · theme · 시트 XML을 직접 읽는다.
   읽지 못하면 null을 돌려주고, 배차 자료 저장에는 영향이 없다. */
(function(root){
 'use strict';
 const td=new TextDecoder('utf-8');
 async function inflate(bytes){
  const ds=new DecompressionStream('deflate-raw'),w=ds.writable.getWriter();
  w.write(bytes);w.close();
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());
 }
 function unzip(buf){
  const u=new Uint8Array(buf),dv=new DataView(u.buffer,u.byteOffset,u.byteLength);
  let e=u.length-22;
  while(e>=0&&dv.getUint32(e,true)!==0x06054b50)e--;
  if(e<0)throw new Error('zip 아님');
  const n=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);const files=new Map();
  for(let i=0;i<n;i++){
   if(dv.getUint32(p,true)!==0x02014b50)throw new Error('zip 구조 오류');
   const method=dv.getUint16(p+10,true),csize=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),el=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lho=dv.getUint32(p+42,true);
   files.set(td.decode(u.subarray(p+46,p+46+nl)),{method,csize,lho});
   p+=46+nl+el+cl;
  }
  return async name=>{
   const f=files.get(name);if(!f)return null;
   const nl=dv.getUint16(f.lho+26,true),el=dv.getUint16(f.lho+28,true),s=f.lho+30+nl+el,data=u.subarray(s,s+f.csize);
   return td.decode(f.method===0?data:await inflate(data));
  };
 }
 const attr=(tag,name)=>{const m=tag.match(new RegExp('(?:^|[\\s<])'+name+'="([^"]*)"'));return m?m[1]:null;};
 const unesc=s=>String(s).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
 const hex2=n=>Math.max(0,Math.min(255,Math.round(n))).toString(16).padStart(2,'0').toUpperCase();
 function tint(rgb,t){
  if(!t)return rgb;
  let r=parseInt(rgb.slice(0,2),16)/255,g=parseInt(rgb.slice(2,4),16)/255,b=parseInt(rgb.slice(4,6),16)/255;
  const mx=Math.max(r,g,b),mn=Math.min(r,g,b);let h=0,s=0,l=(mx+mn)/2;
  if(mx!==mn){const d=mx-mn;s=l>0.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?((g-b)/d+(g<b?6:0)):mx===g?((b-r)/d+2):((r-g)/d+4);h/=6;}
  l=t<0?l*(1+t):l*(1-t)+t;
  const f=(p,q,x)=>{if(x<0)x+=1;if(x>1)x-=1;return x<1/6?p+(q-p)*6*x:x<1/2?q:x<2/3?p+(q-p)*(2/3-x)*6:p;};
  if(s===0){r=g=b=l;}else{const q=l<0.5?l*(1+s):l+s-l*s,p=2*l-q;r=f(p,q,h+1/3);g=f(p,q,h);b=f(p,q,h-1/3);}
  return hex2(r*255)+hex2(g*255)+hex2(b*255);
 }
 function themeColors(xml){
  const blk=(xml.match(/<a:clrScheme[\s\S]*?<\/a:clrScheme>/)||[''])[0],out={};
  for(const k of ['dk1','lt1','dk2','lt2','accent1','accent2','accent3','accent4','accent5','accent6']){
   const m=blk.match(new RegExp('<a:'+k+'>([\\s\\S]*?)</a:'+k+'>'));if(!m)continue;
   const c=m[1].match(/(?:srgbClr val|lastClr)="([0-9A-Fa-f]{6})"/);if(c)out[k]=c[1].toUpperCase();
  }
  // 엑셀의 테마 번호 순서: 0 lt1, 1 dk1, 2 lt2, 3 dk2, 4~9 accent1~6
  return [out.lt1,out.dk1,out.lt2,out.dk2,out.accent1,out.accent2,out.accent3,out.accent4,out.accent5,out.accent6];
 }
 function colorOf(tag,theme){
  const rgb=attr(tag,'rgb'),th=attr(tag,'theme'),tn=attr(tag,'tint');
  if(rgb&&/^[0-9A-Fa-f]{8}$/.test(rgb))return rgb.slice(2).toUpperCase();
  if(th!=null&&theme[Number(th)])return tint(theme[Number(th)],tn?Number(tn):0);
  return null;
 }
 /* 시트 한 장의 배경색 격자를 읽는다. 반환: {grid:[행][열]='RRGGBB'|null, rows, cols} 또는 null */
 async function read(buf,sheetName){
  try{
   const rd=await unzip(buf);
   const wbx=await rd('xl/workbook.xml'),rels=await rd('xl/_rels/workbook.xml.rels'),sty=await rd('xl/styles.xml');
   if(!wbx||!rels||!sty)return null;
   const th=themeColors((await rd('xl/theme/theme1.xml'))||'');
   let rid=null;
   for(const t of wbx.match(/<sheet\b[^>]*>/g)||[])if(unesc(attr(t,'name')||'').normalize('NFC')===String(sheetName).normalize('NFC')){rid=attr(t,'r:id');break;}
   if(!rid)return null;
   let target=null;
   for(const t of rels.match(/<Relationship\b[^>]*>/g)||[])if(attr(t,'Id')===rid){target=attr(t,'Target');break;}
   if(!target)return null;
   target=target.replace(/^\/?(xl\/)?/,'xl/');
   const sx=await rd(target);if(!sx)return null;
   const fillsBlk=(sty.match(/<fills\b[\s\S]*?<\/fills>/)||[''])[0],fills=[];
   for(const f of fillsBlk.match(/<fill>[\s\S]*?<\/fill>/g)||[]){
    if(!/patternType="solid"/.test(f)){fills.push(null);continue;}
    const fg=(f.match(/<fgColor\b[^>]*>/)||[''])[0];fills.push(fg?colorOf(fg,th):null);
   }
   const xfBlk=(sty.match(/<cellXfs\b[\s\S]*?<\/cellXfs>/)||[''])[0],xf=[];
   for(const t of xfBlk.match(/<xf\b[^>]*>/g)||[])xf.push(Number(attr(t,'fillId')||0));
   const grid=[];let maxC=0,maxR=0;
   const colNum=s=>{let n=0;for(const ch of s)n=n*26+(ch.charCodeAt(0)-64);return n-1;};
   for(const t of sx.match(/<c\b[^>]*>/g)||[]){
    const r=attr(t,'r'),s=attr(t,'s');if(!r||s==null)continue;
    const m=r.match(/^([A-Z]+)(\d+)$/);if(!m)continue;
    const col=colNum(m[1]),row=Number(m[2])-1,c=fills[xf[Number(s)]]||null;
    if(!c)continue;
    (grid[row]||(grid[row]=[]))[col]=c;
    if(col>maxC)maxC=col;if(row>maxR)maxR=row;
   }
   return {grid,rows:maxR+1,cols:maxC+1};
  }catch(err){return null;}
 }
 const api={read,tint};
 root.XlsxFill=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
