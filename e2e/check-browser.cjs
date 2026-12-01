// npm run build, then npm run preview in another terminal before running.
// Requires: npm install --no-save playwright && npx playwright install chromium
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
(async () => {
 const browser = await chromium.launch({headless:true, ...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {}),args:['--no-sandbox']});
 const a = await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
 const b = await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:true});
 const pa=await a.newPage(), pb=await b.newPage(); const errors=[];
 for (const page of [pa,pb]) page.on('pageerror',e=>errors.push(e.message));
 const url=process.env.GATESYNC_URL || 'http://127.0.0.1:4173';
 async function setup(page,gate) {await page.goto(url+'/#/checkin');await page.getByLabel('Gate Name',{exact:true}).fill(gate);await page.getByRole('button',{name:'Save & Continue'}).click();await page.getByText('Welcome them in.').waitFor();await page.getByText('Saved for offline use',{exact:false}).waitFor();}
 async function search(page,name) {await page.getByRole('searchbox').fill(name); await page.getByRole('button',{name:new RegExp(name)}).click();}
 async function checkin(page,name) {await search(page,name);await page.getByRole('button',{name:'Confirm Check-In',exact:true}).click();await page.getByText('Successfully checked in',{exact:false}).waitFor();await page.getByRole('button',{name:'Done',exact:true}).click();}
 async function exportFile(page,dest) {await page.getByRole('link',{name:'Files',exact:true}).click();const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Download Records'}).click();const download=await pending;await download.saveAs(dest);}
 async function importFile(page,file) {await page.getByRole('link',{name:'Files',exact:true}).click();await page.locator('input[type=file]').setInputFiles(file);await page.getByText('Imported:',{exact:false}).waitFor();}
 await setup(pa,'Gate A');await setup(pb,'Gate B');console.log('PASS: independent gate setup and offline cache activation');
 await checkin(pa,'Alice');await checkin(pb,'Alice');await checkin(pb,'Clara');
 await search(pa,'Alice');assert.equal(await pa.getByRole('button',{name:'Already checked in',exact:true}).isDisabled(),true);await pa.getByRole('button',{name:'Cancel',exact:true}).click();console.log('PASS: local duplicate blocked');
 const file=path.join(require('node:os').tmpdir(),'gatesync-browser-export.json');await exportFile(pb,file);await importFile(pa,file);
 assert.match(await pa.getByText('Imported:',{exact:false}).innerText(),/2 new/);
 await importFile(pa,file);assert.match(await pa.getByText('Imported:',{exact:false}).innerText(),/0 new, 2 skipped/);console.log('PASS: two-gate import and idempotent reimport');
 await pa.getByRole('link',{name:'Review',exact:true}).click();await pa.getByRole('heading',{name:'Alice Hartman'}).waitFor();assert.equal(await pa.locator('.record-line').count(),2);console.log('PASS: both gate records visible in duplicate review');
 await pa.getByRole('link',{name:'Check in',exact:true}).click();assert.match(await pa.locator('.attendance-count').innerText(),/2/);
 await pa.getByRole('button',{name:'Scan / enter ticket ID'}).click();await pa.getByLabel('Ticket ID',{exact:true}).fill('TKT-004');await pa.getByRole('button',{name:'Submit',exact:true}).click();await pa.getByRole('button',{name:'Confirm Check-In',exact:true}).click();await pa.getByRole('button',{name:'Done',exact:true}).click();console.log('PASS: manual hyphenated ticket check-in');
 await a.setOffline(true);await pa.reload();await pa.getByText('Welcome them in.').waitFor();assert.match(await pa.locator('.attendance-count').innerText(),/3/);await checkin(pa,'Elena');console.log('PASS: offline reload, persisted attendance and offline check-in');
 await pa.getByRole('link',{name:'QR exchange',exact:true}).click();await pa.locator('.export-panel__qr svg').waitFor();await pa.getByRole('link',{name:'Tickets',exact:true}).click();await pa.locator('.ticket').first().waitFor();assert.equal(await pa.locator('.ticket').count(),20);console.log('PASS: offline navigation, QR export and 20 printable tickets');
 assert.equal(await pa.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);console.log('PASS: mobile width and no uncaught browser errors');
 if (process.env.SCREENSHOT) await pa.screenshot({path:process.env.SCREENSHOT,fullPage:true});
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
