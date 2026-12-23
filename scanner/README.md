# C425 matrix scanner

This MicroPython reference records contact pairs from a passive 4 × 4 membrane. The sample assumes GPIO 4 through 11, open drain and pull-ups on the workshop prototype. Its exact board manufacturer is unknown. Verify the GPIO map for your own board and peripherals before connecting anything. This sample is separate from the browser demo.

The host suite uses simulated pins. Run `python3 -m unittest discover -s scanner` from the repository root. The test exercises key detection and release behavior without a device.

The scanner does not know which agent received a command. An application-level experiment requires a separate record of mode, binding and observed effect.
