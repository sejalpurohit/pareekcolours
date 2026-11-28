'use client';
import { useQuery } from '@tanstack/react-query';
import { getMe } from '@frontend/api-client/auth';
export function useMe(){return useQuery({queryKey:['me'],queryFn:getMe});}
