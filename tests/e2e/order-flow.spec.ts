import { test,expect,type Page } from '@playwright/test';
import ExcelJS from 'exceljs';
async function login(page:Page,email:string){await page.goto('/login');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill('localpass123');await page.getByRole('button',{name:'Log in',exact:true}).click();await expect(page).toHaveURL(email.startsWith('admin')?/\/admin\/orders/:/\/orders/);}
test('dealer orders, admin confirms, dealer sees status and downloads the order',async({browser,baseURL})=>{
 const origin=new URL(baseURL!).origin;
 const setup=await browser.newContext();
 const signedIn=await setup.request.post('/api/auth/login',{headers:{origin},data:{email:'admin1@example.com',password:'localpass123'}});expect(signedIn.status()).toBe(200);
 const createdTransport=await setup.request.post('/api/transports',{headers:{origin},data:{name:`E2E Transport ${Date.now()}`}});expect(createdTransport.status()).toBe(201);
 const transport=(await createdTransport.json()).transport;await setup.close();
 const dealer=await(await browser.newContext({viewport:{width:375,height:812}})).newPage();
 await login(dealer,'dealer1@example.com');await dealer.getByRole('link',{name:'New order',exact:true}).filter({visible:true}).click();
 await expect(dealer.getByRole('combobox',{name:'Shade',exact:true})).toHaveCount(0);await expect(dealer.getByRole('spinbutton',{name:'Number of packs'})).toHaveCount(0);
 await dealer.getByLabel('Product 1',{exact:true}).selectOption('Interior Emulsion');
 await dealer.getByRole('combobox',{name:'Shade',exact:true}).fill('Ivory');
 await dealer.getByRole('option',{name:'Ivory White',exact:true}).click();
 await expect(dealer.getByRole('radio',{name:'200ml x20pc box',exact:true})).toHaveCount(0);
 await dealer.getByRole('radio',{name:'4 L',exact:true}).click();await dealer.getByRole('spinbutton',{name:'Number of packs'}).fill('10');
 await dealer.getByRole('button',{name:'Add',exact:true}).click();
 await expect(dealer.getByLabel('Product 1',{exact:true})).toHaveValue('');
 await expect(dealer.getByRole('combobox',{name:'Shade',exact:true})).toHaveCount(0);
 await expect(dealer.getByRole('spinbutton',{name:'Number of packs'})).toHaveCount(0);
 await dealer.getByLabel('Product 1',{exact:true}).selectOption('Interior Emulsion');
 await expect(dealer.getByRole('combobox',{name:'Shade',exact:true})).toHaveValue('');
 await expect(dealer.getByRole('radio',{name:'4 L',exact:true})).toHaveAttribute('aria-checked','false');
 await expect(dealer.getByRole('spinbutton',{name:'Number of packs'})).toHaveValue('1');
 await dealer.getByRole('combobox',{name:'Shade',exact:true}).fill('Sky');await dealer.getByRole('option',{name:'Sky Blue',exact:true}).click();await dealer.getByRole('radio',{name:'1 L',exact:true}).click();await dealer.getByRole('spinbutton',{name:'Number of packs'}).fill('24');
 await dealer.getByRole('button',{name:'Add',exact:true}).click();await dealer.getByLabel('Product 1',{exact:true}).selectOption('Exterior Primer');await dealer.getByRole('combobox',{name:'Shade',exact:true}).fill('White');await dealer.getByRole('option',{name:'White',exact:true}).click();await dealer.getByRole('radio',{name:'20 L',exact:true}).click();await dealer.getByRole('spinbutton',{name:'Number of packs'}).fill('5');await dealer.getByRole('button',{name:'Add',exact:true}).click();
 await expect(dealer.getByRole('button',{name:'Edit item 1',exact:true})).toBeVisible();await expect(dealer.getByRole('button',{name:'Edit item 3',exact:true})).toBeVisible();
 await expect(dealer.getByRole('button',{name:/Add another (shade|item|product)/})).toHaveCount(0);
 await dealer.evaluate(()=>window.scrollTo(0,0));await dealer.screenshot({path:'test-results/new-order-mobile.png',fullPage:false});
 await dealer.getByRole('radio',{name:'Transport',exact:true}).click();await dealer.getByLabel('Transport company',{exact:true}).selectOption(transport.id);await dealer.getByLabel('Remark (optional)').fill('E2E: keep packs together.');
 for(const label of ['Address line 1','Address line 2 (optional)','PIN code','City / town','State / Union Territory'])await expect(dealer.getByLabel(label,{exact:true})).toHaveCount(0);
 await dealer.getByRole('button',{name:'Review',exact:true}).click();
 await expect(dealer.getByRole('cell',{name:'10',exact:true})).toBeVisible();await expect(dealer.getByRole('cell',{name:'4 L',exact:true})).toBeVisible();
 await expect(dealer.getByText('Final destination',{exact:true})).toHaveCount(0);await expect(dealer.getByText(transport.name,{exact:true})).toBeVisible();
 await dealer.getByRole('button',{name:'Submit order',exact:true}).click();
 const success=dealer.getByRole('heading',{name:/^Order ORD-[A-Z0-9]{6} placed$/});await expect(success).toBeVisible();
 const orderId=(await success.textContent())!.split(' ')[1];
 const savedOrder=await dealer.request.get(`/api/orders/${orderId}`);expect(savedOrder.status()).toBe(200);expect((await savedOrder.json()).deliveryAddress).toBeNull();
 const admin=await(await browser.newContext({viewport:{width:1280,height:900}})).newPage();await login(admin,'admin1@example.com');
 await expect(admin.getByText(/new orders? waiting to be confirmed/)).toBeVisible();
 await admin.getByRole('link',{name:orderId,exact:true}).click();
 await expect(admin.getByText('Final destination',{exact:true})).toHaveCount(0);
 await admin.getByLabel('Change status',{exact:true}).selectOption('confirmed');await admin.getByRole('button',{name:'Save',exact:true}).click();
 await expect(admin.getByRole('status').filter({hasText:'Status updated'})).toBeVisible();
 await dealer.goto(`/orders/${orderId}`);await expect(dealer.locator('.pill').filter({hasText:'Confirmed'})).toBeVisible();
 const downloadPromise=dealer.waitForEvent('download');await dealer.getByRole('button',{name:'Download Excel',exact:true}).click();const download=await downloadPromise;
 expect(download.suggestedFilename()).toBe(`${orderId}.xlsx`);const file=await download.path();const workbook=new ExcelJS.Workbook();await workbook.xlsx.readFile(file!);expect(workbook.worksheets.length).toBe(1);expect(JSON.stringify(workbook.worksheets[0].model)).toContain(orderId);expect(JSON.stringify(workbook.worksheets[0].model)).toContain(transport.name);
 const addressValues:string[]=[];workbook.worksheets[0].eachRow(row=>{if(['Address line 1','Address line 2','PIN code','City/Town','State/Union territory','Country'].includes(row.getCell(1).text))addressValues.push(row.getCell(2).text);});expect(addressValues).toEqual(['','','','','','']);
 await admin.goto('/admin/orders');await expect(admin.locator('.loading')).toHaveCount(0);await expect(admin.locator('.pipeline')).toBeVisible();await admin.screenshot({path:'test-results/admin-orders-desktop.png',fullPage:true});
 await dealer.goto('/orders');await expect(dealer.locator('.loading')).toHaveCount(0);await expect(dealer.locator('.dealer-order-card').first()).toBeVisible();await dealer.screenshot({path:'test-results/dealer-orders-mobile.png',fullPage:true});
 expect(await dealer.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await admin.setViewportSize({width:360,height:800});await admin.screenshot({path:'test-results/admin-orders-mobile.png',fullPage:true});expect(await admin.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await admin.context().close();await dealer.context().close();
});
test('incorrect password stays on login with generic feedback',async({page})=>{await page.goto('/login');await page.getByLabel('Email',{exact:true}).fill('dealer1@example.com');await page.getByLabel('Password',{exact:true}).fill('wrong-password');await page.getByRole('button',{name:'Log in',exact:true}).click();await expect(page.locator('.error-message[role=alert]')).toHaveText('Wrong email or password.');await page.screenshot({path:'test-results/login-desktop.png',fullPage:true});});
test('admin sections fit phones and tablets and export all three sheets',async({page})=>{
 await login(page,'admin1@example.com');
 for(const width of [360,768]){
  await page.setViewportSize({width,height:900});
  await page.getByRole('button',{name:'Open navigation',exact:true}).click();await expect(page.getByRole('button',{name:'Close navigation',exact:true}).last()).toBeFocused();await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'Open navigation',exact:true})).toBeFocused();
  for(const [path,title] of [['salesmen','Salesmen'],['dealers','Dealers'],['products','Products'],['product-options','Product Options'],['notifications','Notifications'],['settings','Settings']]){
   await page.goto(`/admin/${path}`);await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible();
   await expect(page.locator('.loading')).toHaveCount(0);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),`${path} at ${width}px`).toBe(true);
   if(width===360&&path==='settings')await page.screenshot({path:'test-results/settings-mobile.png',fullPage:true});
  }
 }
 const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'Download Excel',exact:true}).click();const download=await downloadPromise;const file=await download.path();const workbook=new ExcelJS.Workbook();await workbook.xlsx.readFile(file!);expect(workbook.worksheets.map(s=>s.name)).toEqual(['Orders','Salesmen & Dealers','Catalogue']);
});
test('installed worker shows an offline explanation instead of an order form',async({page,context})=>{
 await login(page,'dealer1@example.com');
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
 await page.reload();await expect(page.getByRole('heading',{name:'Your orders',exact:true})).toBeVisible();
 await context.setOffline(true);await page.goto('/orders/new');
 await expect(page.getByRole('heading',{name:'You’re offline',exact:true})).toBeVisible();
 await expect(page.getByText('Connect to the internet to use the app.',{exact:true})).toBeVisible();
 await context.setOffline(false);
});
