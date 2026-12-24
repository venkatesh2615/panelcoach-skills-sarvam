from chair import Chair, reserve_question


def test_chair():
    c = Chair([dict(id=k, quota=5) for k in 'abc'])
    decision = dict(target='b', raise_hand=True, criticality=.9, topic='locks')
    c.pending = [(i, decision) for i in (3, 4, 6, 7)]
    result = [c.choose(i) for i in range(1, 16)]
    assert ''.join(p['id'] for p, _ in result[:6]) == 'aababa'
    assert c.hands['b'] == 2 and set(c.used.values()) == {5}
    assert c.choose(16) == (None, '')


    for lang in ("en-IN", "hi-IN", "ta-IN"):
        person = dict(lang=lang, skills="Design, API", role="Engineer")
        history = []
        for _ in range(8):
            history.append(dict(question=reserve_question(person, history)))
        assert len(set(t["question"] for t in history)) == 8
        assert "1" in reserve_question(person, history, dict(source_turn=1))

    for demo in (True, False):
        c = Chair([dict(id=k, quota=5) for k in 'abc'], demo=demo)
        c.choose(1)
        c.choose(2)
        probe = dict(target='b', raise_hand=False, criticality=.3, topic='locks', reason='Explore contention')
        assert bool(c.approve(1,'a',probe,2)) == demo
        assert c.choose(3)[0]['id'] == ('b' if demo else 'a')
        assert c.choose(4)[0]['id'] == 'a'
        if demo:
            assert c.stage == 'handback' and c.intervention['reason'] == probe['reason']


if __name__ == '__main__':
    test_chair()
