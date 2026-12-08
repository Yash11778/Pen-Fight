import React,{useEffect,useRef,useState} from 'react';
import {PENS,PLAYER_COLORS} from './physics3d.js';
import Confetti from './Confetti.jsx';
import {token as profileToken,refresh as refreshProfile} from './profile.js';
export default function Online({game,leave,mode}){
  const invite=new URL(location.href).searchParams.get('room');
  const [request,connect]=useState(()=>invite?{type:'join',code:invite}:sessionStorage.quickRoom?{type:'join',code:sessionStorage.quickRoom}:mode==='quick'?{type:'queue'}:null);
  const [joining,setJoining]=useState(false);
  const [code,setCode]=useState(''),[status,notify]=useState(''),[room,setRoom]=useState(null);
  const [seat,setSeat]=useState(0),[pick,setPick]=useState('ballpoint');
  const [copied,setCopied]=useState(false);
  const socket=useRef(),latest=useRef();
  function send(data){
    if(socket.current?.readyState===WebSocket.OPEN)socket.current.send(JSON.stringify({...data,revision:latest.current?.revision}));
  }
  useEffect(()=>{
    if(!request)return;
    let stopped=false,timer,identity,join=request,key='';
    function open(){
      notify('Connecting…');
      const url=new URL('/play',location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:';
      const conn=socket.current=new WebSocket(url);
      conn.onopen=()=>{if(profileToken())conn.send(JSON.stringify({type:'hello',auth:profileToken()}));conn.send(JSON.stringify({...join,token:sessionStorage.getItem('seat-'+join.code),resume:join.code&&sessionStorage.getItem('resume-'+join.code)||undefined}));};
      conn.onmessage=e=>{
        if(stopped)return;
        const msg=JSON.parse(e.data);
        if(msg.waiting){notify('Finding an opponent…');return;}
        if(msg.error){history.replaceState(null,'',location.pathname);sessionStorage.removeItem('quickRoom');notify(msg.error);stopped=true;conn.close();connect(null);setRoom(null);game.current.toMenu();return;}
        if(msg.token){
          identity=msg.seat;setSeat(identity);join={type:'join',code:msg.code};
          sessionStorage.setItem('seat-'+msg.code,msg.token);
          if(msg.quick){sessionStorage.quickRoom=msg.code;}else {const link=new URL(location.href);link.searchParams.set('room',msg.code);history.replaceState(null,'',link);}
          if(msg.quick && request.type==='queue')conn.send(JSON.stringify({type:'ready',pick:'ballpoint',revision:0}));
          return;
        }
        latest.current=msg;
        if(msg.resume&&join.code)sessionStorage.setItem('resume-'+join.code,msg.resume); // lets the match survive a server restart
        notify(msg.connected.includes(false)?'Opponent disconnected. Waiting for them to reconnect.':'');
        if(msg.board){const n=[0,1].map(i=>i===identity?'You':(msg.names?.[i]||'Opponent'));game.current.setPlayers(n);}
        if(msg.phase==='over'&&latest.prevPhase!=='over')refreshProfile(); // pick up the new win/loss
        latest.prevPhase=msg.phase;if(msg.board)game.current.receiveBoard(msg,identity,shot=>send({type:'shot',...shot}));
        else if(game.current.phase!=='idle')game.current.toMenu();
        const next=JSON.stringify([msg.revision,msg.ready,msg.connected,msg.code]);
        if(next!==key){setRoom(msg);key=next;}
      };
      conn.onclose=()=>{if(!stopped){game.current.canShoot=false;game.current.cancelAim();notify('Connection lost. Reconnecting…');timer=setTimeout(open,1200);}};
    }
    open();
    return ()=>{stopped=true;clearTimeout(timer);socket.current.close();};
  },[request]);
  const exit=()=>{send({type:room?'leave':'cancel'});sessionStorage.removeItem('quickRoom');history.replaceState(null,'',location.pathname);game.current.toMenu();leave();};
  if(room?.board && room.phase!=='over')return <div className="hud"><strong className="turn">{room.turn===seat?'Your turn':(room.names?.[1-seat]||'Opponent')+'’s turn'}</strong><span className="hint">{status || (room.turn===seat&&room.phase==='aim'?'Touch your pen, pull back, release to flick.':'')}</span></div>;
  return <div className="overlay">{room?.phase==='over' && room.result?.winner===seat && <Confetti color={PLAYER_COLORS[seat]} />}<div className="card online win-card">
    <h1>{room?.phase==='over'?(room.result.draw?'Draw!':room.result.winner===seat?'You win!':(room.names?.[1-seat]||'Opponent')+' wins!'):room?(room.quick?'Quick Match':'Room code '+room.code):mode==='quick'?'Quick Match':'Friends'}</h1>
    <p role="status">{status}</p>
    {!room?(mode==='quick'?null:joining?<form onSubmit={e=>{e.preventDefault();connect({type:'join',code});}}>
      <input autoFocus aria-label="Room code" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="0000" required value={code} onChange={e=>setCode(e.target.value.trim())}/><button disabled={!!request}>Join match</button></form>:
      <><button disabled={!!request} onClick={()=>connect({type:'create'})}>Create room</button>
      <button disabled={!!request} onClick={()=>setJoining(true)}>Join room</button></>):
      room.phase==='over'?<button onClick={()=>send({type:'rematch'})}>Rematch</button>:<>
      {!room.quick && <button onClick={async()=>{try{await navigator.clipboard.writeText(room.code);setCopied(true);}catch{notify('Select the four digits above to copy.');}}}>{copied?'Copied':'Copy code'}</button>}
      <label>Your pen <select value={room.ready[seat]?room.picks[seat]:pick} disabled={room.ready[seat]} onChange={e=>setPick(e.target.value)}>{Object.values(PENS).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <button disabled={room.ready[seat]} onClick={()=>send({type:'ready',pick})}>{room.ready[seat]?'Waiting for opponent':'Ready'}</button></>}
    <button className="link" onClick={exit}>{mode==='quick'&&!room?.board?'Cancel':'Home'}</button>
  </div></div>;
}
