import { afterEach,expect,test,vi } from 'vitest';
import { disablePush,clearDevicePush } from '@frontend/pwa/enablePush';
vi.mock('@frontend/api-client/client',()=>({api:vi.fn()}));
import { api } from '@frontend/api-client/client';
afterEach(()=>{vi.unstubAllGlobals();vi.clearAllMocks();});
function browser(){const unsubscribe=vi.fn().mockResolvedValue(true),close=vi.fn();const sub={endpoint:'https://fcm.googleapis.com/test',unsubscribe};const registration={pushManager:{getSubscription:vi.fn().mockResolvedValue(sub)},getNotifications:vi.fn().mockResolvedValue([{close}])};vi.stubGlobal('window',{PushManager:{},Notification:{}});vi.stubGlobal('navigator',{serviceWorker:{getRegistration:vi.fn().mockResolvedValue(registration)}});return {unsubscribe,close};}
test('logging out disables browser push even when server removal fails',async()=>{const {unsubscribe,close}=browser();vi.mocked(api).mockRejectedValue(new Error('Offline'));await expect(disablePush()).rejects.toThrow('Offline');expect(unsubscribe).toHaveBeenCalledOnce();expect(close).toHaveBeenCalledOnce();});
test('switching to a dealer clears admin alerts without an admin API call',async()=>{const {unsubscribe,close}=browser();await clearDevicePush();expect(api).not.toHaveBeenCalled();expect(unsubscribe).toHaveBeenCalledOnce();expect(close).toHaveBeenCalledOnce();});
