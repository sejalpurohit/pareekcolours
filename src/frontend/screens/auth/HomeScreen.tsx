'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useMe } from '@frontend/hooks/useMe';
import { Spinner, ErrorState } from '@frontend/components/ui';
export default function HomeScreen(){const {data,error}=useMe();const router=useRouter();useEffect(()=>{if(data)router.replace(data.role==='admin'?'/admin/orders':'/orders');},[data,router]);return error?<ErrorState error={error}/>:<Spinner label="Opening Pareek Colours…"/>}
