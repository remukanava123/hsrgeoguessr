const message=text=>$('message').textContent=text
let db, active=null, queue=[], lastLevel='medium'
const picker=mapView($('picker'),p=>{
  if(!active)return message('Add an image or select a saved one first.')
  active={...active,...p,map:where.value.id}
  picker.pins([active])
  $('save').disabled=false
  message('Click again to move the marker, or save it.')
})
const where=mapPicker($('where'),showMap)
where.fill(MAPS)
function showMap(){
  picker.show(where.value)
  const here=active?.map===where.value.id
  picker.pins(here?[active]:[])
  $('save').disabled=!here
}
// One database transaction, so a failed save or import changes nothing.
function write(change,name='shots'){
  if(!db)throw Error('Browser storage unavailable. Allow site data to save.')
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(name,'readwrite')
    tx.oncomplete=resolve
    tx.onabort=()=>reject(tx.error||Error('Could not save.'))
    change(tx.objectStore(name))
  })
}
async function commit(change){
  await write(change)
  await load()
  autoBackup()
}
const levelButtons=Object.entries(LEVELS).map(([key,name])=>{
  const b=document.createElement('button')
  b.textContent=name
  b.onclick=()=>setLevel(key)
  return b
})
$('levels').append(...levelButtons)
// Saved locations change at once, new ones when their marker is saved.
async function setLevel(difficulty){
  lastLevel=difficulty
  active={...active,difficulty}
  const stored=saved.find(s=>s.id===active.id)
  if(!stored)return refresh()
  try{
    await commit(store=>store.put({...stored,difficulty}))
    message('Set to '+LEVELS[difficulty].toLowerCase()+'.')
  }catch(e){message(e.message)}
}
async function load(){
  saved=await new Promise((resolve,reject)=>{
    const get=db.transaction('shots').objectStore('shots').getAll()
    get.onsuccess=()=>resolve(get.result)
    get.onerror=()=>reject(get.error)
  })
  refresh()
}
function refresh(){
  $('count').textContent=saved.length+' saved'+(queue.length?' · '+queue.length+' waiting for a marker':'')
  $('play').disabled=$('backup').disabled=!saved.length
  $('active').hidden=!active
  if(active)$('preview').src=urlOf(active.image)
  Object.keys(LEVELS).forEach((key,i)=>levelButtons[i].setAttribute('aria-pressed',active?.difficulty===key))
  $('remove').textContent=active?.id?'Delete':'Skip'
  $('shots').replaceChildren(...saved.toReversed().map(s=>{
    const b=document.createElement('button'),img=new Image()
    img.loading='lazy';img.alt='';img.src=urlOf(s.image)
    const text=document.createElement('span'),level=document.createElement('small')
    level.textContent=LEVELS[s.difficulty]||'No difficulty set'
    text.append(mapName(where.find(s.map)),level)
    b.append(img,text)
    b.className=s.id===active?.id?'on':''
    b.setAttribute('aria-pressed',s.id===active?.id)
    b.onclick=()=>{
      if(s.id===active?.id)return nextImage()
      if(active&&!active.id)queue.unshift(active)
      open(s)
      message('Pick a difficulty, or click the map to move this marker. Click the image again to unselect it.')
    }
    return b
  }))
}
function open(shot){
  active=shot&&!shot.id&&!shot.difficulty?{...shot,difficulty:lastLevel}:shot
  if(shot?.map!==undefined)where.select(shot.map)
  showMap()
  refresh()
}
function nextImage(done=''){
  open(queue.shift()||null)
  message(done+(active?'Now pick the area above the map and click where you stood.':''))
}
// Re-encoding keeps the library small and rejects files that are not images.
async function shrink(file){
  const bitmap=await createImageBitmap(file)
  const canvas=document.createElement('canvas')
  const f=Math.min(1,2560/bitmap.width)
  canvas.width=Math.round(bitmap.width*f);canvas.height=Math.round(bitmap.height*f)
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
  bitmap.close()
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Could not read image')),'image/webp',.88))
}
async function addFiles(files){
  if(!files.length)return
  message('Reading images…')
  const bad=[]
  for(const file of files){
    try{queue.push({image:await shrink(file)})}catch{bad.push(file.name)}
  }
  const note=bad.length?'Could not read '+bad.join(', ')+'. ':''
  // Only an image still waiting for its marker holds up the queue, not a selected saved one.
  if(active&&!active.id){refresh();message(note+'Added to the queue.')}
  else nextImage(note)
}
$('add').onclick=()=>$('shot').click()
$('shot').onchange=async()=>{const files=[...$('shot').files];$('shot').value='';await addFiles(files)}
$('editor').ondragover=e=>e.preventDefault()
$('editor').ondrop=e=>{e.preventDefault();addFiles([...e.dataTransfer.files])}
document.onpaste=e=>{if($('editor').open)addFiles([...e.clipboardData.files])}
$('save').onclick=async()=>{
  const shot=active
  $('save').disabled=true
  try{
    await commit(store=>store.put(shot))
    nextImage('Saved. ')
  }catch(e){message(e.message);$('save').disabled=false}
}
$('remove').onclick=async()=>{
  if(!active.id)return nextImage()
  if(!confirm('Delete this location?'))return
  try{
    await commit(store=>store.delete(active.id))
    nextImage('Deleted. ')
  }catch(e){message(e.message)}
}
function closeEditor(){
  const waiting=queue.length+(active&&!active.id?1:0)
  if(waiting&&!confirm(waiting+' image(s) have no saved marker and will be dropped. Close anyway?'))return false
  queue=[];active=null
  $('editor').close()
  return true
}
$('library').onclick=$('begin').onclick=()=>{$('editor').showModal();open(null);showSafety();message(saved.length?'':'Add images to begin. You can also drop or paste them here.')}
$('close').onclick=()=>{
  // An untouched library leaves the current game running.
  if(closeEditor()&&mine()!==shots)mine().length?start(mine()):home()
}
$('editor').oncancel=e=>{e.preventDefault();$('close').click()}
$('play').onclick=()=>{if(closeEditor())start(saved)}
const toDataURL=blob=>new Promise((resolve,reject)=>{
  const reader=new FileReader()
  reader.onload=()=>resolve(reader.result)
  reader.onerror=()=>reject(reader.error)
  reader.readAsDataURL(blob)
})
// Checks a backup or published file before anything uses it.
async function parseShots(data){
  if(!Array.isArray(data)||!data.length)throw Error('No locations in this file.')
  const shots=[]
  for(const {map,x,y,difficulty,image} of data){
    if(!where.find(map))throw Error('Unknown map '+map+'.')
    if(![x,y].every(v=>typeof v==='number'&&v===clamp(v)))throw Error('Invalid coordinates.')
    if(!/^data:image\/(png|jpeg|webp);base64,/.test(image))throw Error('Invalid image.')
    if(difficulty!==undefined&&!Object.hasOwn(LEVELS,difficulty))throw Error('Invalid difficulty.')
    const blob=await(await fetch(image)).blob()
    ;(await createImageBitmap(blob)).close()
    shots.push({map,x,y,...(difficulty&&{difficulty}),image:blob})
  }
  return shots
}
// shortcut: one JSON file holding every image, split into files once libraries pass about 500 MB
async function toFile(){
  const data=await Promise.all(saved.map(async({map,x,y,difficulty,image})=>({map,x,y,difficulty,image:await toDataURL(image)})))
  return new Blob([JSON.stringify(data)],{type:'application/json'})
}
$('backup').onclick=async()=>{
  try{
    const link=document.createElement('a')
    link.download='astral-atlas.json'
    link.href=URL.createObjectURL(await toFile())
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }catch(e){message('Export failed. '+e.message)}
}
// Auto backup: a real file on disk, rewritten after every change, so clearing browser data loses nothing.
let backupFile=null, backingUp=Promise.resolve()
const allowed=async ask=>{
  const mode={mode:'readwrite'}
  return await backupFile.queryPermission(mode)==='granted'||ask&&await backupFile.requestPermission(mode)==='granted'
}
function safety(text,button){
  $('safety').textContent=text
  $('auto').textContent=button||''
  $('auto').hidden=!button
  $('auto').disabled=!backupFile&&!saved.length
}
async function showSafety(){
  if(!window.showSaveFilePicker)safety('Saved only in this browser. Click Export to keep a copy.')
  else if(!backupFile)safety('Saved only in this browser','Turn on auto backup')
  else if(await allowed())safety('Auto backup is on: '+backupFile.name)
  else safety('Auto backup is paused','Resume auto backup')
}
function autoBackup(){
  return backingUp=backingUp.then(async()=>{
    // An empty library never overwrites the last good backup.
    if(!backupFile||!saved.length)return showSafety()
    try{
      if(!await allowed(true))return showSafety()
      const out=await backupFile.createWritable()
      await out.write(await toFile())
      await out.close()
      showSafety()
    }catch(e){
      if(e.name==='NotFoundError'){
        backupFile=null
        safety('The backup file was moved or deleted','Choose a new backup file')
      }else safety('Backup failed. '+e.message,'Try again')
    }
  })
}
$('auto').onclick=async()=>{
  try{
    if(!backupFile){
      const file=await showSaveFilePicker({suggestedName:'astral-atlas-'+new Date().toISOString().slice(0,10)+'.json',types:[{accept:{'application/json':['.json']}}]})
      await write(store=>store.put(file,'backup'),'settings')
      backupFile=file
    }
    await autoBackup()
  }catch(e){if(e.name!=='AbortError')message('Auto backup failed. '+e.message)}
}
$('restore').onclick=()=>$('json').click()
$('json').onchange=async()=>{
  const file=$('json').files[0]
  if(!file)return
  $('json').value=''
  try{
    const shots=await parseShots(JSON.parse(await file.text()))
    if(saved.length&&!confirm('Replace all '+saved.length+' saved locations with this backup? Auto backup will be updated to match.'))return
    await commit(store=>{store.clear();shots.forEach(s=>store.add(s))})
    if(active?.id)open(null)
    message('Imported '+shots.length+' locations.')
  }catch(e){message('Import failed. '+e.message)}
}
refresh()
async function boot(){
  if(!saved.length&&location.protocol!=='file:')try{
    const response=await fetch('locations.json')
    if(response.ok)published=await parseShots(await response.json())
  }catch(e){console.warn('locations.json: '+e.message)}
  mine().length?start(mine()):home()
}
try{
  const request=indexedDB.open('astral-atlas',3)
  request.onupgradeneeded=()=>{
    const has=request.result.objectStoreNames
    if(!has.contains('shots'))request.result.createObjectStore('shots',{keyPath:'id',autoIncrement:true})
    if(!has.contains('settings'))request.result.createObjectStore('settings')
  }
  request.onblocked=()=>alert('Close any other Astral Atlas tabs to finish updating. Your locations are safe.')
  request.onsuccess=async()=>{
    db=request.result
    db.onversionchange=()=>db.close()
    navigator.storage?.persist?.().catch(()=>{}) // asks the browser not to evict the images
    await load()
    const get=db.transaction('settings').objectStore('settings').get('backup')
    get.onsuccess=()=>{backupFile=get.result||null;showSafety()}
    boot()
  }
  request.onerror=boot
}catch{boot()}
