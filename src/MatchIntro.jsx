import React,{useEffect,useState} from 'react';
import {Student} from './Journey.jsx';
export default function MatchIntro({names,characters,pens,onDone}){
 const [count,setCount]=useState(3);
 useEffect(()=>{const timer=setInterval(()=>setCount(c=>Math.max(0,c-1)),1000);const done=setTimeout(()=>onDone?.(),3000);return()=>{clearInterval(timer);clearTimeout(done);};},[]);
 return <div className="match-intro"><Student index={characters[0]??0}/><h2>{names[0]}<em>VS</em>{names[1]}<small>{pens?.join(' · ')}</small></h2><Student index={characters[1]??1}/><p className="countdown">{count||'GO'}</p>{onDone&&<button className="skip-intro" onClick={onDone}>Skip →</button>}</div>;
}
