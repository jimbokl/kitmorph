"""Run offline with python3 -m unittest discover -s scanner."""
import importlib.util
import itertools
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import patch


class Pin:
    OPEN_DRAIN = 1
    PULL_UP = 2
    low = None
    stuck = None
    links = set()

    def __init__(self, number, mode, pull, value):
        assert 4 <= number <= 11 and mode == 1 and pull == 2 and value == 1
        self.number = number

    def value(self, new=None):
        if new == 0:
            assert Pin.low is None
            Pin.low = self.number
        elif new == 1:
            assert Pin.low == self.number
            Pin.low = None
        else:
            assert self.number != Pin.low
            return int(self.number != Pin.stuck and (Pin.low, self.number) not in Pin.links)


class MatrixTest(unittest.TestCase):
    def setUp(self):
        spec = importlib.util.spec_from_file_location('c425', Path(__file__).parent / 'src/c425.py')
        module = importlib.util.module_from_spec(spec)
        with patch.dict(sys.modules, machine=types.SimpleNamespace(Pin=Pin)):
            spec.loader.exec_module(module)
        self.now = 0
        module.time = types.SimpleNamespace(sleep_us=lambda us: None,
              ticks_ms=lambda: self.now, ticks_diff=lambda t, prev: t-prev)
        Pin.low = Pin.stuck = None
        self.pad = module.C425()
        self.simulate()

    def simulate(self, *pairs, ms=45):
        Pin.links = set(pairs)
        for _ in range(0, ms, 5):
            self.pad.tick()
            self.assertIsNone(Pin.low)
            self.now += 5

    def test_pairs_and_rollover(self):
        expected = []
        for pair in itertools.combinations(range(4, 12), 2):
            self.simulate(pair)
            self.simulate(pair, ms=110)
            self.simulate()
            expected.append(list(pair))
            self.assertEqual(self.pad.recent, expected[-16:])
            self.assertEqual(self.pad.count, len(expected))

    def test_bounce(self):
        self.simulate((6,11), ms=15)
        self.simulate(ms=10)
        self.assertEqual(self.pad.count, 0)
        self.simulate((6,11))
        self.simulate(ms=15)
        self.simulate((6,11))
        self.assertEqual(self.pad.count, 1)
        self.assertEqual(self.pad.status()['state'], 'held')
        self.simulate()
        self.simulate((6,11))
        self.assertEqual(self.pad.count, 2)

    def test_chord_stuck_and_recovery(self):
        self.simulate((5,7),(8,9))
        self.assertEqual(self.pad.status()['state'], 'multiple')
        self.simulate((5,7))
        self.assertEqual(self.pad.count, 0)
        self.simulate()
        Pin.stuck = 8
        self.simulate()
        self.assertEqual(self.pad.status()['state'], 'low')
        Pin.stuck = None
        self.simulate()
        self.simulate((5,7))
        self.assertEqual(self.pad.recent, [[5,7]])


if __name__ == '__main__':
    unittest.main()
