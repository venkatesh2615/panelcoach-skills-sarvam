"""PanelCoach learning roadmap. Measure each block before drawing its background."""
from pathlib import Path
from urllib.parse import urlsplit
from fpdf import FPDF

INK = (18, 40, 58)
TEAL = (0, 108, 91)
MINT = (82, 230, 189)
BODY = (56, 78, 98)
PAPER = (241, 247, 249)
WHITE = (255, 255, 255)


class Roadmap(FPDF):
    family = "Helvetica"
    unicode_fonts = False

    def font_setup(self):
        root = Path("/usr/share/fonts/truetype")
        regular = list(root.rglob("NotoSans-Regular.ttf"))
        bold = list(root.rglob("NotoSans-Bold.ttf"))
        if not regular:
            regular = [p for p in [Path("C:/Windows/Fonts/arial.ttf")] if p.exists()]
            bold = [Path("C:/Windows/Fonts/arialbd.ttf")]
        if regular:
            self.family = "Coach"
            self.unicode_fonts = True
            self.add_font(self.family, fname=regular[0])
            self.add_font(self.family, style="B", fname=bold[0] if bold else regular[0])
            fallback = []
            # Cover all 22 scheduled Indian languages' script families (plus Arabic/Naskh for Urdu, Kashmiri, Sindhi).
            script_fonts = [
                ("Tamil", ["NotoSansTamil-Regular.ttf"]),
                ("Devanagari", ["NotoSansDevanagari-Regular.ttf"]),
                ("Telugu", ["NotoSansTelugu-Regular.ttf"]),
                ("Malayalam", ["NotoSansMalayalam-Regular.ttf"]),
                ("Kannada", ["NotoSansKannada-Regular.ttf"]),
                ("Bengali", ["NotoSansBengali-Regular.ttf"]),
                ("Gujarati", ["NotoSansGujarati-Regular.ttf"]),
                ("Gurmukhi", ["NotoSansGurmukhi-Regular.ttf"]),
                ("Oriya", ["NotoSansOriya-Regular.ttf"]),
                ("MeeteiMayek", ["NotoSansMeeteiMayek-Regular.ttf"]),
                ("OlChiki", ["NotoSansOlChiki-Regular.ttf"]),
                ("Arabic", ["NotoNaskhArabic-Regular.ttf", "NotoSansArabic-Regular.ttf"]),
            ]
            for script, filenames in script_fonts:
                fonts = []
                for fname in filenames:
                    fonts = list(root.rglob(fname))
                    if fonts:
                        break
                if fonts:
                    self.add_font(script, fname=fonts[0])
                    fallback.append(script)
            windows_font = Path("C:/Windows/Fonts/Nirmala.ttc")
            if not fallback and windows_font.exists():
                self.add_font("Indic", fname=windows_font)
                fallback.append("Indic")
            if fallback:
                self.set_fallback_fonts(fallback, exact_match=False)
                self.set_text_shaping(True)

    def style_text(self, text, size, bold, color):
        self.set_font(self.family, "B" if bold else "", size)
        self.set_text_color(*color)
        value = str(text).replace("\r", "").replace("\t", "    ")
        return value if self.unicode_fonts else value.encode("latin1", "replace").decode("latin1")

    def header(self):
        self.set_fill_color(*TEAL)
        self.rect(0, 0, 210, 2, "F")
        self.set_xy(17, 10)
        self.cell(85, 6, self.style_text("SARVAM   /   PANELCOACH", 10, True, TEAL))
        self.cell(91, 6, self.style_text("LEARN A NEW SKILL     /     04", 8, True, BODY), align="R")
        self.set_draw_color(215, 228, 230)
        self.line(17, 20, 193, 20)
        self.set_xy(17, 26)

    def footer(self):
        self.set_xy(17, -15)
        self.line(17, 279, 193, 279)
        self.cell(145, 6, self.style_text("Personal learning roadmap     /     Practice feedback", 8, False, BODY))
        self.cell(31, 6, self.style_text(f"PAGE    {self.page_no():02d}", 8, True, TEAL), align="R")

    def reserve(self, height):
        if self.get_y()+height > 275 and self.get_y()>27:
            self.add_page()

    def text_block(self, text, size=10, bold=False, color=BODY, gap=3, pad=0, measure=False):
        value = self.style_text(text, size, bold, color)
        self.set_x(17+pad)
        height = self.multi_cell(176-2*pad, size*.50, value, align="L", new_x="LMARGIN",
                                 new_y="NEXT", dry_run=measure, output="HEIGHT")
        if not measure:
            self.ln(gap)
        return height+gap

    def heading(self, index, title):
        self.reserve(33)
        self.text_block(index, 9, True, TEAL, 2)
        self.text_block(title, 19, True, INK, 5)

    def card(self, kicker, title, detail, tint=PAPER):
        rows = [(kicker, 8.5, True, TEAL, 2), (title, 11, True, INK, 2), (detail, 10, False, BODY, 1)]
        rows = [row for row in rows if row[0]]
        height = 9+sum(self.text_block(*row, pad=6, measure=True) for row in rows)
        self.reserve(min(height, 245))
        y = self.get_y()
        if height <= 248:
            self.set_fill_color(*tint)
            self.rect(17, y, 176, height, "F")
            self.set_fill_color(*TEAL)
            self.rect(17, y, 1.2, height, "F")
        self.ln(4)
        for row in rows:
            self.text_block(*row, pad=6)
        self.ln(9)


    def reference(self, item, previews):
        url = item["url"]
        host = urlsplit(url).hostname or ""
        video = host in ("www.youtube.com","youtube.com")
        search = item.get("source") == "Search"
        platform = "YouTube" if video else ("Coursera" if host.endswith("coursera.org") else
                    "freeCodeCamp" if host.endswith("freecodecamp.org") else "NPTEL")
        action = ("Find videos" if video else "Find courses") if search else (
            "Watch video" if video else "Open reading" if "/news/" in url else "Open course")
        accent, tint = ((181,27,49),(255,241,243)) if video else ((28,73,171),(237,244,255))
        title = self.style_text(item["title"],10,False,INK)
        h = max(27, 16+self.multi_cell(126,5,title,dry_run=True,output="HEIGHT"))
        self.reserve(h+4)
        y = self.get_y()
        self.set_fill_color(*tint)
        self.rect(17,y,176,h,"F")
        self.set_fill_color(*accent)
        self.rect(17,y,1.5,h,"F")
        preview = previews.get(url)
        if preview:
            try:
                self.image(preview,x=21,y=y+(h-20.25)/2,w=36,h=20.25)
            except Exception:
                preview = None
        if not preview:
            self.rect(21,y+(h-20)/2,36,20,"F")
            self.set_xy(21,y+h/2-3)
            self.cell(36,6,self.style_text(platform,10,True,WHITE),align="C")
        self.set_xy(62,y+4)
        self.cell(126,6,self.style_text(action.upper()+"   /   "+platform,10,True,accent))
        self.set_xy(62,y+12)
        self.style_text(title,10,False,INK)
        self.multi_cell(126,5,title,align="L",new_x="LMARGIN",new_y="NEXT")
        self.link(17,y,176,h,url)
        self.set_y(y+h+4)


def render(title, name, report, previews=None):
    p = Roadmap()
    p.font_setup()
    p.set_title("Skill-Gap & Upskilling Roadmap")
    p.set_author("Sarvam PanelCoach")
    p.set_margins(17, 26, 17)
    p.set_auto_page_break(True, 22)
    p.add_page()
    p.text_block("Skill-Gap & Upskilling Roadmap", 22, True, INK, 2)
    p.text_block(f"{name}   /   {title}", 11, False, BODY, 6)
    score = report.get("score")
    p.reserve(46)
    y = p.get_y()
    p.set_fill_color(*INK)
    p.rect(17, y, 176, 37, "F")
    for x, caption, value in [(24, "PRACTICE SCORE", f"{score} / 100" if score is not None else "Unrated"),
                               (94, "SCORED ANSWERS", str(report["answered"])),
                               (149, "COVERAGE", f"{report['coverage']}%")]:
        p.set_xy(x, y+6)
        p.cell(42, 5, p.style_text(caption, 8, True, MINT))
        p.set_xy(x, y+14)
        p.cell(42, 12, p.style_text(value, 18, True, WHITE))
    p.set_xy(17, y+43)
    p.text_block("Practice readiness   /   "+report["verdict"], 11, True, TEAL, 6)
    references = [v for v in report["priorities"] if v.get("resources")]
    if references:
        jump = p.add_link()
        p.set_x(17)
        p.cell(176,9,p.style_text("Learning references   /   Jump to videos and courses",11,True,(28,73,171)),
               link=jump,new_x="LMARGIN",new_y="NEXT")
    p.heading("01    /    PERFORMANCE", "Competency & Rubric Breakdown")
    for i, (label, value) in enumerate(report["skills"]):
        line = f"{label}   /   {report['rubric'][i][1]}% weight   /   " + ("Not assessed" if value is None else f"{value}%")
        p.reserve(p.text_block(line, 10, True, INK, measure=True)+9)
        p.text_block(line, 10, True, INK, 2)
        p.set_fill_color(223, 233, 238)
        p.rect(17, p.get_y(), 176, 2.6, "F")
        if value:
            p.set_fill_color(4, 163, 131)
            p.rect(17, p.get_y(), 1.76*value, 2.6, "F")
        p.ln(8)
    p.text_block("Ratings of 1 to 5 map to 0%, 25%, 50%, 75% and 100%. The score uses only assessed weights. Skips and closing reflections do not count. Coverage shows the percentage of the rubric assessed.", 9, gap=6)
    p.text_block("Scoring anchors", 12, True, INK)
    for i, anchor in enumerate(report["anchors"],1):
        p.text_block(f"{i}    {anchor}", 9, gap=1)
    opinion = report.get("secondOpinion")
    citations = (report.get("jdCitations") or {}).get("matches") or []
    if opinion or citations:
        lines = []
        if opinion:
            verdict = "agrees" if opinion.get("agrees") else "flagged for review"
            lines.append(f"Gemma 4 audit (Q{opinion.get('turn')}): {verdict} ({round(float(opinion.get('confidence', 0))*100)}%) — {opinion.get('note','')}")
        for m in citations[:3]:
            lines.append(f"JD match [{round(float(m.get('similarity', 0))*100)}%]: {m.get('clause','')}")
        p.card("PROVENANCE   /   TOKEN FACTORY", "Second-Opinion Audit & JD Clause Citations", "\n".join(lines))
    p.add_page()
    if references:
        p.set_link(jump, page=p.page_no(), y=0)
        p.text_block("Learning references",20,True,INK,2)
        p.text_block("Select a red card for videos or a blue card for courses and reading.",10)
        for priority in references:
            label = priority["skill"]
            p.reserve(74+p.text_block(label,12,True,INK,measure=True))
            p.text_block(label,12,True,INK)
            for link in priority["resources"]:
                p.reference(link, previews or {})
            p.ln(3)
    p.heading("02    /    EVIDENCE", "Diagnosed Skill Gaps")
    if not report["gaps"]:
        p.text_block("No specific gaps were established. Use the role objectives below to collect more evidence.")
    for g in report["gaps"]:
        p.card(f"QUESTION   {g['turn']:02d}", g["skill"], g["feedback"])
    if references:
        p.add_page()
    p.heading("03    /    PRIORITIES", "Recommended New Skills to Learn Next")
    for i, item in enumerate(report["priorities"], 1):
        evidence = f"    /    Q{item['turn']}" if item.get("turn") else ""
        actions = "\n".join(f"{j}. {step}" for j,step in enumerate(item.get("steps",[]),1))
        body = "\n".join(filter(None,[item["why"],item["study"],actions,item.get("translated")]))
        p.card(f"PRIORITY   {i:02d}"+evidence, item["skill"], body, (230, 248, 241))
    p.add_page()
    p.heading("04    /    PRACTICE", "7-Day Deliberate Practice Plan")
    tdrills = report.get("translatedDrills") or []
    for i, task in enumerate(report["drills"],1):
        local = tdrills[i-1] if i-1 < len(tdrills) else ""
        p.card(f"DAY   {i:02d}", "", task+("\n"+local if local else ""), (230, 248, 241) if i==7 else PAPER)
    if report["turns"]:
        p.add_page()
        p.heading("05    /    REVIEW", "Panel feedback & question evidence")
        for panelist in report["panel"]:
            p.card("PANEL FEEDBACK", f"{panelist['name']}    /    {panelist['score']} of 5", panelist["feedback"], (230,248,241))
        for t in report["turns"]:
            rating = f"{t['score']} / 5" if t.get("score") else "Not scored"
            tag = "    /    COACHING" if t.get("intervention") else ""
            if t.get("criterion") is not None:
                tag+="    /    "+report["rubric"][t["criterion"]][0]
            p.card(f"Q{t['turn']:02d}    /    {t['name']}    /    {rating}{tag}", t["question"],
                   "Your answer   |   "+t["answer"]+"\n\nFeedback   |   "+t["feedback"])
    return bytes(p.output())
