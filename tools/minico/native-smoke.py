#!/usr/bin/env python3
import json, os, sys, time, urllib.request, urllib.error
from pathlib import Path
base=os.environ.get("MINICO_URL","http://127.0.0.1:8080")
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
out=Path(sys.argv[1])
start=time.perf_counter()
health_log=[]
while True:
 try:
  with opener.open(base+"/health",timeout=2) as stream:
   health=json.load(stream)
   status=stream.status
 except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
  status=getattr(e,"code",0); health={"error":str(e)}
 health_log.append({"elapsed_s":time.perf_counter()-start,"http":status,"result":health})
 if status==200 and health.get("status")=="ok":break
 if time.perf_counter()-start>120:
  out.write_text(json.dumps({"health":health_log},indent=2)); raise SystemExit("Health unavailable")
 time.sleep(.5)
body={
 "prompt":"<|im_start|>system\nReturn only the requested JSON object.<|im_end|>\n<|im_start|>user\nSet status to ready and value to 3.<|im_end|>\n<|im_start|>assistant\n<think></think>\n",
 "json_schema":{"type":"object","properties":{"status":{"enum":["ready"]},"value":{"enum":[3]}},"required":["status","value"],"additionalProperties":False},
 "temperature":0,"seed":42,"n_predict":32,"stop":["<|im_end|>"],"cache_prompt":True
}
req=urllib.request.Request(base+"/completion",data=json.dumps(body).encode(),headers={"Content-Type":"application/json"},method="POST")
t=time.perf_counter()
with opener.open(req,timeout=60) as stream:
 r=json.load(stream); http=stream.status
duration=time.perf_counter()-t
result=json.loads(r["content"])
record={"health":health_log,"completion":{"http":http,"wall_s":duration,"output":result,"native":r}}
out.write_text(json.dumps(record,indent=2))
assert http==200 and result=={"status":"ready","value":3} and not r.get("stopped_limit") and r.get("stop_type")!="limit",record
print(json.dumps({"health_ready_s":health_log[-1]['elapsed_s'],"completion_s":duration,"timings":r.get("timings"),"result":result}))
