// Keep short-lived credentials in memory. Only the server can open the session cookie.
window.OfficeSession=(()=>{
 const temp=window.DrawerDrive;
 let key='',until=0,account='',mode='checking',pending,epoch=0;
 const notify=()=>window.dispatchEvent(new Event('office-session'));
 const live=()=>mode==='persistent'?!!key:mode==='temporary'&&temp.connected();
 function clear(next='ready'){
  epoch++;temp?.logout();key='';until=0;account='';mode=next;notify()
 }
 async function call(action){
  const r=await fetch('/api/photo-auth?app=office&action='+action,{method:'POST',headers:{'X-Photo-Studio':'1'},credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(18000)});
  if(r.status===404||r.status===503||r.ok&&!r.headers.get('content-type')?.includes('application/json'))return {configured:false};
  if(!r.ok)throw Error('Google 연결이 지연됩니다. 잠시 후 다시 시도하세요.');
  return r.json()
 }
 async function renew(){
  if(pending)return pending;
  const stamp=epoch;
  pending=(async()=>{
   const a=await call('token');
   if(epoch!==stamp)return false;
   if(!a.active){clear(a.configured===false?'setup':a.expired?'expired':'ready');return false}
   const mail=await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)',{headers:{Authorization:'Bearer '+a.access_token},signal:AbortSignal.timeout(15000)});
   if(!mail.ok)throw Error('Google Drive API 사용 설정과 접근 권한을 확인하세요.');
   const email=(await mail.json()).user?.emailAddress;
   if(epoch!==stamp)return false;
   if(!email)throw Error('계정을 확인할 수 없습니다.');
   const changed=account&&account!==email;
   account=email;key=a.access_token;until=Date.now()+Math.max(1,a.expires_in-120)*1000;mode='persistent';notify();
   if(changed)throw Error('계정이 변경되었습니다. 계정을 확인하고 다시 시도하세요.');
   return true
  })().finally(()=>{pending=null});
  return pending
 }
 async function start(){
  try{await renew()}catch(e){clear('retry');throw e}
 }
 async function login(){
  const a=await call('login');
  if(!a.url){clear('setup');throw Error('서버 설정을 확인하세요.')}
  location.assign(a.url)
 }
 async function temporary(){
  const email=await temp.login();account=email;mode='temporary';notify()
 }
 async function logout(){
  if(mode!=='temporary'){
   const data=await call('logout');
   if(data.active!==false)throw Error('서버 로그아웃에 실패했습니다. 다시 시도하세요.');
   try{localStorage.setItem('photo-signed-out',String(Date.now()))}catch{}
  }
  clear(mode==='temporary'?'setup':'ready')
 }
 window.addEventListener('storage',e=>{if(e.key==='photo-signed-out'&&mode!=='temporary')clear()});
 window.addEventListener('pageshow',e=>{if(e.persisted&&mode==='persistent'){clear('checking');start().catch(()=>{})}});
 async function request(path,opts={},again=true){
  if(mode==='temporary')return temp.request(path,opts);
  if(!key||Date.now()>=until){if(!await renew())throw Error('Google에 다시 로그인하세요.')}
  const r=await fetch('https://www.googleapis.com/'+path,{...opts,headers:{...opts.headers,Authorization:'Bearer '+key}});
  if(r.status===401&&again){until=0;return request(path,opts,false)}
  if(!r.ok){const err=await r.json().catch(()=>({}));throw Error(err.error?.message||'Google Drive 오류 ('+r.status+')')}
  return r
 }
async function folder(parent,key,name,signal){
 if(!/^[\w-]+$/.test(key)||!/^[-\w]+$/.test(parent))throw Error('폴더 ID 오류');
 const mimeType='application/vnd.google-apps.folder';
 const params=new URLSearchParams({q:"trashed=false and mimeType='"+mimeType+"' and '"+parent+"' in parents and appProperties has { key='drawerFolder' and value='"+key+"' }",fields:'files(id)',orderBy:'createdTime'});
 const result=await (await request('drive/v3/files?'+params,{signal})).json();
 if(result.files.length)return result.files[0].id;
 return (await (await request('drive/v3/files?fields=id',{method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({name,mimeType,parents:[parent],appProperties:{drawerFolder:key}})})).json()).id;
}
async function appFolder(key,name,signal){return folder(await folder('root','drawer','나의 앱서랍',signal),key,name,signal)}
 return {start,login,temporary,logout,request,appFolder,live,get account(){return account},get mode(){return mode}}
})();
