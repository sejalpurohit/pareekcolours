'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema } from '@shared/schemas/auth';
import { clearDevicePush } from '@frontend/pwa/enablePush';
import { login } from '@frontend/api-client/auth';
import { Brand, Button } from '@frontend/components/ui';
export default function LoginScreen(){
 const router=useRouter(),client=useQueryClient();const [error,setError]=useState(''),[show,setShow]=useState(false);
 const {register,handleSubmit,formState:{errors,isSubmitting}}=useForm({resolver:zodResolver(loginSchema),defaultValues:{email:'',password:''}});
 async function submit(data:{email:string;password:string}){setError('');try{const {user}=await login(data.email,data.password);if(user.role!=='admin')await clearDevicePush().catch(()=>{});client.clear();client.setQueryData(['me'],user);router.replace(user.role==='admin'?'/admin/orders':'/orders');router.refresh();}catch(e){setError(e instanceof Error?e.message:'Unable to log in. Please try again.');}}
 return <main className="login-layout">
  <section className="login-story" aria-labelledby="login-title">
   <Brand/>
   <div className="login-story-main">
    <h1 id="login-title">Order<br className="login-title-break"/> management</h1>
    <div className="login-colour-study" aria-hidden="true">
     <span className="login-study-orbit"/><span className="login-colour-swatch"/><span className="login-colour-swatch"/><span className="login-colour-swatch"/><span className="login-colour-swatch"/><span className="login-colour-swatch"/>
    </div>
   </div>
  </section>
  <section className="login-form-side" aria-labelledby="login-form-title">
   <div className="login-form-wrap">
    <h2 id="login-form-title">Log in</h2>
    <form onSubmit={handleSubmit(submit)} noValidate>
     <div className="field"><label htmlFor="email">Email</label><input id="email" className="input" type="email" autoComplete="username" placeholder="you@example.com" {...register('email')} aria-invalid={!!errors.email} aria-describedby={errors.email?'email-error':undefined}/>{errors.email&&<span className="field-error" id="email-error">{errors.email.message}</span>}</div>
     <div className="field"><label htmlFor="password">Password</label><div className="password-field"><input id="password" className="input" type={show?'text':'password'} autoComplete="current-password" placeholder="Enter your password" {...register('password')} aria-invalid={!!errors.password} aria-describedby={errors.password?'password-error':undefined}/><button type="button" className="icon-button" aria-label={show?'Hide password':'Show password'} aria-pressed={show} onClick={()=>setShow(!show)}>{show?<EyeOff size={19}/>:<Eye size={19}/>}</button></div>{errors.password&&<span className="field-error" id="password-error">{errors.password.message}</span>}</div>
     {error&&<div className="error-message" role="alert">{error}</div>}
     <Button type="submit" variant="primary" block loading={isSubmitting}>Log in <ArrowRight size={18}/></Button>
    </form>
    <p className="login-help">Need an account or help with your password?<br/>Please contact your admin.</p>
   </div>
  </section>
 </main>;
}
