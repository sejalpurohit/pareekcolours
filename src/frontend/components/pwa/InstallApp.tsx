'use client';
import { createContext,useContext,useEffect,useState } from 'react';
import { Download,X,Share } from 'lucide-react';
type InstallEvent=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>};
const InstallContext=createContext<{prompt:InstallEvent|null;clear:()=>void;ios:boolean;dismissIos:()=>void}>({prompt:null,clear:()=>{},ios:false,dismissIos:()=>{}});
export function InstallProvider({children}:{children:React.ReactNode}){
 const [prompt,setPrompt]=useState<InstallEvent|null>(null);const [ios,setIos]=useState(false);
 useEffect(()=>{const standalone=window.matchMedia('(display-mode: standalone)').matches;const ua=navigator.userAgent;
 const timer=setTimeout(()=>setIos(!standalone&&/iPad|iPhone|iPod/.test(ua)&&/Safari/.test(ua)&&!/(CriOS|FxiOS|EdgiOS)/.test(ua)&&!localStorage.getItem('pc-ios-install-dismissed')),0);
 const onPrompt=(event:Event)=>{event.preventDefault();setPrompt(event as InstallEvent);};const onInstalled=()=>{setPrompt(null);setIos(false);};
 window.addEventListener('beforeinstallprompt',onPrompt);window.addEventListener('appinstalled',onInstalled);
 return()=>{clearTimeout(timer);window.removeEventListener('beforeinstallprompt',onPrompt);window.removeEventListener('appinstalled',onInstalled);};},[]);
 return <InstallContext.Provider value={{prompt,clear:()=>setPrompt(null),ios,dismissIos:()=>{localStorage.setItem('pc-ios-install-dismissed','1');setIos(false);}}}>{children}</InstallContext.Provider>;
}
export function InstallHint(){const {ios,dismissIos}=useContext(InstallContext);if(!ios)return null;return <div className="install-banner"><Share size={17}/><span>Tap Share → Add to Home Screen</span><button className="icon-button" aria-label="Dismiss install tip" onClick={dismissIos}><X size={16}/></button></div>;}
export default function InstallApp(){const {prompt,clear}=useContext(InstallContext);if(!prompt)return null;return <button className="btn btn-ghost" onClick={async()=>{await prompt.prompt();await prompt.userChoice;clear();}}><Download size={17}/>Install app</button>;}
