"""Evidence-based learning scores and a seven-day deliberate practice roadmap."""
import re
from statistics import mean


def drill_text(task):
    """Use the same day-label removal when validating, rendering and exporting."""
    return re.sub(r"^\s*(?:day\s*\d{1,2}\b\s*[:.)\-–—]?|[(\[]\s*\d{1,2}\s*[)\]]\s*[:.\-–—]?|\d{1,2}\s*[:.)\-–—]|[1-7](?=\s))\s*", "", task.strip(), flags=re.I).strip()


def marked(t):
    return (t.get("stage") != "closing" and t.get("answer") not in (None, "[Skipped]")
            and t.get("score") and 1 <= t["score"] <= 5)


def targets(turns):
    seen = set()
    chosen = []
    for t in sorted((t for t in turns if marked(t) and t["score"] < 5),key=lambda t:t["score"]):
        if t["criterion"] not in seen:
            seen.add(t["criterion"])
            chosen.append(t["turn"])
    return chosen[:3]


def grade(config, turns, result):
    names = {p["id"]:p.get("name",p["id"]) for p in config["panel"]}
    identifiers = re.compile(r"\b(?:" + "|".join(re.escape(key) for key in names) + r")\b")

    def display(text):
        return identifiers.sub(lambda m: names[m.group()], text)

    # Keep internal IDs for orchestration, but use names in learner-facing prose.
    result = dict(result, highlights=[display(h) for h in result.get("highlights", [])],
                  priorities=[dict(**{k:display(p[k]) for k in ("skill","why","study")},
                                   turn=p.get("turn",0),steps=[display(s) for s in p.get("steps",[])])
                              for p in result.get("priorities", [])[:3]],
                  drills=[display(d) for d in result.get("drills", [])])
    turns = [dict(t, feedback=display(t["feedback"])) if "feedback" in t else t for t in turns]
    rubric = config["rubric"]
    graded = [t for t in turns if marked(t)]
    skills, counts = [], []
    for i, (label, weight) in enumerate(rubric):
        marks = [t["score"] for t in graded if t.get("criterion") == i]
        counts.append(len(marks))
        skills.append([label, round((mean(marks)-1)*25, 1) if marks else None])
    coverage = sum(w for (_, w), n in zip(rubric, counts) if n)
    score = (round(sum(value*w for (_, value), (_, w) in zip(skills, rubric)
                       if value is not None)/coverage, 1) if coverage else None)
    panel = []
    for i, p in enumerate(config['panel']):
        items = [t for t in graded if t["id"] == p["id"]]
        if items:
            notes = result.get("highlights", [])
            panel.append(dict(name=p["name"], score=round(mean(t["score"] for t in items), 1),
                              feedback=notes[i] if i < len(notes) else items[0]["feedback"]))
    quota = sum(p["quota"] for p in config["panel"])
    verdict = ("No scored answers" if score is None else
               "Partial interview" if len(graded) < quota or coverage < 100 else
               "Advanced" if score >= 85 else "Proficient" if score >= 70 else
               "Developing" if score >= 40 else "Foundation practice")
    gaps = [dict(turn=t["turn"], skill=rubric[t["criterion"]][0], feedback=t["feedback"])
            for t in sorted(graded, key=lambda x:x["score"]) if t["turn"] in targets(graded)]
    priorities = result.get("priorities", [])
    if not priorities:
        priorities = [dict(skill=g["skill"],turn=g["turn"], why=f"Revisit question {g['turn']}.", study=g["feedback"]) for g in gaps]
    if not priorities:
        priorities = [dict(skill=k, why="This is a target competency for "+config["title"]+".",
                           study="Prepare one worked example and compare two possible approaches.")
                      for k, w in sorted(rubric, key=lambda pair:-pair[1])[:3]]
    for rank, item in enumerate(priorities,1):
        item["rank"]=rank
        if len(item.get("steps",[]))!=3:
            item["steps"]=[f"Explain {item['skill']} in your own words using one diagram.",
                item["study"],"Repeat your answer in two minutes. Include one constraint, an alternative and a measured outcome."]
    first, last = priorities[0]["skill"], priorities[-1]["skill"]
    drills = result.get("drills") or [
        f"Explain {first} in 60 seconds. Record the explanation and identify one unclear term.",
        f"Work through an example of {first} for the role of {config['title']}. State two constraints.",
        "Compare two solutions to yesterday's example. Defend your choice with one metric.",
        f"Apply {last} to the same example and name one risk.",
        "Ask a peer to challenge one assumption. Revise your answer in three sentences.",
        "Give a two-minute answer covering context, decision, trade-off and outcome.",
        f"Practise {first} again in PanelCoach. Compare your evidence against the same scoring anchors."
    ]
    drills = [drill_text(task) for task in drills]
    return dict(score=score, verdict=verdict, skills=skills, coverage=coverage, counts=counts,
                rubric=rubric, anchors=config["anchors"], answered=len(graded), quota=quota,
                panel=panel, turns=turns, gaps=gaps, priorities=priorities, drills=drills)

