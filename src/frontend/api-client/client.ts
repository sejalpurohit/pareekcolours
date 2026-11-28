export class ApiError extends Error {
  constructor(public code: string, public status: number, message: string, public fields?: Record<string,string>) { super(message); this.name='ApiError'; }
}
async function checkedFetch(path:string, init?:RequestInit):Promise<Response> {
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData)) headers.set('Content-Type','application/json');
  const response = await fetch(path, {...init, headers, credentials:'same-origin', cache:'no-store'});
  if (!response.ok) {
    const body = await response.json().catch(()=>({error:{code:'request_failed',message:'Something went wrong. Please try again.'}}));
    const accountUnavailable = response.status===403 && ['account_inactive','account_deleted'].includes(body.error?.code);
    if ((response.status===401 || accountUnavailable) && path!=='/api/auth/login' && typeof window!=='undefined' && window.location.pathname!=='/login') {
      // A request can fail outside React rendering. A hard navigation also discards private query caches.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign('/login');
    }
    throw new ApiError(body.error?.code || 'request_failed', response.status, body.error?.message || 'Something went wrong. Please try again.', body.error?.fields);
  }
  return response;
}
export async function api<T>(path:string, init?:RequestInit):Promise<T> { const response=await checkedFetch(path,init); return response.status===204 ? undefined as T : response.json(); }
export async function apiDownload(path:string):Promise<void> {
  const response=await checkedFetch(path); const blob=await response.blob();
  const filename=response.headers.get('Content-Disposition')?.match(/filename="?([^";]+)"?/)?.[1] || 'pareek-colours.xlsx';
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
