TOKEN="eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJ1aWQiOiI4OTkiLCJlbWFpbCI6ImNvZGV4MTc5ODM5MzMwMkBtYWlsaW5hdG9yLmNvbSIsImV4cCI6MTc5ODk5ODEwNCwiaWF0IjoxNzk4MzkzMzA0fQ==.4549053157344709fe9a0b13de2773d811b0796419d1cdbd400116770778223e"
import requests, random, string, time, json
BASE='https://mining.aipopo.click/api'; s=requests.Session(); s.headers.update({'Authorization':'Bearer '+TOKEN})
def randip(): return f'192.0.2.{random.randint(1,250)}'
def reg(email):
    d={'email':email,'password':'CodexTest!2026','confirm_password':'CodexTest!2026','invite_code':'ABAKYWFZ','device_id':'A'*32}
    r=requests.post(BASE+'/auth/register',json=d,headers={'X-Forwarded-For':randip()},timeout=15)
    return r.status_code, len(r.content), r.headers.get('content-type',''), r.text[:80].replace('\n',' ')
cases=['testb<b>@mailinator.com','testsvg<svg>@mailinator.com','testimg<img src=x>@mailinator.com','testwordonload@mailinator.com','testwordfetch@mailinator.com','test<math>@mailinator.com','test<details>@mailinator.com','test<a>@mailinator.com']
for e in cases:
    print(e,reg(e),flush=True); time.sleep(1.5)
payloads=['<b>x</b>','<img src=x>','0x0000000000000000000000000000000000000000']
for a in payloads:
    r=s.post(BASE+'/wallet/withdraw',json={'coin':'ETH','amount':'0.064','address':a},timeout=15)
    print('WD',a,r.status_code,len(r.content),r.text[:120].replace('\n',' '),flush=True); time.sleep(1.5)