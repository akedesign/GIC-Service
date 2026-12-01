import urllib.request,urllib.parse,json,http.cookiejar
from pathlib import Path
root=Path('/workspace/scratch/f67eb98594d1')
access=json.loads((root/'gic-test-access.json').read_text());creds=json.loads((root/'gic-test-credentials.json').read_text())
jar=http.cookiejar.CookieJar();opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar));url=access['url'];p=urllib.parse.urlsplit(url);base=p.scheme+'://'+p.netloc
with opener.open(url,timeout=40) as r:assert r.status==200
req=urllib.request.Request(base+'/api/gic?action=login',data=json.dumps({'username':creds['username'],'password':creds['password']}).encode(),headers={'Origin':base,'Content-Type':'application/json'})
with opener.open(req,timeout=40) as r:assert r.status==200
(root/'gic-test-session.json').write_text(json.dumps({'url':base,'cookies':{c.name:c.value for c in jar}}))
print('Preview authenticated')
