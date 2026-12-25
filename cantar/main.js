/* Modo Cantar. */
import './cantar.css'
import '../src/shared/icons.ts'
import { store } from '../src/shared/store.ts'
import { keepAwake } from '../src/shared/wakelock.ts'
import { loadYouTubeApi, videoId } from '../src/shared/youtube.ts'

const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const buzz=ms=>{try{navigator.vibrate&&navigator.vibrate(ms)}catch(e){}};
let tT;function toast(m){const t=$('toast');t.textContent=m;t.classList.add('show');clearTimeout(tT);tT=setTimeout(()=>t.classList.remove('show'),2600)}
const status=m=>$('status').textContent=m;
let mode=store.get('kMode')||'yt',lines=[],offset=+(store.get('kOffset')||0),lastIdx=-2;

/* ---------- paneles ---------- */
const open=id=>{const d=$(id);if(!d.open)d.showModal()};
document.addEventListener('click',e=>{const o=e.target.closest('[data-open]');if(o){open(o.dataset.open);return}
  const c=e.target.closest('[data-close]');if(c)c.closest('dialog').close()});
for(const d of document.querySelectorAll('dialog'))d.addEventListener('click',e=>{if(e.target===d)d.close()});
$('srcChip').onclick=()=>{buzz(10);setMode(mode==='yt'?'sp':'yt');if(mode==='sp'&&!store.get('kRef'))open('song');else toast(mode==='yt'?'Modo YouTube':'Modo Spotify')};

/* ---------- fuente ---------- */
function setMode(m){mode=m;store.set('kMode',m);
  $('tYT').setAttribute('aria-selected',m==='yt');$('tSP').setAttribute('aria-selected',m==='sp');
  $('pYT').classList.toggle('hide',m!=='yt');$('pSP').classList.toggle('hide',m!=='sp');
  $('srcChip').innerHTML=`<svg class="ic"><use href="#i-${m==='yt'?'video':'head'}"/></svg>${m==='yt'?'YouTube':'Spotify'}`;
  $('video').classList.toggle('show',m==='yt'&&!!player);$('np').classList.toggle('show',m==='sp'&&!!store.get('kRef'));
  lines=[];lastIdx=-2;if(m==='sp')spStart();else spStop()}
$('tYT').onclick=()=>setMode('yt');$('tSP').onclick=()=>setMode('sp');

/* ---------- letras (LRCLIB) ---------- */
function parseLRC(txt){const out=[];for(const raw of txt.split(/\r?\n/)){const ts=[...raw.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];if(!ts.length)continue;
  const text=raw.replace(/\[[^\]]*\]/g,'').trim();for(const m of ts)out.push({t:+m[1]*60+parseFloat(m[2].replace(':','.')),text})}
  return out.sort((a,b)=>a.t-b.t)}
let lyrLabel='',lyrState='idle';
function setLyrics(lrc,label){lines=parseLRC(lrc||'');lastIdx=-2;resetScore();lyrLabel=label||'';lyrState=lines.length?'ok':'none';updGate();
  if(lines.length){if(!gateOn())toast('Letra lista: '+lyrLabel);status('Letra cargada: '+lyrLabel)}else toast('Esa letra no tiene tiempos')}
const fmt=s=>{s=Math.round(s||0);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
let found=[];
async function searchLyrics(q,auto,dur){if(!q.trim())return;status('Buscando letra…');$('results').innerHTML='';if(auto){lyrState='searching';updGate()}
  try{const r=await fetch('https://lrclib.net/api/search?q='+encodeURIComponent(q));found=(await r.json()).slice(0,8);
    if(!found.length){status('Sin resultados. Prueba con «artista canción».');if(auto){lyrState='none';updGate();if(!gateOn())toast('No encontré la letra · toca Canción')}return}
    let pick=-1;if(auto){const syn=found.map((x,i)=>[x,i]).filter(([x])=>x.syncedLyrics);
      const close=dur?syn.find(([x])=>Math.abs(x.duration-dur)<6):null;pick=(close||syn[0]||[])[1]??-1;
      if(pick>=0)setLyrics(found[pick].syncedLyrics,`${found[pick].artistName} — ${found[pick].trackName}`);else{lyrState='none';updGate();if(!gateOn())toast('Sin letra sincronizada · toca Canción')}}
    status('Versiones encontradas (toca otra si no encaja):');renderResults(pick)
  }catch(e){status('No se pudo conectar con LRCLIB.');lyrState='none';updGate()}}
function renderResults(sel){$('results').innerHTML=found.map((x,i)=>`<button data-i="${i}" class="${i===sel?'sel':''}" ${x.syncedLyrics?'':'disabled'}><span>${esc(x.artistName)} — ${esc(x.trackName)}</span><span>${x.syncedLyrics?fmt(x.duration):'sin tiempos'}</span></button>`).join('')}
$('results').onclick=e=>{const b=e.target.closest('button[data-i]');if(!b)return;const x=found[+b.dataset.i];setLyrics(x.syncedLyrics,`${x.artistName} — ${x.trackName}`);renderResults(+b.dataset.i);buzz(10);$('song').close()};
$('searchBtn').onclick=()=>searchLyrics($('q').value);$('q').onkeydown=e=>{if(e.key==='Enter'){e.target.blur();searchLyrics($('q').value)}};
$('useLrc').onclick=()=>{setLyrics($('lrc').value,'manual');if(lines.length)$('song').close()};

/* ---------- sincronía ---------- */
function setOff(v){offset=Math.round(v*10)/10;store.set('kOffset',offset);$('offV').textContent=(offset>0?'+':'')+offset.toFixed(1).replace('.',',');buzz(8)}
$('om').onclick=()=>setOff(offset-.5);$('op').onclick=()=>setOff(offset+.5);$('om1').onclick=()=>setOff(offset-.1);$('op1').onclick=()=>setOff(offset+.1);$('o0').onclick=()=>setOff(0);
setOff(offset);

/* ---------- YouTube ---------- */
let player=null,ytReady=false,pendingId=null,titled=false,needMeta=false;
loadYouTubeApi().then(()=>{ytReady=true;if(pendingId)makePlayer(pendingId)},()=>{});
const clean=t=>t.replace(/\([^)]*\)|\[[^\]]*\]/g,' ').replace(/\b(karaoke|lyrics?|letra|official|oficial|video|vídeo|audio|instrumental|hd|4k|version|versión|con letra)\b/gi,' ').replace(/[|•–\-"]+/g,' ').replace(/\s+/g,' ').trim();
function ytMeta(){if(!needMeta)return;const t=player.getVideoData&&player.getVideoData().title||'';if(!t)return;needMeta=false;titled=true;
  showGate(t);$('q').value=clean(t);searchLyrics($('q').value,true,player.getDuration())}
function makePlayer(id){titled=false;needMeta=true;showGate('Cargando vídeo…');
  /* si aún no está listo, onReady carga el último pedido */
  if(player){if(player.cueVideoById)player.cueVideoById(id);else pendingId=id;return}
  player=new YT.Player('yt',{videoId:id,playerVars:{playsinline:1,rel:0,modestbranding:1},events:{
    onReady:()=>{if(pendingId&&pendingId!==id)player.cueVideoById(pendingId);pendingId=null;ytMeta()},
    onError:()=>{hideGate();toast('Este vídeo no se puede ver fuera de YouTube. Prueba otro.')},
    onStateChange:e=>{ytMeta();if(e.data===1){keepAwake();if(gateOn()){hideGate();if(!an)toast('Toca el micro para puntuar')}
      if(!titled){titled=true;const t=player.getVideoData().title||'';if(t){$('q').value=clean(t);searchLyrics($('q').value,true,player.getDuration())}}}}}})}
function loadUrl(forced){const id=forced||videoId($('url').value);if(!id){toast('Ese enlace no parece de YouTube');return}
  if(mode!=='yt')setMode('yt');lines=[];lastIdx=-2;resetScore();$('video').classList.add('show');
  if(ytReady)makePlayer(id);else{pendingId=id;needMeta=true;showGate('Cargando vídeo…')}$('url').blur();$('song').close()}
$('url').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();ytGo()}});
$('ytGo').onclick=()=>ytGo();
function ytGo(){const v=$('url').value.trim();if(!v){$('url').focus();return}if(videoId(v))loadUrl();else ytSearch(v)}

/* ---------- buscar en YouTube ---------- */
let kara=store.get('kKara')!=='0';
function karaUI(){$('karaChip').setAttribute('aria-pressed',kara)}karaUI();
$('karaChip').onclick=()=>{kara=!kara;store.set('kKara',kara?'1':'0');karaUI();buzz(8);if($('url').value.trim()&&!videoId($('url').value))ytSearch($('url').value)};
$('kRef').textContent=location.origin+'/*';$('ytKey').value=store.get('kYtKey')||'';
$('saveKey').onclick=()=>{const k=$('ytKey').value.trim();if(k)store.set('kYtKey',k);else store.del('kYtKey');$('keyBox').open=false;toast(k?'Clave guardada':'Clave borrada');if($('url').value.trim())ytSearch($('url').value)};
const INV=['https://inv.nadeko.net','https://invidious.nerdvpn.de','https://yewtu.be','https://invidious.f5.si'];
const PIPED=['https://pipedapi.kavin.rocks','https://api.piped.private.coffee'];
const tfetch=(u,ms=5000)=>{const c=new AbortController();const t=setTimeout(()=>c.abort(),ms);return fetch(u,{signal:c.signal}).finally(()=>clearTimeout(t))};
const decode=t=>{const d=document.createElement('textarea');d.innerHTML=t;return d.value};
const iso=d=>{const m=(d||'').match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);return m?(+m[1]||0)*3600+(+m[2]||0)*60+(+m[3]||0):0};
async function viaKey(q,key){const r=await tfetch('https://www.googleapis.com/youtube/v3/search?'+new URLSearchParams({part:'snippet',type:'video',videoEmbeddable:'true',maxResults:'12',q,key}));
  if(!r.ok)throw new Error('key');const j=await r.json();const vs=j.items.map(x=>({id:x.id.videoId,title:decode(x.snippet.title),by:decode(x.snippet.channelTitle),len:0}));
  try{const d=await(await tfetch('https://www.googleapis.com/youtube/v3/videos?'+new URLSearchParams({part:'contentDetails',id:vs.map(v=>v.id).join(','),key}))).json();
    const m=Object.fromEntries(d.items.map(x=>[x.id,iso(x.contentDetails.duration)]));vs.forEach(v=>v.len=m[v.id]||0)}catch(e){}
  return vs}
async function viaFree(q){const tries=[...INV.map(h=>async()=>{const r=await tfetch(h+'/api/v1/search?'+new URLSearchParams({q,type:'video'}));if(!r.ok)throw 0;
    return(await r.json()).filter(x=>x.type==='video').map(x=>({id:x.videoId,title:x.title,by:x.author,len:x.lengthSeconds}))}),
  ...PIPED.map(h=>async()=>{const r=await tfetch(h+'/search?'+new URLSearchParams({q,filter:'videos'}));if(!r.ok)throw 0;
    return(await r.json()).items.filter(x=>x.url&&x.url.includes('v=')).map(x=>({id:x.url.split('v=')[1].slice(0,11),title:x.title,by:x.uploaderName,len:x.duration}))})];
  return await Promise.any(tries.map(f=>f().then(v=>{if(!v.length)throw 0;return v})))}
let ytSeq=0;
async function ytSearch(raw){const q=kara&&!/karaoke/i.test(raw)?raw+' karaoke':raw,my=++ytSeq,box=$('ytRes');$('url').blur();
  box.innerHTML='<p class="msg">Buscando en YouTube…</p>';let vs=null;const key=store.get('kYtKey');
  try{vs=key?await viaKey(q,key):await viaFree(q)}catch(e){if(key){try{vs=await viaFree(q)}catch(e2){}}}
  if(my!==ytSeq)return;
  if(!vs||!vs.length){const link='https://www.youtube.com/results?search_query='+encodeURIComponent(q);
    box.innerHTML=`<p class="msg">${vs?'Sin resultados.':'La búsqueda no responde ahora mismo.'} Abre <a href="${esc(link)}" target="_blank" rel="noopener">YouTube</a>, copia el enlace y pégalo aquí${key?'':', o añade una clave abajo para una búsqueda más fiable'}.</p>`;if(!vs&&!key)$('keyBox').open=true;return}
  box.innerHTML=vs.slice(0,12).map(v=>`<button class="v" data-v="${esc(v.id)}"><img loading="lazy" alt="" src="https://i.ytimg.com/vi/${esc(v.id)}/mqdefault.jpg"><span class="vx"><span class="vt">${esc(v.title)}</span><span class="vm">${esc(v.by||'')}${v.len?' · '+fmt(v.len):''}</span></span></button>`).join('')}
$('ytRes').onclick=e=>{const b=e.target.closest('button[data-v]');if(!b)return;buzz(10);$('url').value='';$('ytRes').innerHTML='';loadUrl(b.dataset.v)};
$('url').addEventListener('paste',()=>setTimeout(()=>{if(videoId($('url').value))loadUrl()},60));
$('url').addEventListener('change',()=>{if(videoId($('url').value))loadUrl()});
$('pasteBtn').onclick=async()=>{try{const t=await navigator.clipboard.readText();$('url').value=t;loadUrl()}catch(e){$('url').focus();toast('Mantén pulsado el campo y elige Pegar')}};

/* ---------- Spotify (PKCE) ---------- */
/* La URL de retorno registrada en Spotify es la raíz de la web; el menú nos reenvía aquí el código. */
const RURI=new URL('../',location.href).href;$('ruri').textContent=RURI;
$('cid').value=store.get('kCid')||'';
const b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
$('login').onclick=async()=>{const cid=$('cid').value.trim();if(!cid){toast('Falta el Client ID');$('cid').focus();return}store.set('kCid',cid);
  const ver=b64u(crypto.getRandomValues(new Uint8Array(48)));store.set('kVer',ver);
  const ch=b64u(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ver)));
  location.href='https://accounts.spotify.com/authorize?'+new URLSearchParams({response_type:'code',client_id:cid,redirect_uri:RURI,code_challenge_method:'S256',code_challenge:ch,
    scope:'user-read-currently-playing user-read-playback-state user-modify-playback-state'})};
async function tokenReq(p){const r=await fetch('https://accounts.spotify.com/api/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(p)});
  const j=await r.json();if(!j.access_token)throw new Error(j.error_description||'token');
  store.set('kTok',j.access_token);store.set('kExp',Date.now()+j.expires_in*1000-60000);if(j.refresh_token)store.set('kRef',j.refresh_token);return j.access_token}
async function token(){const t=store.get('kTok');if(t&&Date.now()<+store.get('kExp'))return t;const rf=store.get('kRef');if(!rf)return null;
  try{return await tokenReq({grant_type:'refresh_token',refresh_token:rf,client_id:store.get('kCid')})}catch(e){return null}}
async function sp(path,method='GET'){const t=await token();if(!t)return null;const r=await fetch('https://api.spotify.com/v1'+path,{method,headers:{Authorization:'Bearer '+t}});
  if(r.status===204)return{};if(r.status===403&&method!=='GET'){toast('Controlar la música requiere Spotify Premium');return null}
  if(r.status===404&&method!=='GET'){toast('Abre Spotify en algún dispositivo primero');return null}return r.ok&&method==='GET'?r.json():{}}
let spTimer=null,spTrack=null,spBase=0,spAt=0,spPlaying=false,spSkipGate=false;
function spUI(){const ok=!!store.get('kRef');$('spSetup').classList.toggle('hide',ok);$('spOk').classList.toggle('hide',!ok);$('np').classList.toggle('show',mode==='sp'&&ok)}
function ppIcon(){$('spPP').innerHTML=`<svg class="ic"><use href="#i-${spPlaying?'pause':'play'}"/></svg>`}
async function poll(){const t0=performance.now();const d=await sp('/me/player/currently-playing');const rtt=performance.now()-t0;
  if(!d){spUI();return}
  if(!d.item){$('npT').textContent='Nada sonando';$('npA').textContent='Pon una canción en Spotify';spPlaying=false;ppIcon();return}
  spBase=(d.progress_ms+rtt/2)/1000;spAt=performance.now();spPlaying=d.is_playing;ppIcon();if(spPlaying)keepAwake();
  if(d.item.id!==spTrack){spTrack=d.item.id;const it=d.item;$('npT').textContent=it.name;$('npA').textContent=it.artists.map(a=>a.name).join(', ');
    lines=[];lastIdx=-2;resetScore();$('q').value=it.artists[0].name+' '+it.name;if(!an&&!spSkipGate)showGate(it.name);
    try{const r=await fetch('https://lrclib.net/api/get?'+new URLSearchParams({artist_name:it.artists[0].name,track_name:it.name,album_name:it.album.name,duration:Math.round(it.duration_ms/1000)}));
      const j=r.ok?await r.json():null;if(j&&j.syncedLyrics)setLyrics(j.syncedLyrics,it.name);else searchLyrics($('q').value,true,it.duration_ms/1000)}
    catch(e){searchLyrics($('q').value,true,it.duration_ms/1000)}}}
function spStart(){spUI();if(!store.get('kRef'))return;clearInterval(spTimer);spTrack=null;poll();spTimer=setInterval(poll,3000)}
function spStop(){clearInterval(spTimer);spTimer=null}
$('spPP').onclick=async()=>{buzz(10);await sp(spPlaying?'/me/player/pause':'/me/player/play','PUT');setTimeout(poll,400)};
$('spNext').onclick=async()=>{buzz(10);await sp('/me/player/next','POST');setTimeout(poll,600)};
$('spPrev').onclick=async()=>{buzz(10);await sp('/me/player/previous','POST');setTimeout(poll,600)};
$('logout').onclick=()=>{['kTok','kRef','kExp'].forEach(store.del);spStop();spUI();toast('Spotify desconectado')};
document.addEventListener('visibilitychange',()=>{if(document.hidden)spStop();else if(mode==='sp')spStart()});

/* ---------- reloj común ---------- */
const now=()=>mode==='yt'?(player&&player.getCurrentTime?player.getCurrentTime():0):spBase+(spPlaying?(performance.now()-spAt)/1000:0);
const isPlaying=()=>mode==='yt'?!!(player&&player.getPlayerState&&player.getPlayerState()===1):spPlaying;

/* ---------- pantalla encendida ---------- */
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(an||isPlaying()))keepAwake()});

/* ---------- micro y afinación ---------- */
let an=null,buf=null,sr=44100,stream=null,actx=null,hist=[],pts=0,combo=0,voiced=0,tuned=0;
const NOTES=['Do','Do#','Re','Re#','Mi','Fa','Fa#','Sol','Sol#','La','La#','Si'];
function stopMic(){stream.getTracks().forEach(t=>t.stop());actx.close();an=null;$('micBtn').classList.remove('on');$('micBtn').setAttribute('aria-pressed','false');$('pitchHint').classList.remove('hide');$('note').textContent='';updGate()}
async function startMic(){if(an)return true;
  try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:false,autoGainControl:false}});
    actx=new AudioContext();sr=actx.sampleRate;an=actx.createAnalyser();an.fftSize=2048;buf=new Float32Array(an.fftSize);actx.createMediaStreamSource(stream).connect(an);
    $('micBtn').classList.add('on');$('micBtn').setAttribute('aria-pressed','true');$('pitchHint').classList.add('hide');keepAwake();updGate();return true}
  catch(e){toast('Sin permiso de micro: actívalo en los ajustes del navegador');return false}}
$('micBtn').onclick=async()=>{buzz(15);if(an){stopMic();toast('Micro apagado')}else if(await startMic())toast('¡A cantar! Mejor con auriculares o altavoz aparte')};

/* ---------- pantalla de inicio de canción ---------- */
const gateOn=()=>!$('gate').classList.contains('hide');
function showGate(title){$('gT').textContent=title||'¿Listo para cantar?';$('gate').classList.remove('hide');updGate()}
function hideGate(){$('gate').classList.add('hide')}
function updGate(){const g=$('gL');
  g.innerHTML=lyrState==='ok'?`Letra elegida<b>${esc(lyrLabel)}</b>`:lyrState==='searching'?'Buscando letra…':lyrState==='none'?'<b>Sin letra sincronizada</b>Toca Cambiar para buscarla':'Buscando letra…';
  $('goMic').innerHTML=an?'<svg class="ic"><use href="#i-play"/></svg>¡Cantar!':'<svg class="ic"><use href="#i-mic"/></svg>Cantar con micro';
  $('goNoMic').classList.toggle('hide',!!an)}
async function go(withMic){buzz(15);if(withMic&&!await startMic())return;try{actx&&actx.resume()}catch(e){}hideGate();
  if(mode==='yt'&&player&&player.playVideo){player.playVideo();setTimeout(()=>{if(!isPlaying())toast('Toca ▶ en el vídeo para empezar')},1500)}
  else if(mode==='sp'){spSkipGate=true;if(!spPlaying){await sp('/me/player/play','PUT');setTimeout(poll,400)}}}
$('goMic').onclick=()=>go(true);$('goNoMic').onclick=()=>go(false);
/* si el micro ya tenía permiso, se activa solo: un toque menos */
(async()=>{try{const st=await navigator.permissions.query({name:'microphone'});if(st.state==='granted')startMic()}catch(e){}})();
function pitch(b){const n=b.length;let rms=0;for(let i=0;i<n;i++)rms+=b[i]*b[i];if(Math.sqrt(rms/n)<.012)return -1;
  let r1=0,r2=n-1;for(let i=0;i<n/2;i++)if(Math.abs(b[i])<.2){r1=i;break}for(let i=1;i<n/2;i++)if(Math.abs(b[n-i])<.2){r2=n-i;break}
  const m=r2-r1,L=Math.min(m-1,Math.floor(sr/70)),c=new Float32Array(L+1);
  for(let k=0;k<=L;k++){let s=0;for(let j=r1;j<r2-k;j++)s+=b[j]*b[j+k];c[k]=s}
  let d=0;while(d<L&&c[d]>c[d+1])d++;let mx=-1,mp=-1;for(let k=d;k<=L;k++)if(c[k]>mx){mx=c[k];mp=k}
  if(mp<1||mp>=L||mx<c[0]*.5)return -1;const A=(c[mp-1]+c[mp+1]-2*c[mp])/2,B=(c[mp+1]-c[mp-1])/2;const f=sr/(A?mp-B/(2*A):mp);return f>70&&f<1100?f:-1}
function singingNow(){if(!isPlaying())return false;if(!lines.length)return true;const t=now()+offset,i=idxAt(t);return i>=0&&!!lines[i].text&&t-lines[i].t<8}
const mult=()=>Math.min(4,1+Math.floor(combo/40));
function detect(){if(!an)return;an.getFloatTimeDomainData(buf);const f=pitch(buf),tN=performance.now();
  if(f>0){const m=69+12*Math.log2(f/440),cents=Math.abs(m-Math.round(m))*100;hist.push({t:tN,m,good:cents<25});
    $('note').textContent=NOTES[((Math.round(m)%12)+12)%12];
    if(singingNow()){voiced++;if(cents<25){tuned++;const before=mult();combo++;pts+=10*mult();if(mult()>before)buzz(25)}else{combo=0;pts+=cents<40?4:1}}}
  else{hist.push({t:tN,m:null});$('note').textContent='';if(singingNow())combo=Math.max(0,combo-1)}
  while(hist.length&&tN-hist[0].t>6000)hist.shift();
  $('pts').textContent=Math.round(pts).toLocaleString('es');$('mult').textContent='×'+mult();$('acc').textContent=voiced>20?Math.round(tuned/voiced*100)+'%':''}
function resetScore(){pts=0;combo=0;voiced=0;tuned=0;$('pts').textContent='0';$('acc').textContent='';$('mult').textContent='×1'}
$('rsBtn').onclick=()=>{resetScore();buzz(10);toast('Puntos a cero')};

/* ---------- lienzo del tono ---------- */
const cv=$('cv'),cx=cv.getContext('2d');let W=0,H=0,center=60;
const ro=new ResizeObserver(()=>{const r=cv.getBoundingClientRect(),d=devicePixelRatio||1;W=r.width;H=r.height;cv.width=W*d;cv.height=H*d;cx.setTransform(d,0,0,d,0,0)});ro.observe(cv);
function draw(){if(!W)return;cx.clearRect(0,0,W,H);const ms=hist.filter(h=>h.m).map(h=>h.m);
  if(ms.length){const s=ms.slice(-30);center+=(s.reduce((a,b)=>a+b,0)/s.length-center)*.05}
  const span=16,y=m=>H/2-(m-center)/span*H,tN=performance.now();
  for(let n=Math.floor(center-span/2);n<=center+span/2;n++){cx.fillStyle=n%12===0?'#3a1d40':'#14141f';cx.fillRect(0,y(n)-.5,W,1)}
  for(const h of hist){if(!h.m)continue;const x=W-(tN-h.t)/6000*W;cx.fillStyle=h.good?'#00f0ff':'#ff2bd6';cx.shadowColor=cx.fillStyle;cx.shadowBlur=8;cx.fillRect(x-2,y(h.m)-3,4,6)}cx.shadowBlur=0}

/* ---------- letra en escena ---------- */
const EMPTY=`<ol class="steps">
  <li><span class="n"><svg class="ic"><use href="#i-music"/></svg></span><span>Elige un vídeo de YouTube o conecta Spotify</span></li>
  <li><span class="n"><svg class="ic"><use href="#i-search"/></svg></span><span>La letra sincronizada se busca sola</span></li>
  <li><span class="n"><svg class="ic"><use href="#i-mic"/></svg></span><span>Toca el micro y canta para sumar puntos</span></li></ol>
  <button class="pri big" data-open="song"><svg class="ic"><use href="#i-music"/></svg>Elegir canción</button>`;
function idxAt(t){let lo=0,hi=lines.length-1,r=-1;while(lo<=hi){const m=(lo+hi)>>1;if(lines[m].t<=t){r=m;lo=m+1}else hi=m-1}return r}
function words(text){const ws=text.split(/\s+/).filter(Boolean),tot=ws.reduce((n,w)=>n+w.length,0)||1;let a=0;
  return ws.map(w=>{const s=a/tot;a+=w.length;return `<span class="w" data-a="${s}" data-b="${a/tot}">${esc(w)}</span>`}).join(' ')}
function renderLyrics(){const el=$('lyr');
  if(!lines.length){const playing=(mode==='yt'&&player)||(mode==='sp'&&store.get('kRef'));const key=playing?-4:-3;
    if(lastIdx!==key){lastIdx=key;el.innerHTML=playing?'<p class="hint">Buscando letra… o elígela en <b>Canción</b></p>':EMPTY}return}
  const t=now()+offset,i=idxAt(t);
  if(i!==lastIdx){lastIdx=i;const L=k=>k>=0&&k<lines.length?esc(lines[k].text||'♪'):'';
    el.innerHTML=`<div class="prev">${i>0?L(i-1):''}</div><div class="cur" id="cur">${i>=0&&lines[i].text?words(lines[i].text):'♪'}</div><div class="nxt">${L(i+1)}</div><div class="nxt2">${L(i+2)}</div>`}
  const c=$('cur');if(!c)return;let p=0;if(i>=0){const end=lines[i+1]?lines[i+1].t:lines[i].t+5,dur=Math.min(end-lines[i].t,8);p=Math.max(0,Math.min(1,(t-lines[i].t)/dur))}
  for(const w of c.querySelectorAll('.w')){const a=+w.dataset.a,b=+w.dataset.b;w.style.setProperty('--p',Math.max(0,Math.min(100,(p-a)/(b-a)*100))+'%')}}

/* ---------- arranque ---------- */
setMode(mode);
(async()=>{const p=new URLSearchParams(location.search);
  if(p.get('code')){history.replaceState(null,'',location.pathname);
    try{await tokenReq({grant_type:'authorization_code',code:p.get('code'),redirect_uri:RURI,client_id:store.get('kCid'),code_verifier:store.get('kVer')});setMode('sp');toast('Spotify conectado')}
    catch(e){toast('Error al conectar Spotify: '+e.message)}}
  else if(p.get('error')){history.replaceState(null,'',location.pathname);toast('Spotify rechazó la conexión')}})();
let tick=0;function loop(){tick++;if(tick%2===0)detect();renderLyrics();draw();requestAnimationFrame(loop)}
requestAnimationFrame(loop);
