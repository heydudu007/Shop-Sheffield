const $ = id => document.getElementById(id)
const surface = $('surface'), card = $('card')
const base = {lat:53.3788,lon:-1.4735}
let centre = base, origin = campus, zoom = surface.clientHeight < 500 ? 14 : 15
let selected = null, sort = 0, bounds = null, request = 0
const rad = Math.PI/180
function project(point, level=zoom){
 const size = 256*2**level
 return {x:(point.lon+180)/360*size,y:(1-Math.asinh(Math.tan(point.lat*rad))/Math.PI)/2*size}
}
function inverse(x,y){
 const size = 256*2**zoom
 return {lon:x/size*360-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*y/size)))/rad}
}
function position(point){
 const c=project(centre), p=project(point)
 return [surface.clientWidth/2+p.x-c.x,surface.clientHeight/2+p.y-c.y]
}
function distance(p,from=origin){
 const a=Math.sin((p.lat-from.lat)*rad/2)**2+Math.cos(p.lat*rad)*Math.cos(from.lat*rad)*Math.sin((p.lon-from.lon)*rad/2)**2
 return 12742*Math.asin(Math.sqrt(Math.min(1,a)))
}
const km=p=>distance(p).toFixed(1)+' km'
const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'').replace(/marks(and)?spencer/,'ms')
const escapeText=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const percent=n=>(100*n/responseCount).toFixed(1)+'%'
const metresPerMinute=80
function walkTime(b){
 const minutes=Math.max(1,Math.round(distance(b)*1000/metresPerMinute))
 return minutes<60?'≈'+minutes+' min walk':'≈'+Math.floor(minutes/60)+' h '+minutes%60+' min walk'
}
function walkingRadius(){
 const ring=$('walkRing'),label=$('walkLabel')
 const located=origin!==campus
 $('walkControl').hidden=!located
 ring.hidden=label.hidden=true
 if(!located||!$('walking').checked)return
 const w=surface.clientWidth,h=surface.clientHeight
 const [x,y]=position(origin)
 if(x<0||x>w||y<0||y>h)return
 // Web Mercator scale at the user's latitude, in pixels per minute.
 const scale=metresPerMinute*256*2**zoom/(40075017*Math.cos(origin.lat*rad))
 const target=Math.min(w,h)*.30
 if(20*scale<Math.max(55,target*.56))return
 const minutes=[.5,1,2,3,5,10,15,20].reduce((a,b)=>Math.abs(a*scale-target)<=Math.abs(b*scale-target)?a:b)
 const r=minutes*scale
 Object.assign(ring.style,{left:x+'px',top:y+'px',width:2*r+'px',height:2*r+'px'})
 ring.hidden=false
 label.textContent='≈'+(minutes===.5?'30 sec':minutes+' min')+' walk'
 label.style.left=x+'px'
 label.style.top=y+'px'
 label.style.marginTop=-r+'px'
 label.hidden=false
}
$('walking').onchange=draw
function results(){
 const query=norm($('search').value)
 return stores.filter(b=>{
  if(bounds&&(b.lon<bounds.west||b.lon>bounds.east||b.lat<bounds.south||b.lat>bounds.north))return false
  return norm(b.name+b.area+b.code).includes(query)||norm(brands[b.brand][0]+b.area).includes(query)
 }).sort((a,b)=>{
  const row=survey[sort-1]
  return (sort?row[b.brand+1]-row[a.brand+1]:0)||distance(a)-distance(b)
 })
}
function badge(b){
 const ink=b.brand===3?'#2256a0':b.brand===5?'#ffe355':'white'
 return `<span class="brand" style="color:${ink};background:${b.colour}">${b.mark}</span>`
}
function list(){
 const rows=results()
 $('count').textContent=rows.length+' stores'
 $('list').innerHTML=rows.map(b=>`<button class="row ${selected===b?'chosen':''}" data-id="${b.id}">${badge(b)}<span><strong>${b.name}</strong><small>${escapeText(b.area)}</small></span><em>${sort?percent(survey[sort-1][b.brand+1]):km(b)}${origin===campus?'':'<small class="walkTime">'+walkTime(b)+'</small>'}</em></button>`).join('')||'<p style="padding:16px">No matching supermarkets.</p>'
}
function details(b){
 const [hours,summary,features,url]=directory[b.id]||[]
 const address=[b.area,'Sheffield',b.code].filter(Boolean).join(', ')
 const place=encodeURIComponent(b.coordinates?b.lat+','+b.lon:b.name+' '+address)
 const directions='https://www.google.com/maps/dir/?api=1&travelmode=walking&origin='+origin.lat+','+origin.lon+'&destination='+place
 const chart=survey.map(row=>{
  const n=row[b.brand+1]
  return `<div class="vote"><strong>${n}/${responseCount} · ${percent(n)}</strong>${row[0]}<div class="bar"><i style="width:${percent(n)}"></i></div></div>`
 }).join('')
 card.innerHTML=`<div class="banner"><div>${badge(b)} Sheffield store guide</div><button class="close" aria-label="Close details">×</button></div>
 <div class="body"><h2>${b.name}</h2>${escapeText(address)}
 <p><small>${km(b)} from ${origin===campus?'USIC':'your location'}${origin===campus?'':' · '+walkTime(b)} · approximate straight line</small></p>
 <div class="links"><a target="_blank" rel="noopener" href="${directions}">Directions</a><a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${place}">Photos &amp; reviews</a></div>
 <h3>Brand survey <span class="demo">In progress</span></h3>
 <small>${brands[b.brand][0]} · All branches · 16 Dec 2026</small>${chart}
 ${summary?`<h3>Shopping here</h3><p>${summary}</p><small>${features}</small>`:''}
 <h3>Opening hours</h3><p>${escapeText(hours||b.hours||'Check the listing for current hours.')}</p>
 <a target="_blank" rel="noopener" href="https://${url||b.site}">Retailer listing &amp; holiday hours</a></div>`
 card.hidden=false
 card.scrollTop=0
 card.querySelector('.close').onclick=closeCard
}
function closeCard(){
 selected=null
 card.hidden=true
 refresh()
}
function choose(b,fromPin=false){
 const phone=window.matchMedia('(max-width:600px) and (orientation:portrait)').matches
 selected=b
 if(phone&&fromPin){
  // Keep the camera, pins and page anchored while the sheet rises.
  list()
  details(b)
  return
 }
 zoom=Math.max(16,zoom)
 const p=project(b), small=surface.clientWidth<=620
 centre=inverse(p.x+(small?0:178),p.y+(small?surface.clientHeight*.27:0))
 refresh()
 if(phone){
  // Reveal off-screen search results before the animation, without scrolling map layers.
  const rect=surface.getBoundingClientRect()
  const viewport=window.visualViewport
  const top=viewport?.offsetTop??0
  const height=viewport?.height??innerHeight
  if(rect.top<top||rect.bottom>top+height){
   window.scrollBy({top:rect.top-top-Math.max(0,(height-rect.height)/2),behavior:'instant'})
  }
 }
 details(b)
 if(!phone&&innerWidth<=720)surface.scrollIntoView({block:'center'})
}
for(const id of ['list','pins']){
 $(id).onclick=e=>{
  const button=e.target.closest('[data-id]')
  if(button)choose(stores[Number(button.dataset.id)],id==='pins')
 }
}
const roads=[
 ['West Street',53.380,-1.486,53.3819,-1.4697],
 ['Division Street',53.3794,-1.483,53.38,-1.47],
 ['Broad Lane',53.3827,-1.486,53.3838,-1.4713],
 ['The Moor',53.372,-1.476,53.3791,-1.4698],
 ['High Street',53.3824,-1.4706,53.3836,-1.4639],
 ['St Mary’s Gate',53.372,-1.487,53.371,-1.471],
 ['Charter Row',53.374,-1.48,53.379,-1.472],
 ['Hanover Way',53.3728,-1.483,53.384,-1.487],
 ['Arundel Gate',53.373,-1.467,53.3828,-1.464]
]
function plan(){
 $('art').innerHTML=roads.map(([name,lat,lon,endLat,endLon])=>{
  const [x,y]=position({lat,lon}),[u,v]=position({lat:endLat,lon:endLon})
  const angle=Math.atan2(v-y,u-x)/rad
  return `<g transform="translate(${x} ${y}) rotate(${angle})"><path d="M0 0 H${Math.hypot(v-y,u-x)}" stroke="white" stroke-width="14"/><text fill="#4F4C41" x="6" y="4" font-size="11">${name}</text></g>`
 }).join('')
}
let streetMap,ready=false,street=true,attempt=0
function fallback(){
 attempt++
 street=false
 ready=false
 if(streetMap)streetMap.remove()
 streetMap=null
 draw()
}
async function startStreet(){
 const run=++attempt
 street=true
 const failed=()=>{if(run===attempt)fallback()}
 const timer=setTimeout(failed,18000)
 try{
  if(!window.maplibregl)await new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   script.src='https://cdn.jsdelivr.net/npm/maplibre-gl@5.6.1/dist/maplibre-gl.js'
   script.onload=resolve
   script.onerror=reject
   document.head.append(script)
  })
  if(run!==attempt)return
  streetMap=new maplibregl.Map({container:'tiles',style:'https://tiles.openfreemap.org/styles/liberty',center:[centre.lon,centre.lat],zoom:zoom-1,interactive:false,attributionControl:false})
  streetMap.on('error',e=>{if(!ready&&!e.tile)failed()})
  streetMap.once('load',()=>{
   if(run!==attempt)return
   clearTimeout(timer)
   ready=true
   draw()
  })
 }catch{failed()}
}
function draw(){
 if(!ready)plan()
 $('tiles').style.visibility=ready?'visible':'hidden'
 if(streetMap){
  streetMap.resize()
  streetMap.jumpTo({center:[centre.lon,centre.lat],zoom:zoom-1})
 }
 $('layer').textContent=street?'Orientation plan':'Street map'
 $('credit').innerHTML=ready?'<a href="https://openfreemap.org/">OpenFreeMap</a> · © <a href="https://openmaptiles.org/">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>':'Sheffield orientation plan · approximate locations'
 const style=p=>{
  const [x,y]=position(p)
  return 'left:'+x+'px;top:'+y+'px'
 }
 const occupied=[]
 let html=`<span class="homepin" style="${style(campus)}">◎ USIC</span>`
 for(const b of results()){
  const [x,y]=position(b)
  if(x<0||y<0||x>surface.clientWidth||y>surface.clientHeight)continue
  const compact=zoom<15||occupied.some(([u,v])=>Math.abs(u-x)<118&&Math.abs(v-y)<34)
  occupied.push([x,y])
  const label=escapeText(b.name+' · '+b.area)
  html+=`<button class="pin ${b===selected?'active':compact?'compact':''}" style="${style(b)}" data-id="${b.id}" aria-label="${label}" title="${label}">${badge(b)}<span class="name">${b.name}</span></button>`
 }
 if(origin!==campus)html+=`<span class="me" style="${style(origin)}">You are here</span>`
 walkingRadius()
 $('pins').innerHTML=html
}
function refresh(){list();draw()}
function moved(){
 $('area').hidden=false
 if(selected)closeCard()
 else draw()
}
function changeZoom(level){
 zoom=Math.max(9,Math.min(18,level))
 moved()
}
$('plus').onclick=()=>changeZoom(zoom+1)
$('minus').onclick=()=>changeZoom(zoom-1)
$('layer').onclick=()=>street?fallback():startStreet()
$('area').onclick=()=>{
 const c=project(centre),w=surface.clientWidth/2,h=surface.clientHeight/2
 const nw=inverse(c.x-w,c.y-h),se=inverse(c.x+w,c.y+h)
 bounds={west:nw.lon,east:se.lon,north:nw.lat,south:se.lat}
 $('clear').hidden=false
 $('area').hidden=true
 $('list').scrollTop=0
 closeCard()
}
function fit(){
 bounds=null
 $('clear').hidden=$('area').hidden=true
 zoom=15
 const points=results().map(b=>project(b))
 if(points.length){
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y)
  centre=inverse((Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2)
  while(zoom>9&&results().some(b=>{
   const [x,y]=position(b)
   return x<35||x>surface.clientWidth-35||y<42||y>surface.clientHeight-22
  }))zoom--
 }
 closeCard()
}
$('clear').onclick=fit
$('search').oninput=()=>{
 $('list').scrollTop=0
 if(!bounds&&$('search').value)return fit()
 if(!bounds){centre=base;zoom=15}
 closeCard()
}
$('search').onkeydown=e=>{if(e.key==='Enter'&&results().length)choose(results()[0])}
const tabs=document.querySelectorAll('[data-sort]')
tabs.forEach(btn=>btn.onclick=()=>{
 sort=Number(btn.dataset.sort)
 tabs.forEach(x=>x.setAttribute('aria-pressed',x===btn))
 $('list').scrollTop=0
 refresh()
})
const fingers=new Map()
let start
function baseline(){
 const [a,b]=fingers.values()
 start=a&&{x:a.x,y:a.y,c:project(centre),zoom,span:b?Math.hypot(a.x-b.x,a.y-b.y):0}
}
surface.onpointerdown=e=>{
 if(e.target.closest('button'))return
 surface.setPointerCapture(e.pointerId)
 fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
 baseline()
}
surface.onpointermove=e=>{
 if(!fingers.has(e.pointerId))return
 fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
 const [a,b]=fingers.values()
 if(b&&start.span)changeZoom(start.zoom+Math.log2(Math.hypot(a.x-b.x,a.y-b.y)/start.span))
 else {centre=inverse(start.c.x+start.x-a.x,start.c.y+start.y-a.y);moved()}
}
surface.onlostpointercapture=e=>{fingers.delete(e.pointerId);baseline()}
surface.addEventListener('wheel',e=>{
 e.preventDefault()
 changeZoom(zoom-Math.max(-1,Math.min(1,e.deltaY/150)))
},{passive:false})
function locate(){
 const token=++request
 $('message').textContent='Finding your location…'
 function fail(error){
  if(token!==request)return
  const denied=error?.code===1
  if(denied&&origin!==campus){
   origin=campus
   refresh()
   if(selected)details(selected)
  }
  $('origin').value=origin===campus?'usic':'me'
  $('message').textContent=denied
   ? 'Allow location in your browser’s site settings, then tap ◎ again.'
   : 'Location unavailable. Check Location Services and try again.'
 }
 if(!navigator.geolocation)return fail()
 navigator.geolocation.getCurrentPosition(({coords})=>{
  if(token!==request)return
  centre=origin={lat:coords.latitude,lon:coords.longitude}
  $('origin').value='me'
  $('message').textContent='Accuracy about '+Math.round(coords.accuracy)+' m'
  bounds=null
  $('clear').hidden=true
  $('area').hidden=false
  closeCard()
 },fail,{enableHighAccuracy:true,timeout:15000,maximumAge:0})
}
$('reset').onclick=$('locate').onclick=locate
$('origin').onchange=()=>{
 if($('origin').value==='me')return locate()
 request++
 origin=campus
 centre=base
 zoom=15
 bounds=null
 $('area').hidden=$('clear').hidden=true
 $('message').textContent=''
 closeCard()
}
const dialog=document.querySelector('dialog')
$('notes').onclick=()=>dialog.showModal()
$('dismiss').onclick=()=>dialog.close()
$('explore').onclick=()=>$('search').focus()
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.open)closeCard()})
new ResizeObserver(draw).observe(surface)
refresh()
startStreet()

