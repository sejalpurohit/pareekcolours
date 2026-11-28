import { Suspense } from 'react';
import Screen from '@frontend/screens/admin/UsersScreen';
export default function Page(){return <Suspense fallback={<p className="loading">Loading…</p>}><Screen role="salesman"/></Suspense>}
