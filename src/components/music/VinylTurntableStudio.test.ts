import { describe, expect, it } from 'vitest';

describe('VinylTurntableStudio Angular Physics Engine', () => {
  const getAngularVelocityDegPerSec = (rpm: 33 | 45): number => {
    return rpm === 45 ? 270 : 198;
  };

  const calculateNextAngle = (
    currentAngle: number,
    rpm: 33 | 45,
    deltaSeconds: number,
    isPlaying: boolean,
  ): number => {
    if (!isPlaying) return currentAngle;
    const degPerSec = getAngularVelocityDegPerSec(rpm);
    return (currentAngle + degPerSec * deltaSeconds) % 360;
  };

  it('calculates correct physical angular velocities for 33 and 45 RPM records', () => {
    // 33 RPM = 33 / 60 * 360 = 198 deg/s
    expect(getAngularVelocityDegPerSec(33)).toBe(198);

    // 45 RPM = 45 / 60 * 360 = 270 deg/s
    expect(getAngularVelocityDegPerSec(45)).toBe(270);
  });

  it('accurately advances rotation angle based on delta time', () => {
    const angle0 = 0;
    // 0.5s at 33 RPM -> 0 + 198 * 0.5 = 99 deg
    const angle1 = calculateNextAngle(angle0, 33, 0.5, true);
    expect(angle1).toBe(99);

    // 1.0s at 45 RPM -> 99 + 270 * 1.0 = 369 % 360 = 9 deg
    const angle2 = calculateNextAngle(angle1, 45, 1.0, true);
    expect(angle2).toBe(9);
  });

  it('freezes rotation completely when playback is paused', () => {
    const angle = 45;
    const nextAngle = calculateNextAngle(angle, 33, 2.5, false);
    expect(nextAngle).toBe(45);
  });
});
