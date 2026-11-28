'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { InstallProvider } from '@frontend/components/pwa/InstallApp';
import { CheckCircle2, X } from 'lucide-react';
const ToastContext=createContext<(message:string)=>void>(()=>{});
export const useToast=()=>useContext(ToastContext);
export default function AppProviders({children}:{children:React.ReactNode}) {
 const [client]=useState(()=>new QueryClient({defaultOptions:{queries:{staleTime:15000,retry:false,refetchOnWindowFocus:true}}}));
 const [message,setMessage]=useState(''); const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const toast=useCallback((text:string)=>{setMessage(text);if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>setMessage(''),4500);},[]);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 return <QueryClientProvider client={client}><ToastContext.Provider value={toast}><InstallProvider>{children}</InstallProvider>{message&&<div className="toast" role="status"><CheckCircle2 size={18}/>{message}<button className="icon-button" onClick={()=>setMessage('')} aria-label="Dismiss notification"><X size={18}/></button></div>}</ToastContext.Provider></QueryClientProvider>;
}
