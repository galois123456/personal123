'use strict';
const DocDrive=(()=>{
 const session=window.DocSession, esc=s=>U.escHTML(String(s)), el=id=>document.getElementById(id);
 let waiting=false,started=false,saving=false,connected=false;
 const fields='id,name,modifiedTime,version,size,mimeType';
 const connectedNow=()=>!!session?.live();
 const label=()=>connectedNow()?'Google Drive':session?.mode==='checking'?'연결 확인 중':'Google 로그인';
 const err=e=>UI.toast(e.message||String(e),'err',5500);
 function paint(){
  const live=connectedNow();
  for(const id of ['docGoogle','homeLogin']){
   const b=el(id);if(!b)continue;
   b.title=live?session.account+' · Google Drive':label();
   b.setAttribute('aria-label',b.title);b.classList.toggle('signed',live);
   b.querySelector('span').textContent=label();
  }
  if(el('docWho'))el('docWho').textContent=live?session.account:'로그인하면 다른 기기에서도 저장한 문서를 열 수 있습니다.';
  if(connected&&!live&&el('docShelf')){el('docShelf').replaceChildren();el('docShelf').textContent='로그인이 종료되었습니다. 창을 닫고 다시 연결하세요.'}
  connected=live;
 }
 async function refresh(show=false){
  if(!session)return;
  try{await session.start();if(show)UI.toast(connectedNow()?'로그인 완료 · '+session.account:'로그인 상태를 확인할 수 없습니다. 쿠키 설정을 확인하세요.',connectedNow()?'ok':'err')}
  catch(e){if(show)err(e)}
  finally{paint()}
 }
 async function login(){
  if(!session||session.mode==='setup'||location.protocol==='file:'){
   return UI.dialog({title:'Google 로그인 설정',body:'<p>앱 서랍의 배포 주소에서 열어 주세요. Vercel의 api/photo-auth.js와 GOOGLE_CLIENT_SECRET 설정을 확인하세요.</p>'})
  }
  if(waiting)return;
  if(session.mode==='checking'){UI.toast('기존 로그인 상태를 확인 중입니다. 잠시 후 다시 눌러 주세요.');return}
  waiting=true;
  const pop=window.open('about:blank','_blank','popup,width=520,height=700');
  try{
   if(pop){try{pop.sessionStorage.setItem('docaio.popup','1')}catch{}pop.opener=null;pop.document.title='Google 로그인';pop.document.body.textContent='Google 로그인 화면을 여는 중입니다…'}
   if(!pop&&App.docs.length)throw Error('편집 중인 탭을 유지하려면 팝업을 허용한 뒤 다시 로그인하세요.');
   const url=new URL(await session.login());
   if(url.origin!=='https://accounts.google.com')throw Error('Google 로그인 주소를 확인할 수 없습니다.');
   if(pop){pop.location.replace(url.href);UI.toast('새 창에서 로그인해 주세요.','',4000)}
   else location.assign(url.href);
  }catch(e){pop?.close();err(e)}finally{waiting=false}
 }
 function init(){
  if(started)return;started=true;
  el('docGoogle').onclick=show;
  el('homeLogin').onclick=show;
  window.addEventListener('doc-session',paint);
  window.addEventListener('storage',e=>{
   if(e.key==='docaio.auth.callback'&&e.newValue){
    const result=e.newValue.split('|')[0];
    if(result==='ok')refresh(true);
    else err(Error('로그인이 완료되지 않았습니다. 다시 시도하세요.'))
   }
  });
  window.addEventListener('focus',()=>{if(!connectedNow()&&!waiting&&session?.mode!=='checking')refresh()});
  paint();if(location.protocol!=='file:')refresh();
 }
 async function list(){
  const account=session.account;
  const q=new URLSearchParams({q:"trashed=false and appProperties has { key='drawerDoc' and value='docaio1' }",fields:'nextPageToken,incompleteSearch,files('+fields+')',orderBy:'modifiedTime desc',pageSize:'100'});
  const result=[];
  do{
   const page=await(await session.request('drive/v3/files?'+q,{cache:'no-store',signal:AbortSignal.timeout(25000)})).json();
   if(session.account!==account||!session.live())throw Error('계정을 다시 확인하세요.');
   if(page.incompleteSearch||!Array.isArray(page.files))throw Error('전체 목록을 불러오지 못했습니다.');
   result.push(...page.files);
   if(!page.nextPageToken)break;
   q.set('pageToken',page.nextPageToken)
  }while(true);
  return result
 }
 async function open(file,download){
  const account=session.account,b=UI.busy('Drive에서 불러오는 중…');
  try{
   const blob=await(await session.request('drive/v3/files/'+encodeURIComponent(file.id)+'?alt=media',{cache:'no-store'})).blob();
   if(!session.live()||session.account!==account)throw Error('계정이 변경되었습니다.');
   b.close();
   if(download){App.download(blob,file.name);return}
   const doc=await App.openFile(new File([blob],file.name,{type:file.mimeType}));
   if(doc)doc.cloudRef={...file,account}
  }catch(e){err(e)}finally{b.close()}
 }
 const canonical=name=>name.trim().normalize('NFKC').toLowerCase();
 async function save(doc,fmt,stem){
  if(saving||!App.docs.includes(doc)||!connectedNow())return;
  const account=session.account,rev=doc.cloudRev||0;
  const busy=UI.busy('문서를 만드는 중…');saving=true;
  try{
   const out=await doc.editor.exportAs(fmt.id,{opt:null,progress:m=>busy.set(m)});
   if(!out)return;
   const name=stem+'.'+out.ext;
   const blob=out.blob instanceof Blob?out.blob:new Blob([out.blob],{type:out.mime||'application/octet-stream'});
   if(!blob.size)throw Error('빈 파일은 업로드하지 않았습니다.');
   busy.set('Drive 저장본 확인 중…');
   const files=await list(),ref=doc.cloudRef;
   const update=ref&&ref.account===account&&canonical(ref.name)===canonical(name);
   if(files.some(f=>canonical(f.name)===canonical(name)&&(!update||f.id!==ref.id)))throw Error('같은 이름이 있습니다. 다른 이름을 사용하거나 저장본을 먼저 열어 주세요.');
   const meta={name,appProperties:{drawerDoc:'docaio1'}};
   if(update){
    const latest=files.find(f=>f.id===ref.id);
    if(!latest||latest.version!==ref.version)throw Error('다른 기기에서 변경하거나 삭제한 파일입니다. 새 이름으로 저장하세요.')
   }else meta.parents=[await session.appFolder('doc-all-in-one','Doc All in One',AbortSignal.timeout(30000))];
   if(account!==session.account||!session.live()||!App.docs.includes(doc))throw Error('문서 또는 계정이 변경되었습니다.');
   const mime=blob.type||out.mime||'application/octet-stream';
   const path='upload/drive/v3/files'+(update?'/'+encodeURIComponent(ref.id):'')+'?uploadType=resumable&fields='+encodeURIComponent(fields);
   const req=await session.request(path,{method:update?'PATCH':'POST',headers:{'Content-Type':'application/json','X-Upload-Content-Type':mime,'X-Upload-Content-Length':String(blob.size)},body:JSON.stringify(meta)});
   const dest=req.headers.get('Location');
   if(!dest||new URL(dest).origin!=='https://www.googleapis.com'||account!==session.account||!session.live())throw Error('업로드 연결을 확인하세요.');
   busy.set('Google Drive에 저장 중…');
   const response=await fetch(dest,{method:'PUT',body:blob,headers:{'Content-Type':mime},redirect:'error'});
   if(!response.ok)throw Error('저장에 실패했습니다. Drive 목록을 다시 확인하세요.');
   const file=await response.json();
   if(!file.id||!file.version)throw Error('저장 결과를 확인할 수 없습니다. 목록을 새로고침하세요.');
   doc.cloudRef={...file,account};
   const changed=(doc.cloudRev||0)!==rev;
   if(!changed&&App.docs.includes(doc)&&(fmt.keep||doc.fmt===out.ext)){
    doc.name=name;doc.fmt=out.ext;App.setDirty(doc,false);App.updateChrome();
    try{await Store.del(doc.id)}catch{}
   }
   UI.toast('Drive 저장 완료 · '+name+(changed?' · 이후 변경은 다시 저장해 주세요.':'')+(out.note?' · '+out.note:''),'ok',5000)
  }catch(e){err(e)}finally{saving=false;busy.close()}
 }
 function show(){
  if(!connectedNow())return login();
  if(el('docShelf')||saving)return;
  const account=session.account,doc=App.active;
  const formats=doc?doc.editor.formats().filter(f=>f&&f.id&&!f.run&&!f.ask&&f.id!=='pdf-img'):[];
  const first=formats.findIndex(f=>f.id===doc?.fmt||(doc?.fmt==='xlsx'&&f.id==='xlsx-keep'));
  let saveUI='';
  if(formats.length)saveUI='<div class="docForm"><label>파일 이름<input id="driveStem" maxlength="160" value="'+esc(App.baseName(doc))+'"></label><label>저장 형식<select id="driveFormat">'+formats.map((f,i)=>'<option value="'+i+'" '+(i===first?'selected':'')+'>'+esc(f.label)+'</option>').join('')+'</select></label><button class="btn primary" id="toDrive">Drive에 저장</button></div><p id="driveHint"></p>';
  UI.dialog({title:'Google Drive',width:620,body:'<div id="docShelf"><div class="docAccount"><strong>'+esc(account)+'</strong><button class="btn" id="docLogout">로그아웃</button></div>'+saveUI+'<div class="docAccount"><strong>저장한 문서</strong><button class="btn" id="reloadDrive">새로고침</button></div><div id="docRows" role="status"></div><small>내 드라이브 / 나의 앱서랍 / Doc All in One</small></div>',buttons:[{label:'닫기'}],onOpen:(mb,close)=>{
   const rows=el('docRows');
   const load=async()=>{
    const btn=el('reloadDrive');btn.disabled=true;rows.textContent='문서 확인 중…';
    try{
     const files=await list();
     if(!rows.isConnected||account!==session.account)return;
     rows.textContent=files.length?'':'이 앱에서 저장한 문서가 없습니다.';
     for(const f of files){
      const row=document.createElement('div');row.className='docFile';
      row.innerHTML='<div><strong>'+esc(f.name)+'</strong><small>'+esc(new Date(f.modifiedTime).toLocaleString('ko-KR'))+' · '+Math.ceil(Number(f.size||0)/1024)+' KB</small></div><button class="btn">열기</button><button class="btn">다운로드</button>';
      row.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{close();open(f,!!i)});
      rows.append(row)
     }
    }catch(e){rows.textContent=e.message}finally{btn.disabled=false}
   };
   el('reloadDrive').onclick=load;
   el('docLogout').onclick=async()=>{
    if(!confirm('앱 서랍의 공유 Google 세션을 종료할까요? 이 기기의 자동 복구 자료와 열린 문서는 남습니다.'))return;
    try{await session.logout();close();UI.toast('로그아웃했습니다.')}catch(e){err(e)}
   };
   if(formats.length){
    const field=el('driveStem'),select=el('driveFormat'),hint=el('driveHint');
    const explain=()=>{
     const fmt=formats[Number(select.value)];
     const ext=fmt.id.split('-')[0];
     const update=doc.cloudRef?.account===account&&canonical(field.value+'.'+ext)===canonical(doc.cloudRef.name);
     hint.textContent=(update?'현재 Drive 저장본을 업데이트합니다.':'새 파일로 저장합니다.')+(fmt.hint?' · '+fmt.hint:'')+(fmt.id==='xlsx'?' · 값과 수식 위주로 저장됩니다.':'');
    };
    field.oninput=select.onchange=explain;explain();
    el('toDrive').onclick=()=>{
     const name=field.value.trim();
     if(!name||/[/\\\x00-\x1f]/.test(name)){hint.textContent='경로 기호 없이 파일 이름을 입력하세요.';field.focus();return}
     if(!session.live()||account!==session.account)return;
     close();save(doc,formats[Number(select.value)],name)
    }
   }
   load()
  }})
 }
 return {init,show,label}
})();
