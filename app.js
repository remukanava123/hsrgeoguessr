const $ = id => document.getElementById(id)
const ROUNDS=5
const LEVELS={easy:'Easy',medium:'Medium',hard:'Hard'}
let saved=[], published=[], shots, rounds, index, total, guess, revealed, locked, room=null
// Visitors without their own locations play the ones published with the site.
const mine=()=>saved.length?saved:published
const current=()=>rounds[index]
const clamp=(v,max=1)=>Math.min(max,Math.max(0,v))
const format=n=>n.toLocaleString('en-US')
const urls=new WeakMap()
function urlOf(image){
  if(typeof image==='string')return image
  if(!urls.has(image))urls.set(image,URL.createObjectURL(image))
  return urls.get(image)
}
const board=mapView($('board'),place)
const areas=mapPicker($('area'),changeMap)
areas.fill(MAPS)
$('cover').src=(MAPS.find(m=>m.id===148)||MAPS[0]).image // Golden Hour 2F
$('extent').textContent=MAPS.length+' maps across '+new Set(MAPS.map(m=>m.world)).size+' worlds'
function home(){
  shots=null
  $('home').hidden=false
  $('game').hidden=true
}
// Difficulty menu with counts. Falls back to all when the chosen one is empty.
function pool(){
  const at=k=>shots.filter(s=>!k||s.difficulty===k)
  const level=at($('level').value).length?$('level').value:''
  $('level').replaceChildren(...['',...Object.keys(LEVELS)].map(k=>{
    const o=new Option((LEVELS[k]||'All')+' ('+at(k).length+')',k)
    o.disabled=!at(k).length
    return o
  }))
  $('level').value=level
  return at(level)
}
$('level').onchange=()=>start(shots)
function start(data){
  $('home').hidden=true
  $('game').hidden=false
  shots=data
  rounds=pick(pool())
  index=total=0
  next()
}
function pick(list){
  const out=[...list]
  for(let i=out.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[out[i],out[j]]=[out[j],out[i]]
  }
  return out.slice(0,ROUNDS)
}
function next(){
  revealed=locked=false
  $('scene').src=urlOf(current().image)
  reset()
  $('panel').className=''
  $('round').textContent='Round '+(index+1)+' of '+rounds.length
  $('stops').replaceChildren(...rounds.map((_,i)=>{
    const stop=document.createElement('li')
    stop.className=i<index?'done':i===index?'now':''
    return stop
  }))
  $('score').textContent=format(total)
  $('result').textContent=''
  changeMap()
}
function changeMap(){
  const map=areas.value
  if(!revealed&&!locked){
    guess=null
    $('submit').disabled=true
    $('submit').textContent='Place a pin to guess'
  }
  board.show(map)
  const a=current(), pins=[]
  if(guess?.map===map.id)pins.push(guess)
  if(revealed&&a.map===map.id)pins.push({x:a.x,y:a.y,answer:true})
  if(revealed)pins.push(...(a.others||[]).filter(p=>p.map===map.id))
  board.pins(pins)
}
$('expand').onclick=()=>{
  $('panel').classList.remove('closed')
  $('panel').classList.toggle('big')
}
$('fold').onclick=()=>{
  $('panel').classList.remove('big')
  $('panel').classList.toggle('closed')
}
function place(p){
  if(revealed||locked)return
  guess={...p,map:areas.value.id}
  board.pins([guess])
  $('submit').disabled=false
  $('submit').textContent='Lock in guess'
}
function distance(a,b,{w,h,padding:[px,py]}){
  return Math.hypot((a.x-b.x)*w,(a.y-b.y)*h)/Math.hypot(w-2*px,h-2*py)
}
function score(guess,answer){
  const same=answer.map===guess.map
  const d=same?distance(guess,answer,areas.find(answer.map)):1
  return {same,d,points:same?Math.round(5000*Math.exp(-8*Math.max(0,d-.02))):0}
}
$('submit').onclick=()=>{
  if(room)return room.act()
  if(revealed){
    if(++index===rounds.length) start(shots)
    else next()
    return
  }
  if(!guess)return
  const a=current(), map=areas.find(a.map)
  const {same,d,points}=score(guess,a)
  total+=points
  revealed=true
  $('score').textContent=format(total)
  areas.select(a.map)
  changeMap()
  const last=index===rounds.length-1
  const line=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text})
  const detail=line('span',same?(points===5000?'Perfect':(d*100).toFixed(1)+'% of the map away'):'It was '+mapName(map))
  $('result').replaceChildren(line('b','+'+format(points)),detail)
  if(last)$('result').append(Object.assign(line('span','Final score '+format(total)+' of '+format(rounds.length*5000)),{className:'total'}))
  $('submit').textContent=last?'Play again':'Next round'
}
window.onresize=()=>transform()
$('scene').onload=()=>transform()
let zoom,x,y,drag
function transform(){
  const img=$('scene')
  const fit=img.style.objectFit==='contain'
  const ratio=img.naturalWidth/img.naturalHeight||innerWidth/innerHeight
  const width=(fit?Math.min:Math.max)(innerWidth,innerHeight*ratio)
  const height=width/ratio
  Object.assign(img.style,{width:width+'px',height:height+'px',left:(innerWidth-width)/2+'px',top:(innerHeight-height)/2+'px'})
  const limitX=Math.max(0,(width*zoom-innerWidth)/2),limitY=Math.max(0,(height*zoom-innerHeight)/2)
  x=clamp(x+limitX,2*limitX)-limitX
  y=clamp(y+limitY,2*limitY)-limitY
  img.style.transform='translate('+x+'px,'+y+'px) scale('+zoom+')'
}
function reset(fit=false){
  zoom=1;x=y=0
  $('scene').style.objectFit=fit?'contain':'cover'
  transform()
}
function scale(f){zoom=Math.max(1,Math.min(5,zoom*f));transform()}
$('plus').onclick=()=>scale(1.3)
$('minus').onclick=()=>scale(1/1.3)
$('reset').onclick=()=>reset($('scene').style.objectFit!=='contain')
$('sky').onwheel=e=>scale(e.deltaY<0?1.12:1/1.12)
const pinching=pinch($('sky'),(f,px,py,dx,dy)=>{
  const to=Math.max(1,Math.min(5,zoom*f)), mx=px-innerWidth/2, my=py-innerHeight/2
  x=mx-(mx-x)*to/zoom+dx
  y=my-(my-y)*to/zoom+dy
  zoom=to
  transform()
})
$('sky').onpointerdown=e=>{
  if(pinching())return drag=null
  $('sky').setPointerCapture(e.pointerId)
  drag=[e.clientX-x,e.clientY-y]
}
$('sky').onpointermove=e=>{
  if(!drag)return
  x=e.clientX-drag[0];y=e.clientY-drag[1];transform()
}
$('sky').onlostpointercapture=()=>drag=null
document.querySelectorAll('.help').forEach(b=>b.onclick=()=>$('modal').showModal())
