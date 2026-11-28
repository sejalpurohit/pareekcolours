import { Suspense } from 'react';
import Screen from '@frontend/screens/dealer/NewOrderScreen';
export default function Page(){return <Suspense fallback={<p className="loading">Loading…</p>}><Screen /></Suspense>}
