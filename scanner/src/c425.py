"""Passive 4x4 membrane. Send electrical pairs, learn the layout on the Mac."""
from machine import Pin
import time


class C425:
    def __init__(self):
        # A released open-drain pin is high impedance. Never drive a line high.
        self.pins = [Pin(n, Pin.OPEN_DRAIN, Pin.PULL_UP, value=1) for n in range(4, 12)]
        self.candidate = self.stable = 0
        self.since = time.ticks_ms()
        self.count = 0
        self.recent = []
        self.armed = False  # wait for quiet after power-on or a chord

    def sample(self):
        pins = self.pins
        for pin in pins:
            if not pin.value():
                return -2  # already low with every output released
        pair = 0
        # Probe each unordered pair once. This works even for a reversed ribbon.
        for i in range(7):
            drive = pins[i]
            try:
                drive.value(0)
                time.sleep_us(12)
                for j in range(i + 1, 8):
                    if not pins[j].value():
                        if pair:
                            return -1
                        pair = (4 + i) * 16 + 4 + j
            finally:
                drive.value(1)
                time.sleep_us(18)
        return pair

    def tick(self):
        value = self.sample()
        now = time.ticks_ms()
        if self.candidate != value:
            self.since, self.candidate = now, value
            return
        if time.ticks_diff(now, self.since) < 30:
            return
        self.stable = value
        if not value:
            self.armed = True
            return
        if self.armed and value > 0:
            self.count += 1
            if len(self.recent) == 16:
                self.recent.pop(0)
            self.recent.append([value >> 4, value & 15])
        self.armed = False

    def status(self):
        state = "low" if self.stable == -2 else "multiple" if self.stable == -1 else (
            "held" if self.stable else "idle")
        return {"count": self.count, "pairs": self.recent, "state": state}
