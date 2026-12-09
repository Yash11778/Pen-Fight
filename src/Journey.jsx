import React,{useState} from 'react';
import portraits from './assets/students.webp';
export function Student({index=0}){return <span className="student-portrait" style={{backgroundImage:`url(${portraits})`,backgroundPosition:`${index%2*100}% ${Math.floor(index/2)*100}%`}}/>;}
export default function Journey({game,local,names,setName,complete,back,motion}){
 const [step,setStep]=useState('travel'),[seat,setSeat]=useState(0),[chars,setChars]=useState(()=>{try{return JSON.parse(localStorage.penCharacters)||[0,1];}catch{return [0,1];}});
 React.useEffect(()=>{game.current.school.enter(()=>setStep('character'),motion);return()=>{game.current.school.done=null;};},[]);
 const confirm=()=>{localStorage.penCharacters=JSON.stringify(chars);if(local&&seat===0){setSeat(1);setStep('character');}else{game.current.school.mode='pens';complete(chars);}};
 return <div className={'journey-ui '+(step==='travel'?'travelling':'')}>
 {step==='travel'?<><div className="journey-caption"><small>AFTER THE LAST BELL</small><h2>A familiar rivalry.</h2></div><button className="skip-intro" onClick={()=>game.current.school.skip()}>Skip intro →</button></>:<section className="character-select"><small>{local?`PLAYER ${seat+1}`:'YOUR STUDENT'}</small><h1>{step==='character'?'Choose your character':'What should we call you?'}</h1>{step==='character'?<><div className="student-grid">{[0,1,2,3].map(i=><button aria-label={`Character ${i+1}`} aria-pressed={chars[seat]===i} key={i} onClick={()=>{setChars(c=>c.map((v,k)=>k===seat?i:v));game.current.school.character=i;}}><Student index={i}/><span>{['The all-rounder','The strategist','The challenger','The thinker'][i]}</span></button>)}</div><button className="primary" onClick={()=>setStep('name')}>Confirm character</button></>:<><Student index={chars[seat]}/><input aria-label={`Player ${seat+1} display name`} maxLength={16} placeholder={`Player ${seat+1}`} value={names[seat]} onChange={e=>setName(seat,e.target.value)}/><button className="primary" onClick={confirm}>Continue to {local&&seat===0?'Player 2':'the bench'} →</button></>}<button className="link" onClick={back}>Back home</button></section>}
 </div>;
}
