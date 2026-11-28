import { Suspense } from 'react';
import Screen from '@frontend/screens/admin/ProductsScreen';
export default function Page(){return <Suspense fallback={<p className="loading">Loading…</p>}><Screen /></Suspense>}
