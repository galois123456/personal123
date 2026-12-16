window.DrawerDrive=(()=>{
let token='',expires=0;
const connected=()=>!!token&&Date.now()<expires;
function logout(){token='';expires=0}
async function request(path,opts={}){
 if(!connected())throw Error('Google에 다시 로그인하세요.');
 const res=await fetch('https://www.googleapis.com/'+path,{...opts,headers:{...opts.headers,Authorization:'Bearer '+token}});
 if(res.status===401)logout();
 if(!res.ok){const err=await res.json().catch(()=>({}));throw Error(err.error?.message||'Google Drive 요청 실패 ('+res.status+')')}
 return res;
}
function login(){
 return new Promise((resolve,reject)=>{
 const fail=()=>reject(Error('Google 로그인 팝업 및 승인된 JavaScript 원본을 확인하세요.'));
 google.accounts.oauth2.initTokenClient({client_id:window.DRAWER_GOOGLE_CLIENT_ID,scope:'https://www.googleapis.com/auth/drive.file',include_granted_scopes:false,error_callback:fail,callback:async t=>{
 if(!t.access_token)return fail();
 token=t.access_token;expires=Date.now()+(Number(t.expires_in)-60)*1000;
 try{resolve((await (await request('drive/v3/about?fields=user(emailAddress)')).json()).user.emailAddress||'Google Drive')}catch(e){logout();reject(e)}
 }}).requestAccessToken({prompt:'select_account'})
 })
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
return {connected,login,logout,request,appFolder}
})();
