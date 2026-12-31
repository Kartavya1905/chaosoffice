import { SPAWN } from "@/lib/immersive/office-config";

/**
 * Where the visitor stands. It changes every frame, so it lives outside React
 * and survives switching to the dashboard and back.
 */
export class Player {
  x = SPAWN.x;
  z = SPAWN.z;
  yaw = SPAWN.yaw;
  pitch = SPAWN.pitch;

  place(pose: { x: number; z: number; yaw: number; pitch: number }) {
    this.x = pose.x;
    this.z = pose.z;
    this.yaw = pose.yaw;
    this.pitch = pose.pitch;
  }

  look(dx: number, dy: number) {
    this.yaw -= dx;
    this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch - dy));
  }
}
