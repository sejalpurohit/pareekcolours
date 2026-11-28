import { api } from './client';
import type { Me } from '@shared/api-types';
export const getMe=()=>api<Me>('/api/me');
export const login=(email:string,password:string)=>api<{user:Me}>('/api/auth/login',{method:'POST',body:JSON.stringify({email,password})});
export const logout=()=>api<void>('/api/auth/logout',{method:'POST'});
export const changePassword=(currentPassword:string,newPassword:string)=>api<void>('/api/auth/change-password',{method:'POST',body:JSON.stringify({currentPassword,newPassword})});
