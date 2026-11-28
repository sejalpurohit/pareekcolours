import type { Metadata,Viewport } from 'next';
import { Bricolage_Grotesque,Figtree } from 'next/font/google';
import AppProviders from '@frontend/providers/AppProviders';
import '@frontend/styles/theme.css';
import '@frontend/styles/components.css';
const display=Bricolage_Grotesque({subsets:['latin'],variable:'--font-display-face',display:'swap'});
const body=Figtree({subsets:['latin'],variable:'--font-body-face',display:'swap'});
export const metadata:Metadata={title:{default:'Pareek Colours',template:'%s · Pareek Colours'},description:'Pareek Colours order management.',manifest:'/manifest.webmanifest',appleWebApp:{capable:true,statusBarStyle:'default',title:'Pareek Colours'},icons:{icon:'/icons/icon-192.png',apple:'/icons/apple-touch-icon.png'}};
export const viewport:Viewport={width:'device-width',initialScale:1,themeColor:'#5F3085'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en" className={`${display.variable} ${body.variable}`}><body><AppProviders>{children}</AppProviders></body></html>}
