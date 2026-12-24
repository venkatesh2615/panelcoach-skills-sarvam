"""Run with Python 3.11+ after installing the agent dependencies."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "agent-python"))

from agent import grade
from report import render
from context import validate


class EvaluationTest(unittest.TestCase):
    def test_no_invented_turns_or_duplicate_tasks(self):
        entry=dict(skill="SQL",why="Review joins",study="Cardinality",steps=["Read","Build","Check"],turn=0)
        result=dict(priorities=[entry],drills=[f"Try example {i}" for i in range(7)],highlights=["Practice"])
        ctx=dict(target_turns=[],panel=[{}])
        validate("evaluator",result,ctx)
        for turn in (99,False,"0",1):
            with self.assertRaises(ValueError):
                validate("evaluator",dict(result,priorities=[dict(entry,turn=turn)]),ctx)
        for pattern in ("Day {}: repeat","{}. Repeat","{}) Repeat","{} - repeat","Day {}","{} Repeat","({}) Repeat","[{}] Repeat"):
            with self.assertRaises(ValueError):
                validate("evaluator",dict(result,drills=[pattern.format(i) for i in range(1,8)]),ctx)
        with self.assertRaises(ValueError):
            validate("evaluator",result,dict(ctx,target_turns=[1]))

    def test_course_annotations_and_translated_coaching(self):
        import pymupdf
        cfg=dict(title="Developer",panel=[dict(id="p0",quota=5)],rubric=[["SQL",100]],anchors=["A"]*5)
        doc=grade(cfg,[],{})
        url="https://www.coursera.org/learn/sql"
        video="https://www.youtube.com/watch?v=abcdefghijk"
        doc["priorities"][0].update(resources=[dict(url=video,title="SQL tutorial"),dict(url=url,title="SQL fundamentals")],translated="தமிழ்")
        doc["translatedDrills"]=["மாதிரி"]*7
        with pymupdf.open(stream=render("Developer","Sample",doc),filetype="pdf") as pdf:
            self.assertEqual(pdf[0].get_links()[0]["page"],1)
            self.assertEqual([a.get("uri") for a in pdf[1].get_links()],[video,url])
            self.assertTrue(all(a["from"].width>450 for a in pdf[1].get_links()))
            text="".join(page.get_text() for page in pdf)
            for label in ("Learning references","WATCH VIDEO","OPEN COURSE"):
                self.assertIn(label,text)
            self.assertIn("SQL fundamentals",text)
            self.assertGreater(sum(0xB80<=ord(c)<=0xBFF for c in text),10)
    def test_preserves_skipped_answers_without_model_array(self):
        config = {
            'title': 'Cloud Architect', 'anchors': ['Poor','Basic','Good','Strong','Excellent'],
            'panel': [dict(id=k, name=k, quota=5) for k in 'abc'],
            'rubric': [['Design', 75], ['Clarity', 25]],
        }
        turns = [
            dict(turn=i,name=k,id=k, question='Example?', answer='[Skipped]', feedback='No evidence', score=None)
            for i,k in enumerate('aaaaabbbbbcccccc',1)
        ]
        turns[0].update(answer='Replicate across availability zones.', score=4,criterion=0)
        result = grade(config, turns, dict(highlights=['Good', 'Skipped', 'Skipped']))
        self.assertEqual(result['score'], 75)
        self.assertEqual(result['coverage'], 75)
        self.assertIsNone(result['skills'][1][1])
        self.assertEqual(result['verdict'], 'Partial interview')
        self.assertEqual(len(result['turns']), 16)
        self.assertEqual(len(result['panel']), 1)
        self.assertEqual(result['panel'][0]['score'], 4.0)
        pdf = render('Cloud Architect', 'Test candidate', result)
        self.assertTrue(pdf.startswith(b'%PDF-'))
        self.assertTrue(pdf.rstrip().endswith(b'%%EOF'))


    def test_weighted_scores_and_day_labels(self):
        config = dict(title="Developer", panel=[dict(id='p0', name='Ana', quota=5)],
                      rubric=[['Design',70], ['Delivery',30]], anchors=['Level']*5)
        turns = [dict(turn=i, id='p0', score=score, criterion=criterion,
                      answer='Example', feedback='Provide measurements.')
                 for i, (score, criterion) in enumerate([(1,0),(3,0),(5,1)],1)]
        turns.append(dict(turn=4, id='a', answer='Thank you', stage='closing', score=5, criterion=0))
        result = grade(config, turns, dict(drills=[f'Day {i}: Practice with p0' for i in range(1,8)]))
        self.assertEqual(result['score'], 47.5)
        self.assertEqual(result['counts'], [2,1])
        self.assertEqual(result['drills'], ['Practice with Ana']*7)
        self.assertEqual(result['gaps'][0]['turn'], 1)

    def test_no_evidence(self):
        config = dict(title="Developer",panel=[dict(id='a',quota=5)],rubric=[['Design',100]],anchors=['One']*5)
        result = grade(config, [], {})
        self.assertIsNone(result['score'])
        self.assertEqual(len(result['drills']),7)
        self.assertTrue(render('Developer','Guest',result).startswith(b'%PDF-'))


if __name__ == '__main__':
    unittest.main()
