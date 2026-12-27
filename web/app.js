"use strict";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const token=$('meta[name="dn-token"]').content;
let current=null, plan=null, dirty=false, subtitleDirty=false, latestStatus=null, toastTimer, loading=false;
async function api(path,body){
  const opts={headers:{"X-DN-Token":token}};
  if(body!==undefined){opts.method="POST";opts.headers["Content-Type"]="application/json";opts.body=JSON.stringify(body)}
  const res=await fetch(path,opts); const out=await res.json(); if(!res.ok)throw Error(out.error||"Request failed");return out;
}
function media(name,download=false,profile=current?.settings.OUTPUT_PROFILE,kind="draft"){return "/media/"+name+"?id="+encodeURIComponent(current.id)+"&token="+encodeURIComponent(token)+(download?"&download=1":"")+"&profile="+encodeURIComponent(profile||"custom")+"&kind="+encodeURIComponent(kind)+"&v="+Date.now()}
function contentControls(){
 if(!current)return;
 const cfg=current.settings,original=cfg.CONTENT_MODE==="original",custom=cfg.OUTPUT_PROFILE==="custom";
 $("#source-controls").hidden=original;$("#range-controls").hidden=original;
 $("#card-controls").hidden=cfg.CONTENT_MODE==="source";$("#card-interval").hidden=cfg.CONTENT_MODE!=="mixed";
 if(!custom){cfg.OUTPUT_FORMAT=cfg.OUTPUT_PROFILE==="youtube_long"?"16:9":"9:16";$("#preview-format").textContent=cfg.OUTPUT_FORMAT}
 if(original&&cfg.OUTPUT_FORMAT==="source")cfg.OUTPUT_FORMAT="9:16";
 setFormat(cfg.OUTPUT_FORMAT);
 $$("#format-options button").forEach(b=>b.disabled=!custom||!!latestStatus?.running||original&&b.dataset.format==="source");
 $('[data-setting="OUTPUT_FPS"]').disabled=!!latestStatus?.running;
 $('[data-setting="FIT_MODE"]').disabled=original||!!latestStatus?.running;
 $('[data-setting="OUTPUT_FPS"]').value=cfg.OUTPUT_FPS;
}
function styleControls(){
 if(!current)return;
 const cfg=current.settings,locked=!!latestStatus?.running&&latestStatus.project===current.id;
 $("#my-model").hidden=cfg.SUBTITLE_MODE!=="my_auto";$("#my-import").hidden=cfg.SUBTITLE_MODE!=="my_srt";
 $('[data-setting="LOGO_PATH"]').disabled=locked||cfg.USE_BRAND_LOGO;
 $('[data-target="LOGO_PATH"]').disabled=locked||cfg.USE_BRAND_LOGO;
 $("#subtitle-editor").disabled=locked||cfg.SUBTITLE_MODE==="en";
 $("#load-subtitles").disabled=locked;$("#save-subtitles").disabled=locked||cfg.SUBTITLE_MODE==="en";
}
async function loadSubtitles(){
 if(!current)return;const id=current.id;const d=await api("/api/subtitles?id="+id);if(current?.id!==id)return;
 subtitleDirty=false;$("#subtitle-editor").value=d.text||"";$("#subtitle-status").textContent=d.meta?"Current track · "+d.meta.source:"No current track. Analyze scenes first.";
}
$("#subtitle-editor").oninput=()=>{subtitleDirty=true;$("#subtitle-status").textContent="Unsaved caption edits — click Save caption edits."};
$("#load-subtitles").onclick=()=>perform(async()=>{if(subtitleDirty&&!confirm("Discard unsaved caption edits?"))return;if(dirty)await save(true);await loadSubtitles()});
$("#save-subtitles").onclick=()=>perform(async()=>{if(dirty)await save(true);const d=await api("/api/subtitles/save",{id:current.id,text:$("#subtitle-editor").value});subtitleDirty=false;$("#subtitle-editor").value=d.text;$("#subtitle-status").textContent="Saved · "+d.meta.source;toast("Caption edits saved; review Compliance again.");if(window.refreshCompliance)await window.refreshCompliance()});
function showCard(){const v=$("#output-video");v.pause();v.hidden=true;$("#preview-placeholder").hidden=true;const img=$("#preview-image");img.hidden=false;img.src=media("card")}

function toast(message,error=false){let t=$("#toast");t.textContent=message;t.classList.toggle("error",error);t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,6500)}
async function perform(fn){try{await fn()}catch(e){toast(e.message,true)}}
function markDirty(){if(loading||!current)return;dirty=true;$("#save-state").textContent="Unsaved changes"}
function setFormat(format){
 current.settings.OUTPUT_FORMAT=format;
 $$("#format-options button").forEach(b=>b.classList.toggle("selected",b.dataset.format===format));
 $("#preview-format").textContent=format;
 $("#preview-frame").className="preview-frame"+({"16:9":" wide","1:1":" square-format","source":" original"}[format]||"");
}
function getBody(){return {id:current.id,name:$("#project-name").value,settings:{...current.settings},script:$("#script").value}}
function wordCount(){const words=$("#script").value.replace(/\[\d+:\d+(?::\d+)?\]/g,"").trim().split(/\s+/).filter(Boolean).length;$("#wordcount").textContent=words+" words";let seconds=Math.round(words/(2.3*(current?.settings.VOICE_SPEED||1)));$("#estimate").textContent="Estimated "+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")}
function applyFields(){
 loading=true;$("#project-name").value=current.name;$("#script").value=current.script;
 $$("[data-setting]").forEach(el=>{const x=current.settings[el.dataset.setting];if(el.type==="checkbox")el.checked=!!x;else el.value=x});
 contentControls();styleControls();$("#bgm-value").textContent=Math.round(current.settings.BGM_VOLUME*100)+"%";wordCount();loading=false;dirty=false;$("#save-state").textContent="Saved";
}
function selectedExport(){
 const list=current?.exports||[];return list.find(x=>x.profile===$("#export-select").value)||list[0]
}
function exportLinks(){
 const exp=selectedExport();if(!exp)return;
 $("#download-output").href=media("video",true,exp.profile);
 $("#download-srt").href=media("srt",true,exp.profile);$("#download-srt").hidden=!exp.srt;
 $("#download-export-report").href=media("report",true,exp.profile,"export");$("#download-export-report").hidden=!exp.report;
}
function showMedia(data){
 if(!current||data.id!==current.id)return;
 current.preview=data.preview;current.output=data.output;current.plan=data.plan;current.srt=data.srt;current.exports=data.exports||[];
 $("#output-video").pause();$("#output-video").hidden=true;$("#preview-image").hidden=!data.preview;$("#preview-placeholder").hidden=data.preview;
 if(data.preview)$("#preview-image").src=media("preview");
 const select=$("#export-select");select.replaceChildren();for(const exp of current.exports){const op=document.createElement("option");op.value=exp.profile;op.textContent=exp.label;select.append(op)}
 if(current.exports.some(e=>e.profile===current.settings.OUTPUT_PROFILE))select.value=current.settings.OUTPUT_PROFILE;
 $("#output-actions").hidden=!current.exports.length;exportLinks();
 $("#download-log").href=media("log",true);
}
$("#export-select").onchange=()=>{exportLinks();$("#output-video").pause();$("#output-video").hidden=true;$("#preview-image").hidden=!current.preview;$("#preview-placeholder").hidden=current.preview;if(current.preview)$("#preview-image").src=media("preview")};
async function projects(){const data=await api("/api/projects");const root=$("#projects");root.replaceChildren();for(const p of data){const b=document.createElement("button");b.className="project-button"+(current?.id===p.id?" active":"");const i=document.createElement("span");i.className="project-icon";i.textContent="▶";const label=document.createElement("span");label.className="project-label";label.textContent=p.name;b.append(i,label);b.onclick=()=>perform(()=>openProject(p.id));root.append(b)}return data}
async function openProject(id,force=false){
 if(!force&&(dirty||subtitleDirty||window.seriesUnsaved?.())&&!confirm("Discard unsaved changes to this project?"))return;
 current=await api("/api/project?id="+encodeURIComponent(id));$("#empty").hidden=true;$("#editor").hidden=false;applyFields();showMedia(current);plan=null;renderPlan();await projects();if(current.plan)await loadPlan();await probe();await loadSubtitles();applyStatus(latestStatus);if(window.refreshCompliance)await window.refreshCompliance();if(window.refreshSeries)await window.refreshSeries(true);
}
function mediaFacts(info){
 const s=Math.round(info.duration),tracks=info.audio_tracks.map((a,i)=>(i+1)+". "+a.language+" / "+a.codec);
 return [info.width+" × "+info.height,info.codec,Math.floor(s/60)+"m "+s%60+"s",tracks.length?tracks.length+" audio · "+tracks.join(", "):"No audio · enable Visual AI"].join(" · ");
}
async function probe(){if(current?.settings.CONTENT_MODE==="original"){$("#source-info").textContent="Original graphics mode.";return}const src=current?.settings.MOVIE_PATH;if(!src){$("#source-info").textContent="MP4, MKV, MOV and other FFmpeg-supported video files.";return}try{const info=await api("/api/probe?id="+current.id);if(current.settings.MOVIE_PATH!==src)return;$("#source-info").textContent=mediaFacts(info);$("#raw-info").textContent=mediaFacts(info)}catch{$("#source-info").textContent="Save project to inspect source media."}}
async function save(silent=false){if(!current)return;if(latestStatus?.running&&latestStatus.project===current.id)throw Error("Stop the active job before saving.");current=await api("/api/save",getBody());contentControls();styleControls();dirty=false;$("#save-state").textContent="Saved";await projects();await probe();if(!silent)toast("Project saved")}
async function start(mode,previewTime){
 if(!current)throw Error("Create a project first.");
 if(latestStatus?.running)throw Error("Another job is already running.");
 if(subtitleDirty&&mode!=="preview")throw Error("Save or reload your subtitle edits before analyzing or exporting.");
 const body={...getBody(),mode,preview_time:previewTime||$("#preview-time").value,force:$("#force").checked};
 try{await api("/api/start",body)}catch(e){if(e.message.includes("Preflight blocked")){document.querySelector('[data-tab="compliance"]').click();}throw e}
 latestStatus={running:true,project:current.id,stage:"starting",percent:0,message:"Starting "+mode,mode,logs:[]};
 dirty=false;$("#save-state").textContent="Saved";$("#force").checked=false;
 toast(mode==="preview"?"Rendering preview…":mode==="plan"?"Analyzing narration and scenes…":"Export started");
 await poll();
}
function updateControls(){
 const running=!!latestStatus?.running; const locked=running&&latestStatus.project===current?.id;
 ["#save","#render","#preview","#plan","#render-reviewed","#save-plan","#import-script","#ai-draft"].forEach(s=>{$(s).disabled=!current||(["#save","#save-plan","#import-script","#ai-draft"].includes(s)?locked:running)});
 $("#stop").disabled=!running;$("#project-name").disabled=locked;$("#script").disabled=locked;$$("[data-setting],[data-pick],[data-format],#force").forEach(el=>el.disabled=locked);contentControls();styleControls();$("#preview-card").disabled=locked;if(window.seriesButtons)window.seriesButtons();
}
function applyStatus(st){
 if(!st){updateControls();return}
 $("#percent").textContent=Math.round(st.percent)+"%";$("#progress-bar").style.width=Math.max(0,Math.min(100,st.percent))+"%";
 const other=st.project&&current?.id!==st.project;$("#activity-message").textContent=(other?"Another project: ":"")+st.message;
 const stages=["voice","match","render","compose"];const at=stages.indexOf(st.stage);
 $$(".stages span").forEach((el,i)=>{el.classList.toggle("active",i===at);el.classList.toggle("done",(at>=0&&i<at)||(st.stage==="complete"&&["render","reviewed"].includes(st.mode)))});
 let log=$("#log");const near=log.scrollTop+log.clientHeight>=log.scrollHeight-40;log.textContent=st.logs.join("\n");if(near)log.scrollTop=log.scrollHeight;
 if(st.stage==="error")$("#log-details").open=true;
 updateControls()
}
async function poll(){
 try{const st=await api("/api/status");const was=latestStatus;latestStatus=st;applyStatus(st);
 if(was?.running&&!st.running&&current&&st.project===current.id){
   
   const result=await api("/api/project?id="+current.id);
   if(result.id===current?.id){if(st.mode.startsWith("series_")&&window.refreshSeries){await window.refreshSeries(true);toast(st.message,st.stage==="error");return}showMedia(result);if(result.plan&&st.mode!=="preview"){await loadPlan();await loadSubtitles();}if(window.refreshCompliance&&st.mode!=="preview")await window.refreshCompliance();if(st.stage==="complete")toast(st.message);else if(st.stage==="error")toast(st.message,true)}
 }
 }catch(e){console.warn(e)}
}
async function setup(show=true){
 const c=await api("/api/capabilities");$("#system-status").textContent=c.ffmpeg&&c.ai?"System ready":(!c.ffmpeg?"FFmpeg setup required":"AI setup required");$("#status-dot").classList.toggle("good",c.ffmpeg&&c.ai);
 const root=$("#setup-content");root.replaceChildren();for(const [name,ok] of Object.entries({FFmpeg:c.ffmpeg,"AI engine":c.ai,"Edge TTS client":c.edge_installed,"Whisper automatic transcription":c.modules.faster_whisper})){const row=document.createElement("div");row.className="setup-row";const l=document.createElement("span");l.textContent=name;const r=document.createElement("strong");r.className=ok?"setup-ok":"setup-miss";r.textContent=ok?"Installed":"Not installed";row.append(l,r);root.append(row)}
 const p=document.createElement("p");p.className="hint";p.textContent="Python "+c.python+". Run Setup_Windows.bat to install missing dependencies. Close and reopen the dashboard after installing FFmpeg or Python packages.";root.append(p);if(show&&!$("#setup-dialog").open)$("#setup-dialog").showModal()
}
async function loadPlan(){if(!current)return;try{const data=await api("/api/plan?id="+current.id);plan=data;renderPlan()}catch{plan=null;renderPlan()}}
function renderPlan(){
 const root=$("#review-body");root.replaceChildren();$("#review-actions").hidden=!plan;$("#plan-count").textContent=plan?"("+plan.scenes.length+")":"";
 if(!plan){const box=document.createElement("div");box.className="mini-empty";box.textContent="No scene plan yet.";root.append(box);return}
 const list=document.createElement("div");list.className="scene-list";
 plan.scenes.forEach((scene,i)=>{
  const card=document.createElement("article");card.className="scene";
  const head=document.createElement("div");head.className="scene-head";const name=document.createElement("strong");name.textContent="Scene "+(i+1)+" · "+scene.duration.toFixed(2)+"s";
  const score=document.createElement("span");score.textContent=scene.visual==="card"?"Original visual":"Similarity "+Number(scene.clip_score).toFixed(2)+(scene.needs_review?" · Review":"");if(scene.needs_review&&scene.visual!=="card")score.className="flag";
  head.append(name,score);const p=document.createElement("p");p.textContent=scene.text;const time=document.createElement("div");time.className="scene-time";
  const mode=document.createElement("select");mode.dataset.visual=i;
  const modes=current.settings.CONTENT_MODE==="mixed"?["source","card"]:current.settings.CONTENT_MODE==="original"?["card"]:["source"];
  for(const type of modes){const opt=document.createElement("option");opt.value=type;opt.textContent=type==="card"?"Original graphic":"Source footage";mode.append(opt)}
  mode.value=scene.visual||modes[0];if(!mode.value)mode.value=modes[0];
  const label=document.createElement("label");label.textContent="Source (s)";const input=document.createElement("input");input.type="number";input.min="0";input.step=".1";input.value=scene.movie_start;input.dataset.scene=i;
  const update=()=>{input.hidden=mode.value==="card";label.hidden=input.hidden;};mode.onchange=update;update();
  const b=document.createElement("button");b.className="btn outline";b.textContent="Preview";b.onclick=()=>perform(async()=>{
    await savePlan(true);
    if(mode.value==="card"){if(dirty)await save(true);await api("/api/visual",{id:current.id,text:scene.text});showCard()}
    else await start("preview",input.value)
  });time.append(mode,label,input,b);card.append(head,p,time);list.append(card)
 });root.append(list)
}
async function savePlan(silent=false){if(!plan)throw Error("No scene plan.");const starts=$$("input[data-scene]").map(el=>{if(el.value.trim()==="")throw Error("Enter every scene start time.");return Number(el.value)});const visuals=$$("select[data-visual]").map(el=>el.value);await api("/api/edit-plan",{id:current.id,signature:plan.signature,starts,visuals});if(!silent){toast("Scene choices saved; review compliance again");await loadPlan();if(window.refreshCompliance)await window.refreshCompliance()}}
$$(".tabs button").forEach(b=>b.onclick=()=>{$$(".tabs button").forEach(x=>x.classList.toggle("active",x===b));$$(".tab-panel").forEach(x=>x.hidden=x.id!=="panel-"+b.dataset.tab);if(b.dataset.tab==="review"&&!plan&&current?.plan)perform(loadPlan);if(b.dataset.tab==="compliance"&&current&&window.refreshCompliance)perform(async()=>{if(dirty)await save(true);await window.refreshCompliance()})});
$$("[data-setting]").forEach(el=>el.addEventListener("input",()=>{if(!current)return;const key=el.dataset.setting;current.settings[key]=el.type==="checkbox"?el.checked:typeof current.settings[key]==="number"?Number(el.value):el.value;markDirty();if(key==="MOVIE_PATH"){$("#auto-raw").value=el.value;$("#raw-info").textContent="Save to inspect the selected video."}if(key==="BGM_VOLUME")$("#bgm-value").textContent=Math.round(el.value*100)+"%";if(key==="VOICE_SPEED")wordCount();if(["OUTPUT_PROFILE","CONTENT_MODE"].includes(key))contentControls();if(["SUBTITLE_MODE","USE_BRAND_LOGO"].includes(key)){if(key==="USE_BRAND_LOGO"&&!el.checked){current.settings.LOGO_PATH="";$('[data-setting="LOGO_PATH"]').value=""}styleControls()}}));
$$("[data-format]").forEach(b=>b.onclick=()=>{setFormat(b.dataset.format);markDirty()});
$$("[data-pick]").forEach(b=>b.onclick=()=>perform(async()=>{b.disabled=true;try{const data=await api("/api/pick",{kind:b.dataset.pick});if(data.path){const input=$('[data-setting="'+b.dataset.target+'"]');input.value=data.path;input.dispatchEvent(new Event("input"));if(b.dataset.target==="MOVIE_PATH")await save(true)}}finally{b.disabled=false}}));
$("#project-name").oninput=markDirty;$("#script").oninput=()=>{markDirty();wordCount()};
const newProject=()=>{$("#new-name").value="";$("#project-dialog").showModal();$("#new-name").focus()};$("#new").onclick=newProject;$("#empty-new").onclick=newProject;
$("#project-form").onsubmit=e=>{e.preventDefault();perform(async()=>{if((dirty||subtitleDirty||window.seriesUnsaved?.())&&!confirm("Discard unsaved changes to the current project?"))return;const p=await api("/api/create",{name:$("#new-name").value});$("#project-dialog").close();await openProject(p.id,true)})};
$$("[data-close]").forEach(b=>b.onclick=()=>$("#"+b.dataset.close).close());
$("#save").onclick=()=>perform(()=>save());$("#render").onclick=()=>perform(()=>start("render"));$("#preview").onclick=()=>perform(()=>start("preview"));$("#plan").onclick=()=>perform(()=>start("plan"));
$("#save-plan").onclick=()=>perform(()=>savePlan());$("#render-reviewed").onclick=()=>perform(async()=>{await savePlan(true);await start("reviewed")});
$("#stop").onclick=()=>perform(async()=>{await api("/api/stop",{});toast("Stopping render…");await poll()});
$("#open-folder").onclick=()=>perform(()=>api("/api/open-folder",{id:current.id}));$("#diagnostics").onclick=()=>perform(()=>setup());$("#refresh-setup").onclick=()=>perform(()=>setup(false));
$("#import-script").onclick=()=>perform(async()=>{const v=await api("/api/pick",{kind:"script"});if(v.path){if($("#script").value&&!confirm("Replace the current narration?"))return;const d=await api("/api/read-script",{path:v.path});$("#script").value=d.script;markDirty();wordCount()}});
$("#ai-draft").onclick=()=>$("#ai-dialog").showModal();
$("#ai-form").onsubmit=e=>{e.preventDefault();perform(async()=>{const btn=$("#generate");btn.disabled=true;btn.textContent="Generating…";try{const d=await api("/api/generate",{notes:$("#ai-notes").value,model:$("#ai-model").value,seconds:Number($("#ai-seconds").value),viewpoint:$("#ai-viewpoint").value,mode:$("#ai-mode").value});if($("#script").value&&!confirm("Replace the current narration with this draft?"))return;$("#script").value=d.script;wordCount();markDirty();$("#ai-dialog").close();toast("Draft generated. Review before rendering.")}finally{btn.disabled=false;btn.textContent="Generate draft"}})};
$("#play-output").onclick=()=>{const v=$("#output-video");$("#preview-image").hidden=true;$("#preview-placeholder").hidden=true;v.hidden=false;v.src=media("video",false,selectedExport()?.profile);v.play().catch(()=>{})};
$("#preview-card").onclick=()=>perform(async()=>{if(!current)return;if(dirty)await save(true);await api("/api/visual",{id:current.id,text:$("#script").value});showCard();toast("Original graphic generated")});
window.addEventListener("beforeunload",e=>{if(dirty||subtitleDirty||window.seriesUnsaved?.()){e.preventDefault();e.returnValue=""}});
// The simple and advanced screens share the same project and permission APIs.
const dnQuery=new URLSearchParams(location.search);
if (dnQuery.has("advanced")) {
 $("#eswitch").onclick=()=>location.assign("/");
 (async()=>{try{
   await setup(false);const p=await projects();
   if(p.length)await openProject((p.find(x=>x.id===dnQuery.get("id"))||p[0]).id,true);else updateControls();
   if(dnQuery.has('id'))document.querySelector('[data-tab="series"]').click();
   await poll();setInterval(poll,1000);
 }catch(e){toast(e.message,true)}})();
} else {
 document.documentElement.lang='my';document.body.classList.add("easyMode");
 $("#easy").hidden=false;
 const E=id=>document.getElementById('e'+id),show=(id,value)=>E(id).hidden=!value;
 let id='',file='',info,task={},pages=[],status={},busy=false,view='',selected=1,epoch=0;
 function warn(msg=''){E('warn').title='';E("warn").textContent=msg;show("warn",msg);if(msg)E("warn").scrollIntoView({block:'nearest'})}
 function lock(){
   for(const key of ['start','resume','mp3','again','pick','stop'])E(key).disabled=busy||(status.running&&['start','resume','mp3'].includes(key));
   E('final').querySelector('button').disabled=busy||!!status.running;
   E('home').disabled=busy;
 }
 function act(fn){return async ev=>{
   ev?.preventDefault();if(busy)return;busy=true;lock();warn();
   try{await fn()}catch(e){warn(e.message)}finally{busy=false;lock()}
 }}
 function screen(name){
   epoch++;view=name;
   E('player').pause();E('player').removeAttribute('src');E('player').load();
   ['intro','form','result'].forEach(k=>show(k,k===name));
   show('home',name!=='intro');
   $$('#esteps b').forEach((b,i)=>b.classList.toggle('on',i===['intro','form','result'].indexOf(name)));
   E('more').href='?advanced=1'+(id?'&id='+encodeURIComponent(id):'');
   window.scrollTo(0,0);
 }
 async function home(){
   id='';selected=1;screen('intro');E('list').replaceChildren();
   const all=await api('/api/projects');show('recent',all.length);
   for(const p of all){
    const b=document.createElement('button'),label=document.createElement('span');
    label.textContent=p.name;b.append(label);b.onclick=act(()=>openItem(p.id));E('list').append(b)
   }
 }
 function choices(){
   const edge=E('voice').value!=='manual',count=E('split').value==='fixed';
   show('cloud',edge);E('consent').required=edge;E('rate').disabled=!edge;E('rate').closest('label').hidden=!edge;
   show('countrow',count);E('count').disabled=!count;
   const n=count?+E('count').value:E('split').value==='one'?1:Math.ceil(info.duration/600);
   E('estimate').textContent=n+' ပိုင်း ဖြစ်ပါမယ်။ မူရင်းကြာချိန်အတိုင်း ခွဲပြီး ဇာတ်ကြောင်း ထည့်ပေးပါတယ်။'+(info.duration>600&&E('vision').checked?' ရုပ်ပုံကိုပါ စစ်ရင် CPU မှာ နာရီများစွာ ကြာနိုင်ပါတယ်။':'');
   E('start').textContent=edge?'မူကြမ်းလုပ်မယ် →':'ဇာတ်ကြောင်းရေးမယ် →';
 }
 async function source(path){
   if(!path)return;
   let meta;
   try{meta=await api('/api/inspect',{path})}catch(e){throw Error('ဗီဒီယိုကို ဖွင့်မရပါ။ ဖိုင်လမ်းကြောင်းကို စစ်ပြီး ပြန်ရွေးပါ။ '+e.message)}
   info=meta;file=path;E('setup').reset();E('vision').disabled=!info.audio_count;
   const name=path.split(/[\\/]/).pop();E('name').value=name.replace(/\.[^.]+$/,'').slice(0,90);
   E('file').textContent=name+' · '+info.width+' × '+info.height+' · '+Math.floor(info.duration/60)+' မိနစ် '+Math.floor(info.duration%60)+' စက္ကန့်'+(!info.audio_count?' · အသံမပါလို့ ရုပ်ပုံကို AI နဲ့ စစ်ပါမယ်။':'');
   choices();screen('form')
 }
 E('pick').onclick=act(async()=>source((await api('/api/pick',{kind:'movie'})).path));
 E('pathform').onsubmit=act(()=>source(E('path').value.trim().replace(/^"|"$/g,'')));
 E('home').onclick=E('back').onclick=act(home);
 E('voice').onchange=()=>{E('consent').checked=false;choices()};
 E('vision').onchange=E('count').oninput=E('split').onchange=choices;
 E('setup').onsubmit=act(async()=>{
   const edge=E('voice').value!=='manual',title=E('name').value.trim(),note=E('note').value.trim();
   if(!title||!note)throw Error('အမည်နဲ့ အသုံးပြုခွင့် မှတ်တမ်း ဖြည့်ပါ။');
   if(!E('rights').checked||(edge&&!E('consent').checked))throw Error('အသုံးပြုခွင့်ကို အတည်ပြုပါ။');
   if(E('split').value==='duration'&&info.duration>60000)throw Error('အပိုင်း ၁၀၀ ထက် မကျော်အောင် အရေအတွက် သတ်မှတ်ပါ။');
   const opt={mode:E('split').value==='duration'?'duration':'fixed',minutes:10,count:E('split').value==='fixed'?+E('count').value:1,
     voice_mode:edge?'edge':'manual',voice:E('voice').value==='Nilar'?'my-MM-NilarNeural':'my-MM-ThihaNeural',
     rate:edge?+E('rate').value:0,edge_consent:edge&&E('consent').checked,edge_rights:edge&&E('consent').checked,
     authorized:E('rights').checked,rights_note:note,language:E('lang').value,asr_model:'tiny',device:'cpu',
     audio_track:info.audio_count?1:0,visual_enabled:E('vision').checked,visual_quality:'fast',visual_model:'qwen2.5vl:3b',model:'llama3.2:3b'};
   if(opt.language==='my'&&/[\u4e00-\u9fff]/.test(file.split(/[\\/]/).pop())&&!confirm('မူရင်းဗီဒီယိုထဲက စကားပြောသံက မြန်မာလို ဟုတ်ပါသလား။ တရုတ်လိုဆိုရင် မူရင်းဘာသာစကားမှာ တရုတ် သို့မဟုတ် အလိုအလျောက်ကို ရွေးပါ။ မြန်မာအသံထွက်ကို မပြောင်းပါဘူး။'))return;
   if(opt.count*0.1>info.duration&&opt.mode==='fixed')throw Error('ဗီဒီယိုတိုလွန်းလို့ အပိုင်းအရေအတွက် လျှော့ပေးပါ။');
   const p=id?await api('/api/project?id='+id):await api('/api/create',{name:title});
   id=p.id;p.name=title;
   Object.assign(p.settings,{MOVIE_PATH:file,CONTENT_MODE:'source',OUTPUT_PROFILE:E('profile').value,OUTPUT_FORMAT:'source',
    USE_BRAND_LOGO:E('logo').checked,LOGO_PATH:'',COVER_SOURCE_CAPTIONS:E('cover').checked,BURN_SUBTITLES:true,
    SUBTITLE_PANEL:true,SUBTITLE_PANEL_POSITION:'manual',SUBTITLE_PANEL_TOP:76,SUBTITLE_PANEL_HEIGHT:24,SUBTITLE_FONT_SIZE:24});
   await api('/api/series/auto-start',{...p,options:opt});
   await openItem(id)
 });
 function url(kind,download=true){return '/media/series?'+new URLSearchParams({id,part:selected,kind,token,...(download?{download:1}:{}),v:Date.now()})}
 async function part(){
   const seq=++epoch;E('player').pause();E('player').removeAttribute('src');E('player').load();show('player',false);E('links').replaceChildren();show('text',false);
   const data=await api('/api/series/part?id='+id+'&part='+selected);
   if(seq!==epoch)return;
   const p=data.part,kind=p.output?'video':p.draft_output&&data.voice_ready?'draft':'';
   E('kind').textContent=kind==='video'?'Final MP4':kind?'မူကြမ်း':data.voice_ready?'အသံရပါပြီ':data.script?'ဇာတ်ကြောင်း':'ပြင်ဆင်နေဆဲ';
   if(kind){E('player').src=url(kind,false);show('player',true)}
   function link(k,text,main=false){const a=document.createElement('a');a.href=url(k);a.textContent=text;if(main)a.className='go';E('links').append(a)}
   if(kind)link(kind,kind==='video'?'Final MP4 သိမ်းမယ်':'မူကြမ်း သိမ်းမယ်',true);
   if(data.edge_mp3_ready||data.manual_voice_assigned&&/\.mp3$/i.test(p.manual_voice_name))link('mp3','MP3');
   if(data.voice_ready)link('srt','စာတန်း SRT');
   if(data.script)link('script','စာသား TXT');
   E('script').textContent=data.script;show('text',data.script);E('text').open=!!data.script&&!kind;
 }
 E('part').onchange=()=>{selected=+E('part').value;part().catch(e=>warn(e.message))};
 async function openItem(key){
   if(key!==id)selected=1;
   const [p,m,a,st]=await Promise.all([api('/api/project?id='+key),api('/api/series?id='+key),api('/api/series/auto?id='+key),api('/api/status')]);
   id=key;task=a;pages=m.parts;status=st;screen('result');E('title').textContent=p.name;E('title').title=p.name;
   const has=pages.length>0,done=has&&pages.every(x=>x.output),ready=has&&pages.every(x=>x.draft_output),active=st.running&&st.project===key;
   const manual=['manual','edge'].includes(a.job?.voice_mode)&&has&&pages.every(x=>x.script_hash);
   const drafts=pages.filter(x=>x.draft_output).length;
   E('info').textContent=done?pages.length+' ပိုင်းလုံး ထုတ်ပြီးပါပြီ။ အပိုင်းရွေးပြီး ကြည့်နိုင်ပါတယ်။':
    ready?'အပိုင်းအားလုံးကို ကြည့်ပြီးမှ အောက်မှာ အတည်ပြုပါ။':
    active?'လုပ်ဆောင်နေပါတယ်။ ပြီးရင် ဒီမှာ ပြပေးပါမယ်။':
    manual&&a.job.voice_mode==='manual'?'စာသားကို ဖတ်ပြီး Part_01.mp3၊ Part_02.mp3 စသည်ဖြင့် သိမ်းထားတဲ့ ဖိုင်တွဲကို ရွေးပါ။':
    a.exists&&!has?(a.status?.stage==='visual_checked'?a.status.message:a.transcript_ready?'အသံကို စာပြောင်းပြီးပါပြီ။ ပုံစစ်တဲ့အဆင့်ကနေ ဆက်လုပ်နိုင်ပါတယ်။':'အပိုင်းတွေ မဖန်တီးရသေးပါ။ သိမ်းပြီးသားအဆင့်ကနေ ဆက်လုပ်နိုင်ပါတယ်။'):
    a.exists?drafts+' / '+pages.length+' ပိုင်း အဆင်သင့်ဖြစ်ပါတယ်။ ဇာတ်ကြောင်းပြင်ဖို့ အသေးစိတ်ကို ဖွင့်ပါ။':
    'ဒီပရောဂျက်ကို ဆက်ပြင်ဖို့ အပေါ်က အသေးစိတ်ကို နှိပ်ပါ။';
   show('resume',a.exists&&!done&&!ready&&!active&&a.job.voice_mode!=='azure');
   show('mp3',manual&&!done&&!active);show('again',!done&&!active);
   show('view',has);show('final',ready&&!done&&!active);
   E('final').reset();
   for(const [k,field] of [['gap','voice_duration_warning'],['silent','auto_no_speech']]){
    const need=pages.some(x=>x[field]);show(k+'row',need);E(k).required=need
   }
   if(has){
    if(selected>pages.length)selected=1;
    E('part').replaceChildren(...pages.map(x=>new Option('အပိုင်း '+String(x.number).padStart(2,'0')+' / '+pages.length,x.number)));
    E('part').value=selected;await part()
   }
   draw(st);if(!active&&!done){
    const prior=st.project===id&&st.stage==='error'?st.message:'';
    const checked=a.status?.stage==='visual_checked'&&/Visual analysis failed in Part 01, window 1\./.test(prior);
    const failure=(checked?'':prior)||(a.status?.stage==='error'?a.status.message:'');
    if(/Visual analysis failed/i.test(failure)){
     const where=/Part (\d+), window (\d+)/i.exec(failure);
     const place=where?'အပိုင်း '+where[1]+'၊ ပုံအုပ်စု '+where[2]+' မှာ ':'';
     warn(place+'ပုံစစ်တာ ရပ်သွားပါတယ်။ '+(/context|tokens/i.test(failure)?'Ollama ရဲ့ ပုံလက်ခံနိုင်တဲ့ ပမာဏ ကျော်နေပါတယ်။ ':'Ollama နဲ့ ရွေးထားတဲ့ မော်ဒယ်ကို စစ်ပါ။ ')+'သိမ်းပြီးသားအပိုင်းတွေ မပျက်ပါဘူး။');
     E('warn').title=failure
    }else if(failure)warn('လုပ်ငန်း ရပ်သွားပါတယ်။ အသေးစိတ်မှာ စစ်ပြီး ပြန်ဆက်နိုင်ပါတယ်။ '+failure);
   }
 }
 E('again').onclick=act(()=>openItem(id));
 E('folder').onclick=act(()=>api('/api/open-folder',{id}));
 E('resume').onclick=act(async()=>{
   const edge=task.job.voice_mode==='edge',local=pages.some(x=>x.manual_voice_assigned);
   if(local)await api('/api/series/manual-start',{id,action:'resume',part:0});
   else{
    if(edge&&!confirm('ရွေးထားတဲ့အသံကို သုံးခွင့်ရှိပြီး စာသားကို Edge TTS ဆီ ထပ်ပို့ဖို့ သဘောတူပါသလား။'))return;
    await api('/api/series/auto-start',{id,resume:true,edge_consent:edge,edge_rights:edge})
   }
   await openItem(id)
 });
 E('mp3').onclick=act(async()=>{
   const {path}=await api('/api/pick',{kind:'directory'});
   if(!path||!confirm('ဒီဖိုင်တွဲထဲက အပိုင်းအလိုက် အသံဖိုင်တွေကို သုံးခွင့်ရှိပြီး ထည့်သွင်းမလား။'))return;
   await api('/api/series/manual-start',{id,action:'folder',folder:path,authorized:true,part:0});await openItem(id)
 });
 E('final').onsubmit=act(async()=>{
   await api('/api/series/review-all',{id,confirmed:E('checked').checked,duration_override:E('gap').checked,accept_silent:E('silent').checked});
   await api('/api/series/start',{id,action:'render',part:0});await openItem(id)
 });
 E('stop').onclick=act(async()=>{if(status.project===id&&confirm('လက်ရှိအလုပ်ကို ရပ်မလား။'))await api('/api/stop',{})});
 function draw(st){
   show('job',st.running);show('stop',st.project===id);
   E('jobname').textContent=st.project===id?'လုပ်ဆောင်နေပါတယ်':'အခြားပရောဂျက်ကို လုပ်ဆောင်နေပါတယ်';
   E('pct').textContent=Math.round(st.percent||0)+'%';E('progress').value=st.percent||0;const labels={starting:'စက်နဲ့ AI ကို စစ်နေပါတယ်',transcribe:'အသံကို စာပြောင်းနေပါတယ်',visual:'ရုပ်ပုံတွေကို စစ်နေပါတယ်',generate:'ဇာတ်ကြောင်း ရေးနေပါတယ်',voice:'အသံနဲ့ စာတန်း ပြင်နေပါတယ်',render:'ဗီဒီယို ထုတ်နေပါတယ်',stopping:'ရပ်နေပါတယ်'};
   const spot=/Part (\d+): analyzing visual window (\d+)\/(\d+)/i.exec(st.message||'');
   E('msg').textContent=spot?'အပိုင်း '+spot[1]+' · ပုံအုပ်စု '+spot[2]+' / '+spot[3]+' ကို စစ်နေပါတယ်။':labels[st.stage]||st.message||'';E('msg').title=st.message||'';lock()
 }
 let polling=false;
 async function watch(){
   if(busy||polling)return;polling=true;
   try{const st=await api('/api/status');if(busy)return;
    const finished=status.running&&!st.running&&status.project===id;
    status=st;draw(st);
    if(finished&&view==='result')await act(()=>openItem(id))()
   }catch(e){warn(e.message)}finally{polling=false}
 }
 act(async()=>{const st=await api('/api/status');status=st;if(st.running)await openItem(st.project);else await home();draw(st)})();
 setInterval(watch,1600)
}

