import React, { useEffect, useRef, useState } from 'react';
import Online from './Online.jsx';
import Journey from './Journey.jsx';
import PenSelection from './PenSelection.jsx';
import MatchIntro from './MatchIntro.jsx';
import Confetti from './Confetti.jsx';
import ProfilePanel, { Avatar } from './Profile.jsx';
import { useProfile, recordLocal } from './profile.js';

import { PENS, PLAYER_COLORS, PLAYER_NAMES } from './physics3d.js';
import { renderPenPreview } from './pens3d.js';

export default function App() {
  const [journey,setJourney]=useState(null);
  const [characters,setCharacters]=useState(()=>JSON.parse(localStorage.penCharacters||'[0,1]'));
  const [graphics,setGraphics]=useState(localStorage.penGraphics||'auto');
  const [volume,setVolume]=useState(Number(localStorage.penVolume??.7));
  const [online,setOnline]=useState(new URL(location.href).searchParams.has('room')?'friends':sessionStorage.quickRoom?'quick':null);
  const [menu,setMenu]=useState('home'),[loaded,setLoaded]=useState(false);
  const [motion,setMotion]=useState(()=>localStorage.penMotion===undefined?!matchMedia('(prefers-reduced-motion: reduce)').matches:localStorage.penMotion==='on');
  const hostRef = useRef(null);
  const gameRef = useRef(null);
  const [state, setState] = useState({ phase: 'idle', turn: 0, result: null });
  const [picks, setPicks] = useState(['ballpoint', 'gel']);
  const [muted, setMuted] = useState(localStorage.penMuted==='on');
  const [haptics, setHaptics] = useState(localStorage.penHaptics!=='off');
  const [music, setMusic] = useState(localStorage.penMusic!=='off');
  const [shots, setShots] = useState(0);
  const [names, setNames] = useState(() => JSON.parse(localStorage.getItem('penFightNames') || '["",""]'));
  const setName = (i, v) => {
    const n = i === 0 ? [v, names[1]] : [names[0], v];
    setNames(n);
    localStorage.setItem('penFightNames', JSON.stringify(n));
  };
  const profile = useProfile();
  const nameOf = (i) => names[i].trim() || (i === 0 && profile?.username) || PLAYER_NAMES[i];
  // a signed-in player starts with their favourite pen
  useEffect(() => { if (profile?.pen) setPicks((pk) => [profile.pen, pk[1]]); }, [profile?.username, profile?.pen]);

  useEffect(() => {
    let disposed=false;
    import('./game3d.js').then(({Game3D})=>{
      if(disposed)return;
      gameRef.current=new Game3D(hostRef.current,{onState:setState});
      window.__penFight=gameRef.current;
      setLoaded(true);
    });
    return ()=>{disposed=true;gameRef.current?.destroy();};
  }, []);
  useEffect(()=>{if(loaded){gameRef.current.muted=muted;gameRef.current.homeMotion=motion;gameRef.current.haptics=haptics;gameRef.current.volume=volume;gameRef.current.musicOn=music;const g=gameRef.current;g.qualityAuto=graphics==='auto';g.audience?.setDetail(graphics);g.renderer.setPixelRatio(Math.min(devicePixelRatio,{low:1,medium:1.25,high:2,auto:g.maxDpr}[graphics]));}},[loaded,muted,motion,haptics,volume,graphics,music]);
  // every button gets a soft tick + tiny buzz
  useEffect(()=>{
    const onDown=(e)=>{
      if(!e.target.closest('button'))return;
      const g=gameRef.current; g?.unlockAudio?.(); g?.sound?.('tap',0.35);
      if(haptics&&navigator.vibrate)navigator.vibrate(6);
    };
    addEventListener('pointerdown',onDown);
    return ()=>removeEventListener('pointerdown',onDown);
  },[haptics]);
  // hide the how-to hint once the first flick of a match has been made
  useEffect(()=>{if(state.phase==='moving')setShots((n)=>n+1);if(state.phase==='intro')setShots(0);},[state.phase]);
  // local games count on Player 1's profile (kept apart from online stats)
  useEffect(()=>{if(!online&&state.phase==='over'&&state.result&&!state.result.draw)recordLocal(state.result.winner===0);},[state.phase]);
  const start = () => { gameRef.current.setPlayers([nameOf(0), nameOf(1)]); gameRef.current.start(picks); };
  const toggleMute = () => {localStorage.penMuted=muted?'off':'on';setMuted(!muted);};
  const home=()=>{setJourney(null);setOnline(null);setMenu('home');if(gameRef.current){gameRef.current.toMenu();gameRef.current.school.mode='home';}};
  const enter=(mode)=>{if(!loaded)return;setJourney(mode);};
  const { phase, turn, result } = state;
  // Escape steps back to the home menu from Play, Settings, Profile and the pen picker
  useEffect(()=>{
    if(online||journey||phase!=='idle'||menu==='home')return;
    const onKey=(e)=>{if(e.key==='Escape'&&!e.target.closest?.('input,select,textarea'))home();};
    addEventListener('keydown',onKey);
    return ()=>removeEventListener('keydown',onKey);
  },[online,journey,phase,menu]);
  const playing = phase === 'aim' || phase === 'moving';
  // M toggles sound during a match
  useEffect(()=>{
    if(phase==='idle')return;
    const onKey=(e)=>{if((e.key==='m'||e.key==='M')&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.closest?.('input,select,textarea'))toggleMute();};
    addEventListener('keydown',onKey);
    return ()=>removeEventListener('keydown',onKey);
  },[phase,muted]);

  return (
    <div className="app">
      <div ref={hostRef} className="host" />
      {journey && loaded && <Journey game={gameRef} local={journey==='local'} motion={motion} names={names.map((n,i)=>n||(i===0?profile?.username||'':''))} setName={setName} back={home} complete={chars=>{setCharacters(chars);const mode=journey;setJourney(null);if(mode==='local')setMenu('local');else setOnline(mode);}}/>}
      {!online && phase==='intro' && <MatchIntro names={[nameOf(0),nameOf(1)]} characters={characters} pens={picks.map(p=>PENS[p].name)}/>}

      {phase !== 'idle' && (
        <button className="mute" onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'} title={(muted ? 'Unmute' : 'Mute') + ' (M)'}>
          {muted ? '🔇' : '🔊'}
        </button>
      )}

      {online && loaded && <Online game={gameRef} mode={online} leave={home} identity={{name:nameOf(0),character:characters[0]}} />}
      {online && !loaded && <button className="home-menu" onClick={home}>Loading bench… · Home</button>}
      {!online && !journey && phase==='idle' && menu==='profile' && <ProfilePanel onBack={home} />}
      {!online && !journey && phase==='idle' && menu!=='local' && menu!=='profile' && <main className="home-menu">
        <small className="school-label">AFTER THE LAST BELL</small><h1>{menu==='home'?<><img className="brand-logo" src="/logo.svg" alt="" width="56" height="56"/>Pen Fight</>:menu==='play'?'Play':'Settings'}</h1>
        {menu==='home'?<><p>One bench. Two pens. Your move.</p>
        <button className="profile-chip" onClick={()=>setMenu('profile')}>
          {profile?<><Avatar name={profile.username} color={profile.avatar} size={30}/><span><b>{profile.username}</b><small>{profile.stats.wins} wins · Profile & leaderboard</small></span></>
          :<><Avatar name="?" color={7} size={30}/><span><b>Profile</b><small>Playing as guest · Save your stats</small></span></>}
        </button>
        <button className="hero-action" onClick={()=>setMenu('play')}>Play</button><button onClick={()=>enter('friends')}>Friends</button><button onClick={()=>setMenu('settings')}>Settings</button></>:
        menu==='play'?<><button className="hero-action" onClick={()=>enter('quick')}>Quick Match</button><button onClick={()=>enter('local')}>Local Two-Player</button></>:
        <><label>Volume <input aria-label="Volume" type="range" min="0" max="1" step=".05" value={volume} onChange={e=>{setVolume(+e.target.value);localStorage.penVolume=e.target.value;}}/></label><label>Graphics <select aria-label="Graphics" value={graphics} onChange={e=>{setGraphics(e.target.value);localStorage.penGraphics=e.target.value;}}>{['auto','low','medium','high'].map(v=><option key={v} value={v}>{v==='auto'?'Auto (adapts to your device)':v[0].toUpperCase()+v.slice(1)}</option>)}</select></label><button aria-pressed={!muted} onClick={toggleMute}>Sound · {muted?'Off':'On'}</button><button aria-pressed={music} onClick={()=>{localStorage.penMusic=music?'off':'on';setMusic(!music);}}>Music · {music?'On':'Off'}</button><button aria-pressed={haptics} onClick={()=>{localStorage.penHaptics=haptics?'off':'on';setHaptics(!haptics);}}>Vibration · {haptics?'On':'Off'}</button><button aria-pressed={motion} onClick={()=>{localStorage.penMotion=motion?'off':'on';setMotion(!motion);}}>Camera drift · {motion?'On':'Off'}</button></>}
        {menu!=='home' && <button className="back" onClick={home}>Home</button>}
        {menu==='home' && <nav className="guide-links" aria-label="Guides"><a href="/how-to-play">How to play</a><a href="/pen-fight-game">About</a><a href="/faq">FAQ</a></nav>}
      </main>}
      {!online && playing && (
        <div className="hud">
          <span className="turn" style={{ borderColor: PLAYER_COLORS[turn] }}>
            <span className="dot" style={{ background: PLAYER_COLORS[turn] }} />
            {nameOf(turn)}'s turn
          </span>
          {phase === 'aim' && shots < 2 && <span className="hint">Touch your pen, pull back, release to flick.</span>}
        </div>
      )}

      {phase === 'handoff' && (
        <div className="banner" key={turn}>
          <span className="banner-chip" style={{ background: PLAYER_COLORS[turn] }}>
            <img alt="" src={renderPenPreview(picks[turn], PLAYER_COLORS[turn])} />
          </span>
          <span><small>Up next</small>{nameOf(turn)}</span>
        </div>
      )}

      {!online && !journey && phase === 'idle' && menu==='local' && (
        <PenSelection game={gameRef} names={[nameOf(0),nameOf(1)]} picks={picks} setPicks={setPicks} start={start} back={home}/>
      )}

      {!online && phase === 'over' && result && (
        <div className="overlay over">
          {!result.draw && <Confetti color={PLAYER_COLORS[result.winner]} />}
          <div className="card win-card">
            <div className="trophy">{result.draw ? '🤝' : '🏆'}</div>
            {result.draw ? <h2>Both pens fell — draw!</h2> : (<>
              <h2 style={{ color: PLAYER_COLORS[result.winner] }}>{nameOf(result.winner)} wins!</h2>
              <img className="win-pen" alt="" src={renderPenPreview(picks[result.winner], PLAYER_COLORS[result.winner])} />
              <p className="sub">{nameOf(1 - result.winner)}'s pen fell off the bench.</p>
            </>)}
            <button className="primary" autoFocus onClick={start}>Play again</button>
            <button className="link" onClick={() => gameRef.current.toMenu()}>Change pens</button><button className="link" onClick={()=>{gameRef.current.toMenu();home();}}>Home</button>
          </div>
        </div>
      )}
    </div>
  );
}
