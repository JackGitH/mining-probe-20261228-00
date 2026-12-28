import requests, concurrent.futures
B='https://mining.aipopo.click/admin/login.php'
def one(i):
 p='wrongpw%04d'%i; h={'X-Forwarded-For':f'203.0.{(i//250)%250}.{i%250+1}'}
 try:
  r=requests.post(B,data={'username':'admin','password':p},headers=h,allow_redirects=False,timeout=8)
  return r.status_code
 except: return -1
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex: c=list(ex.map(one,range(500)))
from collections import Counter
print('COUNTS',Counter(c),flush=True)

