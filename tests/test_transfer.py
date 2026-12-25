"""Independent regression and leakage checks for the CUDA and mobile studies."""
from copy import deepcopy
from pathlib import Path
from statistics import mean
import json
import unittest

from research.gpu.transfer import mobile_pairs, transfers

DATA = Path(__file__).resolve().parents[1] / 'src/data'
GPU = json.loads((DATA / 'cuda.json').read_text())['rows']
MOBILE = json.loads((DATA / 'mobile-results.json').read_text())['rows']


class Independence(unittest.TestCase):
    def test_withhold_every_large_model_on_the_target_card(self):
        for depth, error in ((0, 4.71), (4096, 5.91)):
            candidates, rows, excluded = transfers(GPU, depth)
            self.assertEqual((sum(candidates.values()), len(rows), len(excluded)), (62, 44, 18))
            self.assertAlmostEqual(mean(row[-1][0] for row in rows), error, places=2)
            self.assertEqual(len(candidates), 8)
            for gpu in candidates:
                def predictions(results):
                    return {(r['gpu'], r['gguf']): estimate for r, _, _, estimate, _ in results
                            if r['gpu'] == gpu}
                changed = deepcopy(GPU)
                for r in changed:
                    if r['gpu'] == gpu and r['paramsB'] >= 20:
                        for p in r['points']:
                            p['tps'] *= 100
                self.assertTrue(predictions(rows))
                self.assertEqual(predictions(rows), predictions(transfers(changed, depth)[1]))

    def test_unknown_cards_and_ambiguous_anchors_abstain(self):
        host = 'RTX 3090'
        selected = [r for r in GPU if r['gpu'] == host]
        self.assertFalse(transfers(selected, 0)[1])
        duplicate = [r for r in selected if r['model'] == 'Qwen3.5 4B']
        self.assertFalse(any(r['gpu'] == host for r, *_ in transfers(GPU + duplicate, 0)[1]))

    def test_mobile_sessions_are_never_pooled(self):
        total, original = mobile_pairs(MOBILE)
        self.assertEqual(sum(total.values()), 54)
        self.assertEqual(sum(map(len, original.values())), 9)
        _, session = mobile_pairs(MOBILE, match_session=True)
        self.assertEqual(sum(map(len, session.values())), 54)
        self.assertEqual(sum(ratio > 1 for group in session.values() for _, _, ratio in group), 19)
        altered = [dict(r, trial=99) if r['backend'] == 'CPU' else r for r in MOBILE]
        self.assertFalse(mobile_pairs(altered, match_session=True)[1])
