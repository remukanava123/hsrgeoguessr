// Live rooms. The host's browser runs the game and the others connect straight to it (PeerJS).
// The answer is only sent once everyone has guessed.
const PEERJS='https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js'
const PEERJS_HASH='sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu'
const COLOURS=['#2563eb','#9333ea','#d97706','#db2777','#0891b2','#65a30d','#78350f','#1c1d1f']
const PREFIX='astral-atlas-', LETTERS='ABCDEFGHJKLMNPQRSTUVWXYZ23456789', MAX=8

const status=text=>$('status').textContent=text
const isSpot=p=>!!p&&!!areas.find(p.map)&&[p.x,p.y].every(v=>typeof v==='number'&&v===clamp(v))
const leave=()=>location.href=location.href.split(/[?#]/)[0]

let library
function loadPeer(){
  return library||=new Promise((resolve,reject)=>{
    const s=Object.assign(document.createElement('script'),{src:PEERJS,integrity:PEERJS_HASH,crossOrigin:'anonymous'})
    s.onload=resolve
    s.onerror=()=>{library=null;s.remove();reject(Error('Could not load the connection library. Check your internet connection.'))}
    document.head.append(s)
  })
}

// Shared by host and guests: what each message does to the screen.
function lobby(names){
  $('players').replaceChildren(...names.map(n=>Object.assign(document.createElement('li'),{textContent:n})))
}
function showRound({n,of,image,type,total:mine}){
  if($('lobby').open)$('lobby').close()
  $('home').hidden=true
  $('game').hidden=false
  rounds=Array.from({length:of},()=>({}))
  rounds[n]={image:new Blob([image],{type})}
  index=n;total=mine
  room.phase='guess'
  $('force').hidden=true
  next()
}
function showWaiting({done,of}){
  if(room.phase!=='guess'||!locked)return
  $('submit').textContent='Waiting for friends ('+done+'/'+of+')'
}
function showReveal({answer,results,you,last}){
  if(!isSpot(answer)||!results[you])return
  const me=results[you]
  room.phase='reveal'
  Object.assign(current(),answer,{others:results.filter((r,i)=>i!==you&&isSpot(r.guess))
    .map(r=>({...r.guess,name:String(r.name),colour:COLOURS[r.colour]}))})
  guess=isSpot(me.guess)?me.guess:null
  revealed=true
  total=me.total
  $('force').hidden=true
  $('score').textContent=format(total)
  $('panel').className='big'
  areas.select(answer.map)
  changeMap()
  const el=(tag,text='',props)=>Object.assign(document.createElement(tag),{textContent:text,...props})
  const ranking=[...results].sort((a,b)=>b.total-a.total)
  const list=el('ol')
  list.append(...ranking.map(r=>{
    const dot=el('em')
    dot.style.background=r===me?'var(--pin)':COLOURS[r.colour]
    const where=!isSpot(r.guess)?' · no guess':r.guess.map!==answer.map?' · guessed '+mapName(areas.find(r.guess.map)):''
    const row=el('li')
    row.append(dot,el('span',r.name+(r===me?' (you)':'')+where),el('span','+'+format(r.points)),el('span',format(r.total)+' pts'))
    return row
  }))
  $('result').replaceChildren(el('b','+'+format(me.points)),el('span',mapName(areas.find(answer.map))),list)
  if(last)$('result').prepend(el('span',ranking[0].total===ranking[1]?.total?'It is a tie':ranking[0].name+' wins',{className:'total'}))
  $('submit').disabled=!room.host
  $('submit').textContent=room.host?(last?'Play again':'Next round'):'Waiting for the host'
}
function lock(){
  if(!guess)return false
  locked=true
  $('submit').disabled=true
  $('submit').textContent='Waiting for friends'
  return true
}
function enterRoom(code,host){
  $('enter').hidden=true
  $('waiting').hidden=false
  $('roomcode').textContent=code
  $('go').hidden=$('roomlevel').hidden=!host
  $('leave').hidden=false
  $('level').hidden=$('library').hidden=true
  document.querySelectorAll('.friends').forEach(b=>b.hidden=true)
}

async function createRoom(name){
  await loadPeer()
  const code=[...crypto.getRandomValues(new Uint8Array(5))].map(v=>LETTERS[v%LETTERS.length]).join('')
  const peer=new Peer(PREFIX+code)
  let players=[{name,colour:0,total:0}], game=[], n=0
  const send=message=>players.forEach(p=>p.conn?.send(message))
  const names=()=>{const list=players.map(p=>p.name);lobby(list);send({t:'lobby',names:list})}
  async function startRound(){
    const shot=game[n]
    const image=await shot.image.arrayBuffer()
    players.forEach(p=>p.guess=undefined)
    players.forEach(p=>{
      const message={t:'round',n,of:game.length,image,type:shot.image.type,total:p.total}
      p.conn?p.conn.send(message):showRound(message)
    })
  }
  function progress(){
    if(room.phase!=='guess')return
    const done=players.filter(p=>p.guess!==undefined).length
    if(done===players.length)return reveal()
    const message={t:'waiting',done,of:players.length}
    send(message);showWaiting(message)
    $('force').hidden=!locked
  }
  function reveal(){
    if(room.phase!=='guess')return
    const {map,x,y}=game[n]
    const results=players.map(p=>{
      const points=p.guess?score(p.guess,game[n]).points:0
      p.total+=points
      return {name:p.name,colour:p.colour,guess:p.guess||null,points,total:p.total}
    })
    const message={t:'reveal',answer:{map,x,y},results,last:n===game.length-1}
    players.forEach((p,you)=>p.conn?.send({...message,you}))
    showReveal({...message,you:0})
  }
  function startGame(){
    const level=$('roomlevel').value
    game=pick(mine().filter(s=>!level||s.difficulty===level))
    if(!game.length)return status('No screenshots to play. Add some under Locations first.')
    n=0
    players.forEach(p=>p.total=0)
    startRound()
  }
  room={host:true,phase:'lobby',
    act(){
      if(room.phase==='guess'){if(lock()){players[0].guess=guess;progress()}}
      else if(++n<game.length)startRound()
      else startGame()
    }}
  $('go').onclick=startGame
  $('force').onclick=reveal
  $('roomlevel').replaceChildren(...['',...Object.keys(LEVELS)].map(k=>{
    const count=mine().filter(s=>!k||s.difficulty===k).length
    return Object.assign(new Option((LEVELS[k]||'All')+' ('+count+')',k),{disabled:!count})
  }))
  $('go').disabled=true
  peer.on('open',()=>{
    enterRoom(code,true)
    $('go').disabled=!mine().length
    status(mine().length?'':'You have no screenshots yet. Add some under Locations first.')
    lobby([name])
    $('copy').onclick=()=>navigator.clipboard.writeText(location.href.split(/[?#]/)[0]+'?room='+code)
      .then(()=>status('Invite link copied.'),()=>status('Could not copy. Share the room code instead.'))
  })
  peer.on('connection',conn=>{
    let player
    conn.on('data',data=>{
      if(data?.t==='join'&&!player){
        const why=room.phase!=='lobby'?'That game has already started.':players.length>=MAX?'That lobby is full.':''
        if(why){conn.send({t:'no',why});setTimeout(()=>conn.close(),1000);return}
        const colour=[1,2,3,4,5,6,7].find(c=>!players.some(p=>p.colour===c))
        player={conn,colour,name:String(data.name).trim().slice(0,20)||'Player',total:0}
        players.push(player)
        names()
      }else if(data?.t==='guess'&&player&&room.phase==='guess'&&data.n===n&&player.guess===undefined&&isSpot(data.guess)){
        player.guess={map:data.guess.map,x:data.guess.x,y:data.guess.y}
        progress()
      }
    })
    conn.on('close',()=>{
      if(!players.includes(player))return
      players=players.filter(p=>p!==player)
      room.phase==='lobby'?names():progress()
    })
  })
  // The broker is only needed for people joining. Reconnect so the code keeps working.
  peer.on('disconnected',()=>{if(!peer.destroyed)peer.reconnect()})
  peer.on('error',e=>status('Connection problem: '+e.type+'.'))
  addEventListener('pagehide',()=>peer.destroy())
}

async function joinRoom(name,code){
  await loadPeer()
  const peer=new Peer()
  let conn, joined=false
  const fail=text=>{
    if(!$('lobby').open)$('lobby').showModal()
    $('enter').hidden=$('waiting').hidden=true
    status(text)
  }
  const timeout=setTimeout(()=>fail('Could not connect. Your network may block player-to-player connections.'),20000)
  peer.on('open',()=>{
    conn=peer.connect(PREFIX+code,{reliable:true})
    conn.on('open',()=>{
      clearTimeout(timeout)
      conn.send({t:'join',name})
    })
    conn.on('data',data=>{
      if(data?.t==='no')return fail(data.why)
      if(data?.t==='lobby'){
        if(!joined){
          joined=true
          room={host:false,phase:'lobby',act(){
            if(room.phase==='guess'&&lock())conn.send({t:'guess',n:index,guess})
          }}
          enterRoom(code,false)
          status('Waiting for the host to start.')
        }
        lobby(data.names)
      }
      if(!joined)return
      if(data?.t==='round')showRound(data)
      if(data?.t==='waiting')showWaiting(data)
      if(data?.t==='reveal')showReveal(data)
    })
    conn.on('close',()=>{if(joined)fail('The host left the game.')})
  })
  peer.on('error',e=>{
    clearTimeout(timeout)
    fail(e.type==='peer-unavailable'?'No lobby with that code.':'Connection problem: '+e.type+'.')
  })
  addEventListener('pagehide',()=>peer.destroy())
}

document.querySelectorAll('.friends').forEach(b=>b.onclick=()=>$('lobby').showModal())
$('enter').onsubmit=async e=>{
  e.preventDefault()
  const name=$('name').value.trim(), code=$('code').value.trim().toUpperCase()
  const join=e.submitter?.value==='join'
  if(!name)return status('Enter your name.')
  if(join&&code.length!==5)return status('A room code has 5 characters.')
  const buttons=$('enter').querySelectorAll('button')
  buttons.forEach(b=>b.disabled=true)
  status('Connecting…')
  try{await(join?joinRoom(name,code):createRoom(name))}
  catch(error){status(error.message);buttons.forEach(b=>b.disabled=false)}
}
$('code').onkeydown=e=>{
  if(e.key!=='Enter')return
  e.preventDefault()
  $('enter').requestSubmit($('enter').querySelector('[value=join]'))
}
// A failed or ongoing connection is cleanest to drop by reloading.
const quit=()=>$('status').textContent||room?leave():$('lobby').close()
$('quit').onclick=quit
$('lobby').oncancel=e=>{e.preventDefault();quit()}
$('leave').onclick=leave

const invite=new URLSearchParams(location.search).get('room')
if(invite){
  $('code').value=invite.slice(0,5).toUpperCase()
  $('create').hidden=true
  $('lobby').showModal()
}
