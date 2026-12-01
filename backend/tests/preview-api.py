"""Integration checks against the isolated preview, never the production DB."""
import json, urllib.request, urllib.error, uuid, copy
from pathlib import Path
session=json.loads(Path('/workspace/scratch/f67eb98594d1/gic-test-session.json').read_text())
base=session['url']
def call(action,body=None,cookies=None):
    request=urllib.request.Request(base+'/api/gic?action='+action,
        data=None if body is None else json.dumps(body).encode(),
        headers={'Origin':base,'Content-Type':'application/json','Cookie':'; '.join(k+'='+v for k,v in (session['cookies'] if cookies is None else cookies).items())})
    try:
        with urllib.request.urlopen(request,timeout=45) as response:return response.status,json.loads(response.read())
    except urllib.error.HTTPError as e:return e.code,json.loads(e.read())
def ok(action,body=None):
    status,data=call(action,body)
    assert status==200,(action,status,data)
    return data
client=ok('client',{'data':{'company':'GIC SYNC TEST '+str(uuid.uuid4())[:8],'address':'Bangkok','province':'กรุงเทพมหานคร','phone':'0000000000','contact':'Test','status':'active'}})['saved']
assert any(x['id']==client['id'] for x in ok('bootstrap')['cache']['clients'])
status,_=call('client',{'id':client['id'],'expected':0,'data':{'company':'stale'}});assert status==409
request={'id':'270001','clientId':client['id'],'company':client['company'],'standard':'GHPs','standards':['GHPs'],'types':['Intial Cer'],'attachments':[],'workflowStatus':'submitted'}
mutation={'mutationId':str(uuid.uuid4()),'operations':[{'type':'put','id':request['id'],'expected':None,'data':request}]}
saved=ok('commit',mutation)['saved'][0];replay=ok('commit',mutation)['saved'][0];assert replay['id']==saved['id']
assert saved['_cloudRevision']==1
next=copy.deepcopy(saved);next['company']='updated'
updated=ok('commit',{'mutationId':str(uuid.uuid4()),'operations':[{'type':'put','id':saved['id'],'expected':1,'data':next}]})['saved'][0]
status,_=call('commit',{'mutationId':str(uuid.uuid4()),'operations':[{'type':'put','id':saved['id'],'expected':1,'data':next}]});assert status==409
assert any(r['company']=='updated' for r in ok('records')['records'])
anonymous={k:v for k,v in session['cookies'].items() if k!='gic_session'}
status,_=call('records',cookies=anonymous);assert status==401
print('PASS: central client/request persistence, stale revisions, idempotent retry, unauthenticated denial')
Path('/workspace/scratch/f67eb98594d1/gic-test-record.json').write_text(json.dumps(updated))
