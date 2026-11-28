import Screen from '@frontend/screens/dealer/OrderDetailScreen';
export default async function Page({params}:{params:Promise<{orderId:string}>}){const {orderId}=await params;return <Screen orderId={orderId}/>}
