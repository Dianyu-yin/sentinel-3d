'use strict'
// 通过唯一 ID 读取站点控件。
const el=id=>document.getElementById(id)
const entry=new URLSearchParams(location.search)
const refs=Array.from(document.querySelectorAll('#nav a'))
let frameIdx=0,lastFrame=-1,pending=0
const names=['入口','床头','电视墙','窗帘','书桌']
let scene,ready=false,playing=false,manual=false,value=0,mode='skin',openPhoto=false,previous=0,anim=0,stillView=0,stillZoom=1
const frameTimes=[1.567,2.167,2.767,3.367,4.1,5.367,6.573,7.773,8.572,9.039,9.406,9.506,9.872,10.106,10.506,10.772,11.039,11.339,11.589,12.272,12.939,13.539,14.072,14.472,14.872,15.305,16.138,17.732,18.332,19.065,19.598,20.265,20.731,21.398,22.665,23.865,27.597,28.864,29.997,31.264,31.93,32.464]
// 以路径顺序匹配用户拍摄的真实视角。
function shot(i){return 'assets/step'+String(i).padStart(2,'0')+'.webp'}
for(let j=0;j<21;j++){
 const tile=document.createElement('span')
 tile.style.backgroundPosition=(5*j)+'% 50%'
 el('reel').appendChild(tile)
}
// 统一时间轴、实拍对照、标题和按钮的状态。
function clock(){
 const t=value*21,s=Math.floor(t)
 const pos=Math.min(32.46,value/.824*32.46)
 let i=0
 while(i<frameTimes.length-1&&pos>(frameTimes[i]+frameTimes[i+1])/2)i++
 el('time').textContent='00:'+String(s).padStart(2,'0')+' / 00:21'
 el('seek').value=Math.round(value*2100)
 el('seek').setAttribute('aria-valuetext','第 '+s+' 秒，共 21 秒')
 el('seek').parentElement.style.setProperty('--progress',(value*100)+'%')
 const place=names[pos<4.8?0:pos<10?1:pos<16.8?2:pos<27.5?3:4]
 frameIdx=i
 el('place').textContent=value<=0?'拍摄路线':value>=1?'完整房间':place
 if(openPhoto&&lastFrame!==i)syncFrame(i,place)
 const icon=playing?'#pause':'#play'
 for(const key of ['start','replay'])el(key).querySelector('use').setAttribute('href',icon)
 const lab=playing?'暂停回放':value>=1?'重新播放':value>0?'继续回放':'播放重建'
 el('start').querySelector('span').textContent=(ready&&!scene&&value===0&&!playing)?'回放实拍':lab
 el('replay').setAttribute('aria-label',lab)
}
// 统一首图在不同长宽比下的尺寸，避免初次载入时跳动。
function measure(){
 const width=el('scene').clientWidth,height=el('scene').clientHeight
 const landscape=matchMedia('(max-height:520px) and (orientation:landscape)').matches
 const small=matchMedia('(max-width:840px)').matches||landscape
 const size=landscape?Math.min(width,(height-63)*1.05):small?Math.min(width*1.095,(height-62)*1.08):Math.min(width*.938,(height-87)*1.024)
 const top=landscape?17:small?19:30
 el('scene').style.setProperty('--size',Math.max(0,size)+'px')
 el('still').style.top=(2*top)+'px'
 return {width,height,size,top}
}
// 无法使用三维加速时仍提供多个 Blender 机位，并支持逐帧照片。
function flatView(i){
 stillView=(i+5)%5
 el('still').src='assets/room'+stillView+'.webp'
 el('still').alt=['客房斜上方全景','床头与书桌','客房俯视图','书桌近景','从入口看向窗帘'][stillView]
}
// 两张图都载入再换帧，防止慢网络时把照片与其他机位的渲染配对。
async function syncFrame(i,place){
 lastFrame=i
 const token=++pending
 const files=[shot(i),shot(i).replace('/step','/render')]
 el('prev').disabled=i===0
 el('next').disabled=i===frameTimes.length-1
 el('original').setAttribute('aria-busy','true')
 try{
  const imgs=await Promise.all(files.map(src=>{const im=new Image();im.src=src;return im.decode().then(()=>im)}))
  if(pending!==token||!openPhoto)return
  el('frame').src=imgs[0].src
  el('reproject').src=imgs[1].src
  el('frameText').textContent=place+'　'+(i+1)+' / '+frameTimes.length
 }catch(e){if(pending===token)el('frameText').textContent='切换机位以重试'}
 if(token===pending)el('original').setAttribute('aria-busy','false')
}
// 从当前时刻切换到实际采样的上一个或下一个机位。
function chooseFrame(i){
 pause()
 value=frameTimes[Math.max(0,Math.min(i,frameTimes.length-1))]*.824/32.46
 drawProgress()
}
el('prev').onclick=()=>chooseFrame(frameIdx-1)
el('next').onclick=()=>chooseFrame(frameIdx+1)
// 播放、暂停和进度拖动使用同一个时钟。
function drawProgress(){
 clock()
 if(scene)scene.step(value,!manual)
 else if(ready)flatView(value>=.99?0:[4,1,2,3,0][Math.floor(value*5)])
}
// 只在回放时刷新，后台标签暂停。
function tick(now){
 if(!playing)return
 if(!ready)return
 if(previous)value=Math.min(1,value+Math.min(.25,(now-previous)/1000)/21)
 previous=now
 if(value>=1){playing=false;previous=0}
 drawProgress()
 if(playing)anim=requestAnimationFrame(tick)
}
// 停止自动镜头后保留用户指定的视角。
function pause(){
 playing=false;previous=0;cancelAnimationFrame(anim);clock()
}
// 轻触或拖动场景时交给用户控制，可随时接着观看。
function drag(){manual=true;pause()}
// 使用全长 21 秒的轨迹，前段是采集路线，末段是完成后的环看。
function toggle(){
 el('viewInfo').hidden=true
 if(playing){pause();return}
 if(value>=1)value=0
 playing=true;if(value===0)manual=false;previous=0;clock()
 if(ready&&!scene&&!openPhoto)photo(true)
 anim=requestAnimationFrame(tick)
}
// 控制与当前进度相近的手持录像画面。
function photo(show){
 openPhoto=show;el('original').hidden=!show
 el('scene').classList.toggle('pairing',show)
 el('compare').querySelector('span').textContent=show?'返回模型':'实拍对照'
 lastFrame=-1
 if(show)resize()
 if(!show)pending++
 el('compare').setAttribute('aria-pressed',String(show));clock()
}
// 显示选中模式的按压状态。
function pressed(chosen){
 mode=chosen
 for(const id of ['skin','cloud','wire'])el(id).setAttribute('aria-pressed',String(id===mode))
}
// 恢复总览和轨迹起点，关闭局部放大的照片。
function home(){
 pause();value=0;manual=false;pressed('skin');topOff()
 el('viewInfo').hidden=true
 if(scene)scene.reset()
 else{flatView(0);stillZoom=1;el('scene').style.setProperty('--zoom','1')}
 photo(false)
}
// 开关沉浸式视图，兼容不提供全屏 API 的手机浏览器。
function fullscreen(on){
 document.body.classList.toggle('expanded',on)
 el('expand').setAttribute('aria-pressed',String(on))
 el('expand').setAttribute('aria-label',on?'退出全屏':'全屏查看')
 el('expand').title=el('expand').getAttribute('aria-label')
 el('expand').querySelector('use').setAttribute('href',on?'#shrink':'#full')
 document.querySelector('.mast').inert=on
 for(const box of document.querySelectorAll('#fusion,.explain,#machine,#demo,#team'))box.inert=on
 resize()
}
// 无 WebGL 时加减键使用静态图的局部放大。
function adjust(dx,dy,z){
 if(scene){scene.adjust(dx,dy,z);return}
 if(dx||dy){topOff();flatView(stillView+(dx+dy>0?1:-1))}
 if(z){stillZoom=Math.max(.8,Math.min(2,stillZoom*z));el('scene').style.setProperty('--zoom',stillZoom)}
}
// ResizeObserver 同时覆盖旋转手机、改变窗口和全屏。
function resize(){measure();scene?.resize();if(openPhoto)el('original').style.setProperty('--pairheight',el('original').querySelector('.duo').clientHeight+'px')}
el('start').onclick=el('replay').onclick=toggle
el('seek').oninput=e=>{value=+e.target.value/2100;pause();drawProgress()}
el('compare').onclick=()=>photo(!openPhoto)
el('closePhoto').onclick=()=>{photo(false);el('compare').focus({preventScroll:true})}
el('reset').onclick=home
el('expand').onclick=()=>fullscreen(!document.body.classList.contains('expanded'))
el('plus').onclick=()=>adjust(0,0,1.22)
el('minus').onclick=()=>adjust(0,0,1/1.22)
for(const id of ['skin','cloud','wire','top'])el(id).onclick=()=>{
 pause();manual=true
 if(id==='top'){
  const on=el('top').getAttribute('aria-pressed')!=='true'
  el('top').setAttribute('aria-pressed',String(on))
  if(!scene)flatView(on?2:0)
 }else pressed(id)
 if(scene)scene.change(id)
}
el('scene').onkeydown=e=>{
 if(e.target!==el('scene'))return
 if(openPhoto&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();chooseFrame(frameIdx+(e.key==='ArrowLeft'?-1:1));return}
 if(e.key==='Home'){e.preventDefault();home();return}
 const keys={ArrowLeft:[-.2,0],ArrowRight:[.2,0],ArrowUp:[0,.13],ArrowDown:[0,-.13],'+':[0,0,1.18],'=':[0,0,1.18],'-':[0,0,.84]}
 if(keys[e.key]){e.preventDefault();adjust(...keys[e.key])}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)pause()})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){
  if(openPhoto){photo(false);el('compare').focus({preventScroll:true})}
  else if(document.body.classList.contains('expanded'))fullscreen(false)
  else if(el('nav').classList.contains('open')){menu(false);el('menu').focus()}
 }
})
measure()
if('IntersectionObserver' in window)new IntersectionObserver(rows=>{if(!rows[0].isIntersecting&&playing)pause()}).observe(el('view'))
if(window.ResizeObserver)new ResizeObserver(resize).observe(el('scene'))
window.addEventListener('resize',resize)
clock()
const tip=el('sceneTip').querySelector('span')
let fadeLabel,slowLink
// 慢网允许直接使用静帧，正常就绪后撤下提示。
function loaded(){
 ready=true
 clearTimeout(slowLink)
 el('lite').hidden=true
 el('scene').setAttribute('aria-busy','false')
 if(playing){cancelAnimationFrame(anim);anim=requestAnimationFrame(tick)}
}
// 提示实际缩放比例和以初始构图为零点的观察角度。
function feedback(yaw,zoom){
 const info=el('viewInfo')
 const deg=Math.round(((yaw+.54)*180/Math.PI+540)%360-180)
 info.textContent=deg+'°　'+Math.round(zoom*100)+'%'
 info.hidden=false
 clearTimeout(fadeLabel);fadeLabel=setTimeout(()=>{info.hidden=true},1200)
}
// 加载指示以实际收到的字节为准。
function load(loaded,total){
 if(total>0)tip.textContent='正在加载模型 '+Math.min(100,Math.round(loaded/total*100))+'%'
}
// 用户手动转离俯视角度时移除选中标记。
function topOff(){el('top').setAttribute('aria-pressed','false')}
// 降级到可切换的立体渲染与相机记录，避免给用户空画布。
function fallback(){
 if(playing)photo(true)
 scene?.dispose();scene=null;loaded()
 el('canvas').hidden=true;el('still').hidden=false
 document.body.dataset.mode='images'
 pressed('skin')
 el('cloud').hidden=el('wire').hidden=true
 el('spots').replaceChildren()
 tip.textContent='多角度静帧 · 左右滑动切换'
 el('skin').lastChild.textContent='换角度'
 el('skin').onclick=()=>{pause();photo(false);pressed('skin');topOff();flatView(stillView+1)}
 el('scene').setAttribute('aria-label','房间静帧，左右滑动或按方向键切换，按 Home 复位。')
 clock()
 let start
 el('scene').onpointerdown=e=>{start=e.clientX}
 el('scene').onpointerup=e=>{
  if(!openPhoto&&Math.abs(e.clientX-start)>20){pause();topOff();flatView(stillView+(e.clientX>start?1:-1))}
 }
}
// 模型独立加载，网络慢时先提供静态预览和照片对照。
async function mount(){
 if(!window.WebGL2RenderingContext||entry.get('view')==='images'){fallback();return}
 tip.textContent='正在加载三维房间…'
 slowLink=setTimeout(()=>{el('lite').hidden=false},4500)
 try{
  const {createViewer}=await import('./lib/viewer.js?v=depth3')
  scene=await createViewer(el('scene'),el('canvas'),{measure,drag,feedback,load,topOff})
  loaded();el('canvas').hidden=false;el('still').hidden=true
  document.body.dataset.mode='interactive'
  tip.textContent=matchMedia('(pointer:coarse)').matches?'单指旋转，双指缩放':'拖动旋转，滚轮缩放'
  if(mode!=='skin')scene.change(mode)
  if(el('top').getAttribute('aria-pressed')==='true')scene.change('top')
  if(value>0)scene.step(value,!manual)
  el('canvas').addEventListener('webglcontextlost',fallback,{once:true})
  resize()
 }catch(e){fallback()}
}
// 由汇报直接进入选中的显示方式，普通扫码仍打开完整房间。
const startView=entry.get('view')
if(startView==='compare'){chooseFrame(16);photo(true)}
if(startView==='cloud'||startView==='wire')el(startView).click()
// 在扫码首屏不提前请求点集。无 WebGL、流量不足时保留三组深度图和下方对照。
function fusionPictures(){
 el('fxBoard').classList.add('static')
 el('fxStill').hidden=false;el('fxCanvas').hidden=true;el('fxReset').hidden=true
 el('fxSteps').hidden=el('fxViews').hidden=el('fxSplitter').hidden=el('fxScan').hidden=true
 el('fxStory').hidden=false
 el('fxStory').innerHTML='<strong>TSDF 融合结果</strong><span>114 个视角的深度融合成同一间房。</span>'
 el('fxNote').textContent='当前为静帧模式。下方可拖动对比实拍与深度。'
 document.querySelector('.fxTabs').hidden=true
 document.querySelectorAll('button.fxPair').forEach(b=>b.disabled=true)
}
let fusionInit
// 用户在数据到达前选择对比时，保留选择，加载完成后直接显示。
function requestFusion(){
 if(!scene||fusionInit)return
 el('fxStory').firstElementChild.textContent='正在载入点云…'
 fusionInit=scene.openFusion().catch(fusionPictures)
}
el('fxCompare').onclick=()=>{
 el('fxProcess').setAttribute('aria-pressed','false');el('fxCompare').setAttribute('aria-pressed','true');requestFusion()
}
el('fxProcess').onclick=()=>{
 el('fxProcess').setAttribute('aria-pressed','true');el('fxCompare').setAttribute('aria-pressed','false');requestFusion()
}
mount().then(()=>{
 if(!scene){fusionPictures();return}
 const observer=new IntersectionObserver(rows=>{if(rows[0].isIntersecting){observer.disconnect();requestFusion()}},{rootMargin:'60px'})
 observer.observe(el('fxBoard'))
})

// 只在导航按钮打开时显示移动端目录。
function menu(on){
 el('nav').classList.toggle('open',on)
 el('menu').setAttribute('aria-expanded',String(on))
 el('menu').setAttribute('aria-label',on?'收起导航':'打开导航')
}
el('menu').onclick=()=>menu(!el('nav').classList.contains('open'))
document.addEventListener('click',e=>{if(!e.target.closest('#menu'))menu(false)})
// 滚动时突出当前内容，在页尾仍能选中团队。
function markSection(){
 let index=0
 refs.forEach((r,i)=>{if(document.querySelector(r.hash).getBoundingClientRect().top<=innerHeight*.34)index=i})
 if(scrollY+innerHeight>=document.documentElement.scrollHeight-6)index=3
 refs.forEach((r,i)=>{if(i===index)r.setAttribute('aria-current','location');else r.removeAttribute('aria-current')})
}
document.addEventListener('scroll',markSection,{passive:true});markSection()
el('wipe').oninput=e=>{el('depth').style.setProperty('--w',e.target.value+'%')}
// 整车和四个部件都来自本组实拍。每张照片与说明、替代文本共用同一条记录。
const parts=[
 ['整车','side','整车实拍',el('partInfo').textContent,el('bot').alt],
 ['云台','head','双轴云台','一个舵机带着镜头左右转，另一个控制俯仰。每次转动后，跟踪板等待新画面，再按目标框的偏差修正。','摄像头固定在上下两只舵机组成的云台上'],
 ['主控','board','ESP32 开发板','两块 ESP32 分管跟踪和声音。电脑通过 Wi-Fi 接收画面，识别出目标后把位置发回车上。','本组使用的 ESP32 开发板与两侧排针'],
 ['声音','sound','麦克风、功放与扬声器','左边的麦克风拾音，声音板通过 USB 把录音传给电脑。电脑合成回答后，声音经中间的功放从右侧扬声器播出。','从左到右依次为麦克风、功放和扬声器'],
 ['底盘','wheels','四轮底盘','Arduino UNO 分别控制左右轮组。人偏向一侧时，左右轮反向短转。车头对准、距离仍远时，两侧车轮一同前进。','从车尾侧面看到的驱动轮、电机与双层车架']
]
const partButtons=[]
// 点按或键盘操作沿用同一套选中状态，主图维持固定比例。
function showPart(index){
 const [,name,title,desc,alt]=parts[index]
 const pic=el('bot')
 if(pic.dataset.view===name)return
 pic.dataset.view=name
 pic.classList.add('loading')
 pic.onload=pic.onerror=()=>pic.classList.remove('loading')
 pic.src='assets/car-'+name+'.webp'
 pic.alt=alt
 el('botCap').textContent=title
 el('partInfo').textContent=desc
 el('partIndex').textContent=String(index+1).padStart(2,'0')+' / '+String(parts.length).padStart(2,'0')
 partButtons.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===index)))
}
parts.forEach(([title,file],i)=>{
 const btn=document.createElement('button'),thumb=document.createElement('img')
 btn.className='part-btn'
 btn.setAttribute('aria-controls','bot botCap partInfo')
 thumb.alt='';thumb.loading='lazy';thumb.width=112;thumb.height=84
 thumb.src='assets/car-'+file+'.webp'
 btn.append(thumb,title)
 btn.onclick=()=>showPart(i)
 btn.onkeydown=e=>{
  const next={ArrowLeft:(i+parts.length-1)%parts.length,ArrowRight:(i+1)%parts.length,Home:0,End:parts.length-1}[e.key]
  if(next===undefined)return
  e.preventDefault();partButtons[next].focus();showPart(next)
 }
 partButtons.push(btn);el('parts').append(btn)
})
showPart(0)
// 互斥按钮使用 aria-pressed，保证键盘与触屏得到相同结果。
function bindChoice(key,change){
 const buttons=Array.from(document.querySelectorAll('[data-'+key+']'))
 buttons.forEach(b=>b.onclick=()=>{
  buttons.forEach(v=>v.setAttribute('aria-pressed',String(v===b)))
  change(b.dataset[key])
 })
 change(buttons[0].dataset[key])
}
const sound=new Audio();sound.preload='none';let trackId=null,voiceSample=0
// 兼容既有 PPT 的 ?demo=voice#demo 等地址，所有演示在页面中独立可见。
const section=entry.get('demo')
if(['vision','voice','drive'].includes(section)&&location.hash==='#demo'){
 history.replaceState(null,'','#'+section)
 el(section).scrollIntoView({behavior:'instant'})
}
const followVideo=document.querySelector('#drive video')
followVideo.src=followVideo.dataset.src
followVideo.onplay=()=>stopSound()
if(window.IntersectionObserver){
 // 离开当前演示就停止其播放，避免滚动到下一个独立章节时混响。
 const observer=new IntersectionObserver(entries=>{
  for(const row of entries){
   if(row.isIntersecting)continue
   if(row.target.id==='voice'&&trackId)stopSound()
   if(row.target.id==='drive')followVideo.pause()
  }
 })
 for(const id of ['voice','drive'])observer.observe(el(id))
}
const plot=el('pca')
let selected=0,theta=-.285,phi=.25,points=[]
// 直接在原来的三个主成分上做正交投影，不把散点距离当作检测得分。
function drawWords(){
 if(!points.length)return
 const cos=Math.cos(theta),sin=Math.sin(theta),cp=Math.cos(phi),sp=Math.sin(phi)
 const xy=([x,y,z])=>[300+248*(x*cos+z*sin),165-248*(y*cp-(z*cos-x*sin)*sp)]
 const map=points.map(([label,...p],i)=>({label,i,p:xy(p),c:i>=62?'#8297ad':i%2?'#1558d3':'#d63849'}))
 const axes=[0,1,2].map(i=>{
  const d=[0,0,0];d[i]=.735;const [x,y]=xy(d)
  return '<path d="M'+(600-x)+' '+(330-y)+'L'+x+' '+y+'" stroke="#9cb2ca" stroke-width="1.3"/><text x="'+(x+5)+'" y="'+Math.max(y,18)+'" fill="#566b89" font-size="16">PC'+(i+1)+'</text>'
 }).join('')
 const dots=map.map(o=>'<circle cx="'+o.p[0]+'" cy="'+o.p[1]+'" r="6" fill="'+o.c+'" stroke="white" stroke-width="1.2"><title>'+o.label+'</title></circle>').join('')
 const labels=[2,3,62].map((i,m)=>{
  const {label,p:[x,y],c}=map[i],active=selected===i-2
  const dx=x>300?522:78,dy=m===2?357:(m===0?56:101)
  return '<circle cx="'+x+'" cy="'+y+'" r="'+(active?14:9)+'" fill="none" stroke="'+c+'" stroke-width="'+(active?3:1.4)+'"/><path d="M'+x+' '+y+' L'+dx+' '+dy+'" stroke="'+c+'" stroke-width="1.3"/><text x="'+dx+'" y="'+(dy-8)+'" text-anchor="middle" font-weight="600" font-size="22" fill="'+c+'">'+label+'</text>'
 }).join('')
 plot.innerHTML=axes+dots+labels
}
fetch('assets/words.json').then(r=>r.json()).then(v=>{points=v;drawWords()}).catch(()=>{plot.closest('.plot').hidden=true})
let dragWord
plot.onpointerdown=e=>{dragWord=[e.clientX,e.clientY,theta,phi];plot.setPointerCapture(e.pointerId)}
plot.onpointermove=e=>{
 if(!dragWord)return
 theta=dragWord[2]+(e.clientX-dragWord[0])*.012
 phi=Math.max(-.72,Math.min(.72,dragWord[3]+(e.clientY-dragWord[1])*.007));drawWords()
}
plot.onpointerup=plot.onpointercancel=()=>{dragWord=null}
plot.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();theta+=e.key==='ArrowLeft'?-.15:.15;drawWords()}}
bindChoice('pen',i=>{
 selected=+i
 const row=[[.504867,.326916],[.450631,.487506]][selected]
 document.querySelectorAll('.bars label').forEach((b,k)=>{
  b.querySelector('b').style.width=row[k]*100+'%'
  b.querySelector('output').textContent=row[k].toFixed(3)
 })
 drawWords()
})
let far=true
// 使用本组实车控制器的远近迟滞条件，模拟已连续对准时的前进判断。
function follow(){
 const v=+el('heightCtrl').value
 if(v<70)far=true
 if(v>=80)far=false
 el('percent').textContent=v+'%'
 el('motion').textContent=(v>=70&&v<80?'沿用上一次判断，':'')+(far?'允许前进':'停止前进')
}
el('heightCtrl').oninput=follow
follow()

let catalog,files=[],requestId=0
// 给每个标签挑选贴近检测框的空位，优先避开已有文字，保持模型的矩形坐标不变。
function placeLabels(){
 const layer=el('boxLayer'),w=layer.clientWidth,h=layer.clientHeight
 if(!w||!h)return
 const rectangles=[...layer.children].map(box=>({box,x:box.offsetLeft,y:box.offsetTop,r:box.offsetLeft+box.offsetWidth,b:box.offsetTop+box.offsetHeight}))
 const used=[]
 // 计算标签与另一矩形的相交面积，用来比较候选位置。
 const area=(a,t)=>Math.max(0,Math.min(a.r,t.r)-Math.max(a.x,t.x))*Math.max(0,Math.min(a.b,t.b)-Math.max(a.y,t.y))
 for(const {box,x,y,r,b} of rectangles){
  const tag=box.firstChild,tw=tag.offsetWidth,th=tag.offsetHeight
  const choices=[[x,y-th-2],[r-tw,y-th-2],[x,b+2],[r-tw,b+2],[x,y],[r-tw,y],[x,b-th],[r-tw,b-th],[r+3,y],[x-tw-3,y],[r+3,b-th],[x-tw-3,b-th]]
  let best
  for(const [left,top] of choices){
   const tx=Math.max(2,Math.min(w-tw-2,left)),ty=Math.max(2,Math.min(h-th-2,top))
   const loc={x:tx-1,y:ty-1,r:tx+tw+1,b:ty+th+1}
   const cost=used.reduce((sum,rect)=>sum+area(loc,rect)*10000,0)+rectangles.reduce((sum,rect)=>sum+area(loc,rect),0)+Math.abs(tx-left)+Math.abs(ty-top)
   if(!best||cost<best.cost)best={cost,loc,tx,ty}
  }
  used.push(best.loc)
  tag.style.left=best.tx-x+'px';tag.style.top=best.ty-y+'px'
 }
}
if(window.ResizeObserver)new ResizeObserver(placeLabels).observe(el('detectImage'))
else window.addEventListener('resize',placeLabels)
// 支持一个提示词命中多个物件，例如实车左、右两个黄色轮子。
function highlight(label){
 const layer=el('boxLayer')
 layer.replaceChildren()
 const marks=label?files.filter(q=>q.label===label):files
 for(const btn of el('terms').children)btn.setAttribute('aria-pressed',String(btn.textContent===(label||'全部')))
 for(const q of marks){
  const [x,y,r,b]=q.box
  const box=document.createElement('div')
  box.className='detbox'
  Object.assign(box.style,{left:x*100+'%',top:y*100+'%',width:(r-x)*100+'%',height:(b-y)*100+'%'})
  const tag=document.createElement('span')
  tag.textContent=q.label+' '+q.score.toFixed(3)
  box.appendChild(tag);layer.appendChild(box)
 }
 placeLabels()
 el('found').textContent=label?label+' / '+marks[0].term+'　匹配得分 '+marks.map(v=>v.score.toFixed(3)).join('、'):'已显示这张照片的 '+marks.length+' 个检测框'
}
// 等新图解码完成再一起切换说明与框，快速连续选图时只显示最近一次选择。
async function selectPhoto(sample){
 const ticket=++requestId,img=el('targetPhoto'),group=el('samples')
 const {file,source,author}=sample
 group.setAttribute('aria-busy','true')
 for(const b of group.children)b.classList.toggle('pending',b.dataset.sample===file)
 try{
  if(img.dataset.file||file!=='desk.jpg'){
   const next=new Image()
   next.src='assets/'+file
   await next.decode()
   if(ticket!==requestId)return
   img.src=next.src
  }
  img.width=sample.width;img.height=sample.height
  // 首张图按浏览器的懒加载策略到达，图片就绪前不展示悬空的框。
  const layer=el('boxLayer')
  layer.hidden=!(img.complete&&img.naturalWidth)
  img.onload=()=>{layer.hidden=false;placeLabels()}
  img.onerror=()=>{layer.hidden=true;el('found').textContent='照片未载入，请重新点选。'}
  img.dataset.file=file;img.alt=sample.alt
  el('detectImage').style.setProperty('--ratio',sample.width/sample.height)
  el('sampleName').textContent=sample.title
  const link=el('photoSource')
  link.hidden=!source;el('frameSource').hidden=!!source
  if(source){link.href=source;link.textContent=author+' / Pexels'}
  else el('frameSource').textContent=author
  for(const b of group.children)b.setAttribute('aria-pressed',String(b.dataset.sample===file))
  files=catalog[file]
  const labels=Array.from(new Set(files.map(q=>q.label)))
  el('terms').replaceChildren()
  for(const label of [...labels,null]){
   const b=document.createElement('button')
   b.textContent=label||'全部';b.onclick=()=>highlight(label)
   el('terms').appendChild(b)
  }
  highlight(labels[0])
 }catch(e){
  if(ticket===requestId)el('found').textContent='照片暂时无法打开，请再点一次。'
 }finally{
  if(ticket===requestId){
   group.setAttribute('aria-busy','false')
   for(const b of group.children)b.classList.remove('pending')
  }
 }
}
// 使用独立小图切换场景，只按需加载点选的照片。左右方向键可连续换图。
async function samples(){
 const [boxes,items]=await Promise.all(['detections','samples'].map(name=>fetch('assets/'+name+'.json?v=scene2').then(r=>r.json())))
 catalog=boxes
 const group=el('samples')
 for(const [i,entry] of items.entries()){
  const btn=document.createElement('button'),icon=document.createElement('img')
  btn.dataset.sample=entry.file;btn.setAttribute('aria-controls','detectImage terms')
  btn.setAttribute('aria-pressed','false')
  icon.alt='';icon.loading='lazy';icon.width=182;icon.height=108
  icon.src='assets/thumb-'+entry.file.split('.')[0]+'.webp'
  btn.append(icon,entry.title)
  btn.onclick=()=>selectPhoto(entry)
  btn.onkeydown=e=>{
   const next={ArrowRight:(i+1)%items.length,ArrowLeft:(i+items.length-1)%items.length,Home:0,End:items.length-1}[e.key]
   if(next===undefined)return
   e.preventDefault();group.children[next].focus();selectPhoto(items[next])
  }
  group.appendChild(btn)
 }
 await selectPhoto(items[0])
}
samples().catch(()=>{el('samples').setAttribute('aria-busy','false');el('found').textContent='未能读取示例，请刷新后重试。'})
// 保持音频互斥，切换样例和离开语音面板后立即停止。
function stopSound(){
 sound.pause();trackId=null
 for(const id of ['listen','listenReply']){
  el(id).setAttribute('aria-pressed','false')
  el(id).querySelector('use').setAttribute('href','#play')
  el(id).querySelector('span').textContent=id==='listen'?'听原声':voiceSample===1?'听回答节选':'听回答'
 }
 el('playing').textContent=''
 el('sounds').style.setProperty('--heard','0%')
}
// 只有在用户点按后才请求对应的原声或合成回答，并显示真实播放进度。
async function listen(id){
 if(id===trackId){stopSound();return}
 followVideo.pause();stopSound();trackId=id
 const trigger=el(id),stem=id==='listen'?'input':'reply'
 sound.src='assets/'+stem+voiceSample+'.mp3'
 trigger.setAttribute('aria-pressed','true')
 trigger.querySelector('use').setAttribute('href','#pause')
 trigger.querySelector('span').textContent='停止播放'
 el('playing').textContent='正在加载…'
 try{await sound.play()}catch(e){
  if(trackId===id){stopSound();el('playing').textContent='音频未能播放，请再试一次。'}
 }
}
sound.onended=stopSound
sound.ontimeupdate=()=>{
 if(!trackId||!sound.duration)return
 el('playing').textContent=(trackId==='listen'?'原声':'回答')+' '+sound.currentTime.toFixed(1)+' / '+sound.duration.toFixed(1)+' 秒'
 if(trackId==='listen')el('sounds').style.setProperty('--heard',100*sound.currentTime/sound.duration+'%')
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSound()})
for(const id of ['listen','listenReply'])el(id).onclick=()=>listen(id)
fetch('assets/voice.json').then(r=>r.json()).then(records=>{
 bindChoice('answer',i=>{
  voiceSample=+i;stopSound()
  el('answer').textContent='“'+records[i].reply+'”'
  el('replyCaption').textContent=records[i].excerpt?'Qwen 回答节选':'Qwen 回答'
  document.querySelectorAll('#sounds figure').forEach((f,k)=>f.classList.toggle('active',k===voiceSample))
 })
}).catch(()=>{el('answer').textContent='未能读取回答，请稍后再试。'})
