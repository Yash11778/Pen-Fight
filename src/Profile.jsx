import React, { useEffect, useState } from 'react';
import { renderPenPreview } from './pens3d.js';
import portraits from './assets/students.webp';
import { PENS } from './physics3d.js';
import { AVATAR_COLORS, useProfile, signIn, signOut, updateProfile, leaderboard } from './profile.js';

export function Avatar({ name, color, size = 44 }) {
  return (
    <span className="avatar" style={{ backgroundImage:`url(${portraits})`,backgroundSize:'200% 200%',backgroundPosition:`${(color%4)%2*100}% ${Math.floor((color%4)/2)*100}%`, width: size, height: size, fontSize: size * 0.45 }}>

    </span>
  );
}

function SignIn() {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState(''), [pin, setPin] = useState(''), [avatar, setAvatar] = useState(1);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await signIn(mode === 'login' ? 'login' : 'register', { username: username.trim(), pin, avatar }); }
    catch (err) { setError(err.message); }
    setBusy(false);
  };
  return (
    <form className="profile-form" onSubmit={submit}>
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'login'} onClick={() => { setMode('login'); setError(''); }}>Log in</button>
        <button type="button" role="tab" aria-selected={mode === 'create'} onClick={() => { setMode('create'); setError(''); }}>Create profile</button>
      </div>
      <label>Username<input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username"
        autoCapitalize="none" autoCorrect="off" spellCheck={false}
        maxLength={16} pattern="[A-Za-z0-9_]{3,16}" title="3–16 letters, numbers or _" required /></label>
      <label>4-digit PIN<input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
        type="password" inputMode="numeric" enterKeyHint="go" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} pattern="\d{4}" required /></label>
      {mode === 'create' && (
        <div className="swatches" role="radiogroup" aria-label="Student avatar">
          {AVATAR_COLORS.slice(0,4).map((c, i) => (
            <button type="button" key={c} role="radio" aria-checked={avatar === i} aria-label={'Character ' + (i + 1)}
              className={avatar === i ? 'on' : ''} style={{backgroundImage:`url(${portraits})`,backgroundSize:'200% 200%',backgroundPosition:`${i%2*100}% ${Math.floor(i/2)*100}%`}} onClick={() => setAvatar(i)} />
          ))}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create profile'}</button>
      <p className="fine">{mode === 'create' ? 'Remember your PIN — you need it to log in on another device.' : 'No profile? You can still play as a guest.'}</p>
    </form>
  );
}

function Leaderboard({ me }) {
  const [rows, setRows] = useState(null), [error, setError] = useState(''), [attempt, setAttempt] = useState(0);
  useEffect(() => { setError(''); setRows(null); leaderboard().then((d) => setRows(d.players), (e) => setError(e.message || 'Could not load the leaderboard.')); }, [attempt]);
  if (error) return <><p className="error" role="alert">{error}</p><button className="primary" onClick={() => setAttempt((n) => n + 1)}>Try again</button></>;
  if (!rows) return <p className="fine" role="status" aria-busy="true">Loading the leaderboard…</p>;
  if (!rows.length) return <p className="fine">No online matches yet. Win one to top the board!</p>;
  return (
    <ol className="board">
      {rows.map((r, i) => (
        <li key={r.username} className={me && r.username === me.username ? 'me' : ''}>
          <span className="rank">{i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</span>
          <Avatar name={r.username} color={r.avatar} size={28} />
          <span className="who">{r.username}</span>
          <span className="wl">{r.wins}W · {r.losses}L</span>
        </li>
      ))}
    </ol>
  );
}

export default function ProfilePanel({ onBack }) {
  const p = useProfile();
  const [tab, setTab] = useState('me');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const change = async (fields) => {
    if(saving)return;
    setSaving(true);setError('');
    try {await updateProfile(fields);} catch(e){setError(e.message);} finally{setSaving(false);}
  };
  const s = p?.stats;
  const rate = s && s.played ? Math.round((s.wins / s.played) * 100) : 0;
  return (
    <div className="overlay">
      <div className="card profile-card">
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'me'} onClick={() => setTab('me')}>Profile</button>
          <button role="tab" aria-selected={tab === 'board'} onClick={() => setTab('board')}>Leaderboard</button>
        </div>
        {tab === 'board' ? <Leaderboard me={p} /> : !p ? <SignIn /> : (
          <div className="me"><p className="profile-kicker">YOUR PLAYER CARD</p>
            <div className="who-row">
              <Avatar name={p.username} color={p.avatar} size={64} />
              <div><h2>{p.username}</h2><small>Playing since {new Date(p.createdAt).toLocaleDateString()}</small></div>
            </div>
            <div className="stat-grid">
              <span><b>{s.wins}</b>Online wins</span>
              <span><b>{s.losses}</b>Losses</span>
              <span><b>{s.played?rate+'%':'—'}</b>Win rate</span>
              <span><b>{s.best}</b>Best streak</span>
              <span><b>{s.streak}</b>Current streak</span>
              <span><b>{s.local.played}</b>Local games</span>
            </div>
            <fieldset disabled={saving} className="profile-edit"><legend>Make it yours</legend><label className="row">Colour
              <span className="swatches">
                {AVATAR_COLORS.slice(0,4).map((c, i) => (
                  <button key={c} aria-label={'Character ' + (i + 1)} aria-pressed={p.avatar === i} className={p.avatar === i ? 'on' : ''}
                    style={{backgroundImage:`url(${portraits})`,backgroundSize:'200% 200%',backgroundPosition:`${i%2*100}% ${Math.floor(i/2)*100}%`}} onClick={() => change({ avatar: i })} />
                ))}
              </span>
            </label>
            <label className="row">Favourite pen
              <select value={p.pen} onChange={(e) => change({ pen: e.target.value })}>
                {Object.values(PENS).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </label>
            <div className="signature-pen">
              <img alt={PENS[p.pen].name} src={renderPenPreview(p.pen,AVATAR_COLORS[p.avatar])}/>
              <strong>{PENS[p.pen].name}</strong>
              <p className="good">+ {PENS[p.pen].strength}</p>
              <p className="caution">− {PENS[p.pen].weakness}</p>
            </div></fieldset>
            <p role="status" className="fine">{saving?'Saving your player card…':'Your favourite pen is selected automatically.'}</p>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="link" onClick={signOut}>Log out</button>
          </div>
        )}
        <button className="link" onClick={onBack}>Home</button>
      </div>
    </div>
  );
}
