import React,{useEffect,useRef,useState} from 'react';
import {PENS,PLAYER_COLORS} from './physics3d.js';
import Confetti from './Confetti.jsx';
import {Student} from './Journey.jsx';
import MatchIntro from './MatchIntro.jsx';
import {token as profileToken,refresh as refreshProfile} from './profile.js';
export default function Online({game,leave,mode,identity}){
  const [displayName,setDisplayName]=useState(identity?.name||JSON.parse(localStorage.penFightNames||'[""]')[0]||'');
  const [character,setCharacter]=useState(identity?.character??JSON.parse(localStorage.penCharacters||'[0]')[0]);
  const [intro,setIntro]=useState(false);const previous=useRef(null);
  const invite=new URL(location.href).searchParams.get('room');
  const [request,connect]=useState(()=>invite?{type:'join',code:invite}:sessionStorage.quickRoom?{type:'join',code:sessionStorage.quickRoom}:mode==='quick'?{type:'queue'}:null);
  const [joining,setJoining]=useState(false);
  const [code,setCode]=useState(''),[status,notify]=useState(''),[room,setRoom]=useState(null);
  const [seat,setSeat]=useState(0),[pick,setPick]=useState('ballpoint');
  const [copied,setCopied]=useState(false);
  const [linkCopied,setLinkCopied]=useState(false);
  useEffect(()=>{if(!copied)return;const t=setTimeout(()=>setCopied(false),2000);return()=>clearTimeout(t);},[copied]);
  useEffect(()=>{if(!linkCopied)return;const t=setTimeout(()=>setLinkCopied(false),2000);return()=>clearTimeout(t);},[linkCopied]);
  const socket=useRef(),latest=useRef();
  useEffect(()=>{if(game.current.phase==='idle')game.current.school.mode='pens';},[]);
  useEffect(()=>{game.current.inspectedPen=pick;},[pick]);
  useEffect(()=>{if(room?.board&&previous.current==='lobby')setIntro(true);previous.current=room?.phase;},[room?.phase]);
  // flag the browser tab when it's your move, so a player who switched tabs while waiting notices
  const myMove=!!room?.board&&room.phase!=='over'&&room.turn===seat;
  useEffect(()=>{if(!myMove)return;const original=document.title;document.title='● Your turn · Pen Fight';return()=>{document.title=original;};},[myMove]);
  function send(data){
    if(socket.current?.readyState===WebSocket.OPEN)socket.current.send(JSON.stringify({...data,revision:latest.current?.revision}));
  }
  useEffect(()=>{
    if(!request)return;
    let stopped=false,timer,identity,join=request,key='';
    async function open(){
      notify('Connecting…');
      if(import.meta.env.DEV){try{await fetch('/dev-session');}catch{if(!stopped)timer=setTimeout(open,1200);return;}if(stopped)return;}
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

          return;
        }
        latest.current=msg;
        if(msg.resume&&join.code)sessionStorage.setItem('resume-'+join.code,msg.resume); // lets the match survive a server restart
        notify(msg.connected.includes(false)?'Opponent disconnected. Waiting for them to reconnect.':'');
        if(msg.board){const n=[0,1].map(i=>msg.names?.[i]||(i===identity?'You':'Opponent'));game.current.setPlayers(n,msg.records);}
        if(msg.phase==='over'&&latest.prevPhase!=='over')refreshProfile(); // pick up the new win/loss
        latest.prevPhase=msg.phase;if(msg.board)game.current.receiveBoard(msg,identity,shot=>send({type:'shot',...shot}));
        else if(game.current.phase!=='idle')game.current.toMenu();
        const next=JSON.stringify([msg.revision,msg.ready,msg.connected,msg.code,msg.names,msg.avatars]);
        if(next!==key){setRoom(msg);key=next;}
      };
      conn.onclose=()=>{if(!stopped){game.current.canShoot=false;game.current.cancelAim();notify('Connection lost. Reconnecting…');timer=setTimeout(open,1200);}};
    }
    open();
    return ()=>{stopped=true;clearTimeout(timer);socket.current.close();};
  },[request]);
  const exit=()=>{send({type:room?'leave':'cancel'});sessionStorage.removeItem('quickRoom');history.replaceState(null,'',location.pathname);game.current.toMenu();leave();};
  if(room?.board && room.phase!=='over')return <><div className="hud"><div className="online-identities">{[0,1].map(i=><span key={i}><Student index={room.avatars?.[i]??i}/>{room.names?.[i]||'Player '+(i+1)}</span>)}</div><strong className="turn">{room.turn===seat?'Your turn':(room.names?.[1-seat]||'Opponent')+'’s turn'}</strong><span className="hint">{status || (room.turn===seat&&room.phase==='aim'?'Touch your pen, pull back, release to flick.':'')}</span><button className="match-exit" onClick={exit}>Leave match</button></div>{intro&&<MatchIntro names={room.names.map((n,i)=>n||'Player '+(i+1))} characters={room.avatars} pens={room.picks.map(p=>PENS[p].name)} onDone={()=>setIntro(false)}/>}</>;
  return <div className="overlay">{room?.phase==='over' && room.result?.winner===seat && <Confetti color={PLAYER_COLORS[seat]} />}<div className="card online win-card">
    <h1>{room?.phase==='over'?(room.result.draw?'Draw!':room.result.winner===seat?'You win!':(room.names?.[1-seat]||'Opponent')+' wins!'):room?(room.quick?'Quick Match':'Room code '+room.code):mode==='quick'?'Quick Match':'Friends'}</h1>
    <p role="status">{status}</p>
    {!room?(mode==='quick'?null:joining?<form onSubmit={e=>{e.preventDefault();connect({type:'join',code});}}>
      <input autoFocus aria-label="Room code" inputMode="numeric" autoComplete="off" enterKeyHint="go" pattern="[0-9]{4}" placeholder="0000" required value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,4))}/><button disabled={!!request}>Join match</button></form>:
      <><button disabled={!!request} onClick={()=>connect({type:'create'})}>Create room</button>
      <button disabled={!!request} onClick={()=>setJoining(true)}>Join room</button></>):
      room.phase==='over'?<button autoFocus onClick={()=>send({type:'rematch'})}>Rematch</button>:<>
      {!room.quick && <button onClick={async()=>{try{await navigator.clipboard.writeText(room.code);setCopied(true);}catch{notify('Select the four digits above to copy.');}}}>{copied?'Copied':'Copy code'}</button>}
      {!room.quick && <button onClick={async()=>{const url=new URL('/?room='+room.code,location.href).href;try{if(navigator.share)await navigator.share({title:'Pen Fight',text:'Join my Pen Fight room '+room.code,url});else{await navigator.clipboard.writeText(url);setLinkCopied(true);}}catch(e){if(e?.name!=='AbortError')notify('Share the room code '+room.code+' with your friend.');}}}>{linkCopied?'Link copied':'Share invite link'}</button>}
      <div className="lobby-characters">{[0,1,2,3].map(i=><button key={i} disabled={room.ready[seat]} aria-label={`Character ${i+1}`} aria-pressed={character===i} onClick={()=>{setCharacter(i);localStorage.penCharacters=JSON.stringify([i,1]);}}><Student index={i}/></button>)}</div>
      <label>Display name<input aria-label="Your display name" maxLength={16} disabled={room.ready[seat]} value={displayName} onChange={e=>{setDisplayName(e.target.value);localStorage.penFightNames=JSON.stringify([e.target.value,'']);}}/></label>
      <label>Your pen <select value={room.ready[seat]?room.picks[seat]:pick} disabled={room.ready[seat]} onChange={e=>setPick(e.target.value)}>{Object.values(PENS).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <div className="signature-pen"><strong>{PENS[room.ready[seat]?room.picks[seat]:pick].name}</strong><p className="good">+ {PENS[room.ready[seat]?room.picks[seat]:pick].strength}</p><p className="caution">− {PENS[room.ready[seat]?room.picks[seat]:pick].weakness}</p></div>
      <button disabled={room.ready[seat]} onClick={()=>send({type:'ready',pick,name:displayName,character})}>{room.ready[seat]?'Waiting for opponent':'Ready'}</button></>}
    <button className="link" onClick={exit}>{mode==='quick'&&!room?.board?'Cancel':'Home'}</button>
  </div></div>;
}
