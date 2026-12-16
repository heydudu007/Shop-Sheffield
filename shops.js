const aliases=[/^tesco/,/^sainsbury/,/^ms(food|simplyfood|foodhall)?$/, /^lidl/, /^aldi/, /^morrisons/, /^(the|central|centralengland)?coop/, /^asda/, /^waitrose/]
function merge(items){
 const updated=new Set()
 for(const item of items){
  const t=item.tags||{}
  const name=norm(t.brand||t.name||'')
  const brand=aliases.findIndex(re=>re.test(name))
  const {lat,lon}=item.center||item
  if(brand<0||!Number.isFinite(lat)||!Number.isFinite(lon))continue
  const format=['Esso Express','Express','Extra','Local','Daily','Superstore','Supercentre','Simply Food','Foodhall'].find(f=>norm((t.name||'')+name).includes(norm(f)))
  const code=t['addr:postcode']||''
  const street=[t['addr:housenumber'],t['addr:street']].filter(Boolean).join(' ')
  const area=street||t.branch||code||lat.toFixed(4)+', '+lon.toFixed(4)
  const shop=branch([brand,area,code,lat,lon,format],stores.length)
  const peers=stores.filter(b=>b.brand===brand).sort((a,b)=>distance(a,shop)-distance(b,shop))
  if(peers.some(b=>updated.has(b)&&distance(b,shop)<.035))continue
  const old=peers.find(b=>!updated.has(b)&&((code&&norm(code)===norm(b.code))||distance(b,shop)<.11))
  if(old){
   Object.assign(old,{lat,lon,hours:t.opening_hours})
   updated.add(old)
  }else{
   shop.coordinates=!street&&!code
   shop.hours=t.opening_hours
   stores.push(shop)
   updated.add(shop)
  }
 }
 $('coverage').textContent=updated.size+' mapped via OpenStreetMap · '+(stores.length-updated.size)+' approximate'
 refresh()
}
async function loadShops(){
 const key='sheffield-shops-v2'
 try{
  const saved=JSON.parse(localStorage.getItem(key))
  if(saved&&Date.now()-saved.time<86400000)return merge(saved.items)
 }catch{}
 const query='[out:json][timeout:32];area["ref:gss"="E08000019"]["boundary"="administrative"]->.city;nwr(area.city)["shop"~"^(supermarket|convenience|food|department_store|grocery|general)$"];out center tags;'
 for(const host of ['overpass-api.de','overpass.kumi.systems']){
  try{
   const response=await fetch('https://'+host+'/api/interpreter?data='+encodeURIComponent(query),{signal:AbortSignal.timeout(38000)})
   if(!response.ok)continue
   const data=await response.json()
   if(data.remark||!data.elements?.length)continue
   merge(data.elements)
   try{localStorage.setItem(key,JSON.stringify({time:Date.now(),items:data.elements}))}catch{}
   return
  }catch{}
 }
}
loadShops()
