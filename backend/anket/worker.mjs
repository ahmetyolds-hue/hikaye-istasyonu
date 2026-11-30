const ORIGIN = "https://hikayeistasyonu.org";
const API = "/api/anket/ilk-durak";
const ADMIN = "/api/anket/admin";
const DAY = 86400;
const HEADERS = {"Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Permissions-Policy":"camera=(), microphone=(), geolocation=()","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
const reply = (data,status=200) => new Response(JSON.stringify(data),{status,headers:{...HEADERS,"Content-Type":"application/json; charset=utf-8"}});
export function validate(p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) return false;
  const keys=["request_id","edinme","okuma","destek","kaynak","davet"];
  return Object.keys(p).length===keys.length && keys.every(k=>Object.prototype.hasOwnProperty.call(p,k)) &&
    typeof p.request_id==="string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(p.request_id) &&
    ["satin","odunc","mevcut","hayir"].includes(p.edinme) &&
    ["baslamadi","basladi","yari","bitiriyor","bitti"].includes(p.okuma) &&
    (p.destek===null || (["nerede","erisim","zaman","diger"].includes(p.destek) && (p.edinme==="hayir" || p.okuma==="baslamadi"))) &&
    ["web","instagram"].includes(p.kaynak) &&
    (p.davet===null || (typeof p.davet==="string" && /^[A-Za-z0-9_-]{43}$/.test(p.davet)));
}
async function sha256(s) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,"0")).join("");
}
function randomToken(n) {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/,"");
}
async function authorized(request,env) {
  const key=env.ADMIN_KEY;
  if (typeof key!=="string" || !/^[A-Za-z0-9_-]{43,128}$/.test(key)) return false;
  const given=request.headers.get("Authorization") || "";
  if (given.length>150) return false;
  const a=await sha256(given), b=await sha256("Bearer "+key);
  let d=0; for(let i=0;i<a.length;i++) d|=a.charCodeAt(i)^b.charCodeAt(i);
  return d===0;
}
async function readJson(request) {
  if (request.headers.get("Origin")!==ORIGIN) throw new Error("origin");
  if (!/^application\\/json(?:;|$)/i.test(request.headers.get("Content-Type")||"")) throw new Error("type");
  if (Number(request.headers.get("Content-Length"))>2048 || !request.body) throw new Error("size");
  const reader=request.body.getReader(); let total=0; const parts=[];
  while(true){const {value,done}=await reader.read(); if(done)break;total+=value.byteLength;
    if(total>2048){await reader.cancel();throw new Error("size");}parts.push(value);}
  const bytes=new Uint8Array(total);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.byteLength;}
  return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
}
async function save(p,env) {
  if (!validate(p)) return reply({saved:false,error:"invalid"},400);
  const now=Math.floor(Date.now()/1000);
  const hash=p.davet===null?null:await sha256(p.davet);
  const source=hash?"veli":p.kaynak;
  const existing=async()=>env.DB.prepare("SELECT invite_hash,source,edinme,okuma,destek FROM responses WHERE request_id=?").bind(p.request_id).first();
  const same=r=>r && r.invite_hash===hash && r.source===source && r.edinme===p.edinme && r.okuma===p.okuma && r.destek===p.destek;
  const previous=await existing();
  if(previous)return same(previous)?reply({saved:true}):reply({saved:false,error:"conflict"},409);
  if(hash){
    const invitation=await env.DB.prepare("SELECT expires_at FROM invites WHERE token_hash=?").bind(hash).first();
    if(!invitation||invitation.expires_at<=now)return reply({saved:false,error:"invite_invalid"},403);
  }
  try {
    await env.DB.prepare("INSERT OR IGNORE INTO responses(request_id,invite_hash,source,edinme,okuma,destek,created_at) SELECT ?,?,?,?,?,?,? WHERE ? IS NULL OR EXISTS(SELECT 1 FROM invites WHERE token_hash=? AND expires_at>?)")
      .bind(p.request_id,hash,source,p.edinme,p.okuma,p.destek,now,hash,hash,now).run();
  } catch(e) {if(String(e?.message).includes("daily_capacity"))return reply({saved:false,error:"capacity"},429);throw e;}
  const stored=await existing();
  return same(stored)?reply({saved:true}):reply({saved:false,error:"conflict"},409);
}
async function admin(request,env,path) {
  if(!await authorized(request,env))return reply({error:"unauthorized"},401);
  if(path===ADMIN+"/summary" && request.method==="GET"){
    const queries=[
      "SELECT source,edinme,okuma,destek,COUNT(*) AS n FROM responses GROUP BY source,edinme,okuma,destek",
      "SELECT i.member_ref,i.expires_at,r.edinme,r.okuma,r.destek FROM invites i LEFT JOIN responses r ON r.invite_hash=i.token_hash ORDER BY i.created_at DESC LIMIT 1000",
      "SELECT COUNT(*) AS n FROM invites"];
    const [groups,invites,total]=await env.DB.batch(queries.map(q=>env.DB.prepare(q)));
    return reply({groups:groups.results,invites:invites.results,invite_count:total.results[0].n});
  }
  if(path===ADMIN+"/invites" && request.method==="POST"){
    let data;try{data=await readJson(request);}catch{return reply({error:"invalid"},400);}
    if(!data||Array.isArray(data)||typeof data!=="object"||Object.keys(data).length!==0)return reply({error:"invalid"},400);
    const token=randomToken(32),hash=await sha256(token),member="Y-"+randomToken(12),now=Math.floor(Date.now()/1000),expires=now+7*DAY;
    const result=await env.DB.prepare("INSERT INTO invites(token_hash,member_ref,created_at,expires_at) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM invites)<1000").bind(hash,member,now,expires).run();
    if(result.meta.changes!==1)return reply({error:"capacity"},429);
    return reply({member_ref:member,expires_at:expires,link:ORIGIN+"/anket/ilk-durak/#davet="+token},201);
  }
  return reply({error:"not_found"},404);
}
async function handle(request,env) {
  const url=new URL(request.url);
  if(url.origin!==ORIGIN)return reply({error:"not_found"},404);
  if(url.pathname.startsWith(ADMIN+"/"))return admin(request,env,url.pathname);
  if(url.pathname!==API)return reply({error:"not_found"},404);
  if(env.SURVEY_ACTIVE!=="1")return request.method==="GET"?reply({active:false,survey:"ilk-durak"}):reply({saved:false,error:"inactive"},503);
  if(request.method==="GET"){
    await env.DB.prepare("SELECT count(*) AS n FROM responses").first();
    return reply({active:true,survey:"ilk-durak"});
  }
  if(request.method!=="POST")return reply({error:"method"},405);
  let payload;try{payload=await readJson(request);}catch{return reply({saved:false,error:"invalid"},400);}
  return save(payload,env);
}
export default {
  async fetch(request,env) {try{return await handle(request,env);}catch{return reply({error:"unavailable"},503);}},
  async scheduled(event,env,ctx) {
    const cutoff=Math.floor(Date.now()/1000)-90*DAY;
    ctx.waitUntil(env.DB.batch([
      env.DB.prepare("DELETE FROM responses WHERE created_at<?").bind(cutoff),
      env.DB.prepare("DELETE FROM invites WHERE created_at<?").bind(cutoff)
    ]));
  }
};
