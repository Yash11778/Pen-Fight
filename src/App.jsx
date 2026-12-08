import React, { useEffect, useRef, useState } from 'react';
import Online from './Online.jsx';
import Confetti from './Confetti.jsx';
import ProfilePanel, { Avatar } from './Profile.jsx';
import { useProfile, recordLocal } from './profile.js';

import { PENS, PLAYER_COLORS, PLAYER_NAMES } from './physics3d.js';
import { renderPenPreview } from './pens3d.js';

const MAX_MASS = Math.max(...Object.values(PENS).map((p) => p.mass));
const MIN_MASS = Math.min(...Object.values(PENS).map((p) => p.mass));
// 0..1 bars derived from the real physics numbers
const stats = (p) => ({
  Weight: p.mass / MAX_MASS,
  Speed: Math.sqrt(MIN_MASS / p.mass),
  Punch: Math.sqrt(p.mass / MAX_MASS),
});

function Bars({ pen, color }) {
  return (
    <span className="bars">
      {Object.entries(stats(pen)).map(([k, v]) => (
        <span key={k} className="bar"><small>{k}</small><i><b style={{ width: `${Math.round(v * 100)}%`, background: color }} /></i></span>
      ))}
    </span>
  );
}

function Picker({ player, value, onChange, name, onName, fallback }) {
  return (
    <div className="picker">
      <div className="picker-title" style={{ color: PLAYER_COLORS[player] }}>
        <span className="dot" style={{ background: PLAYER_COLORS[player] }} />
        <input className="name-input" value={name} maxLength={16} placeholder={fallback || PLAYER_NAMES[player]}
          aria-label={`${PLAYER_NAMES[player]} name`} onChange={(e) => onName(e.target.value)}
          style={{ color: PLAYER_COLORS[player] }} />
      </div>
      {Object.values(PENS).map((p) => (
        <button key={p.id} className={'pen-opt' + (value === p.id ? ' on' : '')}
          style={value === p.id ? { borderColor: PLAYER_COLORS[player] } : null}
          onClick={() => onChange(p.id)}>
          <img className="preview" alt="" src={renderPenPreview(p.id, PLAYER_COLORS[player])} />
          <span className="pen-name">{p.name}{value === p.id && <span className="check" style={{ background: PLAYER_COLORS[player] }}>✓</span>}</span>
          <span className="pen-meta">{p.blurb}</span>
          <Bars pen={p} color={PLAYER_COLORS[player]} />
        </button>
      ))}
    </div>
  );
}

export default function App() {
  const [online,setOnline]=useState(new URL(location.href).searchParams.has('room')?'friends':sessionStorage.quickRoom?'quick':null);
  const [menu,setMenu]=useState('home'),[loaded,setLoaded]=useState(false);
  const [motion,setMotion]=useState(()=>localStorage.penMotion===undefined?!matchMedia('(prefers-reduced-motion: reduce)').matches:localStorage.penMotion==='on');
  const hostRef = useRef(null);
  const gameRef = useRef(null);
  const [state, setState] = useState({ phase: 'idle', turn: 0, result: null });
  const [picks, setPicks] = useState(['ballpoint', 'gel']);
  const [muted, setMuted] = useState(localStorage.penMuted==='on');
  const [haptics, setHaptics] = useState(localStorage.penHaptics!=='off');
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
  useEffect(() => { if (profile?.pen) setPicks((pk) => [profile.pen, pk[1]]); }, [profile?.username]);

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
  useEffect(()=>{if(loaded){gameRef.current.muted=muted;gameRef.current.homeMotion=motion;gameRef.current.haptics=haptics;}},[loaded,muted,motion,haptics]);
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
  const home=()=>{setOnline(null);setMenu('home');};
  const { phase, turn, result } = state;
  const playing = phase === 'aim' || phase === 'moving';

  return (
    <div className="app">
      <div ref={hostRef} className="host" />

      {phase !== 'idle' && (
        <button className="mute" onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'}>
          {muted ? '🔇' : '🔊'}
        </button>
      )}

      {online && loaded && <Online game={gameRef} mode={online} leave={home} />}
      {online && !loaded && <button className="home-menu" onClick={home}>Loading bench… · Home</button>}
      {!online && phase==='idle' && menu==='profile' && <ProfilePanel onBack={home} />}
      {!online && phase==='idle' && menu!=='local' && menu!=='profile' && <main className="home-menu">
        <h1>{menu==='home'?'Pen Fight':menu==='play'?'Play':'Settings'}</h1>
        {menu==='home'?<><p>Knock the other pen off the bench.</p>
        <button className="profile-chip" onClick={()=>setMenu('profile')}>
          {profile?<><Avatar name={profile.username} color={profile.avatar} size={30}/><span><b>{profile.username}</b><small>{profile.stats.wins} wins · Profile & leaderboard</small></span></>
          :<><Avatar name="?" color={7} size={30}/><span><b>Playing as guest</b><small>Create a profile to save your stats</small></span></>}
        </button>
        <button className="hero-action" onClick={()=>setMenu('play')}>Play</button><button onClick={()=>setOnline('friends')}>Friends</button><button onClick={()=>setMenu('settings')}>Settings</button></>:
        menu==='play'?<><button className="hero-action" onClick={()=>setOnline('quick')}>Quick Match</button><button onClick={()=>setMenu('local')}>Local Two-Player</button></>:
        <><button aria-pressed={!muted} onClick={toggleMute}>Sound · {muted?'Off':'On'}</button><button aria-pressed={haptics} onClick={()=>{localStorage.penHaptics=haptics?'off':'on';setHaptics(!haptics);}}>Vibration · {haptics?'On':'Off'}</button><button aria-pressed={motion} onClick={()=>{localStorage.penMotion=motion?'off':'on';setMotion(!motion);}}>Camera drift · {motion?'On':'Off'}</button></>}
        {menu!=='home' && <button className="back" onClick={home}>Home</button>}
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

      {!online && phase === 'idle' && menu==='local' && (
        <div className="overlay">
          <div className="card select">
            <h1>Pen Fight</h1>
            <p className="sub">Knock the other pen off the bench.</p>
            <div className="pickers">
              <Picker player={0} fallback={profile?.username} name={names[0]} onName={(v) => setName(0, v)} value={picks[0]} onChange={(v) => setPicks([v, picks[1]])} />
              <Picker player={1} name={names[1]} onName={(v) => setName(1, v)} value={picks[1]} onChange={(v) => setPicks([picks[0], v])} />
            </div>
            <button className="primary" disabled={!loaded} onClick={start}>Start match</button>
            <button className="link" onClick={home}>Home</button>
          </div>
        </div>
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
            <button className="primary" onClick={start}>Play again</button>
            <button className="link" onClick={() => gameRef.current.toMenu()}>Change pens</button><button className="link" onClick={()=>{gameRef.current.toMenu();home();}}>Home</button>
          </div>
        </div>
      )}
    </div>
  );
}
