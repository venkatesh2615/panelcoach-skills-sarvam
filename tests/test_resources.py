import asyncio,sys,os,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"agent-python"))
from resources import canonical,lookup,topic,httpx,relevance,verify,enrich
from unittest.mock import patch

class Trace:
    def emit(self,stage,**kw):print(stage,kw)

class Resources(unittest.IsolatedAsyncioTestCase):
    async def test_enrich_attaches_each_priority(self):
        report={"priorities":[dict(skill="SQL",study="SQL"),dict(skill="Cloud",study="Cloud")]}
        with patch("resources.lookup",side_effect=[[{"title":"SQL course"}],TimeoutError()]):
            await enrich(report,Trace())
        self.assertEqual(report["priorities"][0]["resources"][0]["title"],"SQL course")
        self.assertEqual(len(report["priorities"][1]["resources"]),2)
        self.assertTrue(all("cloud" in r["url"] for r in report["priorities"][1]["resources"]))
    async def test_rejects_soft_errors(self):
        for body in ["","<html>","<title>404 not found</title>","<title>Access denied</title>"]:
            def respond(req):
                return httpx.Response(200,text=body,headers={"content-type":"text/html"})
            async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as c:
                self.assertIsNone(await verify(c,{"url":"https://www.coursera.org/learn/sql","title":"SQL"},"Tavily"))
    def test_domains(self):
        for url in ["https://coursera.org.evil.test/learn/test","http://www.coursera.org/learn/test","https://youtube.com/redirect","https://foo@www.freecodecamp.org/news/test/"]:
            self.assertIsNone(canonical(url))
        self.assertEqual(topic("SQL for Jane jane@company.test 876123"),"sql")
        query=topic("trade-off analysis","Compare synchronous and asynchronous replication")
        self.assertFalse(relevance(query,"Technical analysis for beginners"))
        self.assertTrue(relevance(query,"Database replication explained"))

    async def test_failure(self):
        for status in (429,500,200):
            def respond(req):
                if req.url.host=="api.tavily.com":
                    return httpx.Response(status,json={"results":[]})
                if req.url.host=="google.serper.dev":
                    return httpx.Response(200,json={"organic":[{"title":"SQL Course","link":"https://www.coursera.org/learn/sql"}]})
                return httpx.Response(200,text="<html><title>SQL Course</title></html>",headers={"content-type":"text/html"})
            async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as c:
                links=await lookup(c,"SQL",Trace(),{"TAVILY_API_KEY":"test","serper_api_key":"test"})
                self.assertEqual(links[1]["source"],"Serper")
                self.assertTrue(all(x["source"]=="Search" for x in await lookup(c,"SQL",Trace(),{})))

async def live():
    from dotenv import load_dotenv
    load_dotenv()
    if sys.platform=="win32":
        import truststore
        truststore.inject_into_ssl()
    for source in ("Tavily","Serper"):
        async def simulate_failure(req):
            if source=="Serper" and req.url.host=="api.tavily.com":
                raise httpx.ConnectError("intentional test outage")
        async with httpx.AsyncClient(timeout=6,event_hooks={"request":[simulate_failure]}) as c:
            links=await lookup(c,"SQL window functions",Trace())
            print([(x["source"],x["url"]) for x in links])
            assert any(x["source"]==source for x in links)

if __name__=="__main__":
    if "--live" in sys.argv:asyncio.run(live())
    else:unittest.main()
