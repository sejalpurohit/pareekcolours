import { Suspense } from 'react';
import ProductionDataScreen from '@frontend/screens/admin/ProductionDataScreen';

export default function Page() {
  return <Suspense fallback={<p className="loading">Loading production data…</p>}><ProductionDataScreen /></Suspense>;
}
