import random

import pytest

from Bot import RandomBot
from Bot.runner import play_hand
from engine import (Action, ActionType, Deck, IllegalActionError, PokerTable, TableConfig,
                    normalize_action)


def make_table(n=3, stacks=None, **cfg):
    t = PokerTable([(f"P{i}", "random") for i in range(n)], TableConfig(seed=1, **cfg))
    if stacks:
        for p, s in zip(t.seats, stacks):
            p.stack = s
    return t


# ------------------------------------------------------------------ blindes et ordre de parole
def test_blinds_and_first_to_act_three_players():
    t = make_table(3)
    t.start_hand()
    assert t.button == 0 and t.sb_seat == 1 and t.bb_seat == 2
    assert [p.street_bet for p in t.seats] == [0, 10, 20]
    assert t.to_act == 0                       # 3 joueurs : premier = à gauche de la BB


def test_heads_up_button_is_small_blind():
    t = make_table(2)
    t.start_hand()
    assert t.sb_seat == t.button == 0 and t.bb_seat == 1
    assert t.to_act == 0                       # preflop : le bouton parle en premier
    t.apply_action(0, Action.call())
    t.apply_action(1, Action.check())          # la BB a l'option, puis flop
    assert t.street.value == "flop"
    assert t.to_act == 1                       # postflop : le bouton parle en dernier


def test_big_blind_has_option_when_limped():
    t = make_table(3)
    t.start_hand()
    t.apply_action(0, Action.call())
    t.apply_action(1, Action.call())
    assert t.street.value == "preflop" and t.to_act == 2
    assert t.legal_actions(2).can_check and t.legal_actions(2).can_raise


def test_button_moves_each_hand():
    t = make_table(3)
    buttons = []
    agents = {i: RandomBot(seed=i) for i in range(3)}
    for _ in range(4):
        play_hand(t, agents)
        buttons.append(t.button)
    assert buttons == [0, 1, 2, 0]


# ------------------------------------------------------------------ actions illégales
def test_check_is_illegal_when_facing_a_bet():
    t = make_table(3)
    t.start_hand()
    with pytest.raises(IllegalActionError):
        t.apply_action(0, Action.check())
    with pytest.raises(IllegalActionError):
        normalize_action(Action.check(), t.legal_actions(0))


def test_acting_out_of_turn_is_rejected():
    t = make_table(3)
    t.start_hand()
    with pytest.raises(IllegalActionError):
        t.apply_action(1, Action.fold())


def test_min_raise_rules():
    t = make_table(3)
    t.start_hand()
    legal = t.legal_actions(0)
    assert legal.min_raise_to == 40            # BB 20 + relance min 20
    with pytest.raises(IllegalActionError):
        t.apply_action(0, Action.raise_to(30))
    t.apply_action(0, Action.raise_to(100))    # relance de 80
    assert t.legal_actions(1).min_raise_to == 180   # 100 + 80


def test_bet_over_stack_is_normalized_to_all_in():
    t = make_table(3)
    t.start_hand()
    legal = t.legal_actions(0)
    a = normalize_action(Action.raise_to(999_999), legal)
    assert a.type == ActionType.RAISE and a.amount == 2000
    a = normalize_action(Action(ActionType.BET, 25), legal)   # mauvais type + sous le minimum
    assert a.type == ActionType.RAISE and a.amount == 40


def test_call_with_nothing_to_call_becomes_check():
    t = make_table(3)
    t.start_hand()
    t.apply_action(0, Action.call())
    t.apply_action(1, Action.call())
    assert normalize_action(Action.call(), t.legal_actions(2)) == Action.check()


def test_incomplete_all_in_raise_does_not_reopen_betting():
    # A (bouton) 1000, B (SB) 1000, C (BB) 130 jetons
    t = make_table(3, stacks=[1000, 1000, 130])
    t.start_hand()
    t.apply_action(0, Action.raise_to(100))    # relance complète (+80)
    t.apply_action(1, Action.call())
    t.apply_action(2, Action.raise_to(130))    # tapis : +30 seulement, relance incomplète
    legal = t.legal_actions(0)
    assert legal.call_amount == 30
    assert not legal.can_raise                 # A a déjà parlé : pas le droit de relancer
    t.apply_action(0, Action.call())
    assert not t.legal_actions(1).can_raise


def test_short_stack_can_only_call_all_in():
    t = make_table(2, stacks=[1000, 50])
    t.start_hand()
    t.apply_action(0, Action.raise_to(300))
    legal = t.legal_actions(1)
    assert legal.call_amount == 30 and not legal.can_raise


# ------------------------------------------------------------------ pots et showdown
def test_uncalled_bet_is_returned():
    t = make_table(2)
    t.start_hand()
    t.apply_action(0, Action.raise_to(2000))
    t.apply_action(1, Action.fold())
    assert t.hand_over
    assert [p.stack for p in t.seats] == [2020, 1980]   # A récupère sa relance + gagne la BB
    assert any(r.kind == "uncalled" for r in t.history)


def test_side_pots_with_stacked_deck():
    # Siège 0 : 1000 (pire main), 1 : 100 (AA), 2 : 300 (KK)
    t = make_table(3, stacks=[1000, 100, 300])
    deck = Deck.stacked(["7c", "2d", "As", "Ah", "Ks", "Kh",
                         "5c", "3c", "8d", "9s", "5d", "Jd", "6c", "4h"])
    t.start_hand(deck)
    t.apply_action(0, Action.raise_to(1000))
    t.apply_action(1, Action.call())
    t.apply_action(2, Action.call())
    assert t.hand_over and t.result.showdown
    assert t.board == ["3c", "8d", "9s", "Jd", "4h"]
    # B gagne le pot principal 3x100, C le side pot 2x200, A récupère 700 non suivis
    assert [p.stack for p in t.seats] == [700, 300, 400]


def test_split_pot_on_board_straight():
    t = make_table(2)
    deck = Deck.stacked(["2c", "3d", "4c", "5d", "6h", "Th", "Jd", "Qs", "6s", "Kc", "6d", "Ah"])
    t.start_hand(deck)
    t.apply_action(0, Action.call())
    t.apply_action(1, Action.check())
    while not t.hand_over:
        t.apply_action(t.to_act, Action.check())
    assert [p.stack for p in t.seats] == [2000, 2000]
    assert len(t.result.winners) == 2


# ------------------------------------------------------------------ propriétés globales
@pytest.mark.parametrize("n", [2, 3, 4, 6])
def test_chips_are_conserved_over_random_hands(n):
    rng = random.Random(n)
    for seed in range(15):
        t = make_table(n, starting_stack=rng.choice([60, 300, 2000]))
        agents = {i: RandomBot(seed=seed * 10 + i) for i in range(n)}
        for _ in range(120):
            play_hand(t, agents)
            total = sum(p.stack for p in t.seats)
            assert total == sum(p.buy_ins for p in t.seats) * t.config.starting_stack
            assert all(p.stack >= 0 for p in t.seats)
            assert len(t.board) in (0, 3, 4, 5)


def test_observation_hides_opponent_cards():
    t = make_table(3)
    t.start_hand()
    obs = t.observation(0)
    assert obs.hole_cards == tuple(t.seats[0].hole_cards)
    assert obs.players[0].cards is not None
    assert obs.players[1].cards is None and obs.players[2].cards is None
    assert not hasattr(obs, "deck")
    assert obs.legal is not None and t.observation(1).legal is None   # légal seulement pour qui parle
