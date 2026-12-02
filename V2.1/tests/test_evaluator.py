from engine.evaluator import (FLUSH, FULL_HOUSE, QUADS, STRAIGHT, STRAIGHT_FLUSH, TWO_PAIR,
                              evaluate, evaluate5)


def ev(s: str):
    return evaluate(s.split())


def test_categories():
    assert evaluate5("9h Th Jh Qh Kh".split())[0] == STRAIGHT_FLUSH
    assert evaluate5("9h 9d 9s 9c Kh".split())[0] == QUADS
    assert evaluate5("9h 9d 9s Kc Kh".split())[0] == FULL_HOUSE
    assert evaluate5("2h 7h 9h Jh Kh".split())[0] == FLUSH
    assert evaluate5("5d 6h 7s 8c 9h".split())[0] == STRAIGHT
    assert evaluate5("5d 5h 7s 7c 9h".split())[0] == TWO_PAIR


def test_ordering_between_categories():
    assert ev("9h Th Jh Qh Kh") > ev("Ah Ad As Ac Kh")   # quinte flush > carré
    assert ev("2h 2d 2s Kc Kh") > ev("Ah Kh 9h 5h 3h")   # full > couleur
    assert ev("Ah Kh 9h 5h 3h") > ev("Td Jh Qs Kc Ah")   # couleur > quinte


def test_wheel_is_lowest_straight():
    wheel = ev("Ah 2d 3s 4c 5h")
    six_high = ev("2d 3s 4c 5h 6d")
    assert wheel[0] == STRAIGHT and wheel[1] == 5
    assert six_high > wheel


def test_kickers_and_two_pairs():
    assert ev("Ah Ad Ks 7c 2h") > ev("Ah Ad Qs 7c 2h")          # kicker
    assert ev("Kh Kd 3s 3c 2h") > ev("Qh Qd Js Jc Ah")          # paire haute d'abord
    assert ev("Kh Kd 3s 3c Ah") > ev("Kh Kd 3s 3c Qh")          # 5e carte


def test_best_five_of_seven_and_split():
    # Les deux joueurs jouent le board (quinte au board) -> égalité
    board = "Th Jd Qs Kc Ah".split()
    assert evaluate(board + ["2c", "3d"]) == evaluate(board + ["4c", "5d"])
    # 7 cartes : la couleur cachée doit être trouvée
    assert evaluate("2h 7h 9h Jh Kh 3c 3d".split())[0] == FLUSH
