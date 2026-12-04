from Bot import MLBot, RandomBot, create_agent
from Bot import abstraction as A
from Bot.features import FEATURE_SIZE, encode_observation
from engine import PokerTable, TableConfig, normalize_action


def _play_strict(agent_factory, hands=150, n=4):
    """Fait jouer des agents en appliquant leurs actions SANS filet de sécurité :
    toute action illégale ferait échouer le test."""
    t = PokerTable([(f"P{i}", "x") for i in range(n)], TableConfig(seed=3, starting_stack=500))
    agents = {i: agent_factory(i) for i in range(n)}
    for _ in range(hands):
        t.start_hand()
        while not t.hand_over:
            seat = t.to_act
            obs = t.observation(seat)
            t.apply_action(seat, normalize_action(agents[seat].act(obs), obs.legal))


def test_random_bot_only_plays_legal_actions():
    _play_strict(lambda i: RandomBot(seed=i))


def test_ml_bot_without_model_falls_back():
    bot = MLBot(model_path="models/inexistant.joblib")
    assert bot.kind == "ml-fallback"
    _play_strict(lambda i: MLBot(seed=i), hands=50)


class ConstantModel:
    """Faux modèle : préfère toujours 'raise pot' -> on vérifie le masquage/mapping."""
    def predict_proba(self, X):
        assert len(X[0]) == FEATURE_SIZE
        return [[0.05, 0.15, 0.1, 0.6, 0.05, 0.05]]


def test_ml_bot_with_model_masks_illegal_actions():
    def factory(i):
        b = MLBot(seed=i)
        b.model = ConstantModel()
        return b
    _play_strict(factory, hands=80)


def test_abstraction_mask_and_features():
    t = PokerTable([("A", "x"), ("B", "x"), ("C", "x")], TableConfig(seed=5))
    t.start_hand()
    obs = t.observation(t.to_act)
    mask = A.legal_mask(obs)
    assert mask[A.FOLD] == 1 and mask[A.CHECK_CALL] == 1 and mask[A.ALL_IN] == 1
    assert len(encode_observation(obs)) == FEATURE_SIZE


def test_registry():
    assert create_agent("random", "X").kind == "random"
