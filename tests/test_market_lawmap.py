from ziyrak.market import lawmap


def test_group_members_are_one_party_and_their_shares_add_up():
    volume = {"A": 30.0, "B": 15.0, "C": 55.0}
    assert lawmap.parties_and_share(["A", "B"], volume) == (2, 0.3)
    parties, share = lawmap.parties_and_share(["A", "B"], volume, {"A": "g", "B": "g"})
    assert parties == 1 and abs(share - 0.45) < 1e-9


def test_coordinated_pattern_needs_two_parties():
    assert lawmap.pick("moved_together", 3, 0.2).refs == ["competition:19", "competition:29"]
    one = lawmap.pick("cluster", 1, 0.9)
    assert one.refs == [] and one.note


def test_volume_cut_article_depends_on_parties_and_share():
    assert lawmap.pick("withhold_rise", 2, 0.1).refs == ["competition:19", "competition:29"]
    assert lawmap.pick("withhold_rise", 1, 0.4).refs == ["competition:13", "competition:18"]
    small = lawmap.pick("withhold_rise", 1, 0.39)
    assert small.refs == [] and "39%" in small.note


def test_dominance_threshold_is_forty_percent():
    assert lawmap.pick("leader_jump", 1, 0.40).refs == ["competition:13", "competition:18", "competition:11"]
    assert lawmap.pick("leader_jump", 1, 0.35).refs == []


def test_every_pick_has_a_reason_for_each_article():
    for kind in lawmap.COORDINATED | lawmap.VOLUME | lawmap.DOMINANT_PRICE:
        for parties, share in ((1, 0.1), (1, 0.6), (3, 0.3)):
            p = lawmap.pick(kind, parties, share)
            assert set(p.why) == set(p.refs)
            assert p.refs or p.note
