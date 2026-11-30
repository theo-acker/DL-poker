from engine.pots import build_pots


def test_single_pot():
    pots = build_pots({0: 100, 1: 100, 2: 100}, folded=set())
    assert [(p.amount, p.eligible) for p in pots] == [(300, [0, 1, 2])]


def test_side_pots_with_three_all_ins():
    pots = build_pots({0: 50, 1: 120, 2: 300}, folded=set())
    assert [(p.amount, p.eligible) for p in pots] == [(150, [0, 1, 2]), (140, [1, 2]), (180, [2])]


def test_folded_player_contributes_but_is_not_eligible():
    pots = build_pots({0: 100, 1: 100, 2: 40}, folded={2})
    assert [(p.amount, p.eligible) for p in pots] == [(240, [0, 1])]
    assert sum(p.amount for p in pots) == 240
