"""Offline release checks for the staged Git snapshot. Never echoes contents."""
import collections
from html.parser import HTMLParser
from pathlib import Path
import re
import subprocess
import xml.etree.ElementTree as ET

class Head(HTMLParser):
    def __init__(self):
        super().__init__()
        self.policies=[]
        self.referrer=False
    def handle_starttag(self,tag,attrs):
        if tag!='meta':
            return
        a=dict(attrs)
        if a.get('name')=='referrer':
            self.referrer=a.get('content') in ('no-referrer','strict-origin','strict-origin-when-cross-origin','same-origin')
        if a.get('http-equiv','').lower()=='content-security-policy':
            self.policies.extend(part.strip() for part in a.get('content','').split(';'))


def check(name,data):
    risks=set()
    if re.search(r'(^|/)(\.env(?:\..*)?|credentials\.json|[^/]*firebase-adminsdk[^/]*|[^/]+\.(?:jks|p12|pfx|pem|keystore|sqlite3?|apk|aab|rules|log)|private-core|elonext-private|checkpoints|node_modules)(/|$)',name,re.I):
        risks.add('private-file')
    if re.search(rb'-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,}|"type"\s*:\s*"service_account"|AKIA[A-Z0-9]{16}',data) or b'ELONEXT'+b'_PRIVATE_ONLY' in data:
        risks.add('private-content')
    if name.endswith('.html') and b'<!doctype html' in data.lower():
        head=Head()
        head.feed(data.decode('utf8').lower().split('<body',1)[0])
        objects=[x for x in head.policies if x.startswith('object-src ')]
        denied=("object-src 'none'" in objects if objects else "default-src 'none'" in head.policies)
        if not head.referrer or not denied or not any(x in head.policies for x in ("base-uri 'self'","base-uri 'none'")):
            risks.add('page-policy')
    if name.startswith('.github/workflows/') and name.endswith(('.yml','.yaml')):
        text=data.decode('utf8')
        if len(re.findall('^jobs:',text,re.M))!=1 or not re.search('^permissions:',text,re.M):
            risks.add('workflow')
        for ref in re.findall(r'^\s*(?:-\s*)?uses:\s*([^\s#]+)',text,re.M):
            if not ref.startswith('./') and not re.fullmatch(r'[\w./-]+@[0-9a-f]{40}',ref):
                risks.add('action-version')
    if name.endswith('/src/main/AndroidManifest.xml'):
        app=ET.fromstring(data).find('application')
        prefix='{http://schemas.android.com/apk/res/android}'
        if app is None or any(app.get(prefix+k)!='false' for k in ['allowBackup','usesCleartextTraffic']):
            risks.add('android-policy')
    return risks


def verify():
    records=subprocess.check_output(['git','ls-files','--stage','-z']).split(b'\0')[:-1]
    if not records or subprocess.check_output(['git','rev-parse','--show-prefix']).strip():
        raise ValueError('Use a nonempty repository root')
    risks=collections.Counter()
    for row in records:
        meta,name=row.split(b'\t',1)
        mode,oid,stage=meta.split()
        if mode not in (b'100644',b'100755') or stage!=b'0':
            risks['unsupported']+=1
            continue
        data=subprocess.check_output(['git','cat-file','blob',oid])
        risks.update(check(name.decode(),data))
    print(len(records),'files',dict(risks))
    return bool(risks)


if __name__=='__main__':
    raise SystemExit(verify())
