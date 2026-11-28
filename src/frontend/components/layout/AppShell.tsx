'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { LayoutDashboard, Factory, Bell, Users, Store, Package, Layers, Settings, Truck, Menu, X, LogOut, KeyRound, ChevronDown, ArrowUpRight } from 'lucide-react';
import { useMe } from '@frontend/hooks/useMe';
import { useNow } from '@frontend/hooks/useNow';
import { disablePush } from '@frontend/pwa/enablePush';
import { logout } from '@frontend/api-client/auth';
import { api } from '@frontend/api-client/client';
import { Brand, Avatar, Spinner, ErrorState } from '@frontend/components/ui';
import InstallApp, { InstallHint } from '@frontend/components/pwa/InstallApp';
import type { Inbox, SettingsView } from '@shared/api-types';
const nav=[['Orders','/admin/orders',LayoutDashboard],['Production Data','/admin/production',Factory],['Notifications','/admin/notifications',Bell],['Salesmen','/admin/salesmen',Users],['Dealers','/admin/dealers',Store],['Transport','/admin/transports',Truck],['Products','/admin/products',Package],['Product Options','/admin/product-options',Layers],['Settings','/admin/settings',Settings]] as const;
export default function AppShell({admin=false,children}:{admin?:boolean;children:React.ReactNode}){
 const now=useNow();const {data:user,isPending,error}=useMe();const router=useRouter();const pathname=usePathname();const client=useQueryClient();
 const [drawer,setDrawer]=useState(false);const [menu,setMenu]=useState(false);const [logoutError,setLogoutError]=useState('');
 const inbox=useQuery({queryKey:['notifications'],queryFn:()=>api<Inbox>('/api/notifications'),enabled:admin&&user?.role==='admin',refetchInterval:60000});
 const settings=useQuery({queryKey:['settings'],queryFn:()=>api<SettingsView>('/api/settings'),enabled:admin&&user?.role==='admin',refetchInterval:60000});
 useEffect(()=>{if(user&&(admin?user.role!=='admin':user.role==='admin'))router.replace(user.role==='admin'?'/admin/orders':'/orders');},[user,admin,router]);
 useEffect(()=>{if('serviceWorker'in navigator)void navigator.serviceWorker.register('/sw.js').catch(()=>{});},[]);
 useEffect(() => {
  if (!drawer) return;
  const desktop = window.matchMedia('(min-width:1024px)');
  if (desktop.matches) {
   const frame = requestAnimationFrame(() => setDrawer(false));
   return () => cancelAnimationFrame(frame);
  }
  const previousOverflow = document.body.style.overflow;
  const panel = document.querySelector<HTMLElement>('.sidenav');
  const previous = document.activeElement as HTMLElement | null;
  document.body.style.overflow = 'hidden';
  panel?.querySelector<HTMLButtonElement>('.mobile-close')?.focus();
  const closeAtDesktop = (event: MediaQueryListEvent) => {
   if (event.matches) setDrawer(false);
  };
  const close = (event: KeyboardEvent) => {
   if (event.key === 'Escape') setDrawer(false);
   if (event.key === 'Tab' && panel) {
    const nodes = Array.from(panel.querySelectorAll<HTMLElement>('a[href],button:not([disabled])')).filter(node => node.getClientRects().length > 0);
    const first = nodes[0], last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
   }
  };
  desktop.addEventListener('change', closeAtDesktop);
  window.addEventListener('keydown', close);
  return () => {
   desktop.removeEventListener('change', closeAtDesktop);
   window.removeEventListener('keydown', close);
   document.body.style.overflow = previousOverflow;
   const target = previous?.isConnected && previous.getClientRects().length ? previous : panel?.querySelector<HTMLElement>('[aria-current="page"]');
   target?.focus();
  };
 }, [drawer]);
 async function signOut(){try{if(user?.role==='admin'){try{await disablePush();}catch{/* Browser unsubscribe is still attempted even when the server is unavailable. */}}await logout();client.clear();router.replace('/login');router.refresh();}catch(e){setLogoutError(e instanceof Error?e.message:'Could not log out. Try again.');}}
 if(isPending)return <Spinner label="Loading…"/>;if(error)return <ErrorState error={error}/>;if(!user||(admin?user.role!=='admin':user.role==='admin'))return <Spinner/>;
 const date=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}).format(new Date());
 return <div className={admin?'app-layout':'dealer-layout'}><a className="skip-link" href="#main-content">Skip to content</a>
 {admin&&<>{drawer&&<button className="drawer-scrim" aria-label="Close navigation" onClick={()=>setDrawer(false)}/>}<aside className={`sidenav ${drawer?'sidenav-open':''}`} id="admin-navigation" aria-label="Main navigation" role={drawer?'dialog':undefined} aria-modal={drawer||undefined}><Link href="/admin/orders" aria-label="Pareek Colours home"><Brand/></Link><button className="icon-button mobile-close" aria-label="Close navigation" onClick={()=>setDrawer(false)}><X/></button><div className="nav-caption">ADMINISTRATION</div><nav>{nav.map(([name,href,Icon])=><Link key={href} href={href} onClick={()=>setDrawer(false)} aria-current={pathname.startsWith(href)?'page':undefined} className={`nav-item ${pathname.startsWith(href)?'nav-item-active':''}`}><Icon size={19} strokeWidth={1.7}/><span>{name}</span>{name==='Notifications'&&!!inbox.data?.unreadCount&&<span className="nav-count">{inbox.data.unreadCount}</span>}</Link>)}</nav><div className="sidebar-foot"><div className="sidebar-rule"/><span className="small-caps">PAREEK COLOURS</span><span className="sidebar-version">Admin portal</span></div></aside></>}
 <div className="main-wrap"><header className="topbar">{admin?<div className="topbar-context"><button className="icon-button mobile-menu" aria-label="Open navigation" aria-controls="admin-navigation" aria-expanded={drawer} onClick={()=>setDrawer(true)}><Menu size={22}/></button><span className="desktop-only">Workspace <span className="breadcrumb-divider">/</span> <strong>{nav.find(([,href])=>pathname.startsWith(href))?.[0]||'Account'}</strong></span><span className="mobile-only">Pareek Colours</span></div>:<Link href="/orders"><Brand/></Link>}<div className="topbar-actions"><span className="topbar-date">{date}</span>{!admin&&<Link href="/orders" className="desktop-only">All orders</Link>}{admin&&<Link className="bell-link icon-button" href="/admin/notifications" aria-label={`Notifications${inbox.data?.unreadCount?`, ${inbox.data.unreadCount} unread`:''}`}><Bell size={20}/>{!!inbox.data?.unreadCount&&<span className="bell-dot"/>}</Link>}<div className="account-menu"><button className="account-trigger" aria-expanded={menu} aria-label="Account menu" onClick={()=>setMenu(!menu)}><Avatar name={user.fullName}/><span className="account-name">{user.fullName}<small>{admin?'Administrator':user.role==='dealer'?'Dealer':'Salesman'}</small></span><ChevronDown size={15}/></button>{menu&&<><button className="menu-dismiss" aria-label="Close account menu" onClick={()=>setMenu(false)}/><div className="account-dropdown"><div className="account-email">{user.email}</div><Link href="/change-password" onClick={()=>setMenu(false)}><KeyRound size={16}/>Change password</Link><InstallApp/><button onClick={signOut}><LogOut size={16}/>Log out</button>{logoutError&&<p role="alert">{logoutError}</p>}</div></>}</div></div></header>
 <main id="main-content" className="page"><div className="container"><InstallHint/>{admin&&settings.data&&settings.data.whatsappMode!=='off'&&((settings.data.lastFailure&&now-new Date(settings.data.lastFailure.at).getTime()<86400000)||settings.data.waitingCount>0)&&<div className="banner banner-warning">{settings.data.lastFailure&&now-new Date(settings.data.lastFailure.at).getTime()<86400000?'WhatsApp alerts are failing.':'WhatsApp paused: send “hi” to the company number.'}<Link href="/admin/settings">See Settings <ArrowUpRight size={14}/></Link></div>}{children}</div></main><footer className="workspace-footer"><span>Pareek Colours</span></footer></div></div>;
}
