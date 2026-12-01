import {beforeEach, afterEach, expect, it, vi} from 'vitest';
import {render, within, cleanup, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter} from 'react-router-dom';
import LiveScreen from '../screens/LiveScreen';

vi.mock('../components/CameraScanner',()=>({default:({onResult}:{onResult:(id:string)=>void})=><button onClick={()=>onResult('TKT-TEST')}>Read camera QR</button>}));
beforeEach(()=>localStorage.clear());
afterEach(()=>{cleanup();vi.unstubAllGlobals();});

it('registers an attendee, shows them in admin, and updates the ticket after a camera callback',async()=>{
  let registered=false;
  let ticket={ticketId:'TKT-TEST',name:'Rico Test',email:'rico@example.com',registeredAt:new Date().toISOString(),checkedInAt:null as string|null,gateName:null as string|null};
  const fetchMock=vi.fn(async (url:string,options?:RequestInit)=>{
    let data:unknown={};
    if(url==='/api/event')data={name:'Integration Event'};
    if(url==='/api/register'){registered=true;data={ticket:{...ticket},accessToken:'private-test-key'};}
    if(url==='/api/admin/tickets')data={tickets:registered?[{...ticket}]:[]};
    if(url==='/api/ticket')data={ticket:{...ticket}};
    if(url==='/api/admin/checkin'){
      expect(JSON.parse(options?.body as string)).toEqual({ticketId:'TKT-TEST',gateName:'Main gate'});
      ticket={...ticket,checkedInAt:new Date().toISOString(),gateName:'Main gate'};
      data={ticket:{...ticket},alreadyCheckedIn:false};
    }
    return {ok:true,status:200,json:async()=>data};
  });
  vi.stubGlobal('fetch',fetchMock);
  const user=userEvent.setup();
  const adminView=render(<MemoryRouter><LiveScreen admin/></MemoryRouter>);
  const admin=within(adminView.container);
  await admin.findByText('No registrations yet.',{exact:false});
  const attendeeView=render(<MemoryRouter><LiveScreen/></MemoryRouter>);
  const attendee=within(attendeeView.container);
  await user.type(attendee.getByLabelText('Full name'),'Rico Test');
  await user.type(attendee.getByLabelText('Email address'),'rico@example.com');
  await user.click(attendee.getByRole('button',{name:'Register & get my ticket'}));
  await attendee.findByText('Ready for entry',{exact:true});
  expect(JSON.parse(localStorage.getItem('gatesync-ticket')!).accessToken).toBe('private-test-key');
  await admin.findByText('Rico Test',{exact:true},{timeout:3000});
  await user.click(admin.getByRole('button',{name:'Scan / enter ticket ID'}));
  await user.click(admin.getByRole('button',{name:'Read camera QR'}));
  await admin.findByRole('heading',{name:'Check-in successful'});
  await attendee.findByText('Checked in ✓',{exact:true},{timeout:3000});
  expect((admin.getByRole('button',{name:'Admitted'}) as HTMLButtonElement).disabled).toBe(true);
});

it('shows a disconnection and recovers an existing ticket on the next automatic refresh',async()=>{
  localStorage.setItem('gatesync-ticket',JSON.stringify({ticketId:'TKT-TEST',accessToken:'key'}));
  let disconnected=true;
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>{
    if(url==='/api/event')return {ok:true,json:async()=>({name:'Test'})};
    if(disconnected)throw new Error('Offline');
    return {ok:true,json:async()=>({ticket:{ticketId:'TKT-TEST',name:'Rico',checkedInAt:'2026-11-19T12:00:00Z',gateName:'Gate A'}})};
  }));
  const view=render(<MemoryRouter><LiveScreen/></MemoryRouter>);
  const page=within(view.container);
  await page.findByRole('alert');
  expect(page.getByText('Disconnected · Last known status only')).toBeTruthy();
  disconnected=false;
  await page.findByText('Checked in ✓',{exact:true},{timeout:3000});
  await waitFor(()=>expect(page.queryByRole('alert')).toBeNull());
});
