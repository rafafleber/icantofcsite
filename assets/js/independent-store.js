(function(){
  'use strict';
  const STORE_KEY='icant_independent_store_v1';
  const AUTH_KEY='icant_independent_admin_v1';
  const SESSION_KEY='icant_independent_session_v1';
  const MEDIA_DB='icant-independent-media-v1';
  const MEDIA_STORE='files';
  const RESOURCE_KEYS=['products','categories','pages','coupons','drops','outfits','testimonials','reviews','mediaBlocks','buttons','media','orders'];
  const objectUrls=new Map();

  const clone=value=>value==null?value:structuredClone(value);
  const now=()=>new Date().toISOString();
  const makeId=(prefix='item')=>`${prefix}_${Date.now().toString(36)}_${crypto.getRandomValues(new Uint32Array(1))[0].toString(36)}`;
  const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes)));
  const unb64=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
  const text=value=>new TextEncoder().encode(String(value));

  function normalize(store){
    const next=store&&typeof store==='object'?clone(store):{};
    next.ok=true;
    next.settings=next.settings||{};
    next.settings.commerce=next.settings.commerce||{};
    next.settings.contact=next.settings.contact||{};
    for(const key of RESOURCE_KEYS) next[key]=Array.isArray(next[key])?next[key]:[];
    return next;
  }

  async function staticStore(){
    for(const url of ['/assets/data/store.json','/assets/data/empty-store.json']){
      try{
        const response=await fetch(`${url}?v=independent-1`,{cache:'no-store'});
        if(response.ok) return normalize(await response.json());
      }catch{}
    }
    return normalize({settings:{storeName:'ICANT',slogan:'CANT? MAKE IT CAN.',logoImage:'/assets/img/icant-logo.png'}});
  }

  function rawLocalStore(){
    try{
      const value=localStorage.getItem(STORE_KEY);
      return value?normalize(JSON.parse(value)):null;
    }catch{return null;}
  }

  async function loadStore(){
    return rawLocalStore()||await staticStore();
  }

  function saveStore(store){
    const value=normalize(store);
    try{localStorage.setItem(STORE_KEY,JSON.stringify(value));}
    catch(error){throw new Error('O navegador ficou sem espaço para salvar os dados. Exporte a loja e remova arquivos antigos.');}
    try{new BroadcastChannel('icant-independent').postMessage({type:'store-updated'});}catch{}
    return value;
  }

  function openMediaDb(){
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open(MEDIA_DB,1);
      request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(MEDIA_STORE))request.result.createObjectStore(MEDIA_STORE);};
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error||new Error('Falha ao abrir a biblioteca de mídia.'));
    });
  }

  async function mediaRequest(mode,callback){
    const db=await openMediaDb();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(MEDIA_STORE,mode);
      const store=tx.objectStore(MEDIA_STORE);
      let request;
      try{request=callback(store);}catch(error){db.close();reject(error);return;}
      tx.oncomplete=()=>{db.close();resolve(request?.result);};
      tx.onerror=()=>{db.close();reject(tx.error||request?.error||new Error('Falha na biblioteca de mídia.'));};
      tx.onabort=()=>{db.close();reject(tx.error||new Error('Operação de mídia cancelada.'));};
    });
  }

  async function putMedia(id,blob){
    await mediaRequest('readwrite',store=>store.put(blob,id));
    const old=objectUrls.get(id);if(old)URL.revokeObjectURL(old);
    objectUrls.delete(id);
    return `local-media://${id}`;
  }
  async function getMediaBlob(id){return mediaRequest('readonly',store=>store.get(id));}
  async function deleteMedia(id){
    await mediaRequest('readwrite',store=>store.delete(id));
    const old=objectUrls.get(id);if(old)URL.revokeObjectURL(old);
    objectUrls.delete(id);
  }
  async function resolveMediaUrl(value){
    const match=/^local-media:\/\/(.+)$/.exec(String(value||''));
    if(!match)return value;
    const id=match[1];
    if(objectUrls.has(id))return objectUrls.get(id);
    const blob=await getMediaBlob(id);
    if(!blob)return '';
    const url=URL.createObjectURL(blob);objectUrls.set(id,url);return url;
  }
  async function dataUrlForMedia(id){
    const blob=await getMediaBlob(id);if(!blob)return '';
    return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});
  }
  async function walkReplace(value,replacer){
    if(typeof value==='string')return replacer(value);
    if(Array.isArray(value))return Promise.all(value.map(item=>walkReplace(item,replacer)));
    if(value&&typeof value==='object'){
      const out={};
      for(const [key,item] of Object.entries(value))out[key]=await walkReplace(item,replacer);
      return out;
    }
    return value;
  }
  async function hydrateStoreMedia(store){
    return walkReplace(clone(store),async value=>value.startsWith('local-media://')?await resolveMediaUrl(value):value);
  }
  async function hydrateMediaItems(items){
    return Promise.all((items||[]).map(async item=>({...item,_previewUrl:await resolveMediaUrl(item.url)})));
  }
  async function exportPortableStore(){
    const store=await loadStore();
    const cache=new Map();
    const exported=await walkReplace(store,async value=>{
      const match=/^local-media:\/\/(.+)$/.exec(value);
      if(!match)return value;
      if(!cache.has(match[1]))cache.set(match[1],await dataUrlForMedia(match[1]));
      return cache.get(match[1])||'';
    });
    exported.exportedAt=now();
    exported.mode='independent-static';
    return normalize(exported);
  }
  async function importStore(value){return saveStore(normalize(value));}

  async function derivePassword(password,saltB64){
    const key=await crypto.subtle.importKey('raw',text(password),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:unb64(saltB64),iterations:180000,hash:'SHA-256'},key,256);
    return b64(bits);
  }
  function authRecord(){try{return JSON.parse(localStorage.getItem(AUTH_KEY)||'null');}catch{return null;}}
  function hasSession(){return sessionStorage.getItem(SESSION_KEY)==='active';}
  function requireSession(){if(!hasSession()){const error=new Error('Sessão inválida.');error.status=401;throw error;}}
  async function activate(body){
    const email=String(body.email||'').trim().toLowerCase();
    const name=String(body.name||'Proprietário ICANT').trim();
    const password=String(body.password||'');
    if(!/^\S+@\S+\.\S+$/.test(email))throw new Error('Informe um e-mail válido.');
    if(password.length<10)throw new Error('A senha precisa ter pelo menos 10 caracteres.');
    const salt=crypto.getRandomValues(new Uint8Array(16));
    const record={id:'owner',name,email,salt:b64(salt),passwordHash:await derivePassword(password,b64(salt)),createdAt:now(),mode:'browser-local'};
    localStorage.setItem(AUTH_KEY,JSON.stringify(record));sessionStorage.setItem(SESSION_KEY,'active');
    return {admin:{id:record.id,name:record.name,email:record.email}};
  }
  async function login(body){
    const record=authRecord();if(!record){const error=new Error('Painel ainda não foi ativado neste navegador.');error.status=401;throw error;}
    const email=String(body.email||'').trim().toLowerCase();
    const hash=await derivePassword(String(body.password||''),record.salt);
    if(email!==record.email||hash!==record.passwordHash){const error=new Error('E-mail ou senha incorretos.');error.status=401;throw error;}
    sessionStorage.setItem(SESSION_KEY,'active');return {admin:{id:record.id,name:record.name,email:record.email}};
  }
  async function changePassword(body){
    requireSession();const record=authRecord();
    if(!record||await derivePassword(String(body.currentPassword||''),record.salt)!==record.passwordHash)throw new Error('Senha atual incorreta.');
    if(String(body.newPassword||'').length<10)throw new Error('A nova senha precisa ter pelo menos 10 caracteres.');
    const salt=crypto.getRandomValues(new Uint8Array(16));record.salt=b64(salt);record.passwordHash=await derivePassword(body.newPassword,record.salt);record.updatedAt=now();localStorage.setItem(AUTH_KEY,JSON.stringify(record));sessionStorage.removeItem(SESSION_KEY);return {ok:true};
  }

  function sorted(items){return [...items].sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0)||String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')));}
  async function request(action,{body={},query={}}={}){
    if(action==='status'){const record=authRecord();return {ok:true,activated:!!record,ownerEmail:record?.email||'',activationConfigured:true,mode:'independent'};}
    if(action==='activate')return {ok:true,...await activate(body)};
    if(action==='login')return {ok:true,...await login(body)};
    if(action==='logout'){sessionStorage.removeItem(SESSION_KEY);return {ok:true};}
    requireSession();
    const record=authRecord();const admin={id:record.id,name:record.name,email:record.email};
    if(action==='me')return {ok:true,admin};
    if(action==='change-password')return changePassword(body);
    const store=await loadStore();
    if(action==='dashboard'){
      const products=store.products||[],orders=store.orders||[];
      const revenue=orders.filter(o=>!['cancelled','refunded'].includes(o.status)).reduce((sum,o)=>sum+Number(o.total||0),0);
      const customerIds=new Set(orders.map(o=>o.customer?.phone||o.customer?.email).filter(Boolean));
      return {ok:true,metrics:{products:products.length,activeProducts:products.filter(p=>p.active!==false&&p.status!=='hidden').length,orders:orders.length,revenue,customers:customerIds.size,lowStock:products.filter(p=>Number(p.stock||0)<=Number(p.lowStockThreshold||2)).length},recentOrders:[...orders].sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))).slice(0,8),mode:'independent'};
    }
    if(action==='list'){
      const type=String(query.type||'');if(!RESOURCE_KEYS.includes(type))throw new Error('Tipo de conteúdo inválido.');
      let items=sorted(store[type]||[]);if(type==='media')items=await hydrateMediaItems(items);return {ok:true,items};
    }
    if(action==='save'){
      const type=String(body.type||'');if(!RESOURCE_KEYS.includes(type))throw new Error('Tipo de conteúdo inválido.');
      const item=clone(body.item||{});item.id=item.id||makeId(type.replace(/s$/,''));item.createdAt=item.createdAt||now();item.updatedAt=now();
      const list=store[type]||[];const index=list.findIndex(value=>value.id===item.id);if(index>=0)list[index]=item;else list.unshift(item);store[type]=list;saveStore(store);return {ok:true,item};
    }
    if(action==='delete'){
      const type=String(body.type||'');if(!RESOURCE_KEYS.includes(type))throw new Error('Tipo de conteúdo inválido.');
      const existing=(store[type]||[]).find(item=>item.id===body.id);store[type]=(store[type]||[]).filter(item=>item.id!==body.id);saveStore(store);if(type==='media'&&existing?.url?.startsWith('local-media://'))await deleteMedia(existing.url.slice('local-media://'.length));return {ok:true};
    }
    if(action==='settings-get')return {ok:true,settings:clone(store.settings)};
    if(action==='settings-save'){store.settings=clone(body.settings||{});saveStore(store);return {ok:true,settings:clone(store.settings)};}
    if(action==='backup')return {ok:true,backup:clone(store)};
    throw new Error('Ação local não reconhecida.');
  }

  async function appendOrder(order){const store=await loadStore();store.orders=Array.isArray(store.orders)?store.orders:[];store.orders.unshift(order);saveStore(store);return order;}
  function clearLocalStore(){localStorage.removeItem(STORE_KEY);}

  window.ICANTIndependent={
    mode:'independent-static',loadStore,saveStore,rawLocalStore,request,putMedia,getMediaBlob,deleteMedia,resolveMediaUrl,hydrateStoreMedia,hydrateMediaItems,exportPortableStore,importStore,appendOrder,clearLocalStore,makeId
  };
})();
