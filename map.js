const mapName=m=>m.world+' · '+m.area+(m.floor===m.area?'':' · '+m.floor)

// World, area and floor dropdowns. The floor one hides when there is only one.
function mapPicker(el,onchange){
  let maps
  const [world,area,floor]=['World','Area','Floor'].map(label=>{
    const s=document.createElement('select')
    s.setAttribute('aria-label',label)
    el.append(s)
    return s
  })
  const options=(s,names)=>s.replaceChildren(...[...new Set(names)].map(n=>new Option(n)))
  const fillAreas=()=>{options(area,maps.filter(m=>m.world===world.value).map(m=>m.area));fillFloors()}
  const fillFloors=()=>{
    const floors=maps.filter(m=>m.world===world.value&&m.area===area.value)
    floor.replaceChildren(...floors.map(m=>new Option(m.floor,m.id)))
    floor.hidden=floors.length<2
  }
  world.onchange=()=>{fillAreas();onchange()}
  area.onchange=()=>{fillFloors();onchange()}
  floor.onchange=()=>onchange()
  const api={
    fill(data){
      if(maps===data)return
      maps=data
      options(world,maps.map(m=>m.world))
      fillAreas()
    },
    find:id=>maps.find(m=>m.id===id),
    select(id){
      const m=api.find(id)
      world.value=m.world;fillAreas()
      area.value=m.area;fillFloors()
      floor.value=id
    },
    get value(){return api.find(+floor.value)}
  }
  return api
}

// Calls zoom(factor, x, y, dx, dy) while two fingers move on el: x and y are the point between them.
// Call before setting el's own pointer handlers. The returned function says whether a pinch is on.
function pinch(el,zoom){
  const fingers=new Map()
  const measure=()=>{
    const [a,b]=[...fingers.values()]
    return {d:Math.hypot(a.x-b.x,a.y-b.y),x:(a.x+b.x)/2,y:(a.y+b.y)/2}
  }
  el.addEventListener('pointerdown',e=>fingers.set(e.pointerId,{x:e.clientX,y:e.clientY}))
  el.addEventListener('pointermove',e=>{
    if(!fingers.has(e.pointerId))return
    const before=fingers.size===2&&measure()
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(!before||!before.d)return
    const now=measure()
    zoom(now.d/before.d,now.x,now.y,now.x-before.x,now.y-before.y)
  })
  for(const type of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(type,e=>fingers.delete(e.pointerId))
  return ()=>fingers.size>1
}

// Zoomable map. onpick gets x and y from 0 to 1, measured from the top left of the image.
function mapView(el,onpick){
  const img=new Image(), note=document.createElement('p')
  img.alt='';img.draggable=false
  el.tabIndex=0
  el.setAttribute('role','application')
  el.setAttribute('aria-label','Map. Click or use the arrow keys to place the pin.')
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  const buttons=document.createElement('div')
  buttons.className='zoom'
  for(const [icon,label,f] of [['plus','Zoom map in',1.5],['minus','Zoom map out',1/1.5]]){
    const b=document.createElement('button')
    b.type='button';b.innerHTML=`<svg><use href="#i-${icon}"/></svg>`;b.setAttribute('aria-label',label)
    b.onclick=()=>zoomAt(f,el.clientWidth/2,el.clientHeight/2)
    buttons.append(b)
  }
  buttons.onpointerdown=e=>e.stopPropagation()
  el.append(img,svg,note,buttons)
  let map, pins=[], ready=false, seen=null, fit=1, scale=1, left=0, top=0, drag
  function draw(){
    if(!map)return
    // Keep the middle of the view on the map so it cannot be lost.
    left=clamp(left-el.clientWidth/2+map.w*scale,map.w*scale)+el.clientWidth/2-map.w*scale
    top=clamp(top-el.clientHeight/2+map.h*scale,map.h*scale)+el.clientHeight/2-map.h*scale
    seen={x:(el.clientWidth/2-left)/(map.w*scale),y:(el.clientHeight/2-top)/(map.h*scale),zoom:scale/fit}
    img.style.transform=`translate(${left}px,${top}px) scale(${scale})`
    el.querySelectorAll('i,.who').forEach(i=>i.remove())
    const at=pins.map(p=>[left+p.x*map.w*scale,top+p.y*map.h*scale])
    pins.forEach((p,n)=>{
      const i=document.createElement('i')
      if(p.answer)i.className='answer'
      if(p.colour)i.style.background=p.colour
      i.style.left=at[n][0]+'px';i.style.top=at[n][1]+'px'
      buttons.before(i)
      if(!p.name)return
      const who=Object.assign(document.createElement('span'),{className:'who',textContent:p.name})
      who.style.left=i.style.left;who.style.top=i.style.top
      buttons.before(who)
    })
    // A dashed line from every guess to the answer.
    const answer=pins.findIndex(p=>p.answer)
    svg.replaceChildren(...at.flatMap((from,n)=>{
      if(answer<0||n===answer)return []
      const line=document.createElementNS(svg.namespaceURI,'line')
      Object.entries({x1:from[0],y1:from[1],x2:at[answer][0],y2:at[answer][1],'stroke-dasharray':'5 4'}).forEach(([k,v])=>line.setAttribute(k,v))
      if(pins[n].colour)line.style.stroke=pins[n].colour
      return [line]
    }))
  }
  function reset(){
    if(!map||!el.clientWidth)return
    const [px,py]=map.padding
    fit=scale=Math.min(el.clientWidth/(map.w-2*px),el.clientHeight/(map.h-2*py))*.94
    left=(el.clientWidth-map.w*scale)/2
    top=(el.clientHeight-map.h*scale)/2
    draw()
  }
  // Resizing keeps the same spot centred and the same zoom level.
  function resize(){
    if(!map||!el.clientWidth)return
    if(!seen)return reset()
    const {x,y,zoom}=seen
    reset()
    scale=fit*zoom
    left=el.clientWidth/2-x*map.w*scale
    top=el.clientHeight/2-y*map.h*scale
    draw()
  }
  function zoomAt(f,x,y){
    const to=Math.min(fit*12,Math.max(fit,scale*f))
    left=x-(x-left)*to/scale
    top=y-(y-top)*to/scale
    scale=to
    draw()
  }
  new ResizeObserver(resize).observe(el)
  img.onload=()=>{ready=true;note.textContent=''}
  img.onerror=()=>{note.textContent='Map image could not load. Check your internet connection.'}
  el.onwheel=e=>{
    e.preventDefault()
    const box=el.getBoundingClientRect()
    zoomAt(e.deltaY<0?1.2:1/1.2,e.clientX-box.left,e.clientY-box.top)
  }
  const pinching=pinch(el,(f,x,y,dx,dy)=>{
    const box=el.getBoundingClientRect()
    left+=dx;top+=dy
    zoomAt(f,x-box.left,y-box.top)
  })
  el.onpointerdown=e=>{
    if(e.button)return
    // A second finger starts a pinch, which must not drag or drop a pin.
    if(pinching())return drag=null
    el.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,left,top,moved:false}
  }
  el.onpointermove=e=>{
    if(!drag)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(Math.hypot(dx,dy)>4)drag.moved=true
    if(drag.moved){left=drag.left+dx;top=drag.top+dy;draw()}
  }
  el.onpointerup=e=>{
    if(!drag||drag.moved||!ready)return
    const box=el.getBoundingClientRect()
    const x=(e.clientX-box.left-left)/(map.w*scale),y=(e.clientY-box.top-top)/(map.h*scale)
    if(x===clamp(x)&&y===clamp(y))onpick({x,y})
  }
  el.onlostpointercapture=()=>drag=null
  el.onkeydown=e=>{
    if(e.target!==el||!e.key.startsWith('Arrow')||!ready)return
    e.preventDefault()
    const {x,y}=pins[0]||{x:.5,y:.5}
    onpick({x:clamp(x+({ArrowLeft:-.01,ArrowRight:.01}[e.key]||0)),y:clamp(y+({ArrowUp:-.01,ArrowDown:.01}[e.key]||0))})
  }
  return {
    show(m){
      if(m!==map){
        map=m;ready=false;seen=null;pins=[]
        note.textContent='Loading map…'
        img.removeAttribute('src')
        img.style.width=m.w+'px';img.style.height=m.h+'px'
        img.src=m.image
      }
      reset()
    },
    pins(list){pins=list;draw()}
  }
}
