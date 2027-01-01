const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (k, dt) => 1 - Math.exp(-k * dt);
export const BRAKE_PEAK = 21.4; // m/s², about 2 s from 140 km/h

export function createHandling() {
  return { steer: 0, hold: 0, dir: 0, brakeTime: 0, stopTime: 0, reverse: false };
}

// input -1..1, speed m/s, returns front wheel angle in radians
export function updateSteering(h, input, speed, wheelbase, dt) {
  const dir = Math.sign(input);
  h.hold = dir !== 0 && dir === h.dir ? h.hold + dt : 0;
  h.dir = dir;
  const max = Math.min(0.55, Math.atan(wheelbase * 9 / Math.max(speed * speed, 1)));
  const target = input * max * (0.45 + 0.55 * Math.min(1, h.hold / 0.45));
  h.steer += (target - h.steer) * damp(dir ? 8.5 : 12, dt);
  return h.steer;
}

// car: { vForward, vLat, yawRate }. Returns true while service braking.
export function serviceBrake(h, car, brake, handbrake, wheelbase, dt) {
  if (!brake || handbrake || h.reverse) {
    h.brakeTime = h.stopTime = 0;
    if (!brake) h.reverse = false;
    return false;
  }
  h.brakeTime += dt;
  const v = Math.max(0, car.vForward);
  const bite = clamp(h.brakeTime / 0.12, 0, 1);
  const ease = 0.45 + 0.55 * clamp(v / 6, 0, 1);
  car.vForward = Math.max(0, v - BRAKE_PEAK * bite * ease * dt);

  // Composed stop: remove sideways slip, hold yaw to what the steering asks for
  car.vLat *= Math.exp(-12 * dt);
  const yawTarget = car.vForward * Math.tan(h.steer) / wheelbase;
  car.yawRate += (yawTarget - car.yawRate) * damp(14, dt);

  if (car.vForward < 0.05) {
    car.vForward = car.vLat = car.yawRate = 0;
    h.stopTime += dt;
    if (h.stopTime >= 0.25) h.reverse = true;
  }
  return true;
}