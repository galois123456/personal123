// Vercel Node.js handler. Set GOOGLE_CLIENT_SECRET only in the server environment.
const {randomBytes,createHash,createCipheriv,createDecipheriv,hkdfSync}=require('node:crypto');
const ORIGIN='https://personal123-five.vercel.app';
const CLIENT='616249343280-qkeem9ohddd9kljs8evt6ljidah8qq2e.apps.googleusercontent.com';
const CALLBACK=ORIGIN+'/api/photo-auth';
const SCOPE='https://www.googleapis.com/auth/drive.file';
const LOGIN='__Host-photo-flow', SESSION='__Host-photo-session';
const enc=b=>b.toString('base64url');
const cookie=(key,data,seconds)=>key+'='+data+'; Path=/; Max-Age='+seconds+'; HttpOnly; Secure; SameSite=Lax';
const random=()=>enc(randomBytes(32));
module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('X-Content-Type-Options','nosniff');
 const reply=(status,x)=>{res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(x))};
 let landing='/photo-studio/';
 const back=msg=>{res.statusCode=303;res.setHeader('Location',landing+'?drive='+msg);res.end()};
 const secret=process.env.GOOGLE_CLIENT_SECRET?.trim();
 if(req.headers.host!==new URL(ORIGIN).host||!secret)return reply(503,{configured:false});
 const url=new URL(req.url,ORIGIN),q=url.searchParams;
 const key=hkdfSync('sha256',secret,CLIENT,'photo-studio/auth/v1',32);
 function seal(label,value,ttl){
  const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);
  c.setAAD(Buffer.from(label));
  return enc(Buffer.concat([iv,c.update(JSON.stringify({value,until:Date.now()+ttl*1000})),c.final(),c.getAuthTag()]));
 }
 function read(label){
  try{
   const row=(req.headers.cookie||'').split(/;\s*/).find(x=>x.startsWith(label+'='));
   const raw=Buffer.from(row.slice(label.length+1),'base64url');
   const d=createDecipheriv('aes-256-gcm',key,raw.subarray(0,12));
   d.setAAD(Buffer.from(label));d.setAuthTag(raw.subarray(-16));
   const obj=JSON.parse(Buffer.concat([d.update(raw.subarray(12,-16)),d.final()]).toString());
   if(Date.now()<obj.until)return obj.value;
  }catch{}
 }
 async function exchange(fields){
  const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id:CLIENT,client_secret:secret,...fields}),signal:AbortSignal.timeout(12000)});
  return r.json();
 }
 const ttl=365*86400;
 const session=v=>cookie(SESSION,seal(SESSION,v,ttl),ttl);
 if(req.method==='GET'){
  const flow=read(LOGIN);
  if(flow?.doc===true)landing='/doc-all-in-one/';
  else if(flow?.office===true)landing='/office-studio/';
  if(!flow||!flow.state||flow.state!==q.get('state'))return back('expired');
  res.setHeader('Set-Cookie',cookie(LOGIN,'',0));
  if(!q.get('code'))return back('cancel');
  try{
   const auth=await exchange({code:q.get('code'),code_verifier:flow.verifier,grant_type:'authorization_code',redirect_uri:CALLBACK});
   if(!auth.refresh_token||!auth.access_token||!auth.scope?.split(' ').includes(SCOPE))return back('denied');
   res.setHeader('Set-Cookie',[cookie(LOGIN,'',0),session(auth.refresh_token)]);
   return back('ok');
  }catch{return back('error')}
 }
 if(req.method!=='POST'||req.headers.origin!==ORIGIN||req.headers['x-photo-studio']!=='1')return reply(403,{error:'origin'});
 const action=q.get('action');
 if(action==='logout'){
  res.setHeader('Set-Cookie',[cookie(SESSION,'',0),cookie(LOGIN,'',0)]);
  return reply(200,{active:false});
 }
 if(action==='login'){
  const state=random(),verifier=random();
  res.setHeader('Set-Cookie',cookie(LOGIN,seal(LOGIN,{state,verifier,office:q.get('app')==='office',doc:q.get('app')==='doc'},600),600));
  const params=new URLSearchParams({client_id:CLIENT,redirect_uri:CALLBACK,response_type:'code',scope:SCOPE,access_type:'offline',prompt:'select_account consent',state,code_challenge_method:'S256',code_challenge:enc(createHash('sha256').update(verifier).digest())});
  return reply(200,{url:'https://accounts.google.com/o/oauth2/v2/auth?'+params});
 }
 if(action!=='token')return reply(400,{error:'action'});
 const refresh=read(SESSION);
 if(!refresh)return reply(200,{active:false});
 try{
  const a=await exchange({grant_type:'refresh_token',refresh_token:refresh});
  if(a.error==='invalid_grant'){res.setHeader('Set-Cookie',cookie(SESSION,'',0));return reply(200,{active:false,expired:true})}
  if(!a.access_token)throw Error();
  if(a.refresh_token)res.setHeader('Set-Cookie',session(a.refresh_token));
  return reply(200,{active:true,access_token:a.access_token,expires_in:a.expires_in});
 }catch{return reply(502,{error:'retry'})}
};

