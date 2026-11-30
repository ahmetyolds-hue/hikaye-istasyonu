(() => {
'use strict';
const $=id=>document.getElementById(id);
const login=$('admin-login'),keyInput=$('admin-key'),data=$('admin-data'),status=$('admin-status');
let key='', busy=false, generation=0;
const labels={web:'Web',instagram:'Instagram',veli:'Veli',satin:'Satın aldı',odunc:'Ödünç aldı',mevcut:'Kitaplığında vardı',hayir:'Edinmedi',baslamadi:'Başlamadı',basladi:'Başladı',yari:'Yarısında',bitiriyor:'Bitiriyor',bitti:'Bitirdi',nerede:'Nereden edinilir?',erisim:'Erişim zorluğu',zaman:'Zaman ihtiyacı',diger:'Diğer'};
function node(tag,text){const n=document.createElement(tag);n.textContent=String(text);return n;}
function clear(){generation++;key='';keyInput.value='';data.hidden=true;login.hidden=false;for(const id of ['summary','invites','invite-result'])$(id).replaceChildren();}
async function api(path,method='GET'){
 const current=generation;
 const r=await fetch('/api/anket/admin/'+path,{method,credentials:'omit',cache:'no-store',headers:{Authorization:'Bearer '+key,...(method==='POST'?{'Content-Type':'application/json'}:{})},...(method==='POST'?{body:'{}'}:{})});
 if(current!==generation)throw Error('Oturum kapandı.');
 if(r.status===401){clear();throw Error('Yetkisiz erişim.');}
 if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))throw Error('İşlem gerçekleştirilemedi.');
 return r.json();
}
function table(target,headers,rows){
 const t=document.createElement('table'),head=document.createElement('thead'),body=document.createElement('tbody'),tr=document.createElement('tr');
 for(const h of headers)tr.append(node('th',h));head.append(tr);
 for(const row of rows){const tr=document.createElement('tr');for(const c of row)tr.append(node('td',c));body.append(tr);}
 t.append(head,body);target.replaceChildren(t);
}
async function refresh(){
 const s=await api('summary');const groups=s.groups;
 const counts=['web','instagram','veli'].map(source=>{
   const g=groups.filter(x=>x.source===source),total=g.reduce((a,x)=>a+x.n,0), acquired=g.reduce((a,x)=>a+(x.edinme!=='hayir'?x.n:0),0),started=g.reduce((a,x)=>a+(x.okuma!=='baslamadi'?x.n:0),0);
   return [labels[source],total,acquired,started,g.reduce((a,x)=>a+(x.okuma==='bitti'?x.n:0),0)];
 });
 table($('summary'),['Kanal','Yanıt','Edinen','Başlayan / bitiren','Bitiren'],counts);
 $('summary').append(node('p','Davetli yanıtı: '+counts[2][1]+' / '+s.invite_count+' oluşturulan davet. Üye sayısı değildir.'));
 table($('invites'),['Yolcu kodu','Kitap','Okuma','Destek','Geçerlilik'],s.invites.map(i=>[i.member_ref,labels[i.edinme]||'Yanıt yok',labels[i.okuma]||'—',labels[i.destek]||'—',new Date(i.expires_at*1000).toLocaleDateString('tr-TR')]));
 data.hidden=false;login.hidden=true;status.textContent='Veriler güncellendi.';
}
async function run(fn){if(busy)return;busy=true;try{await fn();}catch(e){status.textContent=e.message;}finally{busy=false;}}
login.addEventListener('submit',e=>{e.preventDefault();if(!login.reportValidity())return;key=keyInput.value;keyInput.value='';run(refresh);});
$('refresh').addEventListener('click',()=>run(refresh));
$('logout').addEventListener('click',()=>{clear();status.textContent='Oturum kapatıldı.';});
$('invite').addEventListener('click',()=>run(async()=>{
 const i=await api('invites','POST');const out=$('invite-result');out.replaceChildren(node('p','Yolcu kodu: '+i.member_ref),node('p',i.link));
 const b=node('button','Bağlantıyı kopyala');b.type='button';b.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(i.link);status.textContent='Kopyalandı.';}catch{status.textContent='Bağlantıyı elle kopyalayın.';}});out.append(b);await refresh();
}));
window.addEventListener('pagehide',clear);
})();