"""Convert a trusted Cloudflare D1 SQL export to a private portable manifest."""
import base64
import hashlib
import json
import os
import sqlite3
import sys
from pathlib import Path

if len(sys.argv) != 3:
    raise SystemExit("Usage: export-price-ticket-d1.py export.sql backup.json")
source, target = map(Path, sys.argv[1:])
db = sqlite3.connect(":memory:")
db.executescript(source.read_text())
def payload(value):
    if value is None:
        return None
    return {"base64":base64.b64encode(value).decode(),"sha256":hashlib.sha256(value).hexdigest(),"size":len(value)}
entries = [
    dict(id=i, title=t, filename=f, archived=bool(a), updatedAt=at, docx=payload(d), pdf=payload(p))
    for i,t,f,d,p,a,at in db.execute("SELECT id,title,filename,docx,pdf,archived,updated_at FROM price_ticket_entries ORDER BY id")
]
ready = [
    dict(id=i,version=v,pdf=payload(p),updatedAt=at)
    for i,v,p,at in db.execute("SELECT id,version,pdf,updated_at FROM price_ticket_ready_pdfs ORDER BY id")
]
data = {"schema":1,"entries":entries,"ready":ready}
fd=os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
with os.fdopen(fd,"w") as stream:
    json.dump(data,stream,separators=(",",":"))
print("Verified source row counts:", len(entries), "templates,", len(ready), "ready PDFs.")
