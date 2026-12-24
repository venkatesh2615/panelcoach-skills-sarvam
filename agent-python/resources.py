"""Optional course discovery. Never send application records or free text to search providers."""
import asyncio
import os
import re
from urllib.parse import parse_qs, quote_plus, urlsplit
import httpx

DOMAINS = ["youtube.com", "coursera.org", "freecodecamp.org", "nptel.ac.in"]
# Project a competency onto public technical terminology before external lookup.
VOCAB = set("""ai ml llm agent agents machine deep learning reinforcement artificial intelligence python sql java
javascript typescript react api apis backend frontend software engineering development data database databases
model modeling modelling analytics analysis structures algorithms design architecture cloud distributed systems
security iam reliability testing quality automation leadership communication product management stakeholders
metrics statistics visualization dashboards tableau sampling experimentation business requirements engineering
kubernetes aws azure gcp devops sre mlops deployment monitoring observability orchestration tools performance
scaling scalability networking recovery disaster replication failover consistency storage availability zones
infrastructure cost optimization tradeoffs risk incident response agile finance design ux ui accessibility
generative rag embeddings retrieval evaluation prompt safety guardrails privacy governance vector search nlp
mobile android offline sync synchronization payment payments transactions indexing caching load balancing
etl pipelines warehouse ci cd release integration delivery continuous containers docker event streaming kafka
joins window functions duplicate deduplication normalization validation reconciliation regression forecasting
classification prediction training inference drift troubleshooting debugging ranking recommendation algorithms
strategy customer adoption discovery prototyping project planning prioritization roadmap decision making
collaboration technical explanation interview presentation clarity problem solving behavioral architecture
encryption authentication permissions identity authorization encryption migration business process research
user experience stakeholder css html rendering web browser state management rest graphql server system
programming model validation lineage auditing audit compliance incident response resilience capacity""".split())


def topic(skill, study=""):
    words = re.findall(r"[a-z]+", (skill+" "+study).lower())
    broad = {"analysis","technical","management","strategy","project","tradeoffs","decision","engineering","business","design"}
    terms = list(dict.fromkeys(w for w in words if w in VOCAB))
    if "replication" in terms:
        return "distributed database replication consistency"
    if "disaster" in terms or "failover" in terms:
        return "cloud disaster recovery failover"
    if "sql" in terms and "window" in terms:
        return "sql window functions"
    if terms and any(w not in broad for w in terms):
        return " ".join(terms[:5])
    return "technical interview problem solving"


def relevance(query, title):
    terms = set(query.split()) - {"technical","analysis","engineering","management","strategy","business","data","system"}
    words = {s.removesuffix("s") for s in re.findall(r"[a-z]+", title.lower())}
    return sum(t.removesuffix("s") in words for t in terms)


def safety_net(query):
    term = quote_plus(query)
    return [dict(title="Find tutorials on YouTube", url="https://www.youtube.com/results?search_query="+term, source="Search"),
            dict(title="Find courses on Coursera", url="https://www.coursera.org/search?query="+term, source="Search")]


def canonical(raw):
    try:
        u = urlsplit(raw)
        if u.scheme != "https" or u.username or u.password or u.port or not u.hostname:
            return
        host = u.hostname.removeprefix("www.")
        if host == "youtube.com" and u.path == "/watch":
            vid = parse_qs(u.query).get("v", [""])[0]
            if re.fullmatch("[a-zA-Z0-9_-]{11}", vid):
                return "https://www.youtube.com/watch?v="+vid
        routes = {"coursera.org": ("/learn/", "/specializations/", "/professional-certificates/"),
                  "freecodecamp.org": ("/news/", "/learn/"),
                  "nptel.ac.in": ("/courses/",), "onlinecourses.nptel.ac.in": ("/noc", "/nptel")}
        if host in routes and u.path.startswith(routes[host]) and re.fullmatch(r"/[A-Za-z0-9_/-]+",u.path):
            return "https://"+("www." if host in ("coursera.org","freecodecamp.org") else "")+host+u.path
    except (TypeError, ValueError, AttributeError):
        return


async def verify(client, hit, source):
    url = canonical(hit.get("url") or hit.get("link") or "")
    if not url:
        return
    title = " ".join(str(hit.get("title") or "").split())
    try:
        if "youtube.com/" in url:
            response = await client.get("https://www.youtube.com/oembed", params={"url":url,"format":"json"})
            response.raise_for_status()
            title = response.json()["title"]
        else:
            for _ in range(3):
                async with client.stream("GET", url) as response:
                    if response.is_redirect:
                        url = canonical(str(response.url.join(response.headers["location"])))
                        if not url:
                            return
                        continue
                    if response.status_code != 200 or "text/html" not in response.headers.get("content-type",""):
                        return
                    head = bytearray()
                    async for chunk in response.aiter_bytes(8192):
                        head.extend(chunk)
                        if b"</title>" in head.lower() or len(head)>=131072:
                            break
                    page_title=re.search(r"<title[^>]*>(.*?)</title>",head.decode("utf-8","ignore"),re.I|re.S)
                    if not page_title or re.search(r"not found|\b404\b|access denied|just a moment|captcha",page_title[1],re.I):
                        return
                    from html import unescape
                    title=" ".join(unescape(page_title[1]).split())
                    break
            else:
                return
        if title:
            return dict(title=title[:120], url=url, source=source)
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        return


async def lookup(client, skill, trace, keys=None):
    keys = os.environ if keys is None else keys
    query = topic(skill)
    found = {}
    for source, key in [("Tavily",keys.get("TAVILY_API_KEY")), ("Serper",keys.get("serper_api_key") or keys.get("SERPER_API_KEY"))]:
        if not key:
            continue
        try:
            if source == "Tavily":
                res = await client.post("https://api.tavily.com/search", headers={"Authorization":"Bearer "+key},
                    json=dict(query=query+" tutorial course", include_domains=DOMAINS, max_results=7,search_depth="basic"))
                field = "results"
                res.raise_for_status()
                hits = res.json()[field][:7]
            else:
                async def find(suffix):
                    res = await client.post("https://google.serper.dev/search",headers={"X-API-KEY":key},
                        json={"q":query+suffix,"num":6})
                    res.raise_for_status()
                    return res.json()["organic"][:6]
                batches = await asyncio.gather(*(find(suffix) for kind,suffix in [
                    (True," tutorial site:youtube.com/watch"),(False," course site:coursera.org/learn")
                ] if kind not in found),return_exceptions=True)
                hits=[hit for batch in batches if isinstance(batch,list) for hit in batch]
            checked = await asyncio.gather(*(verify(client,h,source) for h in hits if isinstance(h,dict)))
            for hit in sorted((v for v in checked if v),key=lambda h:-relevance(query,h["title"])):
                if relevance(query,hit["title"]):
                    found.setdefault("youtube.com/" in hit["url"],hit)
            trace.emit("resource_search",source=source,action=f"{sum(bool(v) for v in checked)} links verified")
            if len(found)==2:
                break
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            trace.emit("resource_search",source=source,status="error",error="Lookup unavailable")
    return [found.get(kind, backup) for kind, backup in zip((True,False), safety_net(query))]


async def thumbnails(report):
    """Fetch only small YouTube previews. Never persist image bytes in the report JSON."""
    images = {}
    async def fetch(client, url, video_id):
        try:
            async with client.stream("GET", f"https://i.ytimg.com/vi/{video_id}/mqdefault.jpg") as response:
                if response.status_code != 200 or response.headers.get("content-type") != "image/jpeg":
                    return
                content = bytearray()
                async for chunk in response.aiter_bytes(8192):
                    content.extend(chunk)
                    if len(content)>100000:
                        return
                images[url] = bytes(content)
        except httpx.HTTPError:
            pass
    async with httpx.AsyncClient(timeout=2,follow_redirects=False) as client:
        jobs = []
        for item in report["priorities"]:
            for resource in item.get("resources", []):
                url = resource.get("url","")
                match = re.fullmatch(r"https://www\.youtube\.com/watch\?v=([\w-]{11})",url,re.ASCII)
                if match:
                    jobs.append(fetch(client,url,match[1]))
        try:
            await asyncio.wait_for(asyncio.gather(*jobs), 3)
        except asyncio.TimeoutError:
            pass
    return images


async def enrich(report, trace):
    async with httpx.AsyncClient(timeout=4,follow_redirects=False) as client:
        async def add(p):
            query=topic(p["skill"],p["study"])
            p["resources"]=safety_net(query)
            try:
                p["resources"]=await asyncio.wait_for(lookup(client,query,trace),14)
            except Exception:
                trace.emit("resource_search",status="error",error="Using search links")
        await asyncio.gather(*(add(p) for p in report["priorities"]))
    return await thumbnails(report)
