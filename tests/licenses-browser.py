from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import threading,os
from functools import partial
root=Path(__file__).resolve().parent.parent
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/team/'
mock=r"""
const uid=window.testRole==='owner'?'owner':window.testRole==='member'?'member':window.testRole==='colead'?'colead':'lead';
const data={
nodefora_members:[{user_id:'lead',display_name:'Тестовый ведущий',active:true,role:'developer'},{user_id:'member',display_name:'Тестовый участник',active:true,role:'developer'},{user_id:'colead',display_name:'Второй ведущий',active:true,role:'developer'},{user_id:'owner',display_name:'Тестовый владелец',active:true,role:'owner'}],
nodefora_projects:[{slug:'telcore',name:'TELCORE',lead_id:'lead',co_lead_ids:['colead'],archived_at:null,show_on_home:true,description:'Диспетчеризация'},{slug:'venueos',name:'VENUEOS',lead_id:'owner',co_lead_ids:[],archived_at:null,show_on_home:true,description:'Кассы'}],
nodefora_participants:[{project_slug:'telcore',user_id:'member'}],
nodefora_tasks:[{id:'task',project_slug:'telcore',title:'Тест задачи',description:'',assignee_id:uid,status:'in_progress',link:null}],
nodefora_patch_notes:[],nodefora_project_status:[],nodefora_chat_messages:[],
nodefora_license_clients:[{id:'c1',project_slug:'telcore',name:'Тестовый клиент',contact:'demo@example.invalid'}],
nodefora_license_plans:[{id:'p1',project_slug:'telcore',name:'Cloud TEST',description:'',deployment:'cloud',price_kzt:29900,device_limit:1,grace_days:7,features:['dispatch'],enabled:true}],
nodefora_licenses:[],nodefora_license_devices:[],nodefora_license_audit:[]
};
const ok=data=>({data,error:null});
class Q{constructor(t){this.t=t;this.rows=(data[t]||[]).slice()}select(){return this}eq(k,v){this.rows=this.rows.filter(x=>x[k]===v);return this}is(k,v){return this.eq(k,v)}order(){return this}range(a,b){this.rows=this.rows.slice(a,b+1);return this}in(k,v){this.rows=this.rows.filter(x=>v.includes(x[k]));return this}maybeSingle(){return Promise.resolve(ok(this.rows[0]||null))}then(resolve){if(this.t.startsWith('nodefora_license_'))this.rows=this.rows.filter(x=>data.nodefora_projects.some(p=>p.slug===x.project_slug&&(p.lead_id===uid||p.co_lead_ids.includes(uid))));return Promise.resolve(ok(this.rows)).then(resolve)}}
window.supabase={createClient:()=>({
 auth:{getUser:async()=>ok({user:{id:uid}}),getSession:async()=>ok({session:{user:{id:uid}}}),onAuthStateChange:()=>({}),signOut:async()=>ok(null)},
 from:t=>new Q(t),
 rpc:async(n,a)=>{
  if(n==='nodefora_public_project_team')return ok([]);
  if(n==='nodefora_license_issue'){data.nodefora_licenses.push({id:'l1',project_slug:a.p_project,client_id:a.p_client,plan_id:a.p_plan,plan_name:'Cloud TEST',deployment:'cloud',price_kzt:29900,device_limit:1,grace_days:7,features:['dispatch'],starts_on:a.p_start,ends_on:a.p_end,state:'enabled',key_suffix:'12345678'});return ok({key:'nf_'+'a'.repeat(64),license_id:'l1'})}
  if(n==='nodefora_license_update'){const l=data.nodefora_licenses.find(x=>x.id===a.p_id);if(a.p_action==='renew')l.ends_on=a.p_end;return ok({key:null})}
  return ok([]);
 }
})};
"""
def new_context(browser,role,w=1360):
    ctx=browser.new_context(viewport={'width':w,'height':900},device_scale_factor=1)
    ctx.add_init_script(f'window.testRole={role!r}')
    ctx.route('**/vendor/supabase.js',lambda route:route.fulfill(status=200,content_type='application/javascript',body=mock))
    return ctx
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
    ctx=new_context(b,'lead');p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(url+'index.html#/team/me')
    p.get_by_role('heading',name='Личный кабинет').wait_for()
    assert p.get_by_text('Тестовый ведущий',exact=True).count()>=1
    assert p.get_by_role('heading',name='TELCORE',exact=True).count()==1
    p.get_by_role('link',name='Лицензии',exact=True).last.click()
    p.get_by_role('heading',name='Центр лицензий').wait_for()
    p.get_by_role('button',name='Выдать лицензию').click()
    p.get_by_role('button',name='Сохранить').click()
    p.get_by_role('heading',name='Ключ лицензии выдан').wait_for()
    assert p.locator('.key').inner_text().startswith('nf_')
    p.get_by_role('button',name='Закрыть').click()
    p.get_by_role('button',name='Открыть').click()
    p.get_by_role('button',name='Продлить').click()
    p.get_by_role('button',name='Сохранить').click()
    p.get_by_text('Тестовый клиент',exact=False).wait_for()
    p.screenshot(path='/tmp/nodefora-license-preview.png',full_page=True)
    assert not errors, errors
    ctx.close()
    ctx=new_context(b,'member',390);p=ctx.new_page();p.goto(url+'index.html#/team/me')
    p.get_by_role('heading',name='Личный кабинет').wait_for()
    assert p.get_by_role('link',name='Лицензии',exact=True).count()==0
    p.screenshot(path='/tmp/nodefora-cabinet-preview.png',full_page=True)
    p.goto(url+'licenses.html?project=telcore')
    p.get_by_text('У вас нет проектов',exact=False).wait_for()
    ctx.close()
    ctx=new_context(b,'colead');p=ctx.new_page();p.goto(url+'licenses.html?project=telcore');p.get_by_role('heading',name='Центр лицензий').wait_for();assert p.locator('#project').input_value()=='telcore';ctx.close()
    ctx=new_context(b,'owner');p=ctx.new_page();p.goto(url+'licenses.html?project=telcore')
    p.get_by_role('heading',name='Центр лицензий').wait_for()
    assert p.locator('#project').input_value()=='venueos'
    assert p.get_by_text('Тестовый клиент',exact=False).count()==0
    ctx.close();b.close()
print('PASS: personal cabinet, lead license navigation, issue, one-time key, renewal, member denied, cross-project owner denied, mobile render')
server.shutdown()
